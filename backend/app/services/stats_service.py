"""Stats tracking service.

Tracks finished matches (5+ games) and persists daily statistics.
Stateless implementation relying on Database for concurrency safety.
"""

import asyncio
import time
from collections import Counter
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select, update
from sqlalchemy.exc import IntegrityError

from app.core.config import get_settings
from app.core.database import get_session_factory
from app.core.logging import get_logger
from app.core.utils import escape_like
from app.models.daily_stats import DailyStats
from app.models.finished_match import FinishedMatch
from app.models.game_server import GameServer, PlayerConfig
from app.models.player_alias import PlayerAlias
from app.services.win_probability import (
    H2HRecord,
    form_edge,
    implied_game_win_rate,
    implied_set_win_rate,
    pre_match_probability,
)

logger = get_logger("stats_service")


def _is_real_player_name(name: str) -> bool:
    """Filters out bot/placeholder names: the literal "Unknown" placeholder
    and bot names prefixed with "[.". Single source of truth for this check
    — reused by stats_service.py's own methods and by scraper.py (see
    win-probability filtering there)."""
    return bool(name) and name != "Unknown" and not name.startswith("[.")


def _match_identity_key(s: GameServer) -> tuple[int, int, str, int, PlayerConfig]:
    """Rename-safe match identity — excludes match_name so a placeholder
    name (e.g. "Waiting") resolving to a real one mid-match doesn't change
    the key. Used by both finished-match rename detection and the
    win-probability pre-match-rate cache."""
    return (
        s.creation_time_ms,
        s.port,
        s.surface_name,
        s.game_info.nb_set,
        s.game_info.player_config,
    )


class StatsService:
    """Service for tracking and persisting match statistics.
    
    This service is stateless and relies on the database unique constraints
    to handle concurrency safely across multiple workers.
    """

    # Minimum games required to count a match as "played"
    MIN_GAMES_THRESHOLD = 5

    # TTL for the shared resolved-appearances cache (scraper batch + /h2h endpoint)
    # ponytail: was 30s -> full ~3MB table scan every 30s = most of Supabase egress.
    # H2H/form a few hours stale is fine; append-on-finish if freshness matters.
    APPEARANCES_CACHE_TTL_SECONDS = 6 * 3600
    TOP_PLAYERS_CACHE_TTL_SECONDS = 300

    def __init__(self) -> None:
        """Initialize the stats service."""
        self.settings = get_settings()
        self.timezone = ZoneInfo(self.settings.stats_timezone)
        
        # We only keep previous_matches in memory to detect transitions
        # This is safe per-worker because it's only for change detection,
        # the actual "counting" is enforced by the DB.
        self._previous_matches: dict[str, GameServer] = {}

        # Pre-match win-probability rates (P0, g, s), keyed by
        # _match_identity_key. Computed once per match, on first tick.
        self._win_prob_cache: dict[
            tuple[int, int, str, int, PlayerConfig], tuple[float, float, float]
        ] = {}

        # Short-TTL cache for the resolved-appearances full-table scan —
        # shared by the scraper's per-tick win-probability batch and the
        # public /h2h endpoint, so neither can trigger more than one query
        # per APPEARANCES_CACHE_TTL_SECONDS regardless of call volume.
        self._appearances_cache: tuple[float, list[dict[str, Any]]] | None = None
        self._top_players_cache: dict[tuple[str, int], tuple[float, list[dict[str, Any]]]] = {}

    def _get_today(self) -> date:
        """Get current date in configured timezone."""
        return datetime.now(self.timezone).date()

    def _detect_mod(self, server: GameServer) -> str:
        """Detect mod type from server tag_line."""
        return server.mod

    def _detect_format(self, server: GameServer) -> str:
        """Detect match format from game_info.nb_set."""
        nb_set = server.game_info.nb_set
        if nb_set in (0, 1):
            return "bo1"
        elif nb_set == 2:
            return "bo3"
        elif nb_set == 3:
            return "bo5"
        return "bo1"  # Default

    async def track_matches(self, current_servers: list[GameServer]) -> int:
        """Track finished matches from the current server list.

        Args:
            current_servers: Current list of live servers.

        Returns:
            Number of newly finished matches detected.
        """
        today = self._get_today()
        
        # Build current matches dict
        current_matches = {s.match_id: s for s in current_servers}
        
        # Identify potentially finished matches (in previous but not in current)
        previous_ids = set(self._previous_matches.keys())
        current_ids = set(current_matches.keys())
        missing_ids = previous_ids - current_ids
        new_ids = current_ids - previous_ids

        new_matches_by_identity = {
            _match_identity_key(current_matches[mid]): mid
            for mid in new_ids
        }

        finished_count = 0
        
        for match_id in missing_ids:
            server = self._previous_matches[match_id]

            # 1. RENAME DETECTION
            identity_key = _match_identity_key(server)
            migrated_id = new_matches_by_identity.get(identity_key)
            
            if migrated_id:
                migrated_server = current_matches[migrated_id]
                p1_names = {n.lower().strip() for n in server.player_names if n != "Unknown"}
                p2_names = {n.lower().strip() for n in migrated_server.player_names if n != "Unknown"}
                is_p1_waiting = not p1_names or "waiting" in p1_names
                has_overlap = is_p1_waiting or not p2_names or bool(p1_names & p2_names)
                
                if has_overlap:
                    if migrated_server.nb_game >= server.nb_game:
                        logger.info(f"Match RENAMED: {server.match_name} -> {migrated_server.match_name}. Not counting.")
                        continue

            # 2. VALIDATION
            # Do not filter on server.nb_game here: it is the host's career game
            # count, so it silently dropped every match hosted by a new player.
            # _try_finish_match applies MIN_GAMES_THRESHOLD to the real score.
            if server.is_started:
                # 3. ATOMIC DB WRITE
                # Try to finish the match. DB constraint prevents double counting.
                counted = await self._try_finish_match(server, today)
                if counted:
                    finished_count += 1
                    logger.info(f"✅ COUNTED: {server.match_name} ({server.nb_game} games)")
                else:
                    logger.info(f"Received duplicate finish for {server.match_name} (already counted by another worker)")
            else:
                pass # Ignored (still waiting for an opponent)

        self._previous_matches = current_matches
        return finished_count

    async def _try_finish_match(self, server: GameServer, date_obj: date) -> bool:
        """Atomically record finished match and update aggregates.

        Returns:
            True if match was newly counted, False if already existed.
        """
        session_factory = get_session_factory()
        async with session_factory() as session:
            try:
                # 1. Clean the score and validate
                # We want to strip out intermediate game scores (e.g. ' -- 40:15' or ' -- 0:0*')
                # Examples: '6/4 5/4 -- 40:A*' -> '6/4 5/4', '0/0 -- 0:0' -> ''
                clean_score = server.score
                if " -- " in clean_score:
                    clean_score = clean_score.split(" -- ")[0].strip()
                
                # Check if it's an obviously unstarted or blank score (like '...' or '0/0')
                if not clean_score or clean_score == "..." or clean_score == "0/0":
                    logger.warning(f"Ignoring finished match {server.match_id} due to invalid score: '{server.score}'")
                    # We still return True to mark it 'processed/ignored' so we don't keep trying,
                    # but we don't insert it or count it. Actually returning False is better so
                    # we don't increment the API count either. But we don't want to retry it.
                    # Returning True essentially drops it safely since it's removed from previous_matches.
                    return False
                
                # Check for minimum games threshold (5)
                total_games = 0
                if clean_score:
                    sets = clean_score.split()
                    for s in sets:
                        if "/" in s:
                            parts = s.split("/")
                            g1_str = "".join(c for c in parts[0] if c.isdigit())
                            g2_str = "".join(c for c in parts[1].split("(")[0] if c.isdigit())
                            if g1_str and g2_str:
                                try:
                                    total_games += int(g1_str) + int(g2_str)
                                except ValueError:
                                    pass
                                    
                if total_games < self.MIN_GAMES_THRESHOLD:
                    logger.warning(f"Ignoring finished match {server.match_id} due to insufficient games ({total_games}): '{clean_score}'")
                    return False
                
                # Deduce winner from clean score
                deduced_winner = self._determine_winner(server.match_name, clean_score)

                # 2. Insert into finished_matches (Atomic Guard)
                mod = self._detect_mod(server)
                match_record = FinishedMatch(
                    match_id=server.match_id,
                    date=date_obj,
                    match_name=server.match_name,
                    score=clean_score,
                    winner=deduced_winner,
                    surface=server.surface_display,
                    court=server.surface_name.strip() or None,
                    mod=mod,
                    p1_elo=server.elo,
                    p2_elo=server.other_elo
                )
                session.add(match_record)
                await session.flush() # Check constraints immediately

                # 2. Update Aggregates (Only if insert succeeded)
                fmt = self._detect_format(server)
                
                # Ensure aggregate record exists
                await self._ensure_daily_record(session, date_obj)
                
                # Increment counters atomically using SQL expressions
                stmt = (
                    update(DailyStats)
                    .where(DailyStats.stats_date == date_obj)
                    .values({
                        getattr(DailyStats, f"{mod}_total"): getattr(DailyStats, f"{mod}_total") + 1,
                        getattr(DailyStats, f"{mod}_{fmt}"): getattr(DailyStats, f"{mod}_{fmt}") + 1
                    })
                )
                await session.execute(stmt)
                
                await session.commit()
                return True

            except IntegrityError:
                # Match ID already exists - ignore
                await session.rollback()
                return False
            except Exception as e:
                logger.error(f"Error finishing match {server.match_id}: {e}")
                await session.rollback()
                return False

    async def _ensure_daily_record(self, session, date_obj: date) -> None:
        """Ensure DailyStats record exists for today."""
        # Check existence first to avoid write locks if possible
        result = await session.execute(
            select(DailyStats.id).where(DailyStats.stats_date == date_obj)
        )
        if result.scalar_one_or_none():
            return

        # Try insert (ignore race conditions via ON CONFLICT DO NOTHING equivalent logic)
        try:
            # We can just attempt insert; if it fails due to unique constraint, that's fine
            session.add(DailyStats(stats_date=date_obj))
            await session.flush()
        except IntegrityError:
            # Another worker created it just now
            await session.rollback()

    async def save_to_db(self) -> None:
        """No-op for stateless service compatibility."""
        pass

    def _determine_winner(self, match_name: str, clean_score: str) -> str | None:
        """Deduce the winner based on match name and score string.
        
        Args:
            match_name: Format 'P1 vs P2'
            clean_score: Format '6/4 5/4'
            
        Returns:
            The winning player name, or None if indistinguishable.
        """
        if not clean_score or " vs " not in match_name:
            return None
            
        # Parse players
        p1, p2 = match_name.split(" vs ", 1)
        p1 = p1.strip()
        p2 = p2.strip()
        
        # Parse score
        # e.g. "6/4 5/4" -> ["6/4", "5/4"]
        sets = clean_score.split()
        
        p1_sets_won = 0
        p2_sets_won = 0
        p1_last_games = 0
        p2_last_games = 0
        
        for s in sets:
            if "/" not in s: 
                continue
            
            parts = s.split("/")
            
            # Clean non-digit chars (e.g. tiebreaks like "7/6(5)" -> 7, 6)
            g1_str = "".join(c for c in parts[0] if c.isdigit())
            g2_str = "".join(c for c in parts[1].split("(")[0] if c.isdigit())
            
            if not g1_str or not g2_str:
                continue
                
            try:
                g1 = int(g1_str)
                g2 = int(g2_str)
                
                if g1 > g2:
                    p1_sets_won += 1
                elif g2 > g1:
                    p2_sets_won += 1
                    
                p1_last_games = g1
                p2_last_games = g2
            except ValueError:
                continue
                
        # Determine winner
        if p1_sets_won > p2_sets_won:
            return p1
        elif p2_sets_won > p1_sets_won:
            return p2
        elif p1_sets_won == p2_sets_won:
            # If tied, verify the games of the final incomplete/played set (if they quit, who was leading?)
            if p1_last_games > p2_last_games:
                return p1
            elif p2_last_games > p1_last_games:
                return p2
                
        return None

    def get_today_stats(self) -> dict[str, Any]:
        """Legacy sync method - used by API.
        
        CAUTION: This should ideally be async, but the API endpoint calls it synchronously?
        Checking live_scores.py... no, it calls it sync.
        Wait, we need to change get_today_stats to be async or internal implementation uses sync engine?
        The codebase uses async SQLAlchemy.
        
        We must temporarily return an empty/default structure here if called synchronously,
        OR refactor the endpoint to be async and call an async version of this.
        
        Looking at live_scores.py:
        @router.get("/stats/today")
        async def get_today_stats() -> dict:
            ...
            return stats_service.get_today_stats()
            
        The ROUTER is async, but it calls a sync method on the service.
        We need to make this method async or use a run_until_complete hack (bad).
        
        Since we are refactoring, we SHOULD change the API endpoint to await this method.
        But for now, to avoid breaking the signature contract if we can't change specific files, 
        we might be stuck. 
        
        However, the user asked to FIX concurrency. 
        We will implement `async def get_today_stats_async` and then we MUST update live_scores.py endpoint.
        """
        # Return empty/placeholder if called synchronously
        # Real impl needs async
        return {
            "date": datetime.now().date().isoformat(),
            "xkt": {"total": 0, "bo1": 0, "bo3": 0, "bo5": 0},
            "wtsl": {"total": 0, "bo1": 0, "bo3": 0, "bo5": 0},
            "vanilla": {"total": 0, "bo1": 0, "bo3": 0, "bo5": 0},
            "note": "Please update API to use await get_today_stats_async()"
        }

    async def get_today_stats_async(self) -> dict[str, Any]:
        """Get current day's stats from DB."""
        today = self._get_today()
        session_factory = get_session_factory()
        
        try:
            async with session_factory() as session:
                result = await session.execute(
                    select(DailyStats).where(DailyStats.stats_date == today)
                )
                record = result.scalar_one_or_none()
                
                if record:
                    return record.to_dict()
                
                # If no record yet, return zeros
                return {
                    "date": today.isoformat(),
                    "xkt": {"total": 0, "bo1": 0, "bo3": 0, "bo5": 0},
                    "wtsl": {"total": 0, "bo1": 0, "bo3": 0, "bo5": 0},
                    "vanilla": {"total": 0, "bo1": 0, "bo3": 0, "bo5": 0},
                }
        except Exception as e:
            logger.error(f"Failed to fetch today's stats: {e}")
            return {}

    async def get_history(self, days: int = 7) -> list[dict[str, Any]]:
        """Get stats history for the last N days."""
        try:
            session_factory = get_session_factory()
            async with session_factory() as session:
                result = await session.execute(
                    select(DailyStats)
                    .order_by(DailyStats.stats_date.desc())
                    .limit(days)
                )
                records = result.scalars().all()
                return [r.to_dict() for r in records]
        except Exception as e:
            logger.error(f"Failed to get stats history: {e}")
            return []

    async def get_monthly_stats_async(self, time_range: str = "this_month") -> dict[str, Any]:
        """Get average stats for the specified time range."""
        today = self._get_today()
        
        if time_range == "last_month":
            # first day of this month
            first_day_this_month = date(today.year, today.month, 1)
            # last day of last month
            end_date = first_day_this_month - timedelta(days=1)
            # first day of last month
            start_date = date(end_date.year, end_date.month, 1)
        elif time_range == "year":
            start_date = date(today.year, 1, 1)
            end_date = today
        else: # "this_month"
            start_date = date(today.year, today.month, 1)
            end_date = today
        
        try:
            session_factory = get_session_factory()
            async with session_factory() as session:
                result = await session.execute(
                    select(DailyStats)
                    .where(DailyStats.stats_date >= start_date)
                    .where(DailyStats.stats_date <= end_date)
                )
                records = result.scalars().all()
                
                if not records:
                    return {
                        "date_range": f"{start_date.isoformat()} to {end_date.isoformat()}",
                        "days_recorded": 0,
                        "xkt": {"avg_total": 0, "avg_bo1": 0, "avg_bo3": 0, "avg_bo5": 0},
                        "wtsl": {"avg_total": 0, "avg_bo1": 0, "avg_bo3": 0, "avg_bo5": 0},
                        "vanilla": {"avg_total": 0, "avg_bo1": 0, "avg_bo3": 0, "avg_bo5": 0},
                    }
                
                days_count = len(records)
                
                def avg(vals: list[int]) -> int:
                    return sum(vals) // days_count
                    
                return {
                    "date_range": f"{start_date.isoformat()} to {end_date.isoformat()}",
                    "days_recorded": days_count,
                    "xkt": {
                        "avg_total": avg([r.xkt_total for r in records]),
                        "avg_bo1": avg([r.xkt_bo1 for r in records]),
                        "avg_bo3": avg([r.xkt_bo3 for r in records]),
                        "avg_bo5": avg([r.xkt_bo5 for r in records]),
                    },
                    "wtsl": {
                        "avg_total": avg([r.wtsl_total for r in records]),
                        "avg_bo1": avg([r.wtsl_bo1 for r in records]),
                        "avg_bo3": avg([r.wtsl_bo3 for r in records]),
                        "avg_bo5": avg([r.wtsl_bo5 for r in records]),
                    },
                    "vanilla": {
                        "avg_total": avg([r.vanilla_total for r in records]),
                        "avg_bo1": avg([r.vanilla_bo1 for r in records]),
                        "avg_bo3": avg([r.vanilla_bo3 for r in records]),
                        "avg_bo5": avg([r.vanilla_bo5 for r in records]),
                    },
                }
        except Exception as e:
            logger.error(f"Failed to fetch monthly stats: {e}")
            return {}

    async def _load_alias_map(self) -> dict[str, str]:
        """Load alias->canonical_name map from DB (all lowercase keys)."""
        try:
            session_factory = get_session_factory()
            async with session_factory() as session:
                result = await session.execute(select(PlayerAlias))
                aliases = result.scalars().all()
                return {a.alias: a.canonical_name for a in aliases}
        except Exception as e:
            logger.error(f"Failed to load alias map: {e}")
            return {}

    def _resolve_name(self, name: str, alias_map: dict[str, str]) -> str:
        """Resolve a player name through the alias map (case-insensitive)."""
        return alias_map.get(name.lower(), name)

    async def get_top_players_async(self, limit: int = 5, time_range: str = "this_month") -> list[dict[str, Any]]:
        """Get the top players with most matches in the specified time range."""
        cached = self._top_players_cache.get((time_range, limit))
        if cached and time.monotonic() - cached[0] < self.TOP_PLAYERS_CACHE_TTL_SECONDS:
            return cached[1]

        today = self._get_today()
        
        if time_range == "last_month":
            first_day_this_month = date(today.year, today.month, 1)
            end_date = first_day_this_month - timedelta(days=1)
            start_date = date(end_date.year, end_date.month, 1)
        elif time_range == "year":
            start_date = date(today.year, 1, 1)
            end_date = today
        else: # "this_month"
            start_date = date(today.year, today.month, 1)
            end_date = today
        
        try:
            alias_map = await self._load_alias_map()
            session_factory = get_session_factory()
            async with session_factory() as session:
                result = await session.execute(
                    select(FinishedMatch.match_name, FinishedMatch.p1_elo, FinishedMatch.p2_elo, FinishedMatch.score)
                    .where(FinishedMatch.date >= start_date)
                    .where(FinishedMatch.date <= end_date)
                    .order_by(FinishedMatch.created_at.asc())
                )
                match_records = result.all()

            def tally() -> list[dict[str, Any]]:
                player_counts = Counter()
                player_latest_elo = {}

                for row in match_records:
                    name = row.match_name
                    p1_elo = row.p1_elo
                    p2_elo = row.p2_elo

                    if not name:
                        continue

                    # Filter out matches with less than 5 games
                    total_games = 0
                    if row.score:
                        sets = row.score.split()
                        for s in sets:
                            if "/" in s:
                                parts = s.split("/")
                                g1_str = "".join(c for c in parts[0] if c.isdigit())
                                g2_str = "".join(c for c in parts[1].split("(")[0] if c.isdigit())
                                if g1_str and g2_str:
                                    try:
                                        total_games += int(g1_str) + int(g2_str)
                                    except ValueError:
                                        pass
                    if total_games < 5:
                        continue

                    if " vs " in name:
                        p1, p2 = name.split(" vs ", 1)
                        p1, p2 = self._resolve_name(p1.strip(), alias_map), self._resolve_name(p2.strip(), alias_map)
                        if p1 and p1 != "Unknown" and not p1.startswith("[."):
                            player_counts[p1] += 1
                            if p1_elo is not None and p1_elo > 0:
                                player_latest_elo[p1] = p1_elo
                        if p2 and p2 != "Unknown" and not p2.startswith("[."):
                            player_counts[p2] += 1
                            if p2_elo is not None and p2_elo > 0:
                                player_latest_elo[p2] = p2_elo
                    else:
                        resolved = self._resolve_name(name.strip(), alias_map)
                        if resolved and resolved != "Unknown" and not resolved.startswith("[."):
                            player_counts[resolved] += 1
                            if p1_elo is not None and p1_elo > 0:
                                player_latest_elo[resolved] = p1_elo

                top_players = player_counts.most_common(limit)

                return [
                    {"name": name, "matches": count, "latest_elo": player_latest_elo.get(name)}
                    for name, count in top_players
                ]

            # ~88k rows for a full year: run inline, this loop froze every other
            # request and the live-score push for over a second.
            top_players = await asyncio.to_thread(tally)
            self._top_players_cache[(time_range, limit)] = (time.monotonic(), top_players)
            return top_players

        except Exception as e:
            logger.error(f"Failed to fetch top players: {e}")
            return []

    async def get_all_players_async(self) -> list[dict[str, Any]]:
        """Get all players ever recorded with their latest ELO, total matches, and last match date."""
        try:
            alias_map = await self._load_alias_map()
            session_factory = get_session_factory()
            async with session_factory() as session:
                result = await session.execute(
                    select(
                        FinishedMatch.match_name,
                        FinishedMatch.p1_elo,
                        FinishedMatch.p2_elo,
                        FinishedMatch.date,
                        FinishedMatch.score,
                    )
                    .order_by(FinishedMatch.created_at.asc())
                )
                match_records = result.all()

                from collections import Counter

                player_counts: Counter[str] = Counter()
                player_latest_elo: dict[str, int] = {}
                player_last_date: dict[str, date] = {}

                for row in match_records:
                    name = row.match_name
                    p1_elo = row.p1_elo
                    p2_elo = row.p2_elo
                    match_date = row.date

                    if not name:
                        continue
                        
                    # Filter out matches with less than 5 games
                    total_games = 0
                    if row.score:
                        sets = row.score.split()
                        for s in sets:
                            if "/" in s:
                                parts = s.split("/")
                                g1_str = "".join(c for c in parts[0] if c.isdigit())
                                g2_str = "".join(c for c in parts[1].split("(")[0] if c.isdigit())
                                if g1_str and g2_str:
                                    try:
                                        total_games += int(g1_str) + int(g2_str)
                                    except ValueError:
                                        pass
                    if total_games < 5:
                        continue

                    if " vs " in name:
                        p1, p2 = name.split(" vs ", 1)
                        p1, p2 = self._resolve_name(p1.strip(), alias_map), self._resolve_name(p2.strip(), alias_map)

                        if p1 and p1 != "Unknown" and not p1.startswith("[."):
                            player_counts[p1] += 1
                            if p1_elo is not None and p1_elo > 0:
                                player_latest_elo[p1] = p1_elo
                            if match_date:
                                player_last_date[p1] = match_date

                        if p2 and p2 != "Unknown" and not p2.startswith("[."):
                            player_counts[p2] += 1
                            if p2_elo is not None and p2_elo > 0:
                                player_latest_elo[p2] = p2_elo
                            if match_date:
                                player_last_date[p2] = match_date
                    else:
                        resolved = self._resolve_name(name.strip(), alias_map)
                        if resolved and resolved != "Unknown" and not resolved.startswith("[."):
                            player_counts[resolved] += 1
                            if p1_elo is not None and p1_elo > 0:
                                player_latest_elo[resolved] = p1_elo
                            if match_date:
                                player_last_date[resolved] = match_date

                return [
                    {
                        "name": name,
                        "total_matches": count,
                        "latest_elo": player_latest_elo.get(name),
                        "last_match_date": player_last_date.get(name, "").isoformat() if player_last_date.get(name) else None,
                    }
                    for name, count in player_counts.most_common()
                ]

        except Exception as e:
            logger.error(f"Failed to fetch all players: {e}")
            return []

    async def get_player_clusters_async(self) -> list[dict[str, Any]]:
        """One row per (canonical name, ELO cluster) for the admin table/CSV."""
        try:
            alias_map = await self._load_alias_map()
            session_factory = get_session_factory()
            async with session_factory() as session:
                result = await session.execute(
                    select(
                        FinishedMatch.match_name,
                        FinishedMatch.p1_elo,
                        FinishedMatch.p2_elo,
                        FinishedMatch.date,
                        FinishedMatch.score,
                    ).order_by(FinishedMatch.created_at.asc())
                )
                match_records = result.all()

            appearances: list[dict[str, Any]] = []

            def _enough_games(score: str | None) -> bool:
                total_games = 0
                if score:
                    for s in score.split():
                        if "/" in s:
                            parts = s.split("/")
                            g1_str = "".join(c for c in parts[0] if c.isdigit())
                            g2_str = "".join(
                                c for c in parts[1].split("(")[0] if c.isdigit()
                            )
                            if g1_str and g2_str:
                                try:
                                    total_games += int(g1_str) + int(g2_str)
                                except ValueError:
                                    pass
                return total_games >= self.MIN_GAMES_THRESHOLD

            for row in match_records:
                name = row.match_name
                if not name or not _enough_games(row.score):
                    continue
                if " vs " in name:
                    p1, p2 = name.split(" vs ", 1)
                    p1 = self._resolve_name(p1.strip(), alias_map)
                    p2 = self._resolve_name(p2.strip(), alias_map)
                    if _is_real_player_name(p1) and row.p1_elo is not None and row.p1_elo > 0:
                        appearances.append(
                            {"name": p1, "player_elo": row.p1_elo, "date": row.date}
                        )
                    if _is_real_player_name(p2) and row.p2_elo is not None and row.p2_elo > 0:
                        appearances.append(
                            {"name": p2, "player_elo": row.p2_elo, "date": row.date}
                        )
                else:
                    resolved = self._resolve_name(name.strip(), alias_map)
                    if _is_real_player_name(resolved) and row.p1_elo is not None and row.p1_elo > 0:
                        appearances.append(
                            {
                                "name": resolved,
                                "player_elo": row.p1_elo,
                                "date": row.date,
                            }
                        )
            return cluster_list_rows(appearances)
        except Exception as e:
            logger.error(f"Failed to fetch player clusters: {e}")
            return []

    async def get_player_details_async(
        self, player_name: str, elo: int | None = None
    ) -> dict[str, Any]:
        """Get detailed match history and stats for a specific player.

        Returns matches played, wins, losses, best win (highest ELO opponent beaten),
        worst loss, and recent activity counts.
        """
        try:
            alias_map = await self._load_alias_map()

            # Resolve which names map to this player
            target_lower = player_name.lower()
            # Build set of raw names that resolve to this player
            raw_names_for_player: set[str] = {target_lower}
            for alias_lower, canonical in alias_map.items():
                if canonical.lower() == target_lower or alias_lower == target_lower:
                    raw_names_for_player.add(alias_lower)
                    raw_names_for_player.add(canonical.lower())

            session_factory = get_session_factory()
            async with session_factory() as session:
                # SQL prefilter (superset) so we don't ship the whole table per
                # profile view; exact name match still happens in the loop below.
                result = await session.execute(
                    select(
                        FinishedMatch.match_name,
                        FinishedMatch.score,
                        FinishedMatch.winner,
                        FinishedMatch.p1_elo,
                        FinishedMatch.p2_elo,
                        FinishedMatch.date,
                    )
                    .where(or_(*(
                        FinishedMatch.match_name.ilike(f"%{escape_like(n)}%")
                        for n in raw_names_for_player
                    )))
                    .order_by(FinishedMatch.date.desc())
                )
                all_matches = result.all()

                today = self._get_today()
                week_ago = today - timedelta(days=7)
                month_ago = today - timedelta(days=30)

                matches: list[dict[str, Any]] = []
                wins = 0
                losses = 0
                best_win: dict[str, Any] | None = None
                worst_loss: dict[str, Any] | None = None
                matches_last_7 = 0
                matches_last_30 = 0

                for row in all_matches:
                    name = row.match_name
                    if not name or " vs " not in name:
                        continue

                    raw_p1, raw_p2 = name.split(" vs ", 1)
                    p1 = self._resolve_name(raw_p1.strip(), alias_map)
                    p2 = self._resolve_name(raw_p2.strip(), alias_map)

                    # Check if this player is involved
                    is_p1 = p1.lower() in raw_names_for_player
                    is_p2 = p2.lower() in raw_names_for_player
                    if not is_p1 and not is_p2:
                        continue

                    # Calculate total games played to filter out aborted matches
                    total_games = 0
                    if row.score:
                        sets = row.score.split()
                        for s in sets:
                            if "/" in s:
                                parts = s.split("/")
                                g1_str = "".join(c for c in parts[0] if c.isdigit())
                                g2_str = "".join(c for c in parts[1].split("(")[0] if c.isdigit())
                                if g1_str and g2_str:
                                    try:
                                        total_games += int(g1_str) + int(g2_str)
                                    except ValueError:
                                        pass
                                        
                    # Ignore matches with less than 5 games (aborted early)
                    if total_games < 5:
                        continue

                    opponent = p2 if is_p1 else p1
                    player_elo = row.p1_elo if is_p1 else row.p2_elo
                    opponent_elo = row.p2_elo if is_p1 else row.p1_elo

                    winner_resolved = None
                    if row.winner:
                        winner_resolved = self._resolve_name(row.winner.strip(), alias_map)

                    did_win = winner_resolved and winner_resolved.lower() in raw_names_for_player
                    did_lose = winner_resolved and not did_win and winner_resolved.strip() != ""

                    match_entry = {
                        "opponent": opponent,
                        "score": row.score,
                        "date": row.date.isoformat() if row.date else None,
                        "player_elo": player_elo,
                        "opponent_elo": opponent_elo,
                        "result": "W" if did_win else ("L" if did_lose else "?"),
                    }
                    matches.append(match_entry)

                    if did_win:
                        wins += 1
                        if opponent_elo and opponent_elo > 0:
                            if best_win is None or opponent_elo > (best_win.get("opponent_elo") or 0):
                                best_win = match_entry
                    elif did_lose:
                        losses += 1
                        if opponent_elo and opponent_elo > 0:
                            if worst_loss is None or opponent_elo < (worst_loss.get("opponent_elo") or 9999):
                                worst_loss = match_entry

                    if row.date:
                        if row.date >= week_ago:
                            matches_last_7 += 1
                        if row.date >= month_ago:
                            matches_last_30 += 1

                if elo is not None:
                    rated = [
                        m for m in matches
                        if m.get("player_elo") and m["player_elo"] > 0
                    ]
                    chosen = _pick_cluster(_split_elo_clusters(rated), elo)
                    if not chosen:
                        return empty_player_details(player_name)
                    return _details_from_matches(
                        player_name, chosen, self._get_today()
                    )

                completed_matches = wins + losses
                return {
                    "name": player_name,
                    "total_matches": completed_matches,
                    "wins": wins,
                    "losses": losses,
                    "win_rate": round(wins / completed_matches * 100, 1) if completed_matches > 0 else 0,
                    "matches_last_7_days": matches_last_7,
                    "matches_last_30_days": matches_last_30,
                    "best_win": best_win,
                    "worst_loss": worst_loss,
                    "recent_matches": matches[:10],  # Last 10 matches
                }

        except Exception as e:
            logger.error(f"Failed to fetch player details for {player_name}: {e}")
            return {"name": player_name, "error": str(e)}

    async def _fetch_resolved_appearances_async(self) -> list[dict[str, Any]]:
        """One DB round-trip, alias-resolved, one row per player per match —
        shared by get_h2h_async and the recent-form lookup so a new match's
        first tick costs one query, not two. Does NOT replace the existing
        get_player_details_async / get_player_clusters_async queries (those
        stay as-is per the earlier player-clusters spec's explicit
        decision) — this is a new query for the new win-probability path
        only.

        Cached for APPEARANCES_CACHE_TTL_SECONDS: the scraper's per-tick
        win-probability batch and the public /h2h endpoint both call this,
        and neither should trigger a fresh full-table scan on every call —
        the scraper polls every ~10s and /h2h is unauthenticated."""
        if self._appearances_cache is not None:
            cached_at, cached_appearances = self._appearances_cache
            if time.monotonic() - cached_at < self.APPEARANCES_CACHE_TTL_SECONDS:
                return cached_appearances

        alias_map = await self._load_alias_map()
        session_factory = get_session_factory()
        async with session_factory() as session:
            result = await session.execute(
                select(
                    FinishedMatch.match_name,
                    FinishedMatch.winner,
                    FinishedMatch.p1_elo,
                    FinishedMatch.p2_elo,
                    FinishedMatch.date,
                    FinishedMatch.surface,
                    FinishedMatch.mod,
                )
            )
            rows = result.all()

        def _result_for(name: str, winner_resolved: str | None) -> str:
            if winner_resolved and winner_resolved.lower() == name.lower():
                return "W"
            if winner_resolved and winner_resolved.strip():
                return "L"
            return "?"

        def build() -> list[dict[str, Any]]:
            appearances: list[dict[str, Any]] = []
            for row in rows:
                if not row.match_name or " vs " not in row.match_name:
                    continue
                raw_p1, raw_p2 = row.match_name.split(" vs ", 1)
                p1 = self._resolve_name(raw_p1.strip(), alias_map)
                p2 = self._resolve_name(raw_p2.strip(), alias_map)
                if not _is_real_player_name(p1) or not _is_real_player_name(p2):
                    continue

                winner_resolved = self._resolve_name(row.winner.strip(), alias_map) if row.winner else None

                appearances.append({
                    "name": p1, "opponent": p2, "result": _result_for(p1, winner_resolved),
                    "surface": row.surface, "mod": row.mod, "date": row.date,
                })
                appearances.append({
                    "name": p2, "opponent": p1, "result": _result_for(p2, winner_resolved),
                    "surface": row.surface, "mod": row.mod, "date": row.date,
                })
            return appearances

        appearances = await asyncio.to_thread(build)
        self._appearances_cache = (time.monotonic(), appearances)
        return appearances

    async def get_h2h_async(self, name_a: str, name_b: str) -> H2HRecord:
        """Standalone H2H lookup — does its own fetch. The win-probability
        cache path (get_or_compute_pre_match_rates) fetches once and calls
        _h2h_from_rows directly instead, to avoid a second round-trip."""
        appearances = await self._fetch_resolved_appearances_async()
        return _h2h_from_rows(name_a, name_b, appearances)

    def sets_to_win(self, server: GameServer) -> int:
        """nb_set -> bo1/bo3/bo5 (via the existing _detect_format) -> sets
        needed to win. The single place this mapping lives — scraper.py
        calls this rather than repeating the bo1/bo3/bo5 dict itself."""
        return {"bo1": 1, "bo3": 2, "bo5": 3}[self._detect_format(server)]

    async def get_or_compute_pre_match_rates(
        self, server: GameServer, appearances: list[dict[str, Any]] | None = None
    ) -> tuple[float, float, float] | None:
        """Returns cached (P0, g, s) for this match, computing and caching
        it on the first call. None if either player's ELO is missing/zero —
        the caller treats that as "no win probability for this match".

        `appearances`, if provided, is used directly instead of fetching —
        lets a caller (ScraperService.fetch_servers) share one appearances
        fetch across every cache-miss in a single poll tick rather than
        each match running its own full-table scan concurrently. If not
        provided, this method fetches it itself (standalone use, e.g. from
        tests or other callers).

        Per the spec's error-handling requirements: if the DB fetch or the
        H2H/form computation throws (e.g. a transient DB error) on the
        first tick for a match, this logs it and falls back to computing
        P0 from ELO alone (neutral H2H, neutral form) rather than letting
        the exception propagate and take down the whole tick's broadcast.
        """
        if not server.elo or not server.other_elo:
            return None

        identity = _match_identity_key(server)
        cached = self._win_prob_cache.get(identity)
        if cached is not None:
            return cached

        p1, p2 = server.player_names

        try:
            appearances_to_use = (
                appearances
                if appearances is not None
                else await self._fetch_resolved_appearances_async()
            )

            h2h = _h2h_from_rows(
                p1, p2, appearances_to_use,
                surface=server.surface_display, mod=self._detect_mod(server),
            )
            today = self._get_today()
            p1_appearances = [a for a in appearances_to_use if a["name"].lower() == p1.lower()]
            p2_appearances = [a for a in appearances_to_use if a["name"].lower() == p2.lower()]
            form_a = _recent_form_win_rate(p1_appearances, today)
            form_b = _recent_form_win_rate(p2_appearances, today)

            p0 = pre_match_probability(server.elo, server.other_elo, h2h, form_edge(form_a, form_b))
        except Exception as e:
            logger.error(
                f"Failed to compute pre-match rates for {server.match_name} "
                f"(H2H/form lookup), falling back to ELO-only P0: {e}"
            )
            p0 = pre_match_probability(
                server.elo, server.other_elo, H2HRecord(0, 0, 0, 0, 0, 0), 0.0
            )

        s = implied_set_win_rate(p0, self.sets_to_win(server))
        g = implied_game_win_rate(s, server.game_info.games_per_set or 6)

        rates = (p0, g, s)
        self._win_prob_cache[identity] = rates
        return rates


ELO_BAND = 200


def empty_player_details(name: str) -> dict[str, Any]:
    """Cluster miss / no rated matches — never include `error`."""
    return {
        "name": name,
        "total_matches": 0,
        "wins": 0,
        "losses": 0,
        "win_rate": 0,
        "matches_last_7_days": 0,
        "matches_last_30_days": 0,
        "best_win": None,
        "worst_loss": None,
        "recent_matches": [],
    }


def _split_elo_clusters(matches: list[dict[str, Any]]) -> list[list[dict[str, Any]]]:
    rated = [m for m in matches if m.get("player_elo") and m["player_elo"] > 0]
    if not rated:
        return []
    ordered = sorted(rated, key=lambda m: m["player_elo"])
    clusters: list[list[dict[str, Any]]] = [[ordered[0]]]
    for match in ordered[1:]:
        if match["player_elo"] - clusters[-1][-1]["player_elo"] > ELO_BAND:
            clusters.append([match])
        else:
            clusters[-1].append(match)
    return clusters


def _cluster_interval_distance(elo: int, cluster: list[dict[str, Any]]) -> int:
    elos = [m["player_elo"] for m in cluster]
    lo, hi = min(elos), max(elos)
    if lo <= elo <= hi:
        return 0
    if elo < lo:
        return lo - elo
    return elo - hi


def _parse_match_date(raw: object) -> date | None:
    if raw is None:
        return None
    if isinstance(raw, datetime):
        return raw.date()
    if isinstance(raw, date):
        return raw
    try:
        return date.fromisoformat(str(raw)[:10])
    except ValueError:
        return None


def _latest_in_cluster(
    cluster: list[dict[str, Any]],
) -> tuple[dict[str, Any], date | None]:
    dated_ok: list[tuple[dict[str, Any], date]] = []
    for app in cluster:
        parsed = _parse_match_date(app.get("date"))
        if parsed is not None:
            dated_ok.append((app, parsed))
    if dated_ok:
        return max(dated_ok, key=lambda pair: pair[1])
    return cluster[-1], None


def _cluster_latest_elo(cluster: list[dict[str, Any]]) -> int:
    latest, _ = _latest_in_cluster(cluster)
    return int(latest["player_elo"])


def _pick_cluster(clusters: list[list[dict[str, Any]]], elo: int) -> list[dict[str, Any]]:
    if not clusters:
        return []
    ranked = sorted(
        clusters,
        key=lambda c: (
            _cluster_interval_distance(elo, c),
            -len(c),
            -_cluster_latest_elo(c),
        ),
    )
    best = ranked[0]
    if _cluster_interval_distance(elo, best) > ELO_BAND:
        return []
    return best


def _details_from_matches(
    name: str, matches: list[dict[str, Any]], today: date
) -> dict[str, Any]:
    week_ago = today - timedelta(days=7)
    month_ago = today - timedelta(days=30)
    ordered = sorted(
        matches,
        key=lambda m: _parse_match_date(m.get("date")) or date.min,
        reverse=True,
    )
    wins = 0
    losses = 0
    best_win: dict[str, Any] | None = None
    worst_loss: dict[str, Any] | None = None
    matches_last_7 = 0
    matches_last_30 = 0
    for match_entry in ordered:
        result = match_entry.get("result")
        opponent_elo = match_entry.get("opponent_elo")
        if result == "W":
            wins += 1
            if opponent_elo and opponent_elo > 0:
                if best_win is None or opponent_elo > (best_win.get("opponent_elo") or 0):
                    best_win = match_entry
        elif result == "L":
            losses += 1
            if opponent_elo and opponent_elo > 0:
                if worst_loss is None or opponent_elo < (worst_loss.get("opponent_elo") or 9999):
                    worst_loss = match_entry
        match_day = _parse_match_date(match_entry.get("date"))
        if match_day:
            if match_day >= week_ago:
                matches_last_7 += 1
            if match_day >= month_ago:
                matches_last_30 += 1
    completed = wins + losses
    return {
        "name": name,
        "total_matches": completed,
        "wins": wins,
        "losses": losses,
        "win_rate": round(wins / completed * 100, 1) if completed > 0 else 0,
        "matches_last_7_days": matches_last_7,
        "matches_last_30_days": matches_last_30,
        "best_win": best_win,
        "worst_loss": worst_loss,
        "recent_matches": ordered[:10],
    }


def cluster_list_rows(appearances: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """One row per (canonical name, ELO cluster). total_matches = appearance count."""
    by_name: dict[str, list[dict[str, Any]]] = {}
    for row in appearances:
        by_name.setdefault(row["name"], []).append(row)
    out: list[dict[str, Any]] = []
    for name, apps in by_name.items():
        for cluster in _split_elo_clusters(apps):
            latest_app, latest_day = _latest_in_cluster(cluster)
            out.append(
                {
                    "name": name,
                    "latest_elo": latest_app["player_elo"],
                    "total_matches": len(cluster),
                    "last_match_date": latest_day.isoformat() if latest_day else None,
                }
            )
    out.sort(key=lambda r: r["total_matches"], reverse=True)
    return out


def _h2h_from_rows(
    name_a: str,
    name_b: str,
    appearances: list[dict[str, Any]],
    surface: str | None = None,
    mod: str | None = None,
) -> H2HRecord:
    """Pure — filters an already-fetched appearances list to name_a's
    matches against name_b, from name_a's perspective."""
    a_lower, b_lower = name_a.lower(), name_b.lower()
    matches = [
        r for r in appearances
        if r["name"].lower() == a_lower and r["opponent"].lower() == b_lower
    ]
    wins_a = sum(1 for r in matches if r["result"] == "W")
    wins_b = sum(1 for r in matches if r["result"] == "L")
    total = len(matches)

    specific_wins_a = specific_wins_b = specific_total = 0
    if surface is not None and mod is not None:
        specific = [r for r in matches if r.get("surface") == surface and r.get("mod") == mod]
        specific_wins_a = sum(1 for r in specific if r["result"] == "W")
        specific_wins_b = sum(1 for r in specific if r["result"] == "L")
        specific_total = len(specific)

    return H2HRecord(
        wins_a=wins_a, wins_b=wins_b, total=total,
        specific_wins_a=specific_wins_a, specific_wins_b=specific_wins_b,
        specific_total=specific_total,
    )


def _recent_form_win_rate(
    appearances_for_player: list[dict[str, Any]], today: date, window_days: int = 30
) -> float | None:
    """Win rate over a player's matches in the last `window_days`. None if
    there are no matches in that window — the caller treats that as no
    signal, not a 0% form."""
    cutoff = today - timedelta(days=window_days)
    recent = [
        r for r in appearances_for_player
        if r.get("date") and r["date"] >= cutoff and r.get("result") in ("W", "L")
    ]
    if not recent:
        return None
    wins = sum(1 for r in recent if r["result"] == "W")
    return wins / len(recent)


# Singleton instance
_stats_service: StatsService | None = None


def get_stats_service() -> StatsService:
    """Get the stats service singleton."""
    global _stats_service
    if _stats_service is None:
        _stats_service = StatsService()
    return _stats_service

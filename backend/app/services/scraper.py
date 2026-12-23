"""Scraper service for fetching live tennis scores.

This module handles HTTP requests to the score source URL
and manages the data fetching lifecycle.
"""

import asyncio
from datetime import datetime, timezone
from typing import Any

import httpx

from app.core.config import get_settings
from app.core.logging import get_logger
from app.models.game_server import GameServer, GameServerList, PlayerConfig
from app.services.game_log_service import get_game_log_service
from app.services.parser import parse_server_data
from app.services.score_parser import LiveMatchState
from app.services.win_probability import live_win_probability

logger = get_logger("scraper")


class ScraperService:
    """Service for fetching and parsing live tennis scores."""

    def __init__(self) -> None:
        """Initialize the scraper service."""
        self.settings = get_settings()
        self._client: httpx.AsyncClient | None = None
        self._polling_task: asyncio.Task | None = None
        self._cache: GameServerList | None = None
        self._update_event = asyncio.Event()

    async def get_client(self) -> httpx.AsyncClient:
        """Get or create the HTTP client."""
        if self._client is None or self._client.is_closed:
            logger.info("Creating HTTP client with User-Agent: TennisTracker/1.0")
            self._client = httpx.AsyncClient(
                timeout=httpx.Timeout(30.0),
                follow_redirects=True,
                # Upstream drops idle connections at 5s, which is also our polling
                # interval: reusing one fails with "Server disconnected".
                limits=httpx.Limits(keepalive_expiry=2.0),
                headers={
                    "User-Agent": "TennisTracker/1.0",
                    "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
                    "Accept-Language": "en-US,en;q=0.5",
                },
            )
        return self._client

    async def close(self) -> None:
        """Close the HTTP client and stop polling."""
        if self._client and not self._client.is_closed:
            await self._client.aclose()
            self._client = None
        await self.stop_polling()

    async def start_polling(self, interval: int = 60) -> None:
        """Start background polling of server list.
        
        Args:
            interval: Polling interval in seconds.
        """
        if self._polling_task and not self._polling_task.done():
            logger.warning("Polling already started")
            return
            
        logger.info(f"Starting background polling (interval={interval}s)")
        self._polling_task = asyncio.create_task(self._polling_loop(interval))

    async def stop_polling(self) -> None:
        """Stop background polling."""
        if self._polling_task:
            logger.info("Stopping background polling")
            self._polling_task.cancel()
            try:
                await self._polling_task
            except asyncio.CancelledError:
                pass
            self._polling_task = None

    async def _polling_loop(self, interval: int) -> None:
        """Background loop to fetch servers periodically.
        
        Args:
            interval: Sleep interval between fetches.
        """
        while True:
            try:
                # We always track stats in background polling
                # This will also update the cache
                await self.fetch_servers(track_stats=True)
            except asyncio.CancelledError:
                logger.info("Polling loop cancelled")
                raise
            except Exception as e:
                logger.error(f"Error in polling loop: {e}")
            
            await asyncio.sleep(interval)

    async def fetch_raw_data(self) -> str | None:
        """Fetch raw score data from the configured URL.

        Returns:
            Raw response text or None if fetch fails.
        """
        url = self.settings.live_scores_url
        if not url:
            logger.warning("Live scores URL not configured")
            return None

        try:
            client = await self.get_client()
            response = await client.get(url)
            response.raise_for_status()
            logger.info(f"Fetched {len(response.text)} chars from {url}")
            return response.text
        except httpx.TimeoutException:
            logger.error(f"Timeout fetching {url}")
            return None
        except httpx.HTTPStatusError as e:
            logger.error(f"HTTP {e.response.status_code} from {url}")
            return None
        except httpx.RequestError as e:
            logger.error(f"Request error fetching {url}: {type(e).__name__}: {e}")
            return None

    async def fetch_servers(self, track_stats: bool = True) -> GameServerList:
        """Fetch and parse live server data.

        Updates the internal cache and notifies listeners.

        Args:
            track_stats: Whether to track finished matches for stats.

        Returns:
            GameServerList containing parsed servers.
        """
        raw_data = await self.fetch_raw_data()

        if raw_data is None:
            # Transient fetch failure - keep last known good data instead of
            # broadcasting an empty list to connected clients.
            logger.warning("Fetch failed, keeping previous cache")
            return self._cache or GameServerList(servers=[], total=0, timestamp=datetime.now(timezone.utc).isoformat())

        servers = list(parse_server_data(raw_data))
        logger.info(f"Parsed {len(servers)} servers")

        from app.services.stats_service import _is_real_player_name, get_stats_service

        stats_service = get_stats_service()

        # PlayerConfig.SINGLES directly, not the mode_display label — an
        # unrecognized/unknown player-config (e.g. UNKNOWN_1) displays as
        # "Unknown", which contains no "doubles" substring and would
        # otherwise be silently treated as singles.
        singles_servers = [
            s for s in servers
            if s.game_info.player_config == PlayerConfig.SINGLES
            and _is_real_player_name(s.player_names[0]) and _is_real_player_name(s.player_names[1])
            and s.elo and s.other_elo
        ]

        singles_live_states: dict[str, LiveMatchState] = {
            s.match_id: state for s in singles_servers if (state := s.live_state)
        }

        # Fetch the appearances list at most once per tick and share it
        # across every match's rate computation below, rather than each
        # cache-miss independently running its own full-table scan
        # concurrently via asyncio.gather. _fetch_resolved_appearances_async
        # itself is short-TTL cached (StatsService.APPEARANCES_CACHE_TTL_SECONDS),
        # so calling it here even when every server in the batch is a
        # win-probability cache hit costs at most one DB round-trip per TTL
        # window, not one per tick.
        appearances: list[dict[str, Any]] | None = None
        if singles_servers:
            try:
                appearances = await stats_service._fetch_resolved_appearances_async()
            except Exception as e:
                logger.error(f"Failed to fetch shared appearances for win-probability batch: {e}")
                appearances = None

        async def _apply_win_probability(server: GameServer) -> None:
            rates = await stats_service.get_or_compute_pre_match_rates(server, appearances)
            live_state = singles_live_states.get(server.match_id)
            if rates is None or live_state is None:
                return
            p0, g, s_rate = rates
            server.win_probability = live_win_probability(
                g, s_rate, live_state, stats_service.sets_to_win(server)
            )

        # Concurrent so a burst of simultaneously-new matches costs one
        # round-trip's latency, not N sequential ones. return_exceptions=True
        # so one match's unexpected failure can never propagate and affect
        # any other match (or the whole tick's broadcast).
        win_prob_results = await asyncio.gather(
            *(_apply_win_probability(s) for s in singles_servers),
            return_exceptions=True,
        )
        for server, win_prob_result in zip(singles_servers, win_prob_results, strict=True):
            if isinstance(win_prob_result, BaseException):
                logger.error(
                    f"win-probability computation failed for {server.match_name}: {win_prob_result}"
                )

        # Track finished matches for stats
        if track_stats and servers:
            finished = await stats_service.track_matches(servers)
            if finished > 0:
                logger.info(f"Detected {finished} finished matches")
            try:
                game_log = get_game_log_service()
                await game_log.record_tick(
                    singles_live_states,
                    {s.match_id: stats_service.sets_to_win(s) for s in singles_servers},
                )
                for server in singles_servers:
                    server.point_trail = game_log.trail(server.match_id)
            except Exception as e:
                logger.error(f"game-log recording failed: {e}")

        # Update cache
        result = GameServerList(
            servers=servers,
            total=len(servers),
            timestamp=datetime.now(timezone.utc).isoformat(),
        )
        self._cache = result
        
        # Notify listeners
        self._update_event.set()
        self._update_event.clear()
        
        return result

    def get_latest_data(self) -> GameServerList | None:
        """Get the most recently fetched data from cache.
        
        Returns:
            Cached GameServerList or None if no data yet.
        """
        return self._cache

    async def wait_for_update(self) -> None:
        """Wait for the next data update."""
        await self._update_event.wait()

    async def fetch_servers_filtered(
        self,
        *,
        surface: str | None = None,
        started_only: bool = False,
        min_elo: int | None = None,
        max_elo: int | None = None,
    ) -> GameServerList:
        """Fetch servers with optional filters.

        Reads the polling loop's cache only. It never fetches: with a cold cache
        and the upstream down, every visitor's request would hit Managames.

        Args:
            surface: Filter by surface name (case-insensitive).
            started_only: Only return started matches.
            min_elo: Minimum Elo rating filter.
            max_elo: Maximum Elo rating filter.

        Returns:
            Filtered GameServerList.
        """
        result = self._cache or GameServerList(
            servers=[], total=0, timestamp=datetime.now(timezone.utc).isoformat()
        )

        filtered = result.servers

        # Apply filters
        if started_only:
            filtered = [s for s in filtered if s.is_started]

        if surface:
            surface_lower = surface.lower()
            filtered = [s for s in filtered if surface_lower in s.surface_name.lower()]

        if min_elo is not None:
            filtered = [s for s in filtered if s.elo >= min_elo]

        if max_elo is not None:
            filtered = [s for s in filtered if s.elo <= max_elo]

        return GameServerList(
            servers=filtered,
            total=len(filtered),
            timestamp=result.timestamp,
        )


# Singleton instance
_scraper_service: ScraperService | None = None


def get_scraper_service() -> ScraperService:
    """Get the scraper service singleton.

    Returns:
        ScraperService instance.
    """
    global _scraper_service
    if _scraper_service is None:
        _scraper_service = ScraperService()
    return _scraper_service

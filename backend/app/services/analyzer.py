"""Analyzer service for parsing match log HTML files.

This module handles parsing of Tennis Elbow 4 match log HTML files
and extracts detailed statistics for both players.
"""

import asyncio
import re
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime

from bs4 import BeautifulSoup, NavigableString, PageElement, Tag

from app.core.logging import get_logger
from app.models.match_stats import (
    BreakPointStats,
    MatchAnalysisResponse,
    MatchInfo,
    MatchStats,
    PlayerMatchStats,
    PointStats,
    RallyStats,
    ServeStats,
)

logger = get_logger("analyzer")

# Match logs are an anonymous public upload and this is a single-process server,
# so the work one file can cause is bounded here instead of parser by parser.
# Sizes measured on sample_data (245 matches): match block <= 3,807 chars with
# 1 table of 12 rows x 7 cells, <p> <= 208 chars, <td> <= 26 chars. A full 3 MB
# of real matches is ~1,200 of them.
MAX_BLOCK_CHARS = 16_000  # one match, checked before BeautifulSoup sees it
MAX_MATCHES = 2_000  # per file
MAX_PARAGRAPH_CHARS = 2_048
MAX_CELL_CHARS = 100
MAX_TEXT_NODES = 50  # visited to read one <p> or <td>; nested tags make it matter
MAX_PARAGRAPHS, MAX_TABLES, MAX_ROWS = 50, 10, 50  # per block
PARSE_BUDGET_S = 10.0  # per file, checked between blocks
PARSE_WAIT_S = 50.0  # queue + parse; nginx drops the client at 60 s

# One parse at a time: several at once only split the same GIL, while each adds
# latency to every other request and holds its own soup in memory.
_parse_pool = ThreadPoolExecutor(max_workers=1, thread_name_prefix="match-log")


class MatchLogTooComplexError(ValueError):
    """The file is beyond what a real match log can contain."""


def _soup_text(node: Tag, limit: int) -> str:
    """Text of a soup node. Every string the field parsers see comes from here.

    Same result as ``get_text().strip()``, but it stops after MAX_TEXT_NODES:
    get_text() walks the whole subtree, so nested cells would be walked again
    for every level.
    """
    parts: list[str] = []
    pending: list[PageElement] = [node]
    for _ in range(MAX_TEXT_NODES):
        if not pending:
            break
        current = pending.pop()
        if isinstance(current, Tag):
            pending.extend(reversed(current.contents))
        elif type(current) is NavigableString:  # not comments
            parts.append(current)
    return "".join(parts).strip()[:limit]


# Winner/loser separators and retirement marks (ResultDefeated and DB_Retired in
# every lang_*.txt of the game's SDK): the log is written in the language of the
# player who saved it.
HEADER_SEPARATORS = [" def. ", " bat. ", " vs ", " Przegrana ", " b. ", " победил ", " veri ", " der. "]
RETIREMENTS = ("ret.", "ab.", "aufgg.", "fa.", "zak.", "pred.", "выб.")
# Croatian and Serbian use a bare "-", which also separates the other header
# fields, so it only counts between two players with their ELO. Bounded on purpose.
_DASH_SEPARATOR = re.compile(r"\(ELO:[^()]{0,80}\)( - )(?=[^()]{0,80}\(ELO:)")
_DURATION = re.compile(r"\s*\d+:\d\d'\d\d")
KMH_PER_MPH = 1.60934


def _first_separator(text: str, start: int = 0) -> tuple[int, int]:
    """Position and length of the earliest separator, or (-1, 0)."""
    found = [(i, len(sep)) for sep in HEADER_SEPARATORS if (i := text.find(sep, start)) != -1]
    dash = _DASH_SEPARATOR.search(text)
    if dash and dash.start(1) >= start:
        found.append((dash.start(1), 3))
    return min(found, key=lambda f: f[0], default=(-1, 0))


def _split_details(details: str) -> tuple[str, str, str, str]:
    """Score, tournament, duration and date of a header, from what follows the players.

    Online: "score - court - duration - date".
    Career: "score - round - tournament - court - duration - date".
    """
    fields = details.split(" - ")
    at = next((i for i, field in enumerate(fields) if i > 1 and _DURATION.match(field)), 2)
    tournament = fields[at - 2 if at >= 4 else 1] if len(fields) > 1 else ""
    duration = fields[at] if len(fields) > at else ""
    # The date may itself contain " - "
    return fields[0].strip(), tournament.strip(), duration.strip(), " - ".join(fields[at + 1:]).strip()


def _parse_player_field(raw: str) -> tuple[int | None, int | None, str]:
    """Split a player field into (elo, elo_diff, name) with linear operations.

    A field looks like ``Name (ELO: 1234 +5 ; Crc = ...)`` (ELO optional). The
    name is everything before ``(ELO:``; anything else in parentheses (e.g. a
    Crc block, or nothing at all for CPU/doubles logs) is left on the name,
    matching the previous behaviour. Uses ``str.find`` plus one anchored regex
    with bounded groups, so cost is linear in the field length — no
    backtracking regardless of content.
    """
    idx = raw.find("(ELO:")
    if idx == -1:
        return None, None, raw.strip()
    name = raw[:idx].strip()
    elo_val: int | None = None
    diff_val: int | None = None
    m = re.match(r"\(ELO:\s*(\d+)(?:\s*([+-]\d+|(?<=\s)\d+))?", raw[idx:])
    if m:
        try:
            elo_val = int(m.group(1))
            if m.group(2):
                diff_val = int(m.group(2))
        except ValueError:
            pass
    return elo_val, diff_val, name


def parse_ratio(text: str) -> tuple[int, int, float]:
    """Parse a ratio string like '41 / 66 = 62%' into components.

    Also handles '62% (41/66)' and simple '41/66'.

    Args:
        text: Ratio string from the stats table.

    Returns:
        Tuple of (numerator, denominator, percentage).
    """
    text = text.strip()
    if not text:
        return (0, 0, 0.0)

    # Strategy 1: Look for the Ratio "X / Y" explicitly
    # This covers "X / Y = Z%", "Z% (X / Y)", and just "X / Y"
    # We prioritize finding the ratio because that gives us the raw counts
    ratio_match = re.search(r"(\d+)\s*/\s*(\d+)", text)
    if ratio_match:
        num = int(ratio_match.group(1))
        denom = int(ratio_match.group(2))
        
        # Try to find percentage in the same string to be precise, otherwise calculate it
        # Handle 100% specially to avoid issues
        if num == denom and num > 0:
            pct = 100.0
        else:
            pct_match = re.search(r"(\d+(?:\.\d+)?)\s*%", text)
            if pct_match:
                pct = float(pct_match.group(1))
            else:
                pct = (num / denom * 100) if denom > 0 else 0.0
            
        return (num, denom, pct)

    # Strategy 2: If no ratio found, look for just a percentage "62%"
    # We treat this as "62/0" which is not ideal but preserves the data
    pct_match = re.search(r"(\d+(?:\.\d+)?)\s*%", text)
    if pct_match:
        pct = float(pct_match.group(1))
        return (int(pct), 0, pct)

    # Strategy 3: Try just a number "62"
    # match() is fine here as we want to ensure it's the main content if nothing else matched
    # But text might be "226 Km/h", so we look for \d+
    val_match = re.match(r"(\d+)", text)
    if val_match:
        return (int(val_match.group(1)), 0, 0.0)

    return (0, 0, 0.0)


def parse_speed(text: str) -> float:
    """Parse a speed value like '222 Km/h' or '138 Mph' into km/h.

    Args:
        text: Speed string.

    Returns:
        Speed as float, or 0 if parsing fails.
    """
    match = re.search(r"\d+(?:\.\d+)?", text)
    if match:
        speed = float(match.group())
        is_mph = re.search(r"mph|миль", text, re.IGNORECASE)
        return round(speed * KMH_PER_MPH, 1) if is_mph else speed
    return 0.0


def parse_duration(duration_str: str) -> str:
    """Normalize duration string and validate format.
    
    Expected format: H:MM'SS or MM'SS
    Returns normalized string or original if parsing fails.
    """
    try:
        # Try to parse with standard format
        if "'" in duration_str:
            # Replace ' with : for standard time parsing if needed, 
            # but for now we just want to ensure it is valid
            pass
        return duration_str
    except Exception:
        return duration_str


def extract_header_info(soup: BeautifulSoup) -> MatchInfo | None:
    """Extract match information from the HTML header.

    Expected formats:
    1. STRICT: "Player1 (ELO: ...) def. Player2 (ELO: ...) : Score - Tournament - Duration (Real) - Date [Online]"
    2. CPU/Other: "Player1 def. Player2 : Score - Tournament - Duration (Real) - Date"

    Args:
        soup: BeautifulSoup object of the HTML.

    Returns:
        MatchInfo model or None if parsing fails.
    """
    try:
        # Find paragraphs that contain match info
        for p in soup.find_all("p", limit=MAX_PARAGRAPHS):
            text = _soup_text(p, MAX_PARAGRAPH_CHARS)

            # Trigger: locate the first winner/loser separator. Earliest position
            # wins; ties resolve in list order.
            sep_idx, sep_len = _first_separator(text)
            if sep_idx == -1:
                continue

            # If a separator appears *before* player 1's "(ELO: ..)" block, it is
            # almost certainly part of the name (e.g. a player called "A vs B").
            # The old strict pattern anchored the separator right after player 1's
            # ELO, so re-find it there; if there is none, keep the first one (old
            # fallback behaviour). Linear either way.
            elo1 = text.find(" (ELO:")
            if elo1 != -1 and sep_idx < elo1:
                close1 = text.find(")", elo1)
                if close1 != -1:
                    j, j_len = _first_separator(text, close1 + 1)
                    if j != -1:
                        sep_idx, sep_len = j, j_len

            logger.debug(f"Found header candidate: {text[:100]}")

            # Linear parse (no backtracking). A header is:
            #   P1 [(ELO: ..)] <sep> P2 [(ELO: ..)] : score - tournament - duration - date
            # The score's colon is the first one after player 2's ELO block.
            # Without an ELO, prefer " :" so a name like "A:B" is not cut.
            left = text[:sep_idx]
            rest = text[sep_idx + sep_len:]
            elo2 = rest.find(" (ELO:")
            if elo2 != -1:
                colon = rest.find(":", rest.find(")", elo2) + 1 or len(rest))
            else:
                colon = rest.find(" :")
                if colon == -1:
                    colon = rest.find(":")
            if colon == -1:
                continue

            p1_elo_val, p1_diff_val, player1_name = _parse_player_field(left.strip())
            p2_elo_val, p2_diff_val, player2_name = _parse_player_field(
                rest[:colon].strip()
            )

            # Not stripped: an empty score leaves " - tournament - ...".
            details = rest[colon:].partition(":")[2]
            score, tournament, duration_part, date_str = _split_details(details)

            # Parse Duration
            duration = ""
            real_duration = ""
            dur_match = re.match(r"([\d:\']+)\s*\(([\d:\']+)\)", duration_part)
            if dur_match:
                duration = dur_match.group(1)
                real_duration = dur_match.group(2)
            else:
                duration = duration_part

            # Parse Date
            match_date = None
            if date_str:
                # "2025-12-17 22:04 [Online]", or in a career "2022-02-05 20:18 (2016 ; Week 52)"
                date_clean = date_str.partition("[")[0].partition("(")[0].strip()
                try:
                    match_date = datetime.strptime(date_clean, "%Y-%m-%d %H:%M")
                except ValueError:
                    try:
                        match_date = datetime.strptime(date_clean, "%Y-%m-%d")
                    except ValueError:
                        pass
            
            is_retirement = any(word in score.lower() for word in RETIREMENTS)

            return MatchInfo(
                player1_name=player1_name,
                player2_name=player2_name,
                score=score,
                tournament=tournament,
                duration=duration,
                real_duration=real_duration,
                date=match_date,
                is_retirement=is_retirement,
                player1_elo=p1_elo_val,
                player2_elo=p2_elo_val,
                player1_elo_diff=p1_diff_val,
                player2_elo_diff=p2_diff_val,
            )

        return None

    except Exception as e:
        logger.error(f"Failed to extract header info: {e}")
        return None


StatsRow = dict[str, str | None]

def extract_stats_from_table(soup: BeautifulSoup) -> list[StatsRow]:
    """Extract statistics from the HTML table by position.

    The TE4 table format has 6 or 7 columns per row.
    We extract rows into a structured list where each row has:
    - left_p1, left_label, left_p2
    - right_p1, right_label, right_p2 (optional)

    Args:
        soup: BeautifulSoup object of the HTML.

    Returns:
        List of dictionaries containing row data.
    """
    rows_data: list[StatsRow] = []

    # Find the main stats table
    # The file might have multiple tables if checkboxes are present, 
    # but usually the stats are in the table following the header.
    # We iterate all tables and look for the one with stats structure.
    tables = soup.find_all("table", limit=MAX_TABLES)

    for table in tables:
        rows = table.find_all("tr", limit=MAX_ROWS)
        current_table_rows: list[StatsRow] = []
        is_valid_stats_table = False

        for row in rows:
            cells = row.find_all("td", recursive=False)
            if len(cells) >= 3:
                # Basic row structure
                row_item: StatsRow = {
                    "left_p1": _soup_text(cells[0], MAX_CELL_CHARS),
                    "left_p2": _soup_text(cells[2], MAX_CELL_CHARS),
                    "left_label": _soup_text(cells[1], MAX_CELL_CHARS),
                    "right_p1": None,
                    "right_p2": None,
                    "right_label": None,
                }
                
                # Check for second group (columns 4, 5, 6)
                # cell 3 is spacer
                if len(cells) >= 7:
                     row_item["right_p1"] = _soup_text(cells[4], MAX_CELL_CHARS)
                     row_item["right_label"] = _soup_text(cells[5], MAX_CELL_CHARS)
                     row_item["right_p2"] = _soup_text(cells[6], MAX_CELL_CHARS)
                
                current_table_rows.append(row_item)
                
                # Heuristic to identify this as the stats table:
                # Look for known percentage signs or '/' in values, or specific structure length
                p1_val = row_item["left_p1"]
                if "/" in str(p1_val) or "%" in str(p1_val):
                    is_valid_stats_table = True

        if is_valid_stats_table and len(current_table_rows) >= 10:
            # We found the stats table (it usually has ~12 rows)
            rows_data = current_table_rows
            break
            
    return rows_data


def get_val(rows: list[StatsRow], r: int, side: str, p_idx: int) -> str:
    """Helper to safely get a value from rows list.
    
    Args:
        rows: The list of row data
        r: Row index
        side: "left" or "right"
        p_idx: 0 (player 1) or 1 (player 2)
    """
    if r >= len(rows):
        return "0"
    
    key = f"{side}_p{p_idx + 1}"
    val = rows[r].get(key)
    return str(val) if val is not None else "0"


def extract_rally_length(rows: list[StatsRow]) -> float:
    """Extract average rally length from Row 3 (Right side).
    
    The value is usually embedded in the label: "AVERAGE RALLY LENGTH: 4.6"
    or in other languages: "Longueur moyenne des échanges: 3.4"
    """
    if len(rows) <= 3:
        return 0.0
        
    label = rows[3].get("right_label", "")
    if label:
        match = re.search(r"(\d+(?:\.\d+)?)", label)
        if match:
            return float(match.group(1))
    return 0.0


def build_player_stats(
    rows: list[StatsRow],
    player_index: int,
    player_name: str,
    elo: int | None = None,
    elo_diff: int | None = None,
) -> PlayerMatchStats:
    """Build player statistics from extracted positional data.

    Args:
        rows: List of row data dictionaries.
        player_index: 0 for player 1, 1 for player 2.
        player_name: Player name.
        elo: Player ELO rating.
        elo_diff: Player ELO change.

    Returns:
        PlayerMatchStats model.
    """
    # MAPPING STRATEGY (Based on TE4 English & French logs)
    # Row 0: Left=1st Serve %, Right=Short Rallies Won
    # Row 1: Left=Aces, Right=Medium Rallies Won
    # Row 2: Left=Double Faults, Right=Long Rallies Won
    # Row 3: Left=Fastest Serve, Right=Avg Rally Length (Label)
    # Row 4: Left=Avg 1st Serve Speed, Right=Set Points Saved
    # Row 5: Left=Avg 2nd Serve Speed, Right=Match Points Saved
    # Row 6: Left=Winners, Right=1st Serve Won %
    # Row 7: Left=Forced Errors, Right=2nd Serve Won %
    # Row 8: Left=Unforced Errors, Right=Return Points Won
    # Row 9: Left=Net Points Won, Right=Return Winners
    # Row 10: Left=Break Points Won, Right=Breaks/Games
    # Row 11: Left=Total Points Won

    def val(r: int, side: str) -> str:
        return get_val(rows, r, side, player_index)

    # Parse serve stats
    # Row 0 Left: 1st Serve %
    first_serve = parse_ratio(val(0, "left"))
    
    # Row 1 Left: Aces
    aces = parse_ratio(val(1, "left"))[0]
    
    # Row 2 Left: Double Faults
    dfs = parse_ratio(val(2, "left"))[0]
    
    # Row 3 Left: Fastest Serve
    fastest = parse_speed(val(3, "left"))
    
    # Row 4 Left: Avg 1st Serve
    avg_1st = parse_speed(val(4, "left"))
    
    # Row 5 Left: Avg 2nd Serve
    avg_2nd = parse_speed(val(5, "left"))

    serve = ServeStats(
        first_serve_in=first_serve[0],
        first_serve_total=first_serve[1],
        first_serve_pct=first_serve[2],
        aces=aces,
        double_faults=dfs,
        fastest_serve_kmh=fastest,
        avg_first_serve_kmh=avg_1st,
        avg_second_serve_kmh=avg_2nd,
    )

    # Parse rally stats
    # Row 0 Right: Short Rallies
    short_rallies = parse_ratio(val(0, "right"))
    # Row 1 Right: Medium Rallies
    normal_rallies = parse_ratio(val(1, "right"))
    # Row 2 Right: Long Rallies
    long_rallies = parse_ratio(val(2, "right"))
    # Row 3 Right: Avg Rally Length (Extracted from label, shared for both players usually, but logic is generic)
    avg_rally = extract_rally_length(rows)

    rally = RallyStats(
        short_rallies_won=short_rallies[0],
        short_rallies_total=short_rallies[1],
        normal_rallies_won=normal_rallies[0],
        normal_rallies_total=normal_rallies[1],
        long_rallies_won=long_rallies[0],
        long_rallies_total=long_rallies[1],
        avg_rally_length=avg_rally,
    )

    # Parse point stats
    # Row 6 Left: Winners
    winners = parse_ratio(val(6, "left"))[0]
    # Row 7 Left: Forced Errors
    forced = parse_ratio(val(7, "left"))[0]
    # Row 8 Left: Unforced Errors
    unforced = parse_ratio(val(8, "left"))[0]
    
    # Row 9 Left: Net Points Won
    net_pts = parse_ratio(val(9, "left"))
    
    # Row 6 Right: 1st Serve Won %
    first_won = parse_ratio(val(6, "right"))
    # Row 7 Right: 2nd Serve Won %
    second_won = parse_ratio(val(7, "right"))
    
    # Row 8 Right: Return Points Won
    ret_pts = parse_ratio(val(8, "right"))
    
    # Row 9 Right: Return Winners
    ret_winners_val = val(9, "right")
    # Sometimes Row 9 Right is empty or diff? English says "RETURN WINNERS" at Row 9 Right
    ret_winners = parse_ratio(ret_winners_val)[0]
    
    # Row 11 Left: Total Points Won
    total_won = parse_ratio(val(11, "left"))[0]

    points = PointStats(
        winners=winners,
        forced_errors=forced,
        unforced_errors=unforced,
        net_points_won=net_pts[0],
        net_points_total=net_pts[1],
        points_on_first_serve_won=first_won[0],
        points_on_first_serve_total=first_won[1],
        points_on_second_serve_won=second_won[0],
        points_on_second_serve_total=second_won[1],
        return_points_won=ret_pts[0],
        return_points_total=ret_pts[1],
        return_winners=ret_winners,
        total_points_won=total_won,
    )

    # Parse break point stats
    # Row 10 Left: Break Points Won
    bp_won = parse_ratio(val(10, "left"))
    # Row 10 Right: Breaks / Games
    # Careful: Row 10 Right is Breaks/Games, but break points saved is not explicitly there?
    # TE4 stats: "BREAK POINTS WON" is for the attacker. 
    # To get "Break Points Saved" for P1, we would look at P2's "BREAK POINTS WON" failure count?
    # But current logic was: set_points_saved = ???
    # Old logic: set_points_saved = parse_ratio(get_stat(["SET POINTS SAVED"]))[0]
    # Row 4 Right: Set Points Saved
    set_saved = parse_ratio(val(4, "right"))[0]
    # Row 5 Right: Match Points Saved
    match_saved = parse_ratio(val(5, "right"))[0]
    
    # Row 10 Right: Breaks / Games
    break_games = parse_ratio(val(10, "right"))

    break_points = BreakPointStats(
        break_points_won=bp_won[0],
        break_points_total=bp_won[1],
        break_games_won=break_games[0],
        break_games_total=break_games[1],
        set_points_saved=set_saved,
        match_points_saved=match_saved,
    )

    # General Stats
    # Import locally to avoid circulars if any, but models are separate
    from app.models.match_stats import GeneralStats
    general = GeneralStats(
        elo=elo,
        elo_diff=elo_diff
    )

    return PlayerMatchStats(
        name=player_name,
        general=general,
        serve=serve,
        rally=rally,
        points=points,
        break_points=break_points,
    )


def analyze_match_log(html_content: str) -> MatchStats | None:
    """Analyze a match log HTML file and extract statistics.

    Args:
        html_content: Raw HTML content of the match log.

    Returns:
        MatchStats model with complete statistics, or None if parsing fails.
    """
    try:
        soup = BeautifulSoup(html_content, "lxml")

        # Extract raw_match_id from table element
        table = soup.find("table")
        raw_match_id = table.get("id") if table else None

        # Extract header info
        info = extract_header_info(soup)
        if not info:
            logger.debug("Failed to extract match info from header, using defaults")
            info = MatchInfo(
                player1_name="Player 1",
                player2_name="Player 2",
                score="",
                tournament="",
                duration="",
                real_duration="",
                raw_match_id=raw_match_id,
            )
        else:
            # Add raw_match_id to the extracted info
            info.raw_match_id = raw_match_id

        # Extract stats from table
        stats = extract_stats_from_table(soup)
        logger.debug(f"Extracted {len(stats)} stat rows")

        # Build player stats
        player1 = build_player_stats(
            stats, 
            0, 
            info.player1_name,
            elo=info.player1_elo,
            elo_diff=info.player1_elo_diff
        )
        player2 = build_player_stats(
            stats, 
            1, 
            info.player2_name,
            elo=info.player2_elo,
            elo_diff=info.player2_elo_diff
        )

        return MatchStats(
            info=info,
            player1=player1,
            player2=player2,
        )


    except Exception as e:
        logger.error(f"Failed to analyze match log: {e}")
        return None


def parse_match_log_file(html_content: str) -> list[MatchStats]:
    """Parse a full match log file containing multiple matches.

    Args:
        html_content: Raw HTML content of the match log.

    Returns:
        List of MatchStats models.

    Raises:
        MatchLogTooComplexError: Too many matches, or over the time budget.
    """
    deadline = time.monotonic() + PARSE_BUDGET_S
    analyzed = 0
    matches: list[MatchStats] = []
    
    # Split by horizontal rules <hr> which separate matches
    # TE4 logs separate matches with <hr> or <hr/> or <hr >
    # We'll split by regex to be safe
    chunks = re.split(r"<hr\s*\/?>", html_content, flags=re.IGNORECASE)
    
    logger.info(f"Found {len(chunks)} potential match chunks")
    
    for i, chunk in enumerate(chunks):
        if not chunk.strip():
            continue

        # Check for valid match indicators before parsing
        if _first_separator(chunk)[0] == -1:
            logger.debug(f"Skipping chunk {i} - no match indicators found")
            continue

        if len(chunk) > MAX_BLOCK_CHARS:
            logger.debug(f"Skipping chunk {i} - {len(chunk)} chars is not one match")
            continue

        analyzed += 1
        if analyzed > MAX_MATCHES or time.monotonic() > deadline:
            raise MatchLogTooComplexError(
                "This file is too large to analyze. Split it into smaller files."
            )
            
        try:
            stats = analyze_match_log(chunk)
            # Only add if we actually extracted stats or have valid header info
            if stats and (stats.player1.points.total_points_won > 0 or (stats.info and stats.info.score)):
                 matches.append(stats)
            elif stats and stats.info.score:
                 # Case where we have info but maybe no stats table (rare)
                 matches.append(stats)
            else:
                 logger.debug(f"Skipping chunk {i} - parsed stats appeared empty/invalid")
        except Exception as e:
            logger.warning(f"Failed to parse match chunk {i}: {e}")
            continue
            
    return matches


async def process_uploaded_file(
    content: bytes,
    filename: str,
) -> MatchAnalysisResponse:
    """Process an uploaded match log file.

    Args:
        content: File contents as bytes.
        filename: Original filename.

    Returns:
        MatchAnalysisResponse with results or error.
    """
    try:
        # Decode content - try multiple encodings
        html_content = None
        for encoding in ["utf-8", "iso-8859-1", "latin-1", "cp1252"]:
            try:
                html_content = content.decode(encoding)
                break
            except UnicodeDecodeError:
                continue

        if html_content is None:
            return MatchAnalysisResponse(
                success=False,
                error="Could not decode file with any supported encoding",
                filename=filename,
            )

        # CPU-bound: off the event loop, or one upload freezes the live scores
        # for everyone. The caller stops waiting after PARSE_WAIT_S; a parse
        # already running still ends by itself within PARSE_BUDGET_S.
        loop = asyncio.get_running_loop()
        try:
            matches = await asyncio.wait_for(
                loop.run_in_executor(_parse_pool, parse_match_log_file, html_content),
                timeout=PARSE_WAIT_S,
            )
        except TimeoutError:
            return MatchAnalysisResponse(
                success=False,
                error="The analyzer is busy. Try again in a minute.",
                filename=filename,
            )

        if matches:
            return MatchAnalysisResponse(
                success=True,
                matches=matches,
                stats=matches[0] if matches else None,  # For backward compatibility
                filename=filename,
            )
        else:
            return MatchAnalysisResponse(
                success=False,
                error="Failed to parse any matches from file",
                filename=filename,
            )

    except Exception as e:
        logger.error(f"Error processing file {filename}: {e}")
        return MatchAnalysisResponse(
            success=False,
            error=str(e),
            filename=filename,
        )

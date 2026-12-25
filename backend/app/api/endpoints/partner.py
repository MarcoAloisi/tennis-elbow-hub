"""Single questions for the XKT Tour site and bot, behind its own key.

Deliberately no lists to download: one player per question, a daily cap, and
opponents are never named, because naming them would let a client rebuild the
match table from the answers. Usage guide for the consumer: docs/partner-api.md
"""

import re
from collections import Counter
from datetime import UTC, datetime, timedelta
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.deps import ScraperDep, SettingsDep, get_db, require_partner_key
from app.core.limiter import limiter
from app.models.finished_match import FinishedMatch
from app.models.game_server import GameServerList
from app.services.stats_service import ELO_BAND, _is_real_player_name

router = APIRouter(
    prefix="/partner/v1", tags=["Partner"], dependencies=[Depends(require_partner_key)]
)


def _one_partner() -> str:
    # ponytail: one partner, one bucket. Key it on the partner once there is a second.
    return "partner"


# ponytail: counted in memory, so a backend restart starts the day again.
partner_limit = limiter.shared_limit(
    "60/minute;200/day", scope="partner", key_func=_one_partner
)
# Each answer names up to NEARBY_MAX players, so sweeping it would list everyone.
nearby_limit = limiter.limit("20/day", key_func=_one_partner)

RECENT_MATCHES = 5
NEARBY_MAX = 10
# "Nearby" and "hours" describe who plays now, not the whole history.
ACTIVE_WINDOW = timedelta(days=30)
# Namesakes who stopped playing this long before the latest sighting are ignored.
ELO_WINDOW = timedelta(days=90)
# The scraper keeps its last good list when the source is down.
LIVE_MAX_AGE = timedelta(minutes=2)


class EloCandidate(BaseModel):
    elo: int
    last_seen_at: datetime
    matches: int


class RecentMatch(BaseModel):
    finished_at: datetime
    score: str | None
    elo: int | None
    opponent_elo: int | None
    opponent_is_bot: bool
    doubles: bool
    mod: str | None
    surface: str | None


class PartnerPlayer(BaseModel):
    name: str
    playing_now: bool | None
    ambiguous: bool
    elo: int | None
    last_seen_at: datetime | None
    candidates: list[EloCandidate]
    recent_matches: list[RecentMatch]


class NearbyPlayer(BaseModel):
    name: str
    elo: int
    last_seen_at: datetime
    ambiguous: bool


class NearbyPlayers(BaseModel):
    players: list[NearbyPlayer]


class HourActivity(BaseModel):
    hour: int
    matches_per_day: float


class PartnerHours(BaseModel):
    timezone: str
    days: int
    hours: list[HourActivity]


def _utc(created_at: datetime) -> datetime:
    """created_at is stored as UTC without an offset."""
    return created_at.replace(tzinfo=UTC, microsecond=0)


def _active_since() -> datetime:
    return datetime.now(UTC).replace(tzinfo=None) - ACTIVE_WINDOW


def _players(match_name: str) -> tuple[list[str], bool]:
    """Names in a room and whether it is doubles ("Host & Partner", not "A vs B")."""
    doubles = " vs " not in match_name and " & " in match_name
    names = match_name.split(" & " if doubles else " vs ", 1)
    return [name.strip() for name in names], doubles


def _is_playing(live: GameServerList | None, wanted: str) -> bool | None:
    """Whether the name is in a started match; None when the live list is stale."""
    if live is None:
        return None
    if datetime.now(UTC) - datetime.fromisoformat(live.timestamp) > LIVE_MAX_AGE:
        return None
    return any(
        server.is_started
        and wanted in (name.lower() for name in _players(server.match_name)[0])
        for server in live.servers
    )


def group_sightings(sightings: list[tuple[int, datetime]]) -> list[EloCandidate]:
    """Split one name's ELO history (oldest first) into its likely players.

    A name is not an identity: several people play as "J.Sinner". Each sighting
    joins the group whose last ELO is nearest, or starts one if none is within
    ELO_BAND. Following the last ELO keeps namesakes apart where a plain sort by
    ELO chains them together.
    """
    groups: list[EloCandidate] = []
    for elo, seen_at in sightings:
        nearest = min(groups, key=lambda g: abs(g.elo - elo), default=None)
        if nearest and abs(nearest.elo - elo) <= ELO_BAND:
            nearest.elo, nearest.last_seen_at = elo, seen_at
            nearest.matches += 1
        else:
            groups.append(EloCandidate(elo=elo, last_seen_at=seen_at, matches=1))
    return sorted(groups, key=lambda g: g.last_seen_at, reverse=True)


@router.get("/player", response_model=PartnerPlayer)
@partner_limit
async def get_player(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    scraper: ScraperDep,
    name: Annotated[str, Query(min_length=1, max_length=64)],
) -> PartnerPlayer:
    """ELO, last few matches and whether this one name is playing now."""
    shown = name.strip()
    wanted = shown.lower()
    room = FinishedMatch.match_name
    rows = (
        await db.scalars(
            select(FinishedMatch)
            .where(
                or_(
                    room.istartswith(f"{wanted} vs ", autoescape=True),
                    room.iendswith(f" vs {wanted}", autoescape=True),
                    room.istartswith(f"{wanted} & ", autoescape=True),
                    room.iendswith(f" & {wanted}", autoescape=True),
                )
            )
            .order_by(FinishedMatch.id)
        )
    ).all()

    sightings: list[tuple[int, datetime]] = []
    matches: list[RecentMatch] = []
    for row in rows:
        names, doubles = _players(row.match_name)
        side = next((i for i, n in enumerate(names) if n.lower() == wanted), None)
        if side is None or len(names) != 2:
            continue
        shown = names[side]
        elos = (row.p1_elo or None, row.p2_elo or None)
        elo = elos[side]
        finished_at = _utc(row.created_at)
        if elo and not doubles:
            sightings.append((elo, finished_at))
        score = row.score
        if side == 1 and score and not doubles:
            score = re.sub(r"(\d+)/(\d+)", r"\2/\1", score)
        matches.append(
            RecentMatch(
                finished_at=finished_at,
                score=score,
                elo=elo,
                # In doubles the other name is the partner.
                opponent_elo=None if doubles else elos[1 - side],
                opponent_is_bot=not doubles and names[1 - side].startswith("[."),
                doubles=doubles,
                mod=row.mod,
                surface=row.surface,
            )
        )

    playing_now = _is_playing(scraper.get_latest_data(), wanted)
    if not _is_real_player_name(shown) or not (matches or playing_now):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Name not seen online"
        )

    since = sightings[-1][1] - ELO_WINDOW if sightings else None
    candidates = group_sightings([s for s in sightings if since and s[1] >= since])
    only = candidates[0] if len(candidates) == 1 else None
    return PartnerPlayer(
        name=shown,
        playing_now=playing_now,
        ambiguous=len(candidates) > 1,
        elo=only.elo if only else None,
        last_seen_at=only.last_seen_at if only else None,
        candidates=candidates,
        recent_matches=matches[: -RECENT_MATCHES - 1 : -1],
    )


@router.get("/nearby", response_model=NearbyPlayers)
@nearby_limit
@partner_limit
async def get_nearby(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    elo: Annotated[int, Query(ge=1, le=5000)],
) -> NearbyPlayers:
    """The few recently active players closest to an ELO."""
    rows = await db.execute(
        select(
            FinishedMatch.match_name,
            FinishedMatch.p1_elo,
            FinishedMatch.p2_elo,
            FinishedMatch.created_at,
        )
        .where(FinishedMatch.created_at >= _active_since())
        .order_by(FinishedMatch.id)
    )
    sightings: dict[str, list[tuple[int, datetime]]] = {}
    shown: dict[str, str] = {}
    for row in rows:
        names, doubles = _players(row.match_name)
        if doubles:
            continue
        for name, value in zip(names, (row.p1_elo, row.p2_elo), strict=False):
            if value and _is_real_player_name(name):
                sightings.setdefault(name.lower(), []).append(
                    (value, _utc(row.created_at))
                )
                shown[name.lower()] = name

    found = []
    for key, seen in sightings.items():
        candidates = group_sightings(seen)
        found += [
            NearbyPlayer(
                name=shown[key],
                elo=c.elo,
                last_seen_at=c.last_seen_at,
                ambiguous=len(candidates) > 1,
            )
            for c in candidates
        ]
    found.sort(key=lambda player: abs(player.elo - elo))
    return NearbyPlayers(players=found[:NEARBY_MAX])


@router.get("/hours", response_model=PartnerHours)
@partner_limit
async def get_hours(
    request: Request,
    db: Annotated[AsyncSession, Depends(get_db)],
    settings: SettingsDep,
) -> PartnerHours:
    """How many matches end in each hour of an average day. No names."""
    ended = await db.scalars(
        select(FinishedMatch.created_at).where(
            FinishedMatch.created_at >= _active_since()
        )
    )
    timezone = ZoneInfo(settings.stats_timezone)
    per_hour = Counter(_utc(at).astimezone(timezone).hour for at in ended)
    return PartnerHours(
        timezone=settings.stats_timezone,
        days=ACTIVE_WINDOW.days,
        hours=[
            HourActivity(
                hour=hour, matches_per_day=round(per_hour[hour] / ACTIVE_WINDOW.days, 1)
            )
            for hour in range(24)
        ],
    )

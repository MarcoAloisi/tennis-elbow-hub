"""Court pace of the exact XKT court, from the mod's Surface.ini values."""

from datetime import date

import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.models.daily_stats import DailyStats
from app.models.finished_match import FinishedMatch
from app.models.game_server import GameServer
from app.services.court_pace import court_pace
from app.services.stats_service import StatsService
from tests.test_stats_service_identity import _make_server


@pytest.mark.parametrize(
    ("surface_name", "pace"),
    [
        ("0010 AO Rod Laver Night", 43.0),
        ("0061 Queens ATP 500", 60.0),
        ("0037 Bogota WTA 250", 19.5),
        ("10028 Six Kings Slam", 40.0),
        ("Clay", None),
        ("", None),
    ],
)
def test_court_pace(surface_name: str, pace: float | None) -> None:
    assert court_pace(surface_name) == pace


def test_live_match_exposes_court_pace() -> None:
    server = GameServer.model_validate(
        {
            "ip": "0", "port": 4321, "match_name": "A vs B", "max_ping": 400, "elo": 1500,
            "nb_game": 10, "tag_line": "XKT v4.5d", "score": "0/0", "other_elo": 1500,
            "give_up_rate": 0, "reputation": 0, "surface_name": "0010 AO Rod Laver Night",
            "creation_time_ms": 1, "is_started": True,
            "game_info": {
                "trial": 1, "player_config": 0, "nb_set": 2, "skill_mode": 2,
                "games_per_set": 6, "control_mode": 0, "preview": 3, "tiredness": True,
            },
        }
    )
    assert server.model_dump()["court_pace"] == 43.0


async def test_finished_match_keeps_the_exact_court(monkeypatch: pytest.MonkeyPatch) -> None:
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool)
    async with engine.begin() as conn:
        for model in (FinishedMatch, DailyStats):
            await conn.run_sync(model.__table__.create)
    factory = async_sessionmaker(engine, expire_on_commit=False)
    monkeypatch.setattr("app.services.stats_service.get_session_factory", lambda: factory)

    server = _make_server("Alice vs Bob").model_copy(
        update={"surface_name": "0010 AO Rod Laver Night", "score": "6/3 6/2 -- 0:0", "match_id": "m1"}
    )
    assert await StatsService()._try_finish_match(server, date(2026, 12, 25))
    async with factory() as session:
        match = (await session.execute(select(FinishedMatch))).scalar_one()
    await engine.dispose()
    assert (match.court, match.surface) == ("0010 AO Rod Laver Night", "Hard Court")

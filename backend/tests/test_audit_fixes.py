"""Regressions found by the December 2026 audit."""

import io
import logging
from datetime import date
from types import SimpleNamespace

import httpx
import pytest
from fastapi.routing import APIRoute
from PIL import Image
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.pool import StaticPool

from app.api.deps import get_current_user, get_db, require_admin
from app.core.logging import setup_logging
from app.main import app
from app.models.daily_stats import DailyStats
from app.models.finished_match import FinishedMatch
from app.models.game_server import GameServer
from app.models.guide import Guide
from app.models.player_alias import PlayerAlias
from app.services import stats_service as stats_module
from app.services.scraper import ScraperService
from app.services.stats_service import StatsService
from scripts.recompress_media import convert_urls
from tests.test_stats_service_identity import _make_server


def _ended(**fields: object) -> GameServer:
    return _make_server("Alice vs Bob").model_copy(update=fields)


def _png(size: tuple[int, int] = (300, 200)) -> bytes:
    buf = io.BytesIO()
    Image.effect_noise(size, 60).convert("RGB").save(buf, "PNG")
    return buf.getvalue()


@pytest.fixture
async def db(monkeypatch: pytest.MonkeyPatch):
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool)
    async with engine.begin() as conn:
        # Not every table: the outfits trigram index is Postgres-only.
        for model in (FinishedMatch, DailyStats, PlayerAlias, Guide):
            await conn.run_sync(model.__table__.create)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    monkeypatch.setattr(stats_module, "get_session_factory", lambda: factory)
    yield factory
    await engine.dispose()


async def test_guide_keeps_its_text_when_saved_with_a_thumbnail(db, tmp_path, monkeypatch) -> None:
    async def session():
        async with db() as s:
            yield s

    monkeypatch.setattr(
        "app.api.endpoints.guides.get_settings",
        lambda: SimpleNamespace(media_root=str(tmp_path), media_base_url="https://x", min_free_disk_mb=0),
    )
    app.dependency_overrides |= {get_db: session, require_admin: lambda: object()}
    form = {"title": "T", "guide_type": "written", "author_name": "A", "content": "<p>Hello</p>"}
    files = {"thumbnail": ("t.png", _png(), "image/png")}
    try:
        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://t") as client:
            created = await client.post("/api/guides", data=form, files=files)
            assert created.status_code == 201, created.text
            url = f"/api/guides/{created.json()['id']}"
            updated = await client.put(url, data=form | {"content": "<p>Bye</p>"}, files=files)
            assert updated.status_code == 200, updated.text
    finally:
        app.dependency_overrides.clear()
    async with db() as s:
        assert (await s.execute(select(Guide.content))).scalar_one() == "<p>Bye</p>"


@pytest.mark.parametrize("career_games", [0, 4, 393])
async def test_match_is_recorded_whatever_the_hosts_career_game_count(db, career_games: int) -> None:
    service = StatsService()
    ended = _ended(nb_game=career_games, score="6/3 6/2")
    await service.track_matches([ended])
    assert await service.track_matches([]) == 1


async def test_short_match_is_still_ignored(db) -> None:
    service = StatsService()
    await service.track_matches([_ended(nb_game=393, score="2/1")])
    assert await service.track_matches([]) == 0


async def test_top_players_counts_and_caches(db) -> None:
    today = date.today()
    async with db() as s:
        s.add_all(
            FinishedMatch(match_id=f"m{i}", date=today, match_name=f"P{i % 50} vs Q", score="6/4 6/4", mod="xkt")
            for i in range(3000)
        )
        await s.commit()
    service = StatsService()
    top = await service.get_top_players_async(3, "year")
    assert top[0] == {"name": "Q", "matches": 3000, "latest_elo": None}

    async with db() as s:
        s.add(FinishedMatch(match_id="new", date=today, match_name="Q vs Z", score="6/4 6/4", mod="xkt"))
        await s.commit()
    assert await service.get_top_players_async(3, "year") == top, "served from cache"
    service._top_players_cache.clear()
    assert (await service.get_top_players_async(3, "year"))[0]["matches"] == 3001


async def test_reading_scores_never_calls_upstream() -> None:
    scraper = ScraperService()

    async def boom() -> None:
        raise AssertionError("visitor request reached Managames")

    scraper.fetch_raw_data = boom  # type: ignore[method-assign]
    assert (await scraper.fetch_servers_filtered()).total == 0


def test_websocket_token_is_redacted_from_uvicorn_error_log(caplog: pytest.LogCaptureFixture) -> None:
    setup_logging()
    with caplog.at_level(logging.INFO, logger="uvicorn.error"):
        logging.getLogger("uvicorn.error").info('%s - "WebSocket %s" [accepted]', "ip", "/ws?token=SECRET")
    assert "SECRET" not in caplog.text and "REDACTED" in caplog.text


def test_recompress_rewrites_only_our_raster_urls(tmp_path) -> None:
    (tmp_path / "outfits").mkdir()
    (tmp_path / "outfits/a.png").write_bytes(_png())
    html = '<img src="https://x/media/outfits/a.png"><img src="https://y/media/outfits/a.png"><img src="https://x/media/outfits/gone.png">'
    out = convert_urls(html, str(tmp_path), "https://x")
    assert out == html.replace("https://x/media/outfits/a.png", "https://x/media/outfits/a.webp")
    assert (tmp_path / "outfits/a.webp").is_file() and (tmp_path / "outfits/a.png").is_file()
    assert convert_urls(out, str(tmp_path), "https://x") == out


def test_every_public_get_route_is_rate_limited() -> None:
    limited = {name.rsplit(".", 1)[-1] for name in app.state.limiter._route_limits}
    unlimited = [
        route.path
        for route in app.routes
        if isinstance(route, APIRoute)
        and "GET" in route.methods
        and route.path.startswith("/api/")
        and route.name not in limited
        and not any(d.call in (get_current_user, require_admin) for d in route.dependant.dependencies)
    ]
    assert unlimited == []

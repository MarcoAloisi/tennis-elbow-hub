"""XKT Tour partner API: the key, single questions only, and what they may reveal."""

import hashlib
from datetime import UTC, datetime, timedelta
from types import SimpleNamespace
from zoneinfo import ZoneInfo

import httpx
import pytest
from fastapi.routing import APIRoute
from sqlalchemy.ext.asyncio import (
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)
from sqlalchemy.pool import StaticPool

from app.api.deps import get_db, require_partner_key
from app.api.endpoints.partner import group_sightings
from app.core.config import get_settings
from app.core.limiter import limiter
from app.main import app
from app.models.finished_match import FinishedMatch
from app.models.game_server import GameServerList
from app.services.scraper import get_scraper_service
from tests.test_stats_service_identity import _make_server

KEY = "test-key"
HEADERS = {"X-API-Key": KEY}
ROUTES = ["/player?name=Ann", "/nearby?elo=1500", "/hours"]
START = datetime.now(UTC).replace(tzinfo=None, microsecond=0) - timedelta(days=2)


def _at(n: int) -> str:
    return (START + timedelta(minutes=n)).isoformat() + "Z"


def _match(
    n: int, name: str, elo1: int | None = 1500, elo2: int | None = 1500, **over: object
) -> FinishedMatch:
    seen = START + timedelta(minutes=n)
    fields = {"score": "6/4 6/3", "mod": "xkt", "surface": "Clay Court", "winner": "x"}
    fields |= {"date": seen.date(), "created_at": seen} | over
    return FinishedMatch(
        id=n, match_id=f"m{n}", match_name=name, p1_elo=elo1, p2_elo=elo2, **fields
    )


@pytest.fixture
async def api():
    """Client plus helpers to store matches and set the live list."""
    engine = create_async_engine("sqlite+aiosqlite://", poolclass=StaticPool)
    async with engine.begin() as conn:
        await conn.run_sync(FinishedMatch.__table__.create)
    factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    live = SimpleNamespace(data=None)

    async def session():
        async with factory() as s:
            yield s

    async def add(*matches: FinishedMatch) -> None:
        async with factory() as s:
            s.add_all(matches)
            await s.commit()

    def play(*names: str, started: bool = True, age: int = 0) -> None:
        live.data = GameServerList(
            servers=[
                _make_server(n).model_copy(update={"is_started": started})
                for n in names
            ],
            total=len(names),
            timestamp=(datetime.now(UTC) - timedelta(seconds=age)).isoformat(),
        )

    settings = SimpleNamespace(
        partner_api_key_hash=hashlib.sha256(KEY.encode()).hexdigest(),
        stats_timezone="Europe/Rome",
    )
    app.dependency_overrides |= {
        get_db: session,
        get_settings: lambda: settings,
        get_scraper_service: lambda: SimpleNamespace(get_latest_data=lambda: live.data),
    }
    limiter.reset()
    async with httpx.AsyncClient(
        transport=httpx.ASGITransport(app=app), base_url="http://t/api/partner/v1"
    ) as client:
        client.headers.update(HEADERS)
        yield SimpleNamespace(client=client, add=add, play=play, settings=settings)
    app.dependency_overrides.clear()
    limiter.reset()
    await engine.dispose()


async def _player(api, name: str) -> dict:
    response = await api.client.get("/player", params={"name": name})
    assert response.status_code == 200, response.text
    return response.json()


# --- key ---------------------------------------------------------------------


@pytest.mark.parametrize("path", ROUTES)
@pytest.mark.parametrize("key", [None, "", "wrong"])
async def test_missing_or_wrong_key_is_401(api, path: str, key: str | None) -> None:
    del api.client.headers["X-API-Key"]
    headers = {} if key is None else {"X-API-Key": key}
    assert (await api.client.get(path, headers=headers)).status_code == 401


@pytest.mark.parametrize("stored", ["", hashlib.sha256(b"new key").hexdigest()])
async def test_unset_or_replaced_hash_revokes_the_key(api, stored: str) -> None:
    assert (await api.client.get("/hours")).status_code == 200
    api.settings.partner_api_key_hash = stored
    for key in (KEY, ""):
        response = await api.client.get("/hours", headers={"X-API-Key": key})
        assert response.status_code == 401


async def test_the_stored_hash_is_not_a_key(api) -> None:
    headers = {"X-API-Key": api.settings.partner_api_key_hash}
    assert (await api.client.get("/hours", headers=headers)).status_code == 401


def _dependencies(dependant) -> set:
    return {dependant.call}.union(*(_dependencies(d) for d in dependant.dependencies))


def test_only_the_three_question_routes_read_the_key() -> None:
    routes = [r for r in app.routes if isinstance(r, APIRoute)]
    reading_key = {
        r.path for r in routes if require_partner_key in _dependencies(r.dependant)
    }
    prefix = "/api/partner/v1"
    assert reading_key == {f"{prefix}/player", f"{prefix}/nearby", f"{prefix}/hours"}
    assert reading_key == {r.path for r in routes if "/partner/" in r.path}


async def test_key_is_not_a_login(api, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr("app.api.deps.get_user_from_token", lambda token: None)
    headers = {"Authorization": f"Bearer {KEY}"}
    for path in ("/api/admin/players", "/api/players/Ann?elo=1500"):
        url = f"http://t{path}"
        assert (await api.client.get(url)).status_code == 422, path
        assert (await api.client.get(url, headers=headers)).status_code == 401, path


# --- limits ------------------------------------------------------------------


async def _ask_a_day(api, monkeypatch: pytest.MonkeyPatch, path: str) -> int:
    """Questions answered in one day, spread so the per-minute limit never bites."""
    import limits.storage.memory as memory

    now = [memory.time.time()]
    monkeypatch.setattr(memory, "time", SimpleNamespace(time=lambda: now[0]))
    answered = 0
    while (await api.client.get(path)).status_code != 429:
        answered += 1
        now[0] += 61
        assert answered < 500
    return answered


async def test_a_day_has_200_questions(api, monkeypatch: pytest.MonkeyPatch) -> None:
    assert await _ask_a_day(api, monkeypatch, "/hours") == 200


async def test_nearby_has_its_own_smaller_cap(
    api, monkeypatch: pytest.MonkeyPatch
) -> None:
    assert await _ask_a_day(api, monkeypatch, "/nearby?elo=1500") == 20
    assert (await api.client.get("/hours")).status_code == 200


async def test_all_routes_share_the_minute_limit(api) -> None:
    codes = [(await api.client.get("/hours")).status_code for _ in range(59)]
    assert set(codes) == {200}
    assert (await api.client.get("/player?name=Ann")).status_code == 404
    assert (await api.client.get("/hours")).status_code == 429


# --- player ------------------------------------------------------------------


async def test_player_answer_has_exactly_the_agreed_fields(api) -> None:
    await api.add(_match(1, "Bob vs Ann", 1600, 1400))
    assert await _player(api, " ANN ") == {
        "name": "Ann",
        "playing_now": None,
        "ambiguous": False,
        "elo": 1400,
        "last_seen_at": _at(1),
        "candidates": [{"elo": 1400, "last_seen_at": _at(1), "matches": 1}],
        "recent_matches": [
            {
                "finished_at": _at(1),
                "score": "4/6 3/6",
                "elo": 1400,
                "opponent_elo": 1600,
                "opponent_is_bot": False,
                "doubles": False,
                "mod": "xkt",
                "surface": "Clay Court",
            }
        ],
    }


async def test_no_answer_names_an_opponent_or_partner(api) -> None:
    api.play("Ann vs Rival3")
    await api.add(
        _match(1, "Ann vs Rival1"), _match(2, "Rival2 vs Ann"), _match(3, "Ann & Mate")
    )
    text = (await api.client.get("/player?name=Ann")).text
    assert "Rival" not in text and "Mate" not in text


async def test_only_the_last_five_matches_newest_first(api) -> None:
    await api.add(*(_match(n, "Ann vs Bob") for n in range(1, 9)))
    matches = (await _player(api, "Ann"))["recent_matches"]
    assert [m["finished_at"] for m in matches] == [_at(n) for n in (8, 7, 6, 5, 4)]


async def test_doubles_count_as_a_match_but_not_for_elo(api) -> None:
    await api.add(_match(1, "Ann vs [.Bot", 1500, 700), _match(2, "Mate & Ann", 9, 900))
    body = await _player(api, "Ann")
    doubles, singles = body["recent_matches"]
    assert (doubles["doubles"], doubles["opponent_elo"]) == (True, None)
    assert doubles["score"] == "6/4 6/3"
    assert singles["opponent_is_bot"] is True
    assert (body["elo"], body["last_seen_at"]) == (1500, _at(1))


async def test_ambiguous_name_gives_candidates_and_no_number(api) -> None:
    await api.add(
        *(_match(n, "J.Sinner vs Bob", e) for n, e in ((1, 500), (2, 1500), (3, 520)))
    )
    body = await _player(api, "J.Sinner")
    assert (body["ambiguous"], body["elo"], body["last_seen_at"]) == (True, None, None)
    assert [(c["elo"], c["matches"]) for c in body["candidates"]] == [
        (520, 2),
        (1500, 1),
    ]


async def test_namesake_gone_for_months_does_not_make_a_name_ambiguous(api) -> None:
    long_ago = START - timedelta(days=120)
    await api.add(
        _match(1, "Ann vs Bob", 700, created_at=long_ago), _match(2, "Ann vs Bob", 1500)
    )
    body = await _player(api, "Ann")
    assert (body["ambiguous"], body["elo"]) == (False, 1500)


@pytest.mark.parametrize("name", ["Nobody", "An", "%", "A_n", "[.Bot", " "])
async def test_unknown_partial_wildcard_or_bot_name_is_404(api, name: str) -> None:
    api.play("Someone vs Else")
    await api.add(_match(1, "Ann vs [.Bot"), _match(2, " vs Bob"))
    response = await api.client.get("/player", params={"name": name})
    assert response.status_code == 404


@pytest.mark.parametrize("name", ["a/b?c#d%_", "Zoë & co", "back\\slash"])
async def test_odd_characters_in_a_name(api, name: str) -> None:
    await api.add(_match(1, f"{name} vs Bob", 1234))
    assert (await _player(api, name))["elo"] == 1234


async def test_playing_now(api) -> None:
    await api.add(_match(1, "Ann vs Bob"))
    api.play("Cat vs ANN")
    assert (await _player(api, "Ann"))["playing_now"] is True
    api.play("Ann & Mate")
    assert (await _player(api, "Ann"))["playing_now"] is True
    api.play("Cat vs Annie", "Dan vs Eve")
    assert (await _player(api, "Ann"))["playing_now"] is False
    api.play("Ann", started=False)
    assert (await _player(api, "Ann"))["playing_now"] is False, "waiting, not playing"
    api.play("Cat vs Ann", age=300)
    assert (await _player(api, "Ann"))["playing_now"] is None, "stale list"


async def test_newcomer_in_a_first_match_is_found(api) -> None:
    api.play("Newbie vs Cat")
    body = await _player(api, "Newbie")
    assert body["playing_now"] is True and body["ambiguous"] is False
    assert body["elo"] is None and body["recent_matches"] == []


# --- nearby and hours --------------------------------------------------------


async def test_nearby_returns_ten_closest_recent_humans(api) -> None:
    old = START - timedelta(days=40)
    await api.add(
        *(_match(n, f"P{n} vs [.Bot", 1000 + 10 * n, 1100) for n in range(1, 21)),
        _match(30, "Gone vs [.Bot", 1100, created_at=old),
        _match(31, "Host & Mate", 1100, 1100),
        _match(32, "Unrated vs [.Bot", 0),
    )
    players = (await api.client.get("/nearby?elo=1100")).json()["players"]
    assert len(players) == 10
    assert players[0] == {
        "name": "P10",
        "elo": 1100,
        "last_seen_at": _at(10),
        "ambiguous": False,
    }
    assert {p["name"] for p in players} == {f"P{n}" for n in range(5, 16)} - {"P15"}


async def test_nearby_marks_ambiguous_names(api) -> None:
    await api.add(_match(1, "J.Sinner vs [.B", 500), _match(2, "J.Sinner vs [.B", 1500))
    players = (await api.client.get("/nearby?elo=1500")).json()["players"]
    assert [(p["elo"], p["ambiguous"]) for p in players] == [(1500, True), (500, True)]


async def test_hours_counts_in_italian_time_without_names(api) -> None:
    await api.add(*(_match(n, "Ann vs Bob", created_at=START) for n in range(1, 61)))
    response = await api.client.get("/hours")
    body = response.json()
    local = START.replace(tzinfo=UTC).astimezone(ZoneInfo("Europe/Rome")).hour
    assert body["timezone"] == "Europe/Rome" and body["days"] == 30
    assert [h["hour"] for h in body["hours"]] == list(range(24))
    assert {h["hour"]: h["matches_per_day"] for h in body["hours"]}[local] == 2.0
    assert sum(h["matches_per_day"] for h in body["hours"]) == 2.0
    assert "Ann" not in response.text


@pytest.mark.parametrize(
    "query", ["/player", "/player?name=", "/nearby", "/nearby?elo=0", "/nearby?elo=x"]
)
async def test_bad_question_is_422(api, query: str) -> None:
    assert (await api.client.get(query)).status_code == 422


def test_groups_follow_a_slow_climb_but_split_a_jump() -> None:
    climb = [(1000 + 150 * i, datetime(2026, 1, 1 + i, tzinfo=UTC)) for i in range(6)]
    assert [g.elo for g in group_sightings(climb)] == [1750]
    jump = [*climb, (1000, datetime(2026, 2, 1, tzinfo=UTC))]
    assert [g.elo for g in group_sightings(jump)] == [1000, 1750]

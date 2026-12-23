"""Precaution: the server IP must never be serialised to clients.

Not a reaction to an active leak — the upstream live feed already blanks this
field to 0.0.0.0 for waiting rooms (verified against recorded snapshots). This
locks that in so the public /api/scores REST + WebSocket feeds stay clean even
if the upstream ever stops blanking it, and checks the exclusion doesn't break
is_started or model round-trips.
"""

from fastapi.testclient import TestClient

from app.main import app
from app.models.game_server import GameServer, GameServerList
from app.services.parser import parse_server_entry, tokenize_server_line

client = TestClient(app)

OPEN_ROOM = '203.0.113.77 E9FD "Charlie" 1B198E41 96 415 3 "XKT v4.2d" "" 0 0 1 "Clay" 69760195'
STARTED = '0 E9FD "A vs B" 1B198E41 96 415 3 "XKT v4.2d" "6/3 -- 00:40" 393 0 1 "BlueGreenCement" 69760194'


def test_ip_kept_internally_but_not_serialised() -> None:
    s = parse_server_entry(tokenize_server_line(OPEN_ROOM))
    assert s is not None
    assert s.ip == "203.0.113.77"      # still available for internal parsing
    assert s.is_started is False       # derived from ip, still correct
    dumped = s.model_dump()
    assert "ip" not in dumped
    assert "203.0.113.77" not in s.model_dump_json()
    # The fields the frontend/win-probability path consume survive.
    for key in ("is_started", "match_id", "live_state", "win_probability", "point_trail"):
        assert key in dumped


def test_model_and_list_roundtrip_without_ip() -> None:
    s1 = parse_server_entry(tokenize_server_line(OPEN_ROOM))
    s2 = parse_server_entry(tokenize_server_line(STARTED))
    # GameServer round-trip (ip defaults back in, is_started preserved).
    rt = GameServer.model_validate(s1.model_dump())
    assert rt.ip == "0.0.0.0"
    assert rt.is_started is False
    # GameServerList JSON (what the REST + WebSocket feeds emit) round-trips and
    # never carries the address.
    lst = GameServerList(servers=[s1, s2], total=2, timestamp="t")
    j = lst.model_dump_json()
    assert "203.0.113.77" not in j
    rt2 = GameServerList.model_validate_json(j)
    assert [x.is_started for x in rt2.servers] == [False, True]


def test_scores_endpoint_never_exposes_ip_field() -> None:
    response = client.get("/api/scores")
    assert response.status_code == 200
    for srv in response.json()["servers"]:
        assert "ip" not in srv

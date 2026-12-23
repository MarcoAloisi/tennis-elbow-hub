"""Regression tests for the Dec-2026 API security sweep (seg/api).

Covers the proven findings on the public match-analysis endpoints:
- /ai-insights must bound what is forwarded to the LLM, both for an oversized
  raw body and for a small-but-deeply-nested body that expands when serialised;
- match-log parsing must not stall the event loop — neither a big file (lxml,
  offloaded) nor a crafted line that makes the header regex backtrack (bounded
  line length, since `re` holds the GIL and a thread would not help).
"""

import asyncio
import json
import time
from pathlib import Path

import pytest
from bs4 import BeautifulSoup
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


# ─── /ai-insights payload / prompt caps ─────────────────────────────────────


def test_ai_insights_rejects_oversized_body() -> None:
    """A huge raw body is rejected (413) before any LLM call."""
    huge = {
        "info": {"tournament": "X"},
        "player1": {"name": "A", "serve": {"junk": "Z" * 200_000}},
        "player2": {"name": "B"},
    }
    assert client.post("/api/analysis/ai-insights", json=huge).status_code == 413


def test_deeply_nested_body_no_longer_amplifies_the_prompt() -> None:
    """A small-but-deeply-nested body used to expand to a multi-MB prompt via
    indent=2. With compact serialisation the prompt stays bounded (~body size),
    so a <64 KB body can never produce an oversized prompt."""
    from app.services.ai_service import MAX_PROMPT_CHARS, _build_prompt

    inner = {f"k{i}": i for i in range(160)}
    for _ in range(400):
        inner = {"n": inner}
    body = {"info": {}, "player1": {"name": "A", "serve": inner, "points": inner,
            "rally": inner, "break_points": inner},
            "player2": {"name": "B", "serve": inner, "points": inner,
            "rally": inner, "break_points": inner}}
    assert len(json.dumps(body).encode()) < 64 * 1024  # passes the byte cap
    prompt = _build_prompt(body)
    # Was ~3.7 MB with indent=2; now within the compact body + template budget.
    assert len(prompt) < MAX_PROMPT_CHARS


@pytest.mark.asyncio
async def test_analyze_match_caps_oversized_prompt() -> None:
    """analyze_match refuses to call the model when the built prompt exceeds the
    cap, regardless of API-key config."""
    from app.services.ai_service import PromptTooLargeError, analyze_match

    body = {"info": {}, "player1": {"name": "A", "serve": {"blob": "Z" * 150_000}},
            "player2": {"name": "B"}}
    with pytest.raises(PromptTooLargeError):
        await analyze_match(body)


def test_ai_insights_accepts_normal_payload() -> None:
    """A normal payload passes the gates (then fails only for the missing API
    key in the test env — not a size error)."""
    normal = {"info": {}, "player1": {"name": "A"}, "player2": {"name": "B"}}
    r = client.post("/api/analysis/ai-insights", json=normal)
    assert r.status_code == 200
    assert r.json()["success"] is False
    assert "too large" not in json.dumps(r.json()).lower()


# ─── match-log parsing must not block the event loop ────────────────────────


@pytest.mark.asyncio
async def test_process_uploaded_file_offloads_cpu_work(monkeypatch) -> None:
    """The CPU-bound parse runs in a thread, so a concurrent coroutine keeps
    ticking while a parse is in flight."""
    import app.services.analyzer as analyzer

    def slow_parse(_html: str):
        time.sleep(0.5)
        return []

    monkeypatch.setattr(analyzer, "parse_match_log_file", slow_parse)
    ticks = 0

    async def heartbeat() -> None:
        nonlocal ticks
        for _ in range(40):
            await asyncio.sleep(0.02)
            ticks += 1

    hb = asyncio.create_task(heartbeat())
    await analyzer.process_uploaded_file(b"<html><body>x</body></html>", "m.html")
    await hb
    assert ticks >= 10


@pytest.mark.parametrize(
    "line",
    [
        # The worst cases found against the old chained-`.*?` header regexes:
        # each of these took ~2.6 s (strict) / ~0.3 s (fallback) per call at
        # length 1000. The linear parser must stay in the sub-millisecond range.
        (" (ELO: 1) vs  (ELO: 1):" * 44)[:1000],
        (" (ELO: 1) vs  (ELO: 1): - " * 40)[:1000],
        (" (ELO: 1) vs a" * 72)[:1000],
        ("a vs b" + " :" * 497)[:1000],
        (" vs " + " vs :" * 199 + " - x - y")[:1000],
    ],
)
def test_header_parse_is_linear_on_crafted_lines(line: str) -> None:
    """A single crafted header line parses in well under the old regex time."""
    from app.services.analyzer import analyze_match_log

    html = f"<html><body><p>{line}</p></body></html>"
    start = time.perf_counter()
    analyze_match_log(html)
    elapsed = time.perf_counter() - start
    assert elapsed < 0.1, f"header parse took {elapsed * 1000:.0f} ms — not linear"


def test_header_parse_handles_full_file_of_crafted_lines() -> None:
    """A full upload (~2.8 MB) made entirely of the worst-case header line
    is refused quickly. On the old regex this was thousands of ~2.6 s lines."""
    from app.services.analyzer import MatchLogTooComplexError, parse_match_log_file

    bad = (" (ELO: 1) vs  (ELO: 1):" * 44)[:1000]
    chunk = f"<hr><p>{bad}</p>"
    n = (2800 * 1024) // len(chunk)
    html = "<html><body>" + chunk * n + "</body></html>"
    start = time.perf_counter()
    with pytest.raises(MatchLogTooComplexError):  # 2,800 blocks, over MAX_MATCHES
        parse_match_log_file(html)
    elapsed = time.perf_counter() - start
    assert elapsed < 5.0, f"{n}-line file took {elapsed:.1f}s — not linear"


# ─── one hostile upload must not take the server down ───────────────────────
# Each file reaches the parser: every block has a separator, and digit cells
# sit in a table the stats code accepts (10+ rows, a "/" in the first cell).

HEADER = "<p>A (ELO: 1) vs B (ELO: 2) : 6/4 - T - 1:00 (2:00) - 2026-01-01 10:00</p>"
MAX_FILE = int(2.9 * 1024 * 1024)


def _row(cell: str) -> str:
    return "<tr>" + f"<td>{cell}</td>" * 7 + "</tr>"


def _fill(unit: str, size: int, start: str = "") -> str:
    return start + unit * ((size - len(start)) // len(unit))


def test_digit_cells_are_cut_before_the_field_parsers() -> None:
    """20,000 digits in a cell took 9 s in parse_ratio, then int() raised."""
    from app.services.analyzer import _soup_text, extract_stats_from_table

    table = "<table>" + _row("1/1") + _row("1" * 20_000) * 11 + "</table>"
    rows = extract_stats_from_table(BeautifulSoup(table, "lxml"))
    assert len(rows) == 12
    assert max(len(v) for row in rows for v in row.values() if v) == 100
    deep = BeautifulSoup("<p>name " + "<b>" * 5_000 + "x", "lxml").p
    assert _soup_text(deep, 512) == "name"


@pytest.mark.parametrize(
    "block",
    [
        _fill("<table><tr><td>", 15_900, HEADER),
        _fill("<table><tr>", 15_900, HEADER),
        _fill("<table>", 15_900, HEADER),
        _fill("<tr><td><div>", 15_900, HEADER + "<table>"),
        HEADER + "<table>" + _row("1/1") + _row("1" * 100) * 11 + "</table>",
    ],
    ids=["table-tr-td", "table-tr", "table", "tr-td-div", "digits"],
)
def test_hostile_block_is_cheap(block: str) -> None:
    """8 KB of "<table><tr>" took 17 s: nested searches made it cubic."""
    from app.services.analyzer import analyze_match_log

    start = time.perf_counter()
    analyze_match_log(block)
    assert time.perf_counter() - start < 1.0


@pytest.mark.parametrize(
    "html",
    [
        _fill("<table><tr><td>1/1<td>1<td>1<td>", MAX_FILE, HEADER),
        HEADER + "<p " + "".join(f"a{i} " for i in range(MAX_FILE // 9)) + ">",
    ],
    ids=["nested-tables", "attributes"],
)
def test_block_bigger_than_a_match_never_reaches_beautifulsoup(html: str) -> None:
    """Each of these ran for more than 60 s from a single 3 MB upload."""
    from app.services.analyzer import parse_match_log_file

    start = time.perf_counter()
    assert parse_match_log_file(html) == []
    assert time.perf_counter() - start < 1.0


def test_too_many_matches_is_refused_not_built() -> None:
    """2.9 MB of tiny matches became 2.5 GB of memory and a 340 MB response."""
    html = _fill("<hr><p>a vs b : 1", MAX_FILE)
    files = {"file": ("m.html", html.encode(), "text/html")}
    body = client.post("/api/analysis/upload", files=files).json()
    assert body["success"] is False
    assert "Split it" in body["error"]


def test_time_budget_stops_a_slow_file(monkeypatch) -> None:
    import app.services.analyzer as analyzer

    monkeypatch.setattr(analyzer, "PARSE_BUDGET_S", -1.0)
    with pytest.raises(analyzer.MatchLogTooComplexError):
        analyzer.parse_match_log_file(HEADER)


def test_multi_upload_bounds_the_whole_request(monkeypatch) -> None:
    import app.api.endpoints.match_analysis as endpoint

    files = [("files", ("m.html", HEADER.encode(), "text/html"))] * 3
    url = "/api/analysis/upload-multiple"
    assert len(client.post(url, files=files).json()["matches"]) == 3
    monkeypatch.setattr(endpoint, "MAX_MATCHES_PER_REQUEST", 1)
    assert client.post(url, files=files).status_code == 413


def test_real_log_still_parses_in_full() -> None:
    from app.services.analyzer import parse_match_log_file

    log = Path(__file__).parents[2] / "sample_data" / "MatchLog - TrainingClub.001.html"
    matches = parse_match_log_file(log.read_text(encoding="utf-8", errors="replace"))
    assert len(matches) == 245
    assert all(m.info.score and m.info.player2_name for m in matches)


@pytest.mark.parametrize("p1", ["Ann", "A - B", "A : B", "A vs B", "X (Crc = 1)) & Y (Crc = 2))"])
@pytest.mark.parametrize("p2", ["Bob", "A - B", "A : B", "A:B", "A vs B"])
def test_awkward_names_survive_the_linear_header_parse(p1: str, p2: str) -> None:
    from app.services.analyzer import extract_header_info

    line = f"{p1} (ELO: 1500 +30) def. {p2} (ELO: 1450 -30) : 6/4 - T - 1:00 (2:00) - 2026-01-01"
    info = extract_header_info(BeautifulSoup(f"<p>{line}</p>", "lxml"))
    assert info is not None
    assert (info.player1_name, info.player2_name, info.score) == (p1, p2, "6/4")
    assert (info.player1_elo, info.player2_elo_diff) == (1500, -30)


def test_one_visitor_cannot_hold_two_places_in_the_parse_queue() -> None:
    import app.api.endpoints.match_analysis as endpoint

    log = ("m.html", HEADER.encode(), "text/html")
    endpoint._analyzing.add("testclient")
    try:
        assert client.post("/api/analysis/upload", files={"file": log}).status_code == 429
        assert client.post("/api/analysis/upload-multiple", files=[("files", log)]).status_code == 429
    finally:
        endpoint._analyzing.discard("testclient")
    assert client.post("/api/analysis/upload", files={"file": log}).json()["success"]
    assert not endpoint._analyzing


def test_large_json_is_refused_before_it_is_parsed() -> None:
    body = b'{"a":[' + b"[]," * 400_000 + b"[]]}"
    sent = client.post("/api/analysis/ai-insights", content=body, headers={"content-type": "application/json"})
    assert (sent.status_code, sent.json()["detail"]) == (413, "Request body too large.")
    assert client.post("/api/analysis/ai-insights", content=iter([body])).status_code == 411


def test_part_headers_are_limited() -> None:
    from python_multipart.multipart import MultipartParser

    parser = MultipartParser(b"x")
    with pytest.raises(Exception, match="header"):
        parser.write(b'--x\r\nContent-Disposition: form-data; name="f"; y="' + b";" * 100_000)


def test_empty_score_does_not_shift_the_fields() -> None:
    from app.services.analyzer import extract_header_info

    line = "Ann (ELO: 1500) def. Bob (ELO: 1450) :  - United Cup - 0:35 (0:50) - 2026-01-01"
    info = extract_header_info(BeautifulSoup(f"<p>{line}</p>", "lxml"))
    assert info is not None
    assert (info.score, info.tournament) == ("", "United Cup")


def test_files_left_out_are_reported_even_when_others_worked() -> None:
    good, bad = ("a.html", HEADER.encode(), "text/html"), ("b.html", b"<p>nothing</p>", "text/html")
    data = client.post("/api/analysis/upload-multiple", files=[("files", good), ("files", bad)]).json()
    assert data["success"] and "b.html" in data["error"]

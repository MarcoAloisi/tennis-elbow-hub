"""Match log variants. The words come from the game's own language files; only EN, ES and FR
have been checked against real logs."""

import math
import time

import pytest
from bs4 import BeautifulSoup

from app.services.analyzer import extract_header_info, parse_match_log_file, parse_speed


def header(separator: str, score: str = "6/3 6/2", date: str = "2025-12-17 22:04 [Online]") -> str:
    return (
        f"<p>gyrmik (ELO: 968 0 ; Crc = 521979) {separator} jackgibbo (ELO: 970 -4 ; Crc = 603332)"
        f" : {score} - Ground_0 - 0:04'12 (0:12'00) - {date}</p>"
    )


def parse(html: str):
    return extract_header_info(BeautifulSoup(html, "html.parser"))


# ResultDefeated in every lang_*.txt of the game's SDK.
@pytest.mark.parametrize(
    "separator", ["def.", "b.", "vs", "bat.", "Przegrana", "победил", "veri", "der.", "-"]
)
def test_every_game_language_separator(separator: str) -> None:
    info = parse(header(separator))
    assert info is not None
    assert (info.player1_name, info.player2_name) == ("gyrmik", "jackgibbo")
    assert (info.score, info.tournament) == ("6/3 6/2", "Ground_0")
    assert (info.player1_elo_diff, info.player2_elo_diff) == (0, -4)


@pytest.mark.parametrize("separator", ["b.", "-", "победил"])
def test_full_log_with_new_separator_is_not_skipped(
    separator: str, sample_spanish_match_html: str
) -> None:
    matches = parse_match_log_file(sample_spanish_match_html.replace(" vs ", f" {separator} "))
    assert len(matches) == 1
    assert matches[0].player1.points.total_points_won > 0


@pytest.mark.parametrize("piece", ["(ELO:", "(ELO: 1) - ", "(ELO:" + "9" * 79 + ") - ", " - ", "9:99'99 - "])
def test_a_hostile_file_does_not_slow_the_reader(piece: str) -> None:
    start = time.perf_counter()
    parse_match_log_file("<p>" + piece * (3_000_000 // len(piece)) + "</p>")
    assert time.perf_counter() - start < 2


# DB_Retired in every lang_*.txt of the game's SDK.
@pytest.mark.parametrize("word", ["ret.", "aufgg.", "fa.", "zak.", "pred.", "выб."])
def test_every_game_language_retirement(word: str) -> None:
    info = parse(header("def.", score=f"6/3 2/1 {word}"))
    assert info is not None and info.is_retirement


def test_finished_match_is_not_a_retirement() -> None:
    info = parse(header("def."))
    assert info is not None and not info.is_retirement


@pytest.mark.parametrize("date", ["2022-02-05 20:18 (2016 ; Semana 52)", "2025-12-17 22:04 [Online]"])
def test_date_survives_a_career_suffix(date: str) -> None:
    info = parse(header("def.", date=date))
    assert info is not None and info.date is not None
    assert info.date.strftime("%Y-%m-%d %H:%M") == date[:16]


@pytest.mark.parametrize(
    ("text", "tournament", "duration"),
    [
        (
            "Marco Aloisi (107) def. Facundo Bagnis (#65 - Incredible-10 100.0%) : 6/0 6/3 6/2 - Round 1"
            " - Australian Open - AO Rod Laver Day - 0:37'18 (1:43'56) - 2025-12-27 12:22 (2022 ; Week 3)",
            "Australian Open",
            "0:37'18",
        ),
        (
            "Marco Aloisi (107) vs Facundo Bagnis (Incredible-10) : 6/0 6/3 - AO Rod Laver Day"
            " - 0:37'18 (1:43'56) - 2025-12-27 12:22",
            "AO Rod Laver Day",
            "0:37'18",
        ),
    ],
)
def test_career_header_fields(text: str, tournament: str, duration: str) -> None:
    info = parse(f"<p>{text}</p>")
    assert info is not None and info.date is not None
    assert (info.tournament, info.duration) == (tournament, duration)
    assert info.player2_name.startswith("Facundo Bagnis")


@pytest.mark.parametrize(
    ("text", "kmh"), [("120 Mph", 193.1), ("120 миль/час", 193.1), ("222 Km/h", 222.0), ("222", 222.0)]
)
def test_speed_is_always_kmh(text: str, kmh: float) -> None:
    assert math.isclose(parse_speed(text), kmh)

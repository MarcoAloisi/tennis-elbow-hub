"""The pre-match probability must match how often the favourite really wins."""

import pytest

from app.services.win_probability import H2HRecord, pre_match_probability

NO_H2H = H2HRecord(0, 0, 0, 0, 0, 0)

# Share of matches the favourite won, 17,439 matches from 2026-10-04 to 2026-12-24.
OBSERVED = [(50, 0.538), (150, 0.627), (300, 0.746), (500, 0.842), (700, 0.927)]


@pytest.mark.parametrize(("gap", "won"), OBSERVED)
def test_favourite_wins_as_often_as_predicted(gap: int, won: float) -> None:
    assert pre_match_probability(1500 + gap, 1500, NO_H2H, 0.0) == pytest.approx(won, abs=0.03)

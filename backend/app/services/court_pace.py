"""Court pace of an XKT court, from the friction and bounce in the mod's Surface.ini files.

pace = 222 - 100 * CoF - 150 * CoR0, higher is faster. Rebuild
app/data/court_pace.json with scripts/build_court_pace.py after each XKT release.
"""

import json
from pathlib import Path

_DATA_PATH = Path(__file__).resolve().parent.parent / "data" / "court_pace.json"
_PACE: dict[str, float] = json.loads(_DATA_PATH.read_text(encoding="utf-8"))["pace"]


def court_pace(surface_name: str) -> float | None:
    """Pace for a master-server surface name ("0010 AO Rod Laver Night"), None if unknown."""
    return _PACE.get(surface_name.strip())

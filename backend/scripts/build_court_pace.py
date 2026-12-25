"""Rebuild app/data/court_pace.json from an installed XKT mod.

Usage: python scripts/build_court_pace.py "<mod.io folder>/XKT"
"""

import json
import re
import sys
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "app" / "data" / "court_pace.json"


def _number(text: str, key: str) -> float:
    match = re.search(rf"^\s*{key}\s*=\s*(-?[\d.]+)", text, re.MULTILINE | re.IGNORECASE)
    if match is None:
        raise ValueError(f"{key} not found")
    return float(match.group(1))


def main(mod: Path) -> None:
    pace = {}
    for path in sorted((mod / "Courts" / "Surfaces").glob("*/Surface.ini")):
        text = re.sub(r"//.*", "", path.read_text(encoding="utf-8", errors="replace"))
        pace[path.parent.name] = round(222 - 100 * _number(text, "CoF") - 150 * _number(text, "CoR0"), 1)
    mod_ini = (mod / "Mod.ini").read_text(encoding="utf-8", errors="replace")
    version = re.search(r"^\s*Version\s*=\s*(\S+)", mod_ini, re.MULTILINE)
    data = {"xkt_version": version.group(1) if version else None, "pace": pace}
    OUT.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(pace)} courts, XKT {data['xkt_version']}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))

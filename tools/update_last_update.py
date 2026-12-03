#!/usr/bin/env python3
"""Stamp the pre-start notice with the date of the current Git commit."""

import subprocess
from datetime import date
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SCENE = ROOT / "source" / "scenes" / "system" / "root.scene.dry"


def ordinal(day: int) -> str:
    if 10 <= day % 100 <= 20:
        suffix = "th"
    else:
        suffix = {1: "st", 2: "nd", 3: "rd"}.get(day % 10, "th")
    return f"{day}{suffix}"


def main() -> None:
    commit_date = subprocess.check_output(
        ["git", "log", "-1", "--format=%cs"], cwd=ROOT, text=True
    ).strip()
    parsed = date.fromisoformat(commit_date)
    formatted = f"{ordinal(parsed.day)} of {parsed.strftime('%B')}, {parsed.year}"

    source = SCENE.read_text(encoding="utf-8")
    updated, count = re.subn(
        r"Last Update: [^\n.]*\.", f"Last Update: {formatted}.", source
    )
    if count != 1:
        raise RuntimeError(f"Expected one Last Update date in {SCENE}, found {count}")
    if updated != source:
        SCENE.write_text(updated, encoding="utf-8")


if __name__ == "__main__":
    main()

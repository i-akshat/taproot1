"""Deterministic Taproot metrics. No AI calls: every number shown in the app comes from here.

Definitions
- Same issue: same citizen_id, category and ward.
- Repeat (re-filing): a complaint filed AFTER an earlier same-issue complaint was closed,
  within REPEAT_WINDOW_DAYS of that closure.
- False closure: a closed complaint that was re-filed under the definition above.
- Duplicate: a same-issue complaint filed within DUPLICATE_WINDOW_HOURS of an earlier one
  that was not yet closed. Duplicates are not repeats.

Usage: python pipeline/metrics.py data/raw.json
"""
from __future__ import annotations

import json
import sys
from collections import defaultdict
from datetime import datetime, timedelta
from pathlib import Path

REPEAT_WINDOW_DAYS = 30
DUPLICATE_WINDOW_HOURS = 24
PING_PONG_MIN_TRANSFERS = 3
GROUP_DIMENSIONS = ("ward", "dept_filed", "category", "closure_remark", "transfers")


def load_complaints(path: str | Path) -> list[dict]:
    return json.loads(Path(path).read_text(encoding="utf-8"))["complaints"]


def _ts(value: str | None) -> datetime | None:
    return datetime.fromisoformat(value) if value else None


def _issues(complaints: list[dict]) -> dict[tuple, list[dict]]:
    """Group complaints by issue, each group sorted by filing time."""
    groups: dict[tuple, list[dict]] = defaultdict(list)
    for c in complaints:
        groups[(c["citizen_id"], c["category"], c["ward"])].append(c)
    for items in groups.values():
        items.sort(key=lambda c: c["filed_at"])
    return groups


def repeat_links(complaints: list[dict]) -> list[tuple[str, str]]:
    """Return (closed complaint id, re-filing complaint id) pairs."""
    window = timedelta(days=REPEAT_WINDOW_DAYS)
    links = []
    for items in _issues(complaints).values():
        for i, current in enumerate(items):
            filed = _ts(current["filed_at"])
            for earlier in items[:i]:
                closed = _ts(earlier["closed_at"])
                if closed and closed < filed <= closed + window:
                    links.append((earlier["id"], current["id"]))
    return links


def repeat_ids(complaints: list[dict]) -> set[str]:
    return {refiled for _, refiled in repeat_links(complaints)}


def repeat_rate(complaints: list[dict]) -> float:
    return len(repeat_ids(complaints)) / len(complaints) if complaints else 0.0


def false_closures(complaints: list[dict]) -> list[dict]:
    """Closed complaints that the same citizen had to re-file."""
    by_id = {c["id"]: c for c in complaints}
    found: dict[str, dict] = {}
    for closed_id, refiled_id in repeat_links(complaints):
        closed_c, refiled_c = by_id[closed_id], by_id[refiled_id]
        days = (_ts(refiled_c["filed_at"]) - _ts(closed_c["closed_at"])).days
        entry = found.setdefault(closed_id, {"id": closed_id, "refiled_by": refiled_id, "days_to_refile": days})
        if days < entry["days_to_refile"]:
            entry.update(refiled_by=refiled_id, days_to_refile=days)
    return sorted(found.values(), key=lambda e: e["id"])


def duplicate_ids(complaints: list[dict]) -> set[str]:
    window = timedelta(hours=DUPLICATE_WINDOW_HOURS)
    dups = set()
    for items in _issues(complaints).values():
        for i, current in enumerate(items):
            filed = _ts(current["filed_at"])
            for earlier in items[:i]:
                closed = _ts(earlier["closed_at"])
                still_open = closed is None or closed >= filed
                if still_open and filed - _ts(earlier["filed_at"]) <= window:
                    dups.add(current["id"])
    return dups


def group_repeat_rates(complaints: list[dict], dimension: str, min_size: int = 1) -> list[dict]:
    """Repeat rate per value of one dimension, highest rate first."""
    if dimension not in GROUP_DIMENSIONS:
        raise ValueError(f"dimension must be one of {GROUP_DIMENSIONS}")
    repeats = repeat_ids(complaints)
    totals: dict = defaultdict(lambda: [0, 0])
    for c in complaints:
        label = c[dimension] if c[dimension] is not None else "(open)"
        totals[label][0] += 1
        totals[label][1] += c["id"] in repeats
    rows = [
        {"value": value, "complaints": n, "repeats": r, "repeat_rate": round(r / n, 4)}
        for value, (n, r) in totals.items() if n >= min_size
    ]
    return sorted(rows, key=lambda row: (-row["repeat_rate"], -row["complaints"], str(row["value"])))


def ping_pong(complaints: list[dict]) -> dict:
    """Complaints bounced between departments (transfers >= PING_PONG_MIN_TRANSFERS)."""
    bounced = [c for c in complaints if c["transfers"] >= PING_PONG_MIN_TRANSFERS]
    by_category: dict[str, int] = defaultdict(int)
    for c in bounced:
        by_category[c["category"]] += 1
    return {
        "bounced": len(bounced),
        "share": round(len(bounced) / len(complaints), 4) if complaints else 0.0,
        "by_category": dict(sorted(by_category.items(), key=lambda kv: -kv[1])),
    }


def summary(complaints: list[dict]) -> dict:
    closed = [c for c in complaints if c["status"] == "closed"]
    flagged = false_closures(complaints)
    return {
        "complaints": len(complaints),
        "closed": len(closed),
        "repeats": len(repeat_ids(complaints)),
        "repeat_rate": round(repeat_rate(complaints), 4),
        "false_closures": len(flagged),
        "false_closure_rate": round(len(flagged) / len(closed), 4) if closed else 0.0,
        "duplicates": len(duplicate_ids(complaints)),
        "ping_pong": ping_pong(complaints),
    }


def main() -> None:
    path = sys.argv[1] if len(sys.argv) > 1 else "data/raw.json"
    complaints = load_complaints(path)
    report = summary(complaints)
    report["top_wards"] = group_repeat_rates(complaints, "ward", min_size=10)[:3]
    report["top_closure_remarks"] = group_repeat_rates(complaints, "closure_remark", min_size=10)[:3]
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()

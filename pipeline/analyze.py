"""Deterministic cluster analysis. No AI: every number shown in Taproot is computed here.

Clusters are category x ward groups (plus a citywide rollup per large category) that contain
at least one re-filing or ping-pong ticket (a citywide rollup identical to one ward is dropped), ranked by repeat rate. Output: data/outputs/analysis.json.

Usage: python pipeline/analyze.py [data/raw.json] [data/outputs/analysis.json]
"""
from __future__ import annotations

import json
import sys
from collections import Counter, defaultdict
from datetime import datetime
from pathlib import Path
from statistics import median

import metrics

WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
MIN_CLUSTER = 8
MIN_CATEGORY_WIDE = 20
MAX_CLUSTERS = 14
PING_PONG_SHARE = 0.5  # clusters mostly bounced between departments are always kept
MAX_PAIRS = 15
MAX_REMARKS = 6
GROUPING_MIN_SIZE = 5


def days_between(start: str, end: str) -> float:
    return (datetime.fromisoformat(end) - datetime.fromisoformat(start)).total_seconds() / 86400


def refile_map(complaints: list[dict]) -> dict[str, dict]:
    """Map each re-filing id to its closest earlier closed complaint: {closed, days}."""
    by_id = {c["id"]: c for c in complaints}
    best: dict[str, dict] = {}
    for closed_id, refiled_id in metrics.repeat_links(complaints):
        days = days_between(by_id[closed_id]["closed_at"], by_id[refiled_id]["filed_at"])
        if refiled_id not in best or days < best[refiled_id]["days"]:
            best[refiled_id] = {"closed": closed_id, "days": days}
    return best


def cluster_members(complaints: list[dict], cluster: dict) -> list[dict]:
    """Complaints belonging to a cluster dict (ward None means all wards)."""
    return [
        c for c in complaints
        if c["category"] == cluster["category"] and cluster["ward"] in (None, c["ward"])
    ]


def _rate(part: int, whole: int) -> float:
    return round(part / whole, 4) if whole else 0.0


def _signals(items: list[dict], closed: list[dict], refiles: dict) -> dict:
    """Facts about when and how a cluster's complaints arrive and close. Clues, not proof of a cause."""
    n = len(items)
    filed = [datetime.fromisoformat(c["filed_at"]) for c in items]
    hours = Counter(d.hour for d in filed)
    start = max(range(23), key=lambda h: (hours[h] + hours[h + 1], hours[h], -h))
    remark = Counter(c["closure_remark"] for c in closed).most_common(1)
    gaps = [refiles[c["id"]]["days"] for c in items if c["id"] in refiles]
    citizens = Counter(c["citizen_id"] for c in items)
    return {
        "weekdays": [{"day": WEEKDAYS[d], "share": _rate(k, n)} for d, k in Counter(d.weekday() for d in filed).most_common(2)],
        "hour_window": f"{start:02d}:00-{start + 2:02d}:00",
        "hour_window_share": _rate(hours[start] + hours[start + 1], n),
        "closed_day_14_16_share": _rate(sum(1 for c in closed if 14 <= days_between(c["filed_at"], c["closed_at"]) <= 16), len(closed)),
        "median_days_to_refile": round(median(gaps), 1) if gaps else None,
        "top_remark": {"remark": remark[0][0], "share": _rate(remark[0][1], len(closed))} if remark else None,
        "multi_filer_share": _rate(sum(1 for v in citizens.values() if v > 1), len(citizens)),
    }


def _build_cluster(category: str, ward: int | None, items: list[dict], refiles: dict, refiled_closed: set) -> dict:
    repeats = [c for c in items if c["id"] in refiles]
    closed = [c for c in items if c["status"] == "closed"]
    pairs = sorted(
        ({"closed": refiles[c["id"]]["closed"], "refiled": c["id"], "days": round(refiles[c["id"]]["days"], 1)} for c in repeats),
        key=lambda p: (p["days"], p["refiled"]),
    )
    remark_stats: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    for c in closed:
        remark_stats[c["closure_remark"]][0] += 1
        remark_stats[c["closure_remark"]][1] += c["id"] in refiled_closed
    remarks = sorted(
        ({"remark": r, "closed": n, "refiled": f, "refile_rate": _rate(f, n)} for r, (n, f) in remark_stats.items()),
        key=lambda x: (-x["closed"], x["remark"]),
    )[:MAX_REMARKS]
    months: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    repeat_ids = {c["id"] for c in repeats}
    for c in items:
        month = c["filed_at"][:7]
        months[month][0] += 1
        months[month][1] += c["id"] in repeat_ids
    transfers = [c["transfers"] for c in items]
    return {
        "category": category,
        "ward": ward,
        "label": f"{category}, Ward {ward}" if ward is not None else f"{category}, all wards",
        "dept": Counter(c["dept_filed"] for c in items).most_common(1)[0][0],
        "complaints": len(items),
        "repeats": len(repeats),
        "repeat_rate": _rate(len(repeats), len(items)),
        "false_closures": sum(1 for c in closed if c["id"] in refiled_closed),
        "bounced": sum(1 for t in transfers if t >= metrics.PING_PONG_MIN_TRANSFERS),
        "avg_transfers": round(sum(transfers) / len(transfers), 2),
        "max_transfers": max(transfers),
        "median_days_to_close": round(median(days_between(c["filed_at"], c["closed_at"]) for c in closed), 1) if closed else None,
        "open": len(items) - len(closed),
        "signals": _signals(items, closed, refiles),
        "remarks": remarks,
        "pairs": pairs[:MAX_PAIRS],
        "monthly": [{"month": m, "complaints": n, "repeats": r, "repeat_rate": _rate(r, n)} for m, (n, r) in sorted(months.items())],
    }


def build_clusters(complaints: list[dict]) -> list[dict]:
    refiles = refile_map(complaints)
    refiled_closed = {v["closed"] for v in refiles.values()}
    by_ward: dict[tuple, list[dict]] = defaultdict(list)
    by_category: dict[str, list[dict]] = defaultdict(list)
    for c in complaints:
        by_ward[(c["category"], c["ward"])].append(c)
        by_category[c["category"]].append(c)
    built = [_build_cluster(cat, ward, items, refiles, refiled_closed) for (cat, ward), items in by_ward.items() if len(items) >= MIN_CLUSTER]
    built += [_build_cluster(cat, None, items, refiles, refiled_closed) for cat, items in by_category.items() if len(items) >= MIN_CATEGORY_WIDE]
    ward_sizes = {(c["category"], c["complaints"]) for c in built if c["ward"] is not None}
    built = [c for c in built if (c["repeats"] > 0 or c["bounced"] > 0) and (c["ward"] is not None or (c["category"], c["complaints"]) not in ward_sizes)]
    built.sort(key=lambda c: (-c["repeat_rate"], -c["complaints"], c["label"]))
    keep = built[:MAX_CLUSTERS]
    keep += [c for c in built[MAX_CLUSTERS:] if c["bounced"] / c["complaints"] >= PING_PONG_SHARE]
    built = keep
    for i, cluster in enumerate(built, 1):
        cluster["id"] = f"C{i:02d}"
    return built


def what_if(complaints: list[dict], cluster: dict, repeat_ids: set[str]) -> dict:
    """Counterfactual arithmetic for one cluster. Not a forecast: nothing here predicts what a fix would achieve.

    ceiling:   every re-filing in the cluster disappears (the closures had held).
    benchmark: the cluster re-files at the rate of all complaints outside it.
    """
    members = {c["id"] for c in cluster_members(complaints, cluster)}
    total, n, size = len(complaints), len(repeat_ids & members), len(members)
    outside = total - size
    bench = (len(repeat_ids) - n) / outside if outside else 0.0
    avoidable = max(0, n - round(bench * size))
    return {
        "repeats": n,
        "share_of_all_repeats": _rate(n, len(repeat_ids)),
        "benchmark_rate": round(bench, 4),
        "avoidable_vs_benchmark": avoidable,
        "citywide_rate_now": _rate(len(repeat_ids), total),
        "citywide_rate_at_ceiling": _rate(len(repeat_ids) - n, total),
        "citywide_rate_at_benchmark": _rate(len(repeat_ids) - avoidable, total),
    }


def ping_pong_cases(complaints: list[dict], as_of: str) -> list[dict]:
    cases = []
    for c in complaints:
        if c["transfers"] < metrics.PING_PONG_MIN_TRANSFERS:
            continue
        end = c["closed_at"] or as_of
        cases.append({
            "id": c["id"], "category": c["category"], "ward": c["ward"], "dept_filed": c["dept_filed"],
            "transfers": c["transfers"], "status": c["status"], "days": round(days_between(c["filed_at"], end), 1),
        })
    return sorted(cases, key=lambda x: (-x["transfers"], -x["days"], x["id"]))


def false_closure_rows(complaints: list[dict]) -> list[dict]:
    by_id = {c["id"]: c for c in complaints}
    rows = []
    for fc in metrics.false_closures(complaints):
        c = by_id[fc["id"]]
        rows.append({
            "id": fc["id"], "refiled_by": fc["refiled_by"], "days_to_refile": fc["days_to_refile"],
            "category": c["category"], "ward": c["ward"], "dept_filed": c["dept_filed"],
            "closure_remark": c["closure_remark"], "closed_at": c["closed_at"],
        })
    return sorted(rows, key=lambda r: (r["days_to_refile"], r["id"]))


def analyze(raw: dict) -> dict:
    complaints = raw["complaints"]
    window = raw["meta"]["window"]
    as_of = f"{window['end']}T23:59+05:30"
    clusters = build_clusters(complaints)
    repeat_ids = set(refile_map(complaints))
    for cluster in clusters:
        cluster["what_if"] = what_if(complaints, cluster, repeat_ids)
    return {
        "meta": {"synthetic": True, "window": window, "complaints": len(complaints), "generator": "pipeline/analyze.py"},
        "summary": metrics.summary(complaints),
        "clusters": clusters,
        "groupings": {dim: metrics.group_repeat_rates(complaints, dim, GROUPING_MIN_SIZE) for dim in metrics.GROUP_DIMENSIONS},
        "false_closures": false_closure_rows(complaints),
        "ping_pong_cases": ping_pong_cases(complaints, as_of),
    }


def main() -> None:
    src = Path(sys.argv[1] if len(sys.argv) > 1 else "data/raw.json")
    dst = Path(sys.argv[2] if len(sys.argv) > 2 else "data/outputs/analysis.json")
    result = analyze(json.loads(src.read_text(encoding="utf-8")))
    dst.parent.mkdir(parents=True, exist_ok=True)
    dst.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(f"wrote {dst} ({dst.stat().st_size} bytes, {len(result['clusters'])} clusters)")


if __name__ == "__main__":
    main()

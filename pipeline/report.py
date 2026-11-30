"""One-page Markdown brief for the grievance officer, built from the same JSON the app reads.

Everything numeric comes from analysis.json. Model text is included only if causes.json exists, and is labelled as such.
Usage: python pipeline/report.py [--top 5]   ->   data/outputs/brief.md
"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

OUT = Path("data/outputs")


def pct(x: float) -> str:
    return f"{x * 100:.1f}%"


def build_brief(analysis: dict, causes: dict, top: int = 5) -> str:
    s, meta = analysis["summary"], analysis["meta"]
    lines = [
        "# Taproot brief: find the cause, not the complaint",
        "",
        f"Synthetic data: {meta['complaints']} complaints, {meta['window']['start']} to {meta['window']['end']}. No real citizens.",
        "",
        f"- Repeat-complaint rate: **{pct(s['repeat_rate'])}** ({s['repeats']} complaints re-file a closed one within 30 days)",
        f"- False closures: **{s['false_closures']}** of {s['closed']} closed tickets ({pct(s['false_closure_rate'])})",
        f"- Bounced between departments (3+ transfers): **{s['ping_pong']['bounced']}** ({pct(s['ping_pong']['share'])})",
        "",
        f"## Top {min(top, len(analysis['clusters']))} clusters by repeat rate",
    ]
    for c in analysis["clusters"][:top]:
        w = c.get("what_if") or {}
        lines += [
            "",
            f"### {c['id']} {c['label']}",
            f"- {c['repeats']} of {c['complaints']} complaints are re-filings ({pct(c['repeat_rate'])}); {c['false_closures']} closed tickets were re-filed.",
        ]
        if w:
            lines.append(
                f"- Share of all city re-filings: {pct(w['share_of_all_repeats'])}. If none re-filed the city rate would be "
                f"{pct(w['citywide_rate_at_ceiling'])}. (Arithmetic on recorded data, not a forecast.)"
            )
        found = causes.get(c["id"])
        if not found:
            lines.append("- AI root cause and prevention: not generated yet.")
            continue
        best = found["hypotheses"][0]
        lines.append(f"- AI root-cause hypothesis (confidence {best['confidence']:.2f}, cites {', '.join(best['evidence_ids'])}): {best['hypothesis']}")
        p = found.get("prevention")
        if p:
            lines.append(f"- AI prevention action: {p['action']} Owner: {p['owner_role']}. Deadline: {p['deadline_days']} days. Success metric: {p['success_metric']}.")
    lines += ["", "Hypotheses are AI-generated and checked in code only for cited IDs and format. Treat them as leads to verify."]
    return "\n".join(lines) + "\n"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--top", type=int, default=5)
    args = parser.parse_args()
    analysis = json.loads((OUT / "analysis.json").read_text(encoding="utf-8"))
    path = OUT / "causes.json"
    causes = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    (OUT / "brief.md").write_text(build_brief(analysis, causes, args.top), encoding="utf-8")
    print(f"wrote {OUT / 'brief.md'}")


if __name__ == "__main__":
    main()

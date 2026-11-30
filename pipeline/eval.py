"""Eval: compare what Taproot found with the planted causes. This is the only script that reads ground truth.

1. Cluster match (deterministic): for each planted cause, the cluster with the best F1 against that
   cause's complaints. Reports precision (cluster members with that cause) and recall (cause complaints in cluster).
2. Citation precision (needs causes.json): share of evidence IDs cited by that cluster's hypotheses
   that truly belong to the planted cause. Hypothesis wording is printed for a human to judge; it is not auto-scored.

Usage: python pipeline/eval.py
"""
from __future__ import annotations

import json
from pathlib import Path

import analyze
import metrics

OUT = Path("data/outputs")


def _f1(p: float, r: float) -> float:
    return 2 * p * r / (p + r) if p + r else 0.0


def match_clusters(complaints: list[dict], clusters: list[dict], labels: dict[str, str]) -> dict[str, dict]:
    result = {}
    for cause in sorted({v for v in labels.values() if v != "NONE"}):
        truth = {i for i, v in labels.items() if v == cause}
        best = {"cluster": None, "precision": 0.0, "recall": 0.0, "f1": 0.0}
        for cluster in clusters:
            members = {c["id"] for c in analyze.cluster_members(complaints, cluster)}
            hit = len(members & truth)
            p, r = hit / len(members), hit / len(truth)
            if _f1(p, r) > best["f1"]:
                best = {"cluster": cluster["id"], "precision": round(p, 3), "recall": round(r, 3), "f1": round(_f1(p, r), 3)}
        result[cause] = best
    return result


def citation_precision(causes: dict, matches: dict, labels: dict[str, str]) -> dict[str, dict]:
    out = {}
    for cause, m in matches.items():
        found = causes.get(m["cluster"])
        if not found:
            continue
        cited = [i for h in found["hypotheses"] for i in h["evidence_ids"]]
        correct = sum(1 for i in cited if labels.get(i) == cause)
        out[cause] = {"cited": len(cited), "correct": correct, "precision": round(correct / len(cited), 3) if cited else 0.0,
                      "top_hypothesis": found["hypotheses"][0]["hypothesis"]}
    return out


def judgement_scores(judgements: dict, false_closures: list[dict], labels: dict[str, str]) -> dict:
    """Score S6. A closure that sits on a planted cause really was not fixed, so 'addressed: false' should land there.

    precision: of closures judged not addressed, the share whose complaint has a planted cause.
    recall:    of flagged closures with a planted cause, the share judged not addressed.
    """
    judged = [f["id"] for f in false_closures if f["id"] in judgements]
    not_addressed = [i for i in judged if not judgements[i]["addressed"]]
    planted = [i for i in judged if labels.get(i, "NONE") != "NONE"]
    hit = sum(1 for i in not_addressed if labels.get(i, "NONE") != "NONE")
    return {
        "judged": len(judged), "judged_not_addressed": len(not_addressed), "planted_among_judged": len(planted),
        "precision": round(hit / len(not_addressed), 3) if not_addressed else 0.0,
        "recall": round(hit / len(planted), 3) if planted else 0.0,
    }


def main() -> None:
    truth = json.loads(Path("data/ground_truth.json").read_text(encoding="utf-8"))
    complaints = metrics.load_complaints("data/raw.json")
    analysis = json.loads((OUT / "analysis.json").read_text(encoding="utf-8"))
    matches = match_clusters(complaints, analysis["clusters"], truth["labels"])
    report = {"cluster_match": matches}
    causes_path = OUT / "causes.json"
    if causes_path.exists():
        report["citation_precision"] = citation_precision(json.loads(causes_path.read_text(encoding="utf-8")), matches, truth["labels"])
    else:
        report["citation_precision"] = "causes.json not found: run llm_stages.py first"
    judgements_path = OUT / "closure_judgements.json"
    if judgements_path.exists():
        report["closure_judgement"] = judgement_scores(json.loads(judgements_path.read_text(encoding="utf-8")), analysis["false_closures"], truth["labels"])
    else:
        report["closure_judgement"] = "closure_judgements.json not found: run llm_stages.py --closures first"
    (OUT / "eval.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()

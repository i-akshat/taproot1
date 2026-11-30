"""Gemini stages S3-S6. Reads analysis.json and raw.json, never ground_truth.json.

S3 root-cause hypotheses (temp 0.3) -> S4 self-critique (0.3) -> S5 prevention (0.3), per cluster.
S6 judges whether each flagged closure remark addressed the complaint (temp 0).
Outputs are cached: data/outputs/causes.json and data/outputs/closure_judgements.json.

Needs GEMINI_API_KEY and GEMINI_MODEL (the current Flash model name from AI Studio).
Usage: python pipeline/llm_stages.py [--only C01] [--closures] [--force]
"""
from __future__ import annotations

import argparse
import json
import os
import time
import urllib.error
import urllib.request
from pathlib import Path

import analyze
import metrics
from validate import validate_hypotheses, validate_judgements, validate_prevention

ENDPOINT = "https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
OUT_DIR = Path("data/outputs")
MAX_SAMPLE = 60
MAX_OUTPUT_TOKENS = 8192  # includes any thinking tokens
JUDGE_BATCH = 30
PAUSE = 4  # seconds between calls, to stay inside free-tier rate limits
RETRY_CODES = {429, 500, 503}
STYLE = "Reply with strict JSON only. Use only the complaint IDs given. Be specific about the process that failed."


def parse_json(text: str) -> object:
    """Parse model text as JSON, tolerating a Markdown code fence around it."""
    text = text.strip()
    if text.startswith("```"):
        text = text.split("\n", 1)[1].rsplit("```", 1)[0]
    return json.loads(text)


def thinking_config(model: str) -> dict | None:
    """Keep thinking small: maxOutputTokens counts thinking tokens too, so default thinking can cut the JSON short.

    Gemini 3.x takes thinkingLevel, Gemini 2.5 takes thinkingBudget (sending the wrong one is a 400).
    """
    if "gemini-3" in model:
        return {"thinkingLevel": "low"}
    if "gemini-2.5" in model:
        return {"thinkingBudget": 0}
    return None


def build_body(prompt: str, temperature: float, model: str) -> dict:
    config = {"temperature": temperature, "responseMimeType": "application/json", "maxOutputTokens": MAX_OUTPUT_TOKENS}
    thinking = thinking_config(model)
    if thinking:
        config["thinkingConfig"] = thinking
    return {"contents": [{"parts": [{"text": prompt}]}], "generationConfig": config}


def call_json(prompt: str, temperature: float) -> object:
    model = os.environ["GEMINI_MODEL"]
    request = urllib.request.Request(
        ENDPOINT.format(model=model),
        data=json.dumps(build_body(prompt, temperature, model)).encode(),
        headers={"Content-Type": "application/json", "x-goog-api-key": os.environ["GEMINI_API_KEY"]},
    )
    for attempt in range(5):
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                reply = json.load(response)
            break
        except urllib.error.HTTPError as err:
            if err.code in RETRY_CODES and attempt < 4:
                time.sleep(min(5 * 2**attempt, 60))
                continue
            # Fail fast with the API's own message (bad key, unknown model, quota) instead of retrying blindly.
            detail = err.read().decode("utf-8", "replace")[:300]
            raise RuntimeError(f"Gemini API HTTP {err.code}: {detail}") from err
    parts = reply["candidates"][0]["content"]["parts"]
    return parse_json("".join(p.get("text", "") for p in parts if not p.get("thought")))


def ask(prompt: str, temperature: float, check):
    """Call, validate, retry once on any failure."""
    last: Exception | None = None
    for _ in range(2):
        try:
            result = check(call_json(prompt, temperature))
            time.sleep(PAUSE)
            return result
        except (ValueError, KeyError, IndexError, json.JSONDecodeError, urllib.error.URLError) as err:
            last = err
    raise RuntimeError(f"LLM stage failed after retry: {last}")


def sample(complaints: list[dict], cluster: dict) -> list[dict]:
    """Re-filings and false closures first, then the rest, capped at MAX_SAMPLE."""
    members = analyze.cluster_members(complaints, cluster)
    flagged = metrics.repeat_ids(members) | {fc["id"] for fc in metrics.false_closures(members)}
    members.sort(key=lambda c: (c["id"] not in flagged, c["id"]))
    return sorted(members[:MAX_SAMPLE], key=lambda c: c["id"])


def render(complaints: list[dict]) -> str:
    return "\n".join(
        f"{c['id']} | filed {c['filed_at']} | closed {c['closed_at'] or 'no'} | transfers {c['transfers']} "
        f"| dept {c['dept_filed']} | remark: {c['closure_remark'] or '-'} | text: {c['text']}"
        for c in complaints
    )


def analyse_cluster(cluster: dict, complaints: list[dict]) -> dict:
    rows = sample(complaints, cluster)
    ids = {c["id"] for c in rows}
    data = render(rows)
    shape = '{"hypotheses":[{"hypothesis":str,"evidence_ids":[str],"confidence":0-1,"what_would_disprove_it":str}]}'
    s3 = ask(
        f"Grievance cluster '{cluster['label']}'. Why do these complaints recur? Give exactly 3 distinct "
        f"root-cause hypotheses about the service-delivery process, each citing complaint IDs.\n{STYLE}\n"
        f"Schema: {shape}\n{data}",
        0.3, lambda d: validate_hypotheses(d, ids),
    )
    s4 = ask(
        f"Try to disprove each hypothesis using only this data. Revise or downgrade confidence, keep evidence_ids that "
        f"still support it, and add a 'critique' string. {STYLE}\nSchema: same as input plus critique.\n"
        f"Hypotheses: {json.dumps(s3)}\n{data}",
        0.3, lambda d: validate_hypotheses(d, ids, require_critique=True),
    )
    best = max(s4, key=lambda h: h["confidence"])
    s5 = ask(
        f"Propose one prevention action so this cause stops generating complaints. No invented percentages; effect is qualitative. "
        f"{STYLE}\nSchema: {{\"action\":str,\"owner_role\":str,\"deadline_days\":int,\"success_metric\":str,\"expected_effect\":str}}\n"
        f"Cluster: {cluster['label']}. Cause: {best['hypothesis']}",
        0.3, validate_prevention,
    )
    return {"hypotheses": sorted(s4, key=lambda h: -h["confidence"]), "prevention": s5, "sample_size": len(rows)}


def judge_closures(complaints: list[dict], flagged: list[dict]) -> dict[str, dict]:
    by_id = {c["id"]: c for c in complaints}
    out: dict[str, dict] = {}
    for start in range(0, len(flagged), JUDGE_BATCH):
        batch = flagged[start:start + JUDGE_BATCH]
        lines = "\n".join(
            f"{f['id']} | complaint: {by_id[f['id']]['text']} | closure remark: {f['closure_remark']} | "
            f"re-filed {f['days_to_refile']} days later: {by_id[f['refiled_by']]['text']}"
            for f in batch
        )
        prompt = (
            "For each closed ticket, judge whether the closure remark actually addressed the citizen's complaint. "
            f"{STYLE}\nSchema: {{\"judgements\":[{{\"id\":str,\"addressed\":bool,\"reason\":str}}]}}\n{lines}"
        )
        out.update(ask(prompt, 0, lambda d, ids={f["id"] for f in batch}: validate_judgements(d, ids)))
    return out


def load(path: Path) -> dict:
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--only")
    parser.add_argument("--closures", action="store_true")
    parser.add_argument("--force", action="store_true")
    parser.add_argument("--dry-run", action="store_true", help="show what would be sent, call nothing")
    args = parser.parse_args()
    complaints = metrics.load_complaints("data/raw.json")
    analysis = json.loads((OUT_DIR / "analysis.json").read_text(encoding="utf-8"))
    if args.dry_run:
        for cluster in analysis["clusters"]:
            rows = sample(complaints, cluster)
            print(f"{cluster['id']} {cluster['label']}: {len(rows)} complaints would be sent\n{render(rows[:2])}\n")
        return
    if args.closures:
        path = OUT_DIR / "closure_judgements.json"
        done = {} if args.force else load(path)
        todo = [f for f in analysis["false_closures"] if f["id"] not in done]
        done.update(judge_closures(complaints, todo))
        path.write_text(json.dumps(done, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"judged {len(todo)} closures")
        return
    path = OUT_DIR / "causes.json"
    causes = {} if args.force else load(path)
    for cluster in analysis["clusters"]:
        if cluster["id"] in causes or (args.only and cluster["id"] != args.only):
            continue
        causes[cluster["id"]] = analyse_cluster(cluster, complaints)
        path.write_text(json.dumps(causes, ensure_ascii=False, indent=1), encoding="utf-8")
        print(f"{cluster['id']} {cluster['label']}: done")


if __name__ == "__main__":
    main()

"""Strict validators for LLM output. Anything that fails raises ValueError (callers retry once)."""
from __future__ import annotations

import re

MAX_DEADLINE_DAYS = 365


def _text(obj: dict, key: str) -> str:
    value = obj.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"'{key}' must be a non-empty string")
    return value.strip()


def validate_hypotheses(data: object, allowed_ids: set[str], require_critique: bool = False) -> list[dict]:
    """Check schema, drop evidence ids that are not in the input, drop hypotheses left with none."""
    if not isinstance(data, dict) or not isinstance(data.get("hypotheses"), list) or not data["hypotheses"]:
        raise ValueError("expected {'hypotheses': [...]} with at least one item")
    cleaned = []
    for item in data["hypotheses"]:
        if not isinstance(item, dict):
            raise ValueError("hypothesis must be an object")
        confidence = item.get("confidence")
        if isinstance(confidence, bool) or not isinstance(confidence, (int, float)) or not 0 <= confidence <= 1:
            raise ValueError("'confidence' must be a number from 0 to 1")
        ids = item.get("evidence_ids")
        if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
            raise ValueError("'evidence_ids' must be a list of strings")
        kept = [i for i in dict.fromkeys(ids) if i in allowed_ids]
        entry = {
            "hypothesis": _text(item, "hypothesis"),
            "confidence": round(float(confidence), 2),
            "evidence_ids": kept,
            "dropped_ids": sum(1 for i in ids if i not in allowed_ids),
            "what_would_disprove_it": _text(item, "what_would_disprove_it"),
        }
        if require_critique:
            entry["critique"] = _text(item, "critique")
        if kept:
            cleaned.append(entry)
    if not cleaned:
        raise ValueError("no hypothesis cites an evidence id present in the input")
    return cleaned


def validate_prevention(data: object) -> dict:
    if not isinstance(data, dict):
        raise ValueError("prevention must be an object")
    days = data.get("deadline_days")
    if isinstance(days, bool) or not isinstance(days, int) or not 1 <= days <= MAX_DEADLINE_DAYS:
        raise ValueError("'deadline_days' must be an integer from 1 to 365")
    result = {k: _text(data, k) for k in ("action", "owner_role", "success_metric", "expected_effect")}
    if re.search(r"\d\s*%", result["expected_effect"]):
        raise ValueError("expected_effect must be qualitative: no invented percentages")
    result["deadline_days"] = days
    return result


def validate_judgements(data: object, allowed_ids: set[str]) -> dict[str, dict]:
    """Map closed-ticket id -> {addressed, reason}; unknown ids are dropped."""
    if not isinstance(data, dict) or not isinstance(data.get("judgements"), list):
        raise ValueError("expected {'judgements': [...]}")
    out: dict[str, dict] = {}
    for item in data["judgements"]:
        if not isinstance(item, dict) or not isinstance(item.get("addressed"), bool):
            raise ValueError("each judgement needs a boolean 'addressed'")
        if item.get("id") in allowed_ids:
            out[item["id"]] = {"addressed": item["addressed"], "reason": _text(item, "reason")}
    if not out:
        raise ValueError("no judgement refers to an id present in the input")
    return out

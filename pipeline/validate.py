"""Strict validators for LLM output. Anything that fails raises ValueError (callers retry once)."""
from __future__ import annotations

import re

MAX_DEADLINE_DAYS = 365
MAX_TEXT = 1200  # a runaway reply must not flood the UI
# "30%", "30 %", "30 percent", "30 per cent": any invented figure for an effect is rejected
PERCENT = re.compile(r"\d\s*(%|percent|per\s*cent)", re.IGNORECASE)


def _resolver(allowed_ids: set[str]):
    """Models sometimes pad or re-case ids ('g-0042 '). Map such a reply back to the real id, or to '' if unknown."""
    lookup = {a.upper(): a for a in allowed_ids}
    return lambda value: lookup.get(value.strip().upper(), "") if isinstance(value, str) else ""


def _text(obj: dict, key: str) -> str:
    value = obj.get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"'{key}' must be a non-empty string")
    value = value.strip()
    if len(value) > MAX_TEXT:
        raise ValueError(f"'{key}' is longer than {MAX_TEXT} characters")
    return value


def validate_hypotheses(
    data: object,
    allowed_ids: set[str],
    require_critique: bool = False,
    expected_count: int | None = None,
) -> list[dict]:
    """Check schema, drop evidence ids that are not in the input, drop hypotheses left with none."""
    if not isinstance(data, dict) or not isinstance(data.get("hypotheses"), list) or not data["hypotheses"]:
        raise ValueError("expected {'hypotheses': [...]} with at least one item")
    resolve = _resolver(allowed_ids)
    cleaned: list[dict] = []
    seen: set[str] = set()
    for item in data["hypotheses"]:
        if not isinstance(item, dict):
            raise ValueError("hypothesis must be an object")
        confidence = item.get("confidence")
        if isinstance(confidence, bool) or not isinstance(confidence, (int, float)) or not 0 <= confidence <= 1:
            raise ValueError("'confidence' must be a number from 0 to 1")
        ids = item.get("evidence_ids")
        if not isinstance(ids, list) or not all(isinstance(i, str) for i in ids):
            raise ValueError("'evidence_ids' must be a list of strings")
        unique = list(dict.fromkeys(i.strip().upper() for i in ids))  # 'g-1' and 'G-1 ' are one citation
        kept = [resolve(i) for i in unique if resolve(i)]
        entry = {
            "hypothesis": _text(item, "hypothesis"),
            "confidence": round(float(confidence), 2),
            "evidence_ids": kept,
            "dropped_ids": sum(1 for i in unique if not resolve(i)),
            "what_would_disprove_it": _text(item, "what_would_disprove_it"),
        }
        if require_critique:
            entry["critique"] = _text(item, "critique")
        if kept and entry["hypothesis"].casefold() not in seen:
            seen.add(entry["hypothesis"].casefold())
            cleaned.append(entry)
    if not cleaned:
        raise ValueError("no hypothesis cites an evidence id present in the input")
    if expected_count is not None and len(cleaned) != expected_count:
        raise ValueError(f"expected {expected_count} distinct supported hypotheses, got {len(cleaned)}")
    return cleaned


def count_unknown_ids(data: dict, allowed_ids: set[str]) -> int:
    """Cited ids (de-duplicated per hypothesis) that are not in the input. Call on data validate_hypotheses accepted.

    Counted on the raw reply, so hypotheses that were thrown out for citing nothing real are included.
    """
    resolve = _resolver(allowed_ids)
    return sum(1 for item in data["hypotheses"] for i in dict.fromkeys(x.strip().upper() for x in item["evidence_ids"]) if not resolve(i))


def validate_prevention(data: object) -> dict:
    if not isinstance(data, dict):
        raise ValueError("prevention must be an object")
    days = data.get("deadline_days")
    if isinstance(days, float) and days.is_integer():  # JSON 30.0 is still thirty days
        days = int(days)
    if isinstance(days, bool) or not isinstance(days, int) or not 1 <= days <= MAX_DEADLINE_DAYS:
        raise ValueError("'deadline_days' must be an integer from 1 to 365")
    result = {k: _text(data, k) for k in ("action", "owner_role", "success_metric", "expected_effect")}
    if PERCENT.search(result["expected_effect"]):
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
        key = _resolver(allowed_ids)(item.get("id"))
        if key:
            out[key] = {"addressed": item["addressed"], "reason": _text(item, "reason")}
    if not out:
        raise ValueError("no judgement refers to an id present in the input")
    return out

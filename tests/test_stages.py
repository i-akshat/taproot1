import io
import json
import os
import re
import urllib.error
from pathlib import Path
from unittest.mock import patch

import pytest

import analyze
import llm_stages
import metrics
from validate import validate_prevention

ROOT = Path(__file__).resolve().parents[1]
RAW = json.loads((ROOT / "data" / "raw.json").read_text(encoding="utf-8"))
COMPLAINTS = RAW["complaints"]
CLUSTER = analyze.analyze(RAW)["clusters"][0]


def fake_llm(prompt, temperature):
    ids = re.findall(r"G-\d{4}", prompt)
    if "Give exactly 3" in prompt:
        return {"hypotheses": [{"hypothesis": "h", "confidence": 0.6, "evidence_ids": ids[:3] + ["G-9999"], "what_would_disprove_it": "d"}]}
    if "Try to disprove" in prompt:
        return {"hypotheses": [{"hypothesis": "h2", "confidence": 0.4, "evidence_ids": ids[:2], "what_would_disprove_it": "d", "critique": "c"}]}
    return {"action": "a", "owner_role": "o", "deadline_days": 10, "success_metric": "m", "expected_effect": "fewer re-filings"}


def test_cluster_analysis_runs_end_to_end_with_a_fake_model():
    with patch.object(llm_stages, "call_json", fake_llm), patch.object(llm_stages, "PAUSE", 0):
        out = llm_stages.analyse_cluster(CLUSTER, COMPLAINTS)
    sample_ids = {c["id"] for c in llm_stages.sample(COMPLAINTS, CLUSTER)}
    assert out["hypotheses"][0]["critique"] == "c"
    assert out["hypotheses"][0]["evidence_ids"] and set(out["hypotheses"][0]["evidence_ids"]) <= sample_ids
    assert out["prevention"]["deadline_days"] == 10


def test_ask_retries_once_then_succeeds():
    calls = []

    def flaky(prompt, temperature):
        calls.append(1)
        return {} if len(calls) == 1 else {"action": "a", "owner_role": "o", "deadline_days": 5, "success_metric": "m", "expected_effect": "e"}

    with patch.object(llm_stages, "call_json", flaky), patch.object(llm_stages, "PAUSE", 0):
        assert llm_stages.ask("p", 0, validate_prevention)["deadline_days"] == 5
    assert len(calls) == 2


def test_ask_gives_up_after_one_retry():
    with patch.object(llm_stages, "call_json", lambda p, t: {}), patch.object(llm_stages, "PAUSE", 0):
        with pytest.raises(RuntimeError):
            llm_stages.ask("p", 0, validate_prevention)


def test_parse_json_tolerates_code_fences():
    assert llm_stages.parse_json('```json\n{"a": 1}\n```') == {"a": 1}
    assert llm_stages.parse_json('{"a": 1}') == {"a": 1}


def test_sample_is_capped_flagged_first_and_never_contains_ground_truth():
    rows = llm_stages.sample(COMPLAINTS, CLUSTER)
    members = analyze.cluster_members(COMPLAINTS, CLUSTER)
    flagged = metrics.repeat_ids(members) | {fc["id"] for fc in metrics.false_closures(members)}
    assert len(rows) <= llm_stages.MAX_SAMPLE
    if len(flagged) >= llm_stages.MAX_SAMPLE:
        assert all(c["id"] in flagged for c in rows)
    truth = json.loads((ROOT / "data" / "ground_truth.json").read_text(encoding="utf-8"))
    text = llm_stages.render(rows)
    assert "ground_truth" not in text and not any(key in text for key in truth["causes"])


def test_thinking_config_matches_the_model_generation():
    assert llm_stages.thinking_config("gemini-3.8-flash") == {"thinkingLevel": "low"}
    assert llm_stages.thinking_config("gemini-2.5-flash") == {"thinkingBudget": 0}
    assert llm_stages.thinking_config("something-else") is None


def test_request_body_asks_for_json_and_limits_thinking():
    body = llm_stages.build_body("hello", 0.3, "gemini-3.8-flash")
    config = body["generationConfig"]
    assert config["responseMimeType"] == "application/json"
    assert config["thinkingConfig"] == {"thinkingLevel": "low"}
    assert config["maxOutputTokens"] == llm_stages.MAX_OUTPUT_TOKENS
    assert "thinkingConfig" not in llm_stages.build_body("hello", 0, "other-model")["generationConfig"]
    assert body["contents"][0]["parts"][0]["text"] == "hello"


class FakeResponse(io.BytesIO):
    def __enter__(self):
        return self

    def __exit__(self, *exc):
        return False


def test_call_json_reads_the_reply_and_skips_thought_parts():
    reply = {"candidates": [{"content": {"parts": [{"text": "ignored", "thought": True}, {"text": '{"ok": true}'}]}}]}
    env = {"GEMINI_MODEL": "gemini-3.8-flash", "GEMINI_API_KEY": "test-key"}
    with patch.dict(os.environ, env), patch("urllib.request.urlopen", lambda req, timeout: FakeResponse(json.dumps(reply).encode())):
        assert llm_stages.call_json("p", 0) == {"ok": True}


def test_call_json_fails_fast_with_the_api_error_message():
    error = urllib.error.HTTPError("u", 404, "Not Found", {}, io.BytesIO(b'{"error": "model not found"}'))

    def boom(req, timeout):
        raise error

    env = {"GEMINI_MODEL": "bad-model", "GEMINI_API_KEY": "test-key"}
    with patch.dict(os.environ, env), patch("urllib.request.urlopen", boom):
        with pytest.raises(RuntimeError) as info:
            llm_stages.call_json("p", 0)
    assert "404" in str(info.value) and "model not found" in str(info.value)

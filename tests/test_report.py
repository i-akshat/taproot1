import json
from pathlib import Path

import analyze
import report

RAW = json.loads((Path(__file__).resolve().parents[1] / "data" / "raw.json").read_text(encoding="utf-8"))
ANALYSIS = analyze.analyze(RAW)


def test_brief_without_ai_output_says_so_and_states_the_headline_numbers():
    text = report.build_brief(ANALYSIS, {}, top=3)
    assert f"{ANALYSIS['summary']['repeats']} complaints re-file" in text
    assert text.count("### ") == 3 and text.count("not generated yet") == 3
    assert "Arithmetic on recorded data, not a forecast" in text


def test_brief_includes_labelled_ai_text_when_present():
    top = ANALYSIS["clusters"][0]
    causes = {top["id"]: {"hypotheses": [{"hypothesis": "Pump clash", "confidence": 0.8, "evidence_ids": ["G-0031"]}],
                          "prevention": {"action": "Shift the pump start.", "owner_role": "EE", "deadline_days": 30, "success_metric": "m"}}}
    text = report.build_brief(ANALYSIS, causes, top=1)
    assert "AI root-cause hypothesis (confidence 0.80, cites G-0031): Pump clash" in text
    assert "Deadline: 30 days" in text and "AI-generated" in text

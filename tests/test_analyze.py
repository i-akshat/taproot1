import json
from pathlib import Path

import pytest

import analyze
from validate import validate_hypotheses, validate_judgements, validate_prevention

RAW = Path(__file__).resolve().parents[1] / "data" / "raw.json"


def make(i, filed, closed=None, category="Water supply", ward=7, citizen="C-a", transfers=0, remark="Supply restored."):
    return {
        "id": f"G-{i:04d}", "filed_at": f"{filed}T09:00+05:30", "channel": "call", "language": "english", "text": "t",
        "category": category, "ward": ward, "dept_filed": "Water Supply", "citizen_id": citizen,
        "status": "closed" if closed else "open", "closed_at": f"{closed}T09:00+05:30" if closed else None,
        "closure_remark": remark if closed else None, "transfers": transfers,
    }


def fixture():
    items = [make(1, "2026-09-01", "2026-09-02"), make(2, "2026-09-05", "2026-09-06"), make(3, "2026-09-10")]
    items += [make(10 + i, f"2026-09-{10 + i}", citizen=f"C-{i}") for i in range(7)]
    return items


def test_clusters_rank_by_repeat_rate_and_pairs_are_real():
    clusters = analyze.build_clusters(fixture())
    top = clusters[0]
    assert top["id"] == "C01" and top["repeats"] == 2 and top["complaints"] == 10
    assert top["pairs"][0] == {"closed": "G-0001", "refiled": "G-0002", "days": 3.0}
    assert top["false_closures"] == 2
    assert [c["repeat_rate"] for c in clusters] == sorted((c["repeat_rate"] for c in clusters), reverse=True)


def test_citywide_rollup_identical_to_one_ward_is_dropped():
    items = fixture() + [make(50 + i, "2026-09-20", ward=7, citizen=f"C-z{i}") for i in range(12)]
    assert [c["label"] for c in analyze.build_clusters(items)] == ["Water supply, Ward 7"]


def test_ping_pong_only_cluster_is_kept():
    items = [make(i, f"2026-09-{i:02d}", category="Drainage", ward=4, citizen=f"C-{i}", transfers=4) for i in range(1, 10)]
    clusters = analyze.build_clusters(items)
    assert clusters[0]["label"] == "Drainage, Ward 4" and clusters[0]["bounced"] == 9


def test_ping_pong_cluster_survives_the_cap():
    items = []
    for w in range(1, 20):
        items += [make(w * 100 + i, f"2026-09-{i + 1:02d}", f"2026-09-{i + 2:02d}", ward=w, citizen="C-same") for i in range(8)]
    items += [make(5000 + i, f"2026-09-{i + 1:02d}", category="Drainage", ward=4, citizen=f"C-{i}", transfers=4) for i in range(9)]
    assert "Drainage, Ward 4" in [c["label"] for c in analyze.build_clusters(items)]


def test_cluster_without_repeats_is_dropped():
    items = [make(i, f"2026-09-{i:02d}", citizen=f"C-{i}") for i in range(1, 12)]
    assert analyze.build_clusters(items) == []


def test_cluster_members_respects_ward_scope():
    items = fixture() + [make(99, "2026-09-20", ward=2)]
    assert len(analyze.cluster_members(items, {"category": "Water supply", "ward": 7})) == 10
    assert len(analyze.cluster_members(items, {"category": "Water supply", "ward": None})) == 11


def test_real_data_surfaces_water_ward7_first_and_leaks_no_ground_truth():
    result = analyze.analyze(json.loads(RAW.read_text(encoding="utf-8")))
    assert result["clusters"][0]["label"] == "Water supply, Ward 7"
    assert "ground_truth" not in json.dumps(result)
    assert result["summary"]["false_closures"] == len(result["false_closures"])


def test_hypotheses_drop_unknown_ids_and_reject_all_unknown():
    good = {"hypotheses": [{"hypothesis": "h", "confidence": 0.7, "evidence_ids": ["G-1", "G-X", "G-1"], "what_would_disprove_it": "d"}]}
    out = validate_hypotheses(good, {"G-1"})
    assert out[0]["evidence_ids"] == ["G-1"] and out[0]["dropped_ids"] == 1
    with pytest.raises(ValueError):
        validate_hypotheses(good, {"G-2"})


@pytest.mark.parametrize("bad", [None, {}, {"hypotheses": []}, {"hypotheses": [{"hypothesis": "h"}]}])
def test_hypotheses_schema_rejected(bad):
    with pytest.raises(ValueError):
        validate_hypotheses(bad, {"G-1"})


def test_critique_required_when_asked():
    item = {"hypothesis": "h", "confidence": 0.5, "evidence_ids": ["G-1"], "what_would_disprove_it": "d"}
    with pytest.raises(ValueError):
        validate_hypotheses({"hypotheses": [item]}, {"G-1"}, require_critique=True)


def test_prevention_rejects_invented_percentages_and_bad_deadlines():
    ok = {"action": "a", "owner_role": "o", "deadline_days": 14, "success_metric": "m", "expected_effect": "fewer re-filings"}
    assert validate_prevention(ok)["deadline_days"] == 14
    with pytest.raises(ValueError):
        validate_prevention({**ok, "expected_effect": "cuts repeats by 40%"})
    with pytest.raises(ValueError):
        validate_prevention({**ok, "deadline_days": 0})


def test_judgements_keep_only_known_ids():
    data = {"judgements": [{"id": "G-1", "addressed": False, "reason": "generic"}, {"id": "G-9", "addressed": True, "reason": "x"}]}
    assert list(validate_judgements(data, {"G-1"})) == ["G-1"]


def test_eval_matches_best_cluster_and_scores_citations():
    import eval as ev
    items = fixture()
    labels = {c["id"]: "CAUSE" for c in items[:3]}
    labels.update({c["id"]: "NONE" for c in items[3:]})
    clusters = analyze.build_clusters(items)
    match = ev.match_clusters(items, clusters, labels)["CAUSE"]
    assert match["cluster"] == "C01" and match["recall"] == 1.0 and match["precision"] == 0.3
    causes = {"C01": {"hypotheses": [{"hypothesis": "h", "evidence_ids": ["G-0001", "G-0010"]}]}}
    cite = ev.citation_precision(causes, {"CAUSE": match}, labels)["CAUSE"]
    assert cite["precision"] == 0.5


def test_signals_capture_when_and_how_complaints_arrive():
    items = []
    for i in range(6):
        c = make(i, "2026-09-07", "2026-09-22", citizen=f"C-{i % 3}")
        c["filed_at"] = "2026-09-07T06:30+05:30"
        items.append(c)
    s = analyze._signals(items, [c for c in items if c["status"] == "closed"], {})
    assert s["weekdays"][0] == {"day": "Mon", "share": 1.0}
    assert s["hour_window"] == "06:00-08:00" and s["hour_window_share"] == 1.0
    assert s["closed_day_14_16_share"] == 1.0 and s["median_days_to_refile"] is None
    assert s["multi_filer_share"] == 1.0 and s["top_remark"]["share"] == 1.0


def test_what_if_is_consistent_arithmetic_on_a_small_fixture():
    items = fixture()
    analysis = analyze.analyze({"complaints": items, "meta": {"window": {"start": "2026-09-01", "end": "2026-09-30"}}})
    w = analysis["clusters"][0]["what_if"]
    assert w["repeats"] == 2 and w["share_of_all_repeats"] == 1.0
    assert w["citywide_rate_now"] == 0.2 and w["citywide_rate_at_ceiling"] == 0.0
    assert w["benchmark_rate"] == 0.0 and w["avoidable_vs_benchmark"] == 2


def test_what_if_on_the_shipped_data_never_exceeds_the_ceiling_or_the_cluster():
    analysis = analyze.analyze(json.loads(RAW.read_text(encoding="utf-8")))
    for c in analysis["clusters"]:
        w = c["what_if"]
        assert w["repeats"] == c["repeats"]
        assert 0 <= w["avoidable_vs_benchmark"] <= c["repeats"]
        assert w["citywide_rate_at_ceiling"] <= w["citywide_rate_at_benchmark"] <= w["citywide_rate_now"]


def test_shipped_analysis_json_is_exactly_what_the_pipeline_produces():
    shipped = json.loads((RAW.parent / "outputs" / "analysis.json").read_text(encoding="utf-8"))
    assert analyze.analyze(json.loads(RAW.read_text(encoding="utf-8"))) == shipped, "run: python pipeline/analyze.py"

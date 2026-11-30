"""Tests for pipeline/metrics.py: repeat rate, false closures, duplicates, groupings."""
import json
from functools import lru_cache

import generate_data as gd
import metrics
import templates as tpl


def c(cid, filed, closed=None, citizen="C-1", category="Streetlight", ward=3, remark="Fixed.", transfers=0, dept="Electricity"):
    """Build a minimal complaint dict (IST timestamps)."""
    return {
        "id": cid, "filed_at": f"{filed}+05:30", "citizen_id": citizen, "category": category, "ward": ward,
        "dept_filed": dept, "transfers": transfers, "status": "closed" if closed else "open",
        "closed_at": f"{closed}+05:30" if closed else None,
        "closure_remark": remark if closed else None,
    }


# ---- repeat definition ------------------------------------------------
def test_refiling_after_closure_within_30_days_is_a_repeat():
    data = [c("A", "2026-10-01T10:00", "2026-10-03T10:00"), c("B", "2026-10-13T09:00")]
    assert metrics.repeat_ids(data) == {"B"}
    assert metrics.repeat_rate(data) == 0.5


def test_refiling_after_more_than_30_days_is_not_a_repeat():
    data = [c("A", "2026-10-01T10:00", "2026-10-03T10:00"), c("B", "2026-11-05T09:00")]
    assert metrics.repeat_ids(data) == set()


def test_refiling_before_closure_is_not_a_repeat():
    data = [c("A", "2026-10-01T10:00", "2026-10-10T10:00"), c("B", "2026-10-05T09:00")]
    assert metrics.repeat_ids(data) == set()


def test_different_citizen_category_or_ward_is_not_a_repeat():
    first = c("A", "2026-10-01T10:00", "2026-10-03T10:00")
    for other in (
        c("B", "2026-10-10T09:00", citizen="C-2"),
        c("B", "2026-10-10T09:00", category="Garbage"),
        c("B", "2026-10-10T09:00", ward=4),
    ):
        assert metrics.repeat_ids([first, other]) == set()


def test_open_complaint_cannot_be_refiled():
    data = [c("A", "2026-10-01T10:00"), c("B", "2026-10-20T09:00")]
    assert metrics.repeat_ids(data) == set()


def test_chain_of_refilings_counts_each_refiling():
    data = [
        c("A", "2026-10-01T10:00", "2026-10-02T10:00"),
        c("B", "2026-10-05T10:00", "2026-10-06T10:00"),
        c("D", "2026-10-09T10:00"),
    ]
    assert metrics.repeat_ids(data) == {"B", "D"}


def test_empty_input_gives_zero_rate_and_empty_lists():
    assert metrics.repeat_rate([]) == 0.0
    assert metrics.false_closures([]) == []
    assert metrics.summary([])["repeat_rate"] == 0.0


# ---- false closures ---------------------------------------------------
def test_false_closure_reports_the_closed_ticket_and_days_to_refile():
    data = [c("A", "2026-10-01T10:00", "2026-10-03T10:00"), c("B", "2026-10-13T11:00")]
    assert metrics.false_closures(data) == [{"id": "A", "refiled_by": "B", "days_to_refile": 10}]


def test_false_closure_keeps_the_earliest_refiling():
    data = [
        c("A", "2026-10-01T10:00", "2026-10-03T10:00"),
        c("B", "2026-10-20T10:00"),
        c("D", "2026-10-08T10:00"),
    ]
    found = metrics.false_closures(data)
    assert len(found) == 1 and found[0]["refiled_by"] == "D" and found[0]["days_to_refile"] == 5


def test_summary_false_closure_rate_uses_closed_complaints_as_denominator():
    data = [
        c("A", "2026-10-01T10:00", "2026-10-03T10:00"),
        c("B", "2026-10-13T11:00"),
        c("X", "2026-10-02T10:00", "2026-10-04T10:00", citizen="C-9"),
    ]
    s = metrics.summary(data)
    assert s["closed"] == 2 and s["false_closures"] == 1 and s["false_closure_rate"] == 0.5


# ---- duplicates -------------------------------------------------------
def test_same_day_resend_while_open_is_a_duplicate_not_a_repeat():
    data = [c("A", "2026-10-01T10:00", "2026-10-05T10:00"), c("B", "2026-10-01T10:10")]
    assert metrics.duplicate_ids(data) == {"B"}
    assert metrics.repeat_ids(data) == set()


def test_refiling_after_closure_is_not_a_duplicate():
    data = [c("A", "2026-10-01T10:00", "2026-10-01T15:00"), c("B", "2026-10-03T10:00")]
    assert metrics.duplicate_ids(data) == set()


# ---- groupings --------------------------------------------------------
def test_group_repeat_rates_sorts_highest_first_and_labels_open_remarks():
    data = [
        c("A", "2026-10-01T10:00", "2026-10-03T10:00", ward=3),
        c("B", "2026-10-13T11:00", ward=3),
        c("X", "2026-10-02T10:00", "2026-10-04T10:00", citizen="C-9", ward=5, remark="Done."),
    ]
    by_ward = metrics.group_repeat_rates(data, "ward")
    assert [row["value"] for row in by_ward] == [3, 5]
    assert by_ward[0] == {"value": 3, "complaints": 2, "repeats": 1, "repeat_rate": 0.5}
    remarks = {row["value"] for row in metrics.group_repeat_rates(data, "closure_remark")}
    assert "(open)" in remarks


def test_group_repeat_rates_min_size_and_invalid_dimension():
    data = [c("A", "2026-10-01T10:00", "2026-10-03T10:00"), c("B", "2026-10-13T11:00")]
    assert metrics.group_repeat_rates(data, "ward", min_size=3) == []
    try:
        metrics.group_repeat_rates(data, "citizen_id")
    except ValueError:
        return
    raise AssertionError("expected ValueError for an unsupported dimension")


def test_ping_pong_counts_complaints_with_three_or_more_transfers():
    data = [
        c("A", "2026-10-01T10:00", category="Drainage", transfers=4),
        c("B", "2026-10-01T10:00", category="Drainage", transfers=3, citizen="C-2"),
        c("D", "2026-10-01T10:00", category="Garbage", transfers=2, citizen="C-3"),
    ]
    result = metrics.ping_pong(data)
    assert result["bounced"] == 2 and result["by_category"] == {"Drainage": 2}
    assert result["share"] == round(2 / 3, 4)


# ---- on the generated dataset ----------------------------------------
@lru_cache(maxsize=1)
def generated():
    rows = gd.generate(gd.DEFAULT_SEED)
    raw = [{k: v for k, v in r.items() if k != "ground_truth_cause"} for r in rows]
    return raw, {r["id"]: r["ground_truth_cause"] for r in rows}


def test_planted_causes_repeat_far_more_than_background_noise():
    raw, truth = generated()
    repeats = metrics.repeat_ids(raw)
    rate = {}
    for cause in (tpl.C1, tpl.C2, tpl.C4, tpl.C5, tpl.NONE):
        ids = [c["id"] for c in raw if truth[c["id"]] == cause]
        rate[cause] = sum(i in repeats for i in ids) / len(ids)
    assert rate[tpl.NONE] < 0.10
    for cause in (tpl.C1, tpl.C2, tpl.C4, tpl.C5):
        assert rate[cause] > 0.25


def test_ping_pong_is_concentrated_in_the_drainage_category():
    raw, _ = generated()
    result = metrics.ping_pong(raw)
    assert result["bounced"] >= 80
    assert next(iter(result["by_category"])) == "Drainage"


def test_ward7_has_the_highest_repeat_rate_among_larger_wards():
    raw, _ = generated()
    top = metrics.group_repeat_rates(raw, "ward", min_size=30)[0]
    assert top["value"] == 7


def test_summary_is_json_serialisable_and_consistent():
    raw, _ = generated()
    s = json.loads(json.dumps(metrics.summary(raw)))
    assert s["complaints"] == 700
    assert abs(s["repeats"] / 700 - s["repeat_rate"]) < 1e-3
    assert 0 < s["false_closure_rate"] < 1


def test_closure_judgement_scores_against_planted_causes():
    import eval as ev

    flagged = [{"id": "G-1"}, {"id": "G-2"}, {"id": "G-3"}, {"id": "G-4"}]
    labels = {"G-1": "C1", "G-2": "C1", "G-3": "NONE", "G-4": "C2"}
    verdicts = {"G-1": {"addressed": False}, "G-2": {"addressed": True}, "G-3": {"addressed": False}}  # G-4 never judged
    out = ev.judgement_scores(verdicts, flagged, labels)
    assert out == {"judged": 3, "judged_not_addressed": 2, "planted_among_judged": 2, "precision": 0.5, "recall": 0.5}
    assert ev.judgement_scores({}, flagged, labels)["precision"] == 0.0

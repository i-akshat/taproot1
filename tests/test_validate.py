import pytest

from validate import count_unknown_ids, validate_hypotheses, validate_judgements, validate_prevention

IDS = {"G-0001", "G-0002", "G-0003"}


def hyp(**over):
    base = {"hypothesis": "h", "confidence": 0.5, "evidence_ids": ["G-0001"], "what_would_disprove_it": "d"}
    return {"hypotheses": [{**base, **over}]}


def test_ids_with_padding_or_wrong_case_resolve_to_the_real_id():
    out = validate_hypotheses(hyp(evidence_ids=[" g-0001 ", "G-0002", "g-0002"]), IDS)
    assert out[0]["evidence_ids"] == ["G-0001", "G-0002"]
    assert out[0]["dropped_ids"] == 0


def test_distinct_unknown_ids_are_each_counted_once():
    reply = hyp(evidence_ids=["G-0001", "G-9001", "g-9001", "G-9002"])
    assert validate_hypotheses(reply, IDS)[0]["dropped_ids"] == 2
    assert count_unknown_ids(reply, IDS) == 2


def test_duplicate_hypotheses_are_collapsed():
    reply = {"hypotheses": hyp()["hypotheses"] * 2 + hyp(hypothesis="H")["hypotheses"]}
    assert len(validate_hypotheses(reply, IDS)) == 1


@pytest.mark.parametrize("confidence", [True, -0.1, 1.5, "0.5", None])
def test_confidence_must_be_a_number_from_zero_to_one(confidence):
    with pytest.raises(ValueError):
        validate_hypotheses(hyp(confidence=confidence), IDS)


def test_runaway_text_is_rejected():
    with pytest.raises(ValueError):
        validate_hypotheses(hyp(hypothesis="x" * 5000), IDS)


def test_critique_is_required_only_when_asked():
    validate_hypotheses(hyp(), IDS)
    with pytest.raises(ValueError):
        validate_hypotheses(hyp(), IDS, require_critique=True)


PREVENTION = {"action": "a", "owner_role": "o", "deadline_days": 30, "success_metric": "m", "expected_effect": "fewer re-filings"}


@pytest.mark.parametrize("effect", ["cuts repeats by 40%", "down 40 %", "a 40 percent drop", "40 per cent fewer", "40PERCENT"])
def test_every_spelling_of_an_invented_percentage_is_rejected(effect):
    with pytest.raises(ValueError):
        validate_prevention({**PREVENTION, "expected_effect": effect})


def test_qualitative_effect_and_whole_float_deadline_are_accepted():
    out = validate_prevention({**PREVENTION, "deadline_days": 30.0, "expected_effect": "Ward 4 filings should fall"})
    assert out["deadline_days"] == 30 and isinstance(out["deadline_days"], int)


@pytest.mark.parametrize("days", [0, 366, 2.5, "30", True, None])
def test_deadline_must_be_a_whole_number_of_days_in_range(days):
    with pytest.raises(ValueError):
        validate_prevention({**PREVENTION, "deadline_days": days})


def test_judgements_accept_padded_ids_and_drop_unknown_ones():
    reply = {"judgements": [{"id": " g-0001", "addressed": True, "reason": "r"}, {"id": "G-7777", "addressed": False, "reason": "r"}]}
    assert validate_judgements(reply, IDS) == {"G-0001": {"addressed": True, "reason": "r"}}


@pytest.mark.parametrize("reply", [None, {}, {"judgements": [{"id": "G-0001", "addressed": "yes", "reason": "r"}]}, {"judgements": [{"id": "G-9", "addressed": True, "reason": "r"}]}])
def test_judgements_reject_malformed_or_unrelated_replies(reply):
    with pytest.raises(ValueError):
        validate_judgements(reply, IDS)


def test_hypothesis_validator_enforces_expected_distinct_count():
    from validate import validate_hypotheses
    item = {"hypothesis": "one", "confidence": 0.5, "evidence_ids": ["G-1"], "what_would_disprove_it": "new evidence", "critique": "alternative"}
    with pytest.raises(ValueError, match="expected 3 distinct"):
        validate_hypotheses({"hypotheses": [item]}, {"G-1"}, require_critique=True, expected_count=3)

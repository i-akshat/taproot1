"""Tests for pipeline/generate_data.py: schema, planted causes, determinism, privacy."""
import json
import re
from collections import Counter
from datetime import datetime
from functools import lru_cache

import generate_data as gd
import templates as tpl

FIELDS = {
    "id", "filed_at", "channel", "language", "text", "category", "ward", "dept_filed",
    "citizen_id", "status", "closed_at", "closure_remark", "transfers", "ground_truth_cause",
}


@lru_cache(maxsize=1)
def rows():
    return gd.generate(gd.DEFAULT_SEED)


def of_cause(cause):
    return [r for r in rows() if r["ground_truth_cause"] == cause]


def test_total_count_and_unique_sequential_ids():
    ids = [r["id"] for r in rows()]
    assert len(ids) == 700
    assert ids == [f"G-{n:04d}" for n in range(1, 701)]


def test_every_row_has_exactly_the_schema_fields():
    for r in rows():
        assert set(r) == FIELDS


def test_planted_cause_counts_match_targets():
    counts = Counter(r["ground_truth_cause"] for r in rows())
    assert dict(counts) == tpl.TARGETS
    for cause in (tpl.C1, tpl.C2, tpl.C3, tpl.C4, tpl.C5):
        assert counts[cause] >= 30


def test_noise_share_is_about_a_quarter():
    share = len(of_cause(tpl.NONE)) / len(rows())
    assert 0.20 <= share <= 0.30


def test_same_seed_is_deterministic_and_different_seed_differs():
    assert gd.generate(7) == gd.generate(7)
    assert gd.generate(7) != gd.generate(8)


def test_filing_dates_are_inside_the_90_day_window():
    for r in rows():
        filed = datetime.fromisoformat(r["filed_at"])
        assert gd.START <= filed <= gd.END


def test_closed_rows_are_consistent_with_open_rows():
    for r in rows():
        if r["status"] == "closed":
            assert r["closure_remark"]
            assert datetime.fromisoformat(r["closed_at"]) > datetime.fromisoformat(r["filed_at"])
            assert datetime.fromisoformat(r["closed_at"]) <= gd.END
        else:
            assert r["status"] == "open"
            assert r["closed_at"] is None and r["closure_remark"] is None


def test_rows_are_sorted_by_filing_time():
    stamps = [r["filed_at"] for r in rows()]
    assert stamps == sorted(stamps)


def test_water_cause_is_ward7_on_mondays_and_thursdays_in_the_morning():
    for r in of_cause(tpl.C1):
        filed = datetime.fromisoformat(r["filed_at"])
        assert r["ward"] == 7 and r["category"] in ("Water supply", "General")
        assert filed.weekday() in (0, 3)
        assert 6 <= filed.hour <= 8


def test_portal_autoclose_closes_on_day_15_in_the_midnight_batch():
    closed_rows = [r for r in of_cause(tpl.C2) if r["status"] == "closed"]
    assert len(closed_rows) > 50
    for r in closed_rows:
        filed = datetime.fromisoformat(r["filed_at"])
        closed = datetime.fromisoformat(r["closed_at"])
        assert (closed.date() - filed.date()).days == 15
        assert closed.hour == 0 and closed.minute <= 10
        assert r["closure_remark"] in tpl.PROFILES[tpl.C2]["remarks"]


def test_drainage_cause_is_ward4_with_three_to_five_transfers():
    for r in of_cause(tpl.C3):
        assert r["ward"] == 4
        assert 3 <= r["transfers"] <= 5
        assert r["dept_filed"] in ("Municipal Sanitation", "Roads and PWD")
    assert {r["dept_filed"] for r in of_cause(tpl.C3)} == {"Municipal Sanitation", "Roads and PWD"}


def test_streetlight_cause_is_ward3_and_fixed_quickly():
    for r in of_cause(tpl.C4):
        assert r["ward"] == 3
        if r["status"] == "closed":
            gap = datetime.fromisoformat(r["closed_at"]) - datetime.fromisoformat(r["filed_at"])
            assert 1 <= gap.days <= 4


def test_ration_cause_is_wards_9_and_10_closed_with_visit_the_office_remarks():
    for r in of_cause(tpl.C5):
        assert r["ward"] in (9, 10)
        if r["status"] == "closed":
            assert "office" in r["closure_remark"].lower() or "shop" in r["closure_remark"].lower()


def test_background_noise_never_uses_planted_wards_for_planted_categories():
    for r in of_cause(tpl.NONE):
        assert r["transfers"] <= 1
        if r["category"] == "Water leakage":
            assert r["ward"] != 7
        if r["category"] == "Ration shop":
            assert r["ward"] not in (9, 10)


def test_repeat_filers_exist_in_every_planted_cause():
    for cause in (tpl.C1, tpl.C2, tpl.C3, tpl.C4, tpl.C5):
        counts = Counter(r["citizen_id"] for r in of_cause(cause))
        assert sum(1 for n in counts.values() if n > 1) >= 5


def test_language_mix_includes_hinglish_english_and_devanagari():
    langs = Counter(r["language"] for r in rows())
    assert langs["hinglish"] > langs["english"] > langs["hindi"] > 0
    for r in rows():
        has_devanagari = bool(re.search("[\u0900-\u097f]", r["text"]))
        assert has_devanagari == (r["language"] == "hindi")


def test_no_unfilled_placeholders_or_empty_text():
    for r in rows():
        assert r["text"].strip()
        assert "{" not in r["text"] and "}" not in r["text"]


def test_some_complaints_contain_typos_and_duplicates_exist():
    clean = {t for p in list(tpl.PROFILES.values()) + tpl.NOISE_PROFILES for lang in p["first"].values() for t in lang}
    assert any(r["language"] != "hindi" and r["text"] not in clean for r in rows())
    pairs = Counter((r["citizen_id"], r["filed_at"][:10], r["category"]) for r in rows())
    assert any(n > 1 for n in pairs.values())


def test_citizen_ids_are_hashed_not_personal():
    for r in rows():
        assert re.fullmatch(r"C-[0-9a-f]{8}", r["citizen_id"])


def test_write_dataset_keeps_ground_truth_out_of_raw_file(tmp_path):
    gd.write_dataset(rows(), tmp_path, gd.DEFAULT_SEED)
    raw = json.loads((tmp_path / "raw.json").read_text(encoding="utf-8"))
    truth = json.loads((tmp_path / "ground_truth.json").read_text(encoding="utf-8"))
    assert raw["meta"]["synthetic"] is True
    assert len(raw["complaints"]) == 700
    assert all("ground_truth_cause" not in c for c in raw["complaints"])
    assert set(truth["labels"]) == {c["id"] for c in raw["complaints"]}
    assert set(truth["causes"]) == {tpl.C1, tpl.C2, tpl.C3, tpl.C4, tpl.C5}
    assert (tmp_path / "raw.json").stat().st_size < 1_000_000

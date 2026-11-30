"""Generate the synthetic Taproot grievance dataset (stdlib only, deterministic).

Writes two files so that ground truth can never leak into the AI pipeline:
  data/raw.json           complaints exactly as a helpline would hold them
  data/ground_truth.json  planted cause per complaint id, used only by the eval script

Usage: python pipeline/generate_data.py [--seed N] [--out DIR]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import random
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import templates as tpl

IST = timezone(timedelta(hours=5, minutes=30))
START = datetime(2026, 9, 1, tzinfo=IST)
END = datetime(2026, 11, 29, 23, 59, 59, tzinfo=IST)
DEFAULT_SEED = 20261201

LANGUAGES = ("hinglish", "english", "hindi")
LANGUAGE_WEIGHTS = (60, 28, 12)
CHANNELS = ("call", "web", "app", "walk-in")
CHANNEL_WEIGHTS = (45, 20, 20, 15)

DUPLICATE_RATE = 0.04      # same citizen re-sends the same complaint via another channel
MISTAG_RATE = 0.05         # operator tags the category as "General"
TYPO_RATE = 0.30
LOWERCASE_RATE = 0.15
PREFIX_RATE = 0.30
SUFFIX_RATE = 0.30
AGAIN_TEXT_RATE = 0.70     # refilings that reference the earlier closed complaint
REFILE_DECAY = 0.5         # chance of a further refile shrinks each time


@dataclass(frozen=True)
class Profile:
    """Behaviour and wording of one kind of complaint."""
    category: str
    depts: tuple
    wards: tuple
    weight: int
    first: dict
    again: dict | None
    remarks: list
    filed_hours: tuple
    filed_weekdays: tuple | None
    close_days: tuple
    close_hours: tuple
    batch_close: bool
    transfers: tuple
    p_open: float
    p_refile: float
    gap_days: tuple
    refile_weekdays: tuple | None


class Generator:
    def __init__(self, seed: int = DEFAULT_SEED):
        self.rng = random.Random(seed)
        self.rows: list[dict] = []
        self._count = {cause: 0 for cause in tpl.TARGETS}
        self._citizens = 0

    # ---- public -----------------------------------------------------
    def build(self) -> list[dict]:
        for cause in (tpl.C1, tpl.C2, tpl.C3, tpl.C4, tpl.C5):
            profile = Profile(**tpl.PROFILES[cause])
            while self._count[cause] < tpl.TARGETS[cause]:
                self._run_case(cause, profile)
        noise = [Profile(**p) for p in tpl.NOISE_PROFILES]
        weights = [p.weight for p in noise]
        while self._count[tpl.NONE] < tpl.TARGETS[tpl.NONE]:
            self._run_case(tpl.NONE, self.rng.choices(noise, weights)[0])
        self.rows.sort(key=lambda r: (r["filed_at"], r["citizen_id"]))
        for number, row in enumerate(self.rows, start=1):
            row["id"] = f"G-{number:04d}"
        return self.rows

    # ---- one citizen's case: first filing plus possible refilings ----
    def _run_case(self, cause: str, profile: Profile) -> None:
        rng = self.rng
        ward = rng.choice(profile.wards)
        language = rng.choices(LANGUAGES, LANGUAGE_WEIGHTS)[0]
        citizen = self._new_citizen()
        filed = self._first_filing_time(profile)
        refile, chance = False, profile.p_refile
        while True:
            closed = self._emit(cause, profile, citizen, ward, language, filed, refile)
            if closed is None or rng.random() >= chance:
                return
            filed = self._refile_time(profile, closed)
            if filed is None:
                return
            refile, chance = True, chance * REFILE_DECAY

    def _emit(self, cause, profile, citizen, ward, language, filed, refile):
        """Append one complaint (and maybe a duplicate). Return its closed_at or None."""
        if self._count[cause] >= tpl.TARGETS[cause]:
            return None
        row, closed = self._make_row(cause, profile, citizen, ward, language, filed, refile)
        self.rows.append(row)
        self._count[cause] += 1
        if self.rng.random() < DUPLICATE_RATE and self._count[cause] < tpl.TARGETS[cause]:
            self._emit_duplicate(cause, profile, row, ward, language, filed)
        return closed

    def _emit_duplicate(self, cause, profile, parent, ward, language, filed):
        later = filed.replace(minute=min(59, filed.minute + self.rng.randint(1, 15)))
        row, _ = self._make_row(cause, profile, parent["citizen_id"], ward, language, later, False)
        while row["channel"] == parent["channel"]:
            row["channel"] = self.rng.choices(CHANNELS, CHANNEL_WEIGHTS)[0]
        self.rows.append(row)
        self._count[cause] += 1

    def _make_row(self, cause, profile, citizen, ward, language, filed, refile):
        rng = self.rng
        closed, remark = self._closure(profile, filed)
        row = {
            "id": "",
            "filed_at": filed.isoformat(timespec="minutes"),
            "channel": rng.choices(CHANNELS, CHANNEL_WEIGHTS)[0],
            "language": language,
            "text": self._text(profile, language, ward, filed, refile),
            "category": "General" if rng.random() < MISTAG_RATE else profile.category,
            "ward": ward,
            "dept_filed": rng.choice(profile.depts),
            "citizen_id": citizen,
            "status": "closed" if closed else "open",
            "closed_at": closed.isoformat(timespec="minutes") if closed else None,
            "closure_remark": remark,
            "transfers": rng.randint(*profile.transfers),
            "ground_truth_cause": cause,
        }
        return row, closed

    # ---- timing -----------------------------------------------------
    def _first_filing_time(self, profile: Profile) -> datetime:
        days = (END.date() - START.date()).days + 1
        dates = [START.date() + timedelta(days=i) for i in range(days)]
        if profile.filed_weekdays:
            dates = [d for d in dates if d.weekday() in profile.filed_weekdays]
        return self._at(self.rng.choice(dates), profile.filed_hours)

    def _at(self, day: date, hours: tuple) -> datetime:
        return datetime(day.year, day.month, day.day, self.rng.randint(*hours), self.rng.randint(0, 59), tzinfo=IST)

    def _closure(self, profile: Profile, filed: datetime):
        rng = self.rng
        if rng.random() < profile.p_open:
            return None, None
        if profile.batch_close:
            # Portal batch job: runs just after midnight exactly N days later.
            closed = (filed + timedelta(days=profile.close_days[0])).replace(hour=0, minute=rng.randint(0, 10))
        else:
            closed = self._at(filed.date() + timedelta(days=rng.randint(*profile.close_days)), profile.close_hours)
        if closed > END:
            return None, None
        return closed, rng.choice(profile.remarks)

    def _refile_time(self, profile: Profile, closed: datetime):
        if profile.refile_weekdays:
            day = closed.date() + timedelta(days=1)
            while day.weekday() not in profile.refile_weekdays:
                day += timedelta(days=1)
        else:
            day = closed.date() + timedelta(days=self.rng.randint(*profile.gap_days))
        filed = self._at(day, profile.filed_hours)
        return filed if filed <= END else None

    # ---- wording ----------------------------------------------------
    def _text(self, profile, language, ward, filed, refile) -> str:
        rng = self.rng
        bank = profile.again if (refile and profile.again and rng.random() < AGAIN_TEXT_RATE) else profile.first
        colony = rng.choice(tpl.COLONIES[ward])
        text = rng.choice(bank[language]).format(
            colony=colony[1] if language == "hindi" else colony[0],
            ward=ward,
            time=rng.choice((6, 7)),
            dayhi=tpl.DAYS_HINGLISH[filed.weekday()],
        )
        if language != "hindi" and rng.random() < TYPO_RATE:
            text = self._typo(text)
        if language != "hindi" and rng.random() < LOWERCASE_RATE:
            text = text.lower()
        if rng.random() < PREFIX_RATE:
            text = rng.choice(tpl.PREFIXES[language]) + text
        if rng.random() < SUFFIX_RATE:
            text += rng.choice(tpl.SUFFIXES[language])
        return text

    def _typo(self, text: str) -> str:
        rng = self.rng
        words = text.split(" ")
        candidates = [i for i, w in enumerate(words) if len(w) >= 5 and w.isalpha()]
        for i in rng.sample(candidates, k=min(len(candidates), rng.choice((1, 2)))):
            w, j = words[i], rng.randrange(1, len(words[i]) - 2)
            words[i] = w[:j] + w[j + 1] + w[j] + w[j + 2:] if rng.random() < 0.5 else w[:j] + w[j + 1:]
        return " ".join(words)

    def _new_citizen(self) -> str:
        self._citizens += 1
        return "C-" + hashlib.sha256(f"taproot-citizen-{self._citizens}".encode()).hexdigest()[:8]


def generate(seed: int = DEFAULT_SEED) -> list[dict]:
    """Return all rows (including ground_truth_cause) for the given seed."""
    return Generator(seed).build()


def write_dataset(rows: list[dict], out_dir: Path, seed: int) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = {
        "synthetic": True,
        "note": "Entirely synthetic data. No real citizens, wards or complaints.",
        "generator": "pipeline/generate_data.py",
        "seed": seed,
        "window": {"start": START.date().isoformat(), "end": END.date().isoformat()},
        "count": len(rows),
    }
    raw = [{k: v for k, v in r.items() if k != "ground_truth_cause"} for r in rows]
    truth = {r["id"]: r["ground_truth_cause"] for r in rows}
    (out_dir / "raw.json").write_text(
        json.dumps({"meta": meta, "complaints": raw}, ensure_ascii=False, indent=1), encoding="utf-8")
    (out_dir / "ground_truth.json").write_text(
        json.dumps({"meta": meta, "causes": tpl.CAUSE_DESCRIPTIONS, "labels": truth}, ensure_ascii=False, indent=1),
        encoding="utf-8")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--seed", type=int, default=DEFAULT_SEED)
    parser.add_argument("--out", type=Path, default=Path("data"))
    args = parser.parse_args()
    rows = generate(args.seed)
    write_dataset(rows, args.out, args.seed)
    print(f"Wrote {len(rows)} complaints to {args.out}/raw.json and ground_truth.json")


if __name__ == "__main__":
    main()

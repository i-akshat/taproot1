"""Pre-submission checks for the PromptWars hard rules. Run before EVERY attempt (only 2 are allowed).

Checks: repo size under 10 MB, no secrets, one branch only, GitHub remote URL ending in .git,
required files, and complete, schema-valid AI outputs. Git checks are skipped when the folder is not a git repository.

Usage: python scripts/preflight.py [--root .]      Exit code 1 if any check fails.
"""
from __future__ import annotations

import argparse
import json
import re
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
from validate import count_unknown_ids, validate_hypotheses, validate_prevention  # noqa: E402

MAX_REPO_BYTES = 10 * 1024 * 1024
WARN_FILE_BYTES = 1024 * 1024
IGNORED_DIRS = {".git", "node_modules", "dist", ".netlify", "__pycache__", ".pytest_cache"}
SECRET_PATTERNS = {
    "Google API key": r"AIza[0-9A-Za-z_\-]{35}",
    "private key block": r"-----BEGIN [A-Z ]*PRIVATE KEY-----",
    "filled-in GEMINI_API_KEY": r"GEMINI_API_KEY\s*=\s*['\"]?[A-Za-z0-9_\-]{16,}",
}
REQUIRED_FILES = ("README.md", "netlify.toml", ".env.example", "package.json", "data/raw.json")
GITHUB_URL = re.compile(r"^https://github\.com/[\w.\-]+/[\w.\-]+\.git$")


@dataclass
class Check:
    name: str
    status: str  # pass | fail | warn | skip
    detail: str = ""


def project_files(root: Path):
    for path in root.rglob("*"):
        if path.is_file() and not (set(path.relative_to(root).parts) & IGNORED_DIRS):
            yield path


def git(root: Path, *args: str) -> str | None:
    """Run a git command; None if git is missing or the command fails."""
    try:
        done = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True, check=True)
    except (OSError, subprocess.CalledProcessError):
        return None
    return done.stdout.strip()


def is_repo(root: Path) -> bool:
    return git(root, "rev-parse", "--is-inside-work-tree") == "true"


def check_size(root: Path) -> Check:
    total = sum(f.stat().st_size for f in project_files(root))
    detail = f"{total / 1024:.0f} KB of {MAX_REPO_BYTES // 1024 // 1024} MB allowed (git history excluded)"
    return Check("Repository size under 10 MB", "pass" if total < MAX_REPO_BYTES else "fail", detail)


def check_large_files(root: Path) -> Check:
    big = [f"{f.relative_to(root)} ({f.stat().st_size // 1024} KB)" for f in project_files(root) if f.stat().st_size > WARN_FILE_BYTES]
    return Check("No file over 1 MB", "warn" if big else "pass", ", ".join(big))


def check_secrets(root: Path) -> Check:
    hits = []
    for path in project_files(root):
        if path.name == ".env" or path.stat().st_size > WARN_FILE_BYTES:
            continue
        try:
            text = path.read_text(encoding="utf-8")
        except (UnicodeDecodeError, OSError):
            continue
        hits += [f"{path.relative_to(root)}: {label}" for label, pattern in SECRET_PATTERNS.items() if re.search(pattern, text)]
    return Check("No secrets in files", "fail" if hits else "pass", "; ".join(hits))


def check_gitignore(root: Path) -> Check:
    path = root / ".gitignore"
    lines = {line.strip() for line in path.read_text(encoding="utf-8").splitlines()} if path.exists() else set()
    missing = [entry for entry in (".env", "node_modules/") if entry not in lines and entry.rstrip("/") not in lines]
    return Check(".gitignore covers .env and node_modules", "fail" if missing else "pass", ", ".join(missing))


def check_env_not_tracked(root: Path) -> Check:
    if not is_repo(root):
        return Check(".env is not committed", "skip", "not a git repository yet")
    tracked = git(root, "ls-files", ".env")
    return Check(".env is not committed", "fail" if tracked else "pass", ".env is tracked by git" if tracked else "")


def check_single_branch(root: Path) -> Check:
    if not is_repo(root):
        return Check("Exactly one branch", "skip", "not a git repository yet")
    refs = (git(root, "for-each-ref", "--format=%(refname)", "refs/heads", "refs/remotes") or "").splitlines()
    names = set()
    for ref in refs:
        name = re.sub(r"^refs/heads/|^refs/remotes/[^/]+/", "", ref)
        if name != "HEAD":
            names.add(name)
    if len(names) == 1:
        return Check("Exactly one branch", "pass", next(iter(names)))
    return Check("Exactly one branch", "fail", f"found {len(names)}: {', '.join(sorted(names)) or 'none (make a first commit)'}")


def check_remote(root: Path) -> Check:
    if not is_repo(root):
        return Check("GitHub URL ends in .git", "skip", "not a git repository yet")
    url = git(root, "remote", "get-url", "origin")
    if not url:
        return Check("GitHub URL ends in .git", "fail", "no 'origin' remote set")
    return Check("GitHub URL ends in .git", "pass" if GITHUB_URL.match(url) else "fail", f"submit exactly: {url if url.endswith('.git') else url + '.git'}")


def check_required_files(root: Path) -> Check:
    missing = [f for f in REQUIRED_FILES if not (root / f).exists()]
    return Check("Required files present", "fail" if missing else "pass", ", ".join(missing))


def check_ai_outputs(root: Path) -> Check:
    path = root / "data" / "outputs" / "causes.json"
    if not path.exists():
        return Check("Gemini root-cause outputs present", "fail", "data/outputs/causes.json is missing")
    try:
        causes = json.loads(path.read_text(encoding="utf-8"))
        analysis = json.loads((root / "data" / "outputs" / "analysis.json").read_text(encoding="utf-8"))
        raw = json.loads((root / "data" / "raw.json").read_text(encoding="utf-8"))
        clusters = {cluster["id"] for cluster in analysis["clusters"]}
        complaint_ids = {complaint["id"] for complaint in raw["complaints"]}
        if not isinstance(causes, dict):
            raise ValueError("the top level must be an object")
        missing = clusters - causes.keys()
        extra = causes.keys() - clusters
        if missing or extra:
            detail = []
            if missing:
                detail.append(f"missing clusters: {', '.join(sorted(missing))}")
            if extra:
                detail.append(f"unknown clusters: {', '.join(sorted(extra))}")
            raise ValueError("; ".join(detail))
        for cluster_id in sorted(clusters):
            entry = causes[cluster_id]
            if not isinstance(entry, dict):
                raise ValueError(f"{cluster_id} must be an object")
            hypotheses = entry.get("hypotheses")
            normalized = validate_hypotheses(
                {"hypotheses": hypotheses}, complaint_ids, require_critique=True, expected_count=3
            )
            if count_unknown_ids({"hypotheses": hypotheses}, complaint_ids):
                raise ValueError(f"{cluster_id} cites complaint IDs absent from the dataset")
            validate_prevention(entry.get("prevention"))
            if len(normalized) != len(hypotheses):
                raise ValueError(f"{cluster_id} contains duplicate or unsupported hypotheses")
    except (OSError, UnicodeError, json.JSONDecodeError, KeyError, TypeError, ValueError) as error:
        return Check("Gemini root-cause outputs present", "fail", f"invalid causes output: {error}")
    return Check("Gemini root-cause outputs present", "pass")


def run_checks(root: Path) -> list[Check]:
    return [fn(root) for fn in (
        check_size, check_large_files, check_secrets, check_gitignore, check_env_not_tracked,
        check_single_branch, check_remote, check_required_files, check_ai_outputs,
    )]


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--root", type=Path, default=Path("."))
    checks = run_checks(parser.parse_args().root.resolve())
    marks = {"pass": "PASS", "fail": "FAIL", "warn": "WARN", "skip": "SKIP"}
    for c in checks:
        print(f"[{marks[c.status]}] {c.name}" + (f": {c.detail}" if c.detail else ""))
    failed = [c for c in checks if c.status == "fail"]
    print(f"\n{len(failed)} failed" if failed else "\nAll hard-rule checks passed. Also open the live link in an incognito window.")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()

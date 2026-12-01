"""Tests for scripts/preflight.py using throwaway folders and real git repositories."""
import json
import subprocess
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import preflight as pf  # noqa: E402


def run_git(root, *args):
    subprocess.run(["git", "-c", "user.email=t@t.t", "-c", "user.name=t", *args], cwd=root, check=True, capture_output=True)


def make_repo(root):
    run_git(root, "init", "-b", "main")
    run_git(root, "commit", "--allow-empty", "-m", "first")


def test_size_passes_small_and_fails_over_the_limit(tmp_path):
    (tmp_path / "a.txt").write_text("hello")
    assert pf.check_size(tmp_path).status == "pass"
    big = tmp_path / "big.bin"
    with big.open("wb") as f:
        f.truncate(pf.MAX_REPO_BYTES + 1)
    assert pf.check_size(tmp_path).status == "fail"
    assert pf.check_large_files(tmp_path).status == "warn"


def test_size_ignores_node_modules_and_git_history(tmp_path):
    (tmp_path / "node_modules").mkdir()
    with (tmp_path / "node_modules" / "huge.bin").open("wb") as f:
        f.truncate(pf.MAX_REPO_BYTES * 2)
    assert pf.check_size(tmp_path).status == "pass"


def test_secret_scan_finds_keys_but_not_an_empty_env_example(tmp_path):
    (tmp_path / ".env.example").write_text("GEMINI_API_KEY=\nGEMINI_MODEL=\n")
    assert pf.check_secrets(tmp_path).status == "pass"
    (tmp_path / "leak.js").write_text("const key = '" + "AIza" + "A" * 35 + "';")
    result = pf.check_secrets(tmp_path)
    assert result.status == "fail" and "leak.js" in result.detail
    (tmp_path / "leak.js").unlink()
    (tmp_path / "notes.txt").write_text("GEMINI_API_KEY=" + "x" * 20)
    assert pf.check_secrets(tmp_path).status == "fail"


def test_gitignore_must_cover_env_and_node_modules(tmp_path):
    assert pf.check_gitignore(tmp_path).status == "fail"
    (tmp_path / ".gitignore").write_text(".env\nnode_modules/\n")
    assert pf.check_gitignore(tmp_path).status == "pass"


def test_required_files_and_ai_outputs(tmp_path):
    assert pf.check_required_files(tmp_path).status == "fail"
    for name in pf.REQUIRED_FILES:
        target = tmp_path / name
        target.parent.mkdir(parents=True, exist_ok=True)
        target.write_text("x")
    assert pf.check_required_files(tmp_path).status == "pass"
    assert pf.check_ai_outputs(tmp_path).status == "fail"
    write_valid_ai_outputs(tmp_path)
    assert pf.check_ai_outputs(tmp_path).status == "pass"


def write_valid_ai_outputs(root):
    outputs = root / "data" / "outputs"
    outputs.mkdir(parents=True, exist_ok=True)
    (root / "data" / "raw.json").write_text('{"complaints":[{"id":"G-0001"}]}', encoding="utf-8")
    (outputs / "analysis.json").write_text('{"clusters":[{"id":"C01"}]}', encoding="utf-8")
    hypothesis = {
        "hypothesis": "A testable service-process explanation.",
        "confidence": 0.5,
        "evidence_ids": ["G-0001"],
        "what_would_disprove_it": "A verified repair record.",
        "critique": "The sample may be incomplete.",
    }
    prevention = {
        "action": "Review repeat cases weekly.",
        "owner_role": "Ward officer",
        "deadline_days": 14,
        "success_metric": "Repeat cases in a matured cohort",
        "expected_effect": "Fewer repeat cases if the cause is addressed.",
    }
    entry = {"hypotheses": [hypothesis, {**hypothesis, "hypothesis": "A separate explanation."},
                            {**hypothesis, "hypothesis": "A third explanation."}], "prevention": prevention}
    (outputs / "causes.json").write_text(json.dumps({"C01": entry}), encoding="utf-8")


def test_ai_preflight_rejects_malformed_and_incomplete_outputs(tmp_path):
    write_valid_ai_outputs(tmp_path)
    causes = tmp_path / "data" / "outputs" / "causes.json"
    causes.write_text("not json", encoding="utf-8")
    assert pf.check_ai_outputs(tmp_path).status == "fail"
    causes.write_text('{"C01": {}}', encoding="utf-8")
    assert pf.check_ai_outputs(tmp_path).status == "fail"


def test_ai_preflight_rejects_missing_clusters_unknown_citations_and_bad_actions(tmp_path):
    write_valid_ai_outputs(tmp_path)
    causes = tmp_path / "data" / "outputs" / "causes.json"
    payload = json.loads(causes.read_text(encoding="utf-8"))
    payload["C02"] = payload["C01"]
    causes.write_text(json.dumps(payload), encoding="utf-8")
    assert pf.check_ai_outputs(tmp_path).status == "fail"
    del payload["C02"]
    payload["C01"]["hypotheses"][0]["evidence_ids"] = ["G-9999"]
    causes.write_text(json.dumps(payload), encoding="utf-8")
    assert pf.check_ai_outputs(tmp_path).status == "fail"
    payload["C01"]["hypotheses"][0]["evidence_ids"] = ["G-0001"]
    payload["C01"]["prevention"]["deadline_days"] = 0
    causes.write_text(json.dumps(payload), encoding="utf-8")
    assert pf.check_ai_outputs(tmp_path).status == "fail"


def test_git_checks_are_skipped_outside_a_repository(tmp_path):
    for check in (pf.check_single_branch, pf.check_remote, pf.check_env_not_tracked):
        assert check(tmp_path).status == "skip"


def test_single_branch_rule(tmp_path):
    make_repo(tmp_path)
    assert pf.check_single_branch(tmp_path).status == "pass"
    run_git(tmp_path, "branch", "feature")
    result = pf.check_single_branch(tmp_path)
    assert result.status == "fail" and "feature" in result.detail


def test_remote_url_must_be_github_and_end_in_dot_git(tmp_path):
    make_repo(tmp_path)
    assert pf.check_remote(tmp_path).status == "fail"
    run_git(tmp_path, "remote", "add", "origin", "https://github.com/akaj/taproot")
    result = pf.check_remote(tmp_path)
    assert result.status == "fail" and result.detail.endswith("taproot.git")
    run_git(tmp_path, "remote", "set-url", "origin", "https://github.com/akaj/taproot.git")
    assert pf.check_remote(tmp_path).status == "pass"


def test_committed_env_file_is_flagged(tmp_path):
    make_repo(tmp_path)
    (tmp_path / ".env").write_text("GEMINI_API_KEY=abc")
    assert pf.check_env_not_tracked(tmp_path).status == "pass"
    run_git(tmp_path, "add", "-f", ".env")
    assert pf.check_env_not_tracked(tmp_path).status == "fail"

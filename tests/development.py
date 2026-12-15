"""Local checks for the coordinator dashboard and one-shot review briefs."""
import json
from pathlib import Path
import shlex
import subprocess
import sys
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import preview, review, status


class Dashboard(unittest.TestCase):
    def test_chief_registry(self):
        ports = [port for _, port in preview.ROLES.values()]
        self.assertEqual(len(ports), len(set(ports)))
        self.assertEqual(status.store.ROLES, ("orchestrator", *preview.ROLES))
        self.assertNotIn("orchestrator", preview.ROLES)
        for role, (label, port) in preview.ROLES.items():
            self.assertRegex(role, r"^[a-z][a-z0-9-]*$")
            self.assertTrue(label and 1024 <= port <= 65535)

    def test_default_stays_local(self):
        with patch.object(status, "pull_requests") as github, \
             patch.object(status, "preview_status", return_value=("配信中", {"url": "SECRET"})):
            output = status.summary("main", ROOT)
            github.assert_not_called()
            self.assertIn("8791 配信中", output)
            self.assertNotIn("SECRET", output)

    def test_divergence(self):
        with patch.object(status, "git", side_effect=["3\t2", ""]):
            self.assertEqual(status.distance(ROOT, "main"), "+2/-3")
            self.assertEqual(status.distance(ROOT, "main"), "比較不可")

    def test_other_head(self):
        pr = dict(number=7, headRefOid="remote", statusCheckRollup=[{"conclusion": "SUCCESS"}])
        with patch.object(subprocess, "run", return_value=Mock(stdout=json.dumps([pr]))):
            result = status.pull_requests("feature/example", "local")
            self.assertIn("別のHEAD", result)
            self.assertIn("SUCCESS", result)

    def test_preview_liveness(self):
        marker = Mock()
        marker.read_text.return_value = json.dumps(dict(pid=123, url="game", menu="menu"))
        with patch.object(preview, "marker", return_value=marker), \
             patch.object(preview.os, "kill", side_effect=[None, PermissionError, ProcessLookupError]):
            self.assertEqual(preview.preview_status(ROOT)[0], "配信中")
            self.assertEqual(preview.preview_status(ROOT)[0], "稼働未確認")
            self.assertEqual(preview.preview_status(ROOT), ("停止中", None))


class Brief(unittest.TestCase):
    def generate(self, *args):
        return subprocess.run([sys.executable, ROOT / "scripts/review.py", "test_01",
                               "--focus", "確認", *args], text=True, capture_output=True)

    def test_snapshot(self):
        head = subprocess.check_output(["git", "-C", ROOT, "rev-parse", "HEAD"], text=True).strip()
        result = self.generate("README.md")
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(head, result.stdout)
        self.assertIn("test_01", result.stdout)

    def test_invalid_scope(self):
        for args in (("--base", "HEAD", "README.md"), ("../README.md",),
                     ("--base", "", "README.md"), ("--head", " ", "README.md"),
                     ("public",), ("untracked.file",), ("--head", "not_a_ref_00", "README.md")):
            with self.subTest(args=args):
                self.assertEqual(self.generate(*args).returncode, 2)

    def test_ambiguous_ref(self):
        result = Mock(returncode=0, stdout="abcd", stderr="warning: refname 'main' is ambiguous.")
        with patch.object(subprocess, "run", return_value=result), self.assertRaises(ValueError):
            review.commit("main")

    def test_literal_scope(self):
        path = "demo/a [1].js"
        brief = review.brief("test_02", "確認", "after", [path], "before")
        command = next(line for line in brief.splitlines() if line.startswith("git "))
        self.assertEqual(shlex.split(command), ["git", "--literal-pathspecs", "diff",
                                              "--no-renames", "before", "after", "--", path])


if __name__ == "__main__":
    unittest.main()

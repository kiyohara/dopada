"""Local checks for the coordinator dashboard and one-shot review briefs."""
from contextlib import redirect_stdout
import io
import json
from pathlib import Path
import shlex
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import preview, review, status
from scripts.coordination import dashboard, issues, store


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
        with patch.object(dashboard, "fetch") as github, \
             patch.object(status, "preview_status", return_value=("配信中", {"url": "SECRET"})):
            output = status.summary("main", ROOT)
            github.assert_not_called()
            self.assertIn("8791 配信中", output)
            self.assertNotIn("SECRET", output)

    def test_divergence(self):
        with patch.object(status, "git", side_effect=["3\t2", ""]):
            self.assertEqual(status.distance(ROOT, "main"), "+2/-3")
            self.assertEqual(status.distance(ROOT, "main"), "比較不可")

    def test_preview_liveness(self):
        marker = Mock()
        marker.read_text.return_value = json.dumps(dict(pid=123, url="game", menu="menu"))
        with patch.object(preview, "marker", return_value=marker), \
             patch.object(preview.os, "kill", side_effect=[None, PermissionError, ProcessLookupError]):
            self.assertEqual(preview.preview_status(ROOT)[0], "配信中")
            self.assertEqual(preview.preview_status(ROOT)[0], "稼働未確認")
            self.assertEqual(preview.preview_status(ROOT), ("停止中", None))


class GitHubDashboard(unittest.TestCase):
    head = "a" * 40
    other = "b" * 40

    @staticmethod
    def repo(**fields):
        return {"data": {"repository": dict(nameWithOwner=issues.REPOSITORY, **fields)}}

    def page(self, collection, rows, more=False):
        return self.repo(**{collection: dict(nodes=rows, pageInfo=dict(hasNextPage=more))})

    def commit(self, state="SUCCESS"):
        return dict(oid=self.head, statusCheckRollup=dict(state=state) if state else None)

    @staticmethod
    def issue(number, state="OPEN"):
        return dict(number=number, state=state, labels=dict(nodes=[
            dict(name="area:game"), dict(name="area:graphics"), dict(name="other-text")]))

    def pr(self, number, state="OPEN", body="Refs #1", **extra):
        row = dict(number=number, state=state, body=body, headRefOid=self.head,
                   headRefName="feature/1-work", isCrossRepository=False,
                   commits=dict(nodes=[dict(commit=self.commit())]))
        return dict(row, **extra)

    def responses(self, issues_list, prs):
        return [Mock(stdout=json.dumps(value)) for value in (
            self.repo(ref=dict(target=self.commit())),
            [self.page("issues", issues_list)],
            [self.page("pullRequests", prs)])]

    def test_area_registry_and_empty_snapshot(self):
        labels = json.loads((ROOT / ".github/labels.json").read_text())
        self.assertCountEqual(dashboard.AREAS, [label["name"] for label in labels])
        with patch.object(subprocess, "run", side_effect=self.responses([], [])):
            lines = list(dashboard.report({}, {}))
        self.assertEqual(lines, ["GitHub  main@aaaaaaaa  CI SUCCESS",
                                 "Issue OPEN 0件  /  PR OPEN 0件  /  DB連携 0件"])

    def test_command_offline_and_read_only_join(self):
        with tempfile.TemporaryDirectory() as directory, \
             patch.object(status, "DEFAULT_HOME", Path(directory)), \
             patch.object(status, "worktrees", return_value={}):
            path = Path(directory) / status.DB
            with store.database(path, "rwc") as db:
                store.initialize(db)
                store.task(db, "main", "LOCAL", "open", "PRIVATE", owner="game-design")
                store.task(db, "main", "LOCAL", None, issue=issues.PREFIX + "1")
            before = path.read_bytes()
            with patch.object(sys, "argv", ["status.py"]) as argv, \
                 patch.object(subprocess, "run") as call, redirect_stdout(io.StringIO()) as out:
                status.main()
                call.assert_not_called()
                argv.append("--github")
                call.side_effect = self.responses([self.issue(1)], [self.pr(2, body="Refs #1\nREMOTE")])
                status.main()
                text = out.getvalue()
                self.assertIn("LOCAL  担当 game-design", text)
                self.assertIn("PR #2 OPEN", text)
                for hidden in ("REMOTE", "PRIVATE", "other-text"):
                    self.assertNotIn(hidden, text)
                self.assertEqual(call.call_count, 3)
                for args, _ in call.call_args_list:
                    self.assertEqual(args[0][:5], ["gh", "api", "--hostname", "github.com", "graphql"])
                    self.assertIn("query=query", args[0][6])
                    for hidden in ("mutation", "LOCAL", "game-design", "PRIVATE"):
                        self.assertNotIn(hidden, str(args))
            self.assertEqual(before, path.read_bytes())

    def test_local_reviews_match_both_shas_once_per_pr(self):
        finding = dict(level="SHOULD", action="accepted", task="LOCAL_TASK")
        groups = {7: [dict(lens=lens, base=self.other, head=self.head, verdict="PASS",
                           findings=[finding] * count, summary="PRIVATE")
                      for lens, count in (("correctness", 1), ("test_quality", 2))]}
        for base, head, expected in ((self.other, self.head, "PASS  |"),
                                     (self.head, self.head, "STALE"),
                                     (self.other, self.other, "STALE"),
                                     (None, self.head, "PASS（未照合）")):
            pr = self.pr(7, body="Refs #1\nRefs #2", baseRefOid=base, headRefOid=head)
            replies = self.responses([self.issue(1), self.issue(2)], [pr, self.pr(8)])
            with patch.object(subprocess, "run", side_effect=replies) as call:
                output = "\n".join(dashboard.report({}, {}, groups))
            self.assertEqual(output.count("PR #7  独立レビュー"), 1)
            self.assertIn("PR #8  独立レビュー未登録", output)
            self.assertIn("correctness@aaaaaaaa " + expected, output)
            self.assertIn("SHOULD 3", output)
            self.assertEqual(output.count("LOCAL_TASK"), 1)
            self.assertNotIn("PRIVATE", output)
            self.assertNotIn("LOCAL_TASK", str(call.call_args_list))
            self.assertNotIn("PRIVATE", str(call.call_args_list))
        for result in (self.responses([], []), [OSError("offline")] * 3):
            with patch.object(subprocess, "run", side_effect=result):
                output = "\n".join(dashboard.report({}, {}, groups))
            self.assertEqual(output.count("PASS（未照合）"), 2)
            self.assertNotIn("STALE", output)

    def test_multiple_prs_changed_branch_and_head(self):
        prs = [self.pr(5, "MERGED"), self.pr(6, headRefName="design/1-art",
               reviewDecision="CHANGES_REQUESTED", mergeable="CONFLICTING",
               commits=dict(nodes=[dict(commit=self.commit("FAILURE"))]))]
        data = self.responses([self.issue(1)], prs)
        with patch.object(subprocess, "run", side_effect=data) as call:
            lines = list(dashboard.report({}, {"design/1-art": ("graphic-design", self.other),
                                               "main": ("main", self.other), "local-only": ("main", self.head)}))
        self.assertIn("main@aaaaaaaa  CI SUCCESS  手元と別のHEAD", lines[0])
        self.assertEqual(lines.pop(1), "Issue OPEN 1件  /  PR OPEN 1件  /  DB連携 0件")
        self.assertIn("area:game area:graphics", lines[1])
        self.assertNotIn("完了条件", lines[1])
        self.assertIn("PR #5 MERGED", lines[2])
        for part in ("PR #6 OPEN", "CI FAILURE", "graphic-design 手元と別のHEAD", "競合", "CHANGES_REQUESTED"):
            self.assertIn(part, lines[3])
        self.assertNotIn("local-only", str(call.call_args_list))

    def test_only_explicit_references_and_no_fork_match(self):
        body = "Refs #2\nRefs #2\nrefs #3\n<!--\nRefs #4\n-->\n~~~\nRefs #5\n~~~\n> Refs #6\n#7"
        self.assertEqual(dashboard.references(body), {2, 3})
        prs = [self.pr(8, body=body), self.pr(9, body="", isDraft=True),
               self.pr(10, body="", isCrossRepository=True)]
        data = self.responses([self.issue(1)], prs)
        with patch.object(subprocess, "run", side_effect=data):
            lines = list(dashboard.report({}, {"feature/1-work": ("game-design", self.head)}))
        self.assertIn("PR OPEN 3件", lines.pop(1))
        self.assertIn("関連PRなし", lines[1])
        self.assertIn("参照先を確認", lines[2])
        self.assertIn("ブランチ番号 #1 と不一致", lines[3])
        self.assertEqual("\n".join(lines).count("PR #8 "), 2)
        self.assertIn("ブランチ候補 #1", lines[-2])
        self.assertIn("下書き", lines[-2])
        self.assertIn("HEAD一致", lines[-2])
        self.assertNotIn("HEAD一致", lines[-1])
        self.assertNotIn("候補", lines[-1])

    def test_pages_and_closure(self):
        prs = [self.pr(5, "MERGED"), self.pr(6, "CLOSED", body="Refs #2"),
               self.pr(7, body="Refs #3", headRefOid=self.other),
               self.pr(8, body="Refs #3", commits=dict(nodes=[dict(commit=self.commit(None))]))]
        data = self.responses([], prs)
        data[1].stdout = json.dumps([self.page("issues", [self.issue(1)], True),
                                     self.page("issues", [self.issue(2), self.issue(3, "CLOSED")])])
        with patch.object(subprocess, "run", side_effect=data):
            text = "\n".join(dashboard.report({}, {}))
        for part in ("統合後の完了条件", "未統合のままPR終了", "終了済み・未統合PRあり",
                     "PR #7 OPEN @bbbbbbbb  CI 未確認", "PR #8 OPEN @aaaaaaaa  CI 未報告"):
            self.assertIn(part, text)

    def test_incomplete_or_failed_lookup_never_means_empty(self):
        for bad in (OSError("secret"), subprocess.TimeoutExpired("gh", 20), Mock(stdout="bad"),
                    Mock(stdout=json.dumps([self.page("pullRequests", [], True)])),
                    Mock(stdout=json.dumps([dict(self.page("pullRequests", []), errors=["secret"])])),
                    Mock(stdout=json.dumps([self.page("pullRequests", [self.pr(2, state="secret")])]))):
            data = self.responses([self.issue(1)], [])
            data[2] = bad
            with self.subTest(bad=bad), patch.object(subprocess, "run", side_effect=data):
                text = "\n".join(dashboard.report(None, {}))
                self.assertIn("PR 一覧未確認", text)
                self.assertIn("Issue #1  OPEN", text)
                for part in ("secret", "関連PRなし", "DB未連携"):
                    self.assertNotIn(part, text)
        with patch.object(subprocess, "run", side_effect=OSError):
            text = "\n".join(dashboard.report({1: dict(code="A", owner=None)}, {}))
            self.assertIn("Issue #1  未確認  A", text)
            self.assertNotIn("OPEN 0件", text)


class Brief(unittest.TestCase):
    def test_free_review_changes_search_only(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "packet.txt"
            path.write_text("sample only")
            prompts = [review.packet_brief("trial", "correctness", path, mode).splitlines()
                       for mode in ("forward", "reverse")]
            self.assertNotEqual(prompts[0][0], prompts[1][0])
            self.assertEqual(prompts[0][1:], prompts[1][1:])
            self.assertNotIn("sample only", "".join(prompts[0]))

    def test_experiment_packet_only_exposes_path_and_hash(self):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "packet.txt"
            path.write_bytes(b"abc")
            prompt = review.packet_brief("trial_1", "correctness", path)
            self.assertIn(str(path.resolve()), prompt)
            self.assertIn("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad", prompt)
            self.assertNotIn("git show", prompt)
            self.assertNotIn("results.csv", prompt)
            with self.assertRaises(ValueError):
                review.packet_brief("trial_1", None, path)

    def test_independent_uses_common_ancestor_and_same_scope(self):
        base, start, head = ("a" * 40, "b" * 40, "c" * 40)
        paths = ["docs/guide.md", "src/a [1].py", "tests/追加.py"]
        changed = ("\0".join(paths) + "\0").encode()
        prompts = []
        for lens in review.LENSES:
            with patch.object(subprocess, "run", side_effect=[
                    Mock(returncode=0, stdout=start + "\n"),
                    Mock(returncode=0, stdout=changed)]) as run:
                prompt = review.independent("trial_" + lens, lens, base, head, "動作", ["条件1", "条件2"])
            self.assertEqual(run.call_args_list[0].args[0][-4:], ["merge-base", "--all", base, head])
            self.assertEqual(run.call_args_list[1].args[0][-3:], [start, head, "--"])
            self.assertIn(f"BASE {base}\n比較元 {start}\nHEAD {head}", prompt)
            self.assertIn("1. 条件1\n2. 条件2", prompt)
            self.assertIn(review.LENSES[lens], prompt)
            self.assertIn("INCONCLUSIVE", prompt)
            lines = prompt.splitlines()
            self.assertEqual(shlex.split(next(x for x in lines if x.startswith("対象 ")))[1:], paths)
            command = shlex.split(next(x for x in lines if x.startswith("git diff ")))
            self.assertEqual(command[-3:], [start, head, "--"])
            self.assertIn("--no-textconv", command)
            self.assertIn("--no-ext-diff", command)
            prompts.append([x for x in lines if not x.startswith(("独立レビュー ", "観点 "))])
        self.assertTrue(all(x == prompts[0] for x in prompts))

    def test_independent_rejects_unfixed_or_partial_scope(self):
        for ancestor, changes in [("", b"x\0"), ("a\nb", b"x\0"), ("a", b""), ("a", b"x\ny\0")]:
            with self.subTest(ancestor=ancestor, changes=changes), patch.object(
                    subprocess, "run", side_effect=[Mock(returncode=0, stdout=ancestor),
                                                    Mock(returncode=0, stdout=changes)]), self.assertRaises(ValueError):
                review.independent("trial", "correctness", "base", "head", "動作", ["条件"])
        cmd = [sys.executable, ROOT / "scripts/review.py", "trial", "--lens", "correctness",
               "--base", "HEAD", "--goal", "動作"]
        for extra in (["--criterion", "条件"], ["--head", "HEAD"], ["--head", "HEAD", "--criterion", " "],
                      ["--head", "HEAD", "--criterion", "条件", "README.md"],
                      ["--head", "HEAD", "--criterion", "条件"]):
            result = subprocess.run([*cmd, *extra], capture_output=True)
            self.assertEqual(result.returncode, 2)
            self.assertEqual(result.stdout, b"")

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

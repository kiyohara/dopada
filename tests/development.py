"""Local checks for the coordinator dashboard and one-shot review briefs."""
from contextlib import redirect_stdout
from datetime import datetime, timezone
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
from scripts.coordination import changes, dashboard, issues, overview, store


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


class Overview(unittest.TestCase):
    now = datetime(2026, 1, 15, tzinfo=timezone.utc)
    old = "2026-01-08T00:00:00+00:00"

    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.path = self.home / status.DB
        with store.database(self.path, "rwc") as db:
            store.initialize(db)

    def report(self, days=7):
        before = self.path.read_bytes()
        with patch.object(overview.dashboard, "fetch") as network, patch.object(overview, "pages") as pages:
            lines = list(overview.report(self.home, {}, days, now=self.now))
            network.assert_not_called()
            pages.assert_not_called()
        self.assertEqual(self.path.read_bytes(), before)
        return "\n".join(lines)

    def test_age_boundary_receipts_and_quiet_work(self):
        with store.database(self.path, "rw") as db:
            for state in ("deferred", "done", "open", "running", "review"):
                store.task(db, "main", state, state, state, owner="performance")
            for n in range(3):
                store.record(db, "main", "proposal", f"依頼{n}", to=["game-design:ACTION"])
            store.record(db, "main", "proposal", "要判断", to=["orchestrator:DECISION"])
            store.record(db, "main", "blocked", "要解消", to=["performance:BLOCKED"])
            store.record(db, "main", "decision", "要確認")
            db.execute("UPDATE events SET created=?", (self.old,))
            store.acknowledge(db, "game-design", [6, 7, 8])
            db.execute("UPDATE deliveries SET accepted=? WHERE event=7", ("2026-01-14T00:00:00+00:00",))
            result = store.record(db, "game-design", "completed", "完了")
            db.execute("UPDATE deliveries SET result=? WHERE event=8", (result,))
        text = self.report()
        self.assertEqual(text.count("停滞候補"), 5)
        for key in ("停滞候補 running", "停滞候補 review", "未受諾7日", "DECISION #9", "BLOCKED #10",
                    "受諾済み  依頼1", "未確認"):
            self.assertIn(key, text)
        self.assertNotIn("依頼2", text)
        self.assertNotIn("停滞候補", self.report(8))

    def test_plans_closed_and_missing_integrator(self):
        with store.database(self.path, "rw") as db:
            store.task(db, "main", "P", "open", "島", owner="game-design",
                       edits=[("game-design", "map.js"), ("graphic-design", "map.js")])
            store.task(db, "main", "Q", "deferred", "保留", edits=[("main", "map.js")])
            store.task(db, "main", "R", "done", "完了", edits=[("performance", "map.js")])
        text = self.report()
        self.assertIn("P 組み込み担当を決定", text)
        self.assertIn("重複候補 map.js", text)
        self.assertNotIn("予定 Q", text)
        self.assertNotIn("予定 R", text)
        with store.database(self.path, "rw") as db:
            store.task(db, "main", "P", None, integrator="game-design",
                       edits=[("game-design", "map.js"), ("graphic-design", "island.png")])
        text = self.report()
        self.assertNotIn("組み込み担当を決定", text)
        self.assertNotIn("重複候補", text)

    def test_git_observations_and_overlap(self):
        def git(root, command, *args):
            if command == "status":
                self.assertIn("--no-renames", args)
                self.assertIn("--untracked-files=all", args)
                return " M map.js\0D  old.js\0A  moved.js\0?? a b.js\0UU clash\0"
            if command == "diff":
                return "branch.js\0" if "tip" in args else "map.js\0"
            return {"rev-parse": "tip", "branch": "game", "merge-base": "base",
                    "rev-list": "2\t1"}[command]
        with patch.object(changes, "read", git):
            tree = changes.inspect(ROOT, "game-design", "main")
        self.assertEqual(tree.local, {"map.js", "old.js", "moved.js", "a b.js", "clash"})
        self.assertEqual((tree.behind, tree.ahead), (2, 1))
        other = changes.Tree("performance", "perf", "other", local={"branch.js", "a b.js"})
        text = "\n".join(changes.conflicts([tree, other], [("old.js", "graphic-design", "A"),
                                                          ("moved.js", "game-design", "B")]))
        self.assertIn("未解消 game-design  clash", text)
        self.assertIn("分岐後に変更", text)
        for path in ("map.js", "branch.js", "a b.js", "old.js"):
            self.assertIn(f"重複候補 {path}", text)
        self.assertNotIn("moved.js", text)

    def test_overview_separates_branch_history_and_current_work(self):
        with store.database(self.path, "rw") as db:
            store.task(db, "main", "A", "running", "準備", owner="main", edits=[("main", "plan.js")])
            store.record(db, "main", "completed", "旧案", ref="123abcd")
        roots = {role: self.home for role in preview.ROLES}
        def inspect(root, role, main):
            tree = changes.Tree(role, role, "a"*40)
            if role == "performance":
                tree.ahead, tree.behind = 1, 3
                tree.committed = {"past.js", "active.js", "plan.js"}
                tree.upstream = {"past.js"}
            if role == "game-design":
                tree.behind = 2
                tree.local = {"active.js", "clash.js"}
                tree.unresolved = {"clash.js"}
            return tree
        def read(root, command, *args):
            if command == "merge-base":
                raise subprocess.CalledProcessError(1, [])
            return {"rev-parse":"a"*40, "rev-list":"0 0", "tag":""}[command]
        with patch.object(changes, "inspect", inspect), patch.object(changes, "read", read):
            short, full = ("\n".join(overview.report(self.home, roots, 7, now=self.now, details=flag))
                           for flag in (False, True))
        for part in ("未解消 game-design", "重複候補 active.js", "重複候補 plan.js",
                     "手元に変更あり", "分岐・統合の照合候補 3件"):
            self.assertIn(part, short)
            self.assertIn(part, full)
        for part in ("main 未包含", "重複候補 past.js", "3コミット遅れ"):
            self.assertNotIn(part, short)
            self.assertIn(part, full)
        history = []
        with patch.object(changes, "read", side_effect=subprocess.CalledProcessError(128, [])):
            rows = [dict(ref="123abcd", id=1, role="main")]
            self.assertIn("包含未確認", next(changes.integration(ROOT, "main", rows, history=history)))
        self.assertEqual(history, [])

    def test_audit_and_containment_are_read_only(self):
        tree = changes.Tree("performance", "perf", "b" * 40, ahead=1)
        cursor = self.home / "cursor-performance.json"
        cursor.write_text(json.dumps({"head": "a" * 40, "event": 3, "thread": "local"}))
        before = cursor.read_bytes()
        with patch.object(changes, "read", side_effect=["local", "sha", "local"]):
            self.assertIn("共有漏れ候補", changes.audit(ROOT, self.home, tree, "main", 3))
            self.assertIsNone(changes.audit(ROOT, self.home, tree, "main", 4))
        self.assertEqual(before, cursor.read_bytes())
        records = [dict(ref="123abcd docs", id=4, role="performance")]
        with patch.object(changes, "read", side_effect=["sha", subprocess.CalledProcessError(1, [])]):
            self.assertIn("main 未包含", next(changes.integration(ROOT, "main", records)))
        with patch.object(changes, "read", side_effect=["sha", ""]):
            self.assertEqual(list(changes.integration(ROOT, "main", records)), [])

    def test_linked_plan_needs_open_issue_and_due_date(self):
        with store.database(self.path, "rw") as db:
            store.task(db, "main", "PUBLIC", "open", "共同作業", owner="game-design",
                       due="2026-01-01", edits=[("graphic-design", "art.png")])
            store.task(db, "main", "PUBLIC", None, issue=issues.PREFIX + "12")
        data = overview.snapshot(self.path)
        for remote in (None, {12: {"state": "CLOSED"}}):
            alerts = []
            self.assertEqual(overview.work_items(data, remote, self.now, 7, alerts, []), [])
            self.assertEqual(len(alerts), 1 if remote is None else 0)
        alerts = []
        edits = overview.work_items(data, {12: {"state": "OPEN"}}, self.now, 7, alerts, [])
        self.assertEqual(edits, [("art.png", "graphic-design", "PUBLIC")])
        self.assertIn("PUBLIC 期日超過 2026-01-01", alerts)
        self.assertIn("PUBLIC 組み込み担当を決定", alerts)

    def test_pages_uses_only_fixed_endpoint_and_public_numeric_id(self):
        latest = [{"environment": "github-pages", "id": 17, "sha": "a" * 40}]
        with patch.object(subprocess, "run", side_effect=[
                Mock(stdout=json.dumps(latest)), Mock(stdout='[{"state":"success"}]')]) as call:
            self.assertIn("@aaaaaaaa success", overview.pages())
        self.assertEqual(call.call_count, 2)
        for args, _ in call.call_args_list:
            self.assertEqual(args[0][:6], ["gh", "api", "--hostname", "github.com", "--method", "GET"])
            self.assertTrue(args[0][-1].startswith("repos/" + issues.REPOSITORY + "/deployments"))
        latest[0]["id"] = "unexpected"
        with patch.object(subprocess, "run", return_value=Mock(stdout=json.dumps(latest))) as call:
            self.assertIsNone(dashboard.attempt(overview.pages))
            self.assertEqual(call.call_count, 1)

    def test_github_failure_stale_and_closed(self):
        pull = dict(number=2, state="OPEN", branch=None, headRefOid="b" * 40, baseRefOid="a" * 40,
                    ci="FAILURE", refs={1}, hint=None, mergeable="CONFLICTING")
        groups = {n: [dict(lens="privacy", head="c" * 40, base="a" * 40)] for n in (2, 3)}
        warnings = []
        with patch.object(dashboard, "main_line", side_effect=OSError), \
             patch.object(dashboard, "read_pulls", return_value={2: pull, 3: dict(pull, state="MERGED")}), \
             patch.object(dashboard, "read_issues", return_value={}), \
             patch.object(overview, "pages", side_effect=ValueError):
            remote, lines = overview.online({}, groups, warnings)
        self.assertEqual(remote, {})
        self.assertIn("Pages 未確認", lines)
        self.assertTrue(any("STALE" in w for w in warnings))
        self.assertTrue(any("競合" in w for w in warnings))
        self.assertFalse(any("#3" in w for w in warnings))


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

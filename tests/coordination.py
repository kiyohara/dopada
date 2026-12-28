"""Run against isolated local stores. Never use the developer's live DB."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from types import SimpleNamespace
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import coord
from scripts.coordination import backup, issues, plans, reviews, store


class Coordination(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.home = self.root / "local"
        self.destination = self.root / "保存先 with spaces"
        self.cli("config", "--backup-dir", self.destination)
        self.cli("init")

    def cli(self, *args, home=None, fail=False):
        res = subprocess.run([sys.executable, ROOT / "scripts/coord.py", "--home",
                              home or self.home, *args], capture_output=True, text=True,
                             timeout=20, cwd=self.root)
        self.assertEqual(res.returncode != 0, fail, res.stderr or res.stdout)
        return res.stderr if fail else res.stdout.strip()

    def record(self, title, *extra):
        return self.cli("record", "--role", "main", "--type", "decision", "--title", title, *extra)

    def summary(self, title):
        self.cli("record", "--role", "orchestrator", "--type", "summary", "--title", title)

    def delta_token(self):
        return self.cli("delta").split("--token ")[-1]

    def checkpoint(self, *args, token=None, fail=False):
        return self.cli("checkpoint", "--role", "orchestrator", "--token",
                        token or self.delta_token(), *args, fail=fail)

    def test_delta_read_only_rollup_and_expand(self):
        path = self.home / backup.DB
        self.assertIn("要約未登録", self.cli("delta"))
        self.summary("旧要約")
        with store.database(path, "rw") as db:
            for i in range(20):
                store.record(db, "main", "completed", f"結果{i}", "詳細" * 250)
            store.task(db, "main", "T1", "open", "課題")
            store.task(db, "main", "T1", "done")
        before = path.read_bytes()
        short = self.cli("delta")
        self.assertIn("#1 の後から #23", short)
        self.assertIn("ほか17件", short)
        self.assertIn("結果19", short)
        self.assertNotIn("詳細詳細", short)
        self.assertIn("課題更新 2回・最新状態 1件", short)
        self.assertIn("#23 T1 done", short)
        self.assertLess(len(short), 1000)
        full = self.cli("delta", "--expand")
        self.assertIn("結果0 詳細", full)
        self.assertIn("T1 open", full)
        self.assertEqual(full.split("--token ")[-1], self.delta_token())
        self.assertEqual(short, self.cli("delta"))
        self.assertEqual(before, path.read_bytes())

    def test_delta_releases_read_lock_before_output(self):
        self.record("最初")
        captured = []

        def during_output(text, end):
            self.record("割り込み")
            captured.append(text.strip().split("--token ")[-1])

        with patch.object(coord, "print", during_output, create=True):
            coord.run(SimpleNamespace(command="delta", home=self.home, expand=False))
        self.checkpoint(token=captured[0], fail=True)
        self.assertIn("割り込み", self.cli("delta"))

    def test_checkpoint_independent_of_receipts_summary_and_audit(self):
        self.record("旧方針")
        self.summary("旧要約")
        self.record("変更後", "--replaces", "1")
        self.cli("record", "--role", "main", "--type", "superseded", "--title", "撤回", "--replaces", "3")
        self.cli("record", "--role", "main", "--type", "proposal", "--to", "orchestrator:DECISION",
                 "--title", "持ち越し")
        self.cli("ack", "--role", "orchestrator", "5")
        audit = self.home / "cursor-main.json"
        audit.write_text("{}")
        before = self.cli("inbox", "--role", "orchestrator")
        self.assertIn("撤回 #3 → #4", self.cli("delta"))
        token = self.delta_token()
        self.cli("checkpoint", "--role", "main", "--token", token, fail=True)
        self.checkpoint(token=token)
        self.checkpoint(token=token, fail=True)
        after = self.cli("delta")
        for word in ("差分なし", "持ち越し", "確認済み・未受諾", "要約後の決定"):
            self.assertIn(word, after)
        self.assertIn("前回までの決定・撤回 #4 #3", after)
        self.assertIn("要約後の決定", self.cli("briefing"))
        self.assertEqual(before, self.cli("inbox", "--role", "orchestrator"))
        self.assertEqual("{}", audit.read_text())

    def test_summary_atomic_evidence_and_stale_snapshot(self):
        self.record("方針")
        token = self.delta_token()
        fields = ("--goal", "目標", "--progress", "進捗", "--pending", "保留", "--next", "調整")
        for args in (fields, ("--source", "1"), (*fields, "--source", "9"),
                     (*fields, "--goal", "改行\nあり", "--source", "1"),
                     (*fields, "--goal", "長" * 101, "--source", "1")):
            self.checkpoint(*args, token=token, fail=True)
        self.assertEqual(token, self.delta_token())
        self.record("追加")
        self.checkpoint(*fields, "--source", "1", token=token, fail=True)
        self.assertIn("要約未登録", self.cli("delta"))
        self.checkpoint(*fields, "--source", "1", "2")
        text = self.cli("delta")
        for word in ("#3 目標", "判断待ち 保留", "根拠 #1 #2", "差分なし", "ACK 2"):
            self.assertIn(word, text)
        self.assertIn("根拠 #1 #2", self.cli("briefing"))
        self.assertNotIn("要約後の決定", text)
        self.record("再変更", "--replaces", "1")
        self.assertIn("要約後の決定", self.cli("delta"))
        self.assertIn("#1 → #4", self.cli("delta"))

    def test_response_only_and_review_only_updates(self):
        self.cli("record", "--role", "main", "--type", "proposal", "--title", "依頼",
                 "--to", "performance:ACTION")
        self.cli("record", "--role", "performance", "--type", "completed", "--title", "結果")
        args = self.review_args()
        self.cli(*args)
        self.checkpoint()
        token = self.delta_token()
        self.cli("ack", "--role", "performance", "1")
        self.checkpoint(token=token, fail=True)
        self.assertIn("確認 1件", self.cli("delta"))
        self.cli("respond", "--role", "performance", "1", "--accept")
        self.assertIn("#1 performance 受諾", self.cli("delta"))
        self.checkpoint()
        self.cli("respond", "--role", "performance", "1", "--result", "2")
        self.assertIn("対応済み → #2", self.cli("delta"))
        token = self.delta_token()
        self.cli(*args, "--verdict", "PASS", "--summary", "確認", "--finding", "NOTE", "補足")
        self.checkpoint(token=token, fail=True)
        self.assertIn("correctness PASS", self.cli("delta"))
        self.checkpoint()
        self.cli("review-action", "trial", "1", "--role", "main", "--action", "resolved", "--reason", "済")
        self.assertIn("指摘1 resolved", self.cli("delta"))
        self.checkpoint()
        self.assertIn("差分なし", self.cli("delta"))
        self.cli("doctor")

    def test_checkpoint_migration_and_restore(self):
        self.cli("task", "--role", "main", "T", "--state", "running", "--title", "作業",
                 "--edit", "main", "scripts/coord.py")
        with store.database(self.home / backup.DB, "rw") as db:
            db.execute("DROP TABLE checkpoint")
            db.execute("PRAGMA user_version=6")
            old = store.export(db)
        self.cli("migrate")
        with store.database(self.home / backup.DB) as db:
            self.assertEqual(store.export(db)["tables"], dict(old["tables"], checkpoint=[]))
        self.checkpoint()
        self.record("復元後も差分に残す")
        saved = self.cli("backup")
        for mode in ((), ("--from-json",)):
            new = self.root / ("json" if mode else "copy")
            self.cli("restore", saved, *mode, home=new)
            text = self.cli("delta", home=new)
            self.assertIn("#1 の後から #3", text)
            self.assertIn("復元後も差分に残す", text)
            self.assertIn("T review", text)
        self.cli("doctor")

    def test_briefing_allows_commit_during_output(self):
        self.record("表示前の決定")
        expected = self.cli("briefing")
        render = store.briefing

        def read_snapshot(db):
            self.assertTrue(db.in_transaction)
            return render(db)

        def paused_output(text, end):
            # Hold the output call open until a separate CLI process has committed.
            self.record("表示中の決定")
            self.assertEqual(text + end, expected + "\n")

        with patch.object(store, "briefing", read_snapshot), \
             patch.object(coord, "print", paused_output, create=True):
            coord.run(SimpleNamespace(command="briefing", home=self.home))
        self.assertIn("表示中の決定", self.cli("briefing"))

    def test_briefing_single_withdrawal(self):
        self.record("初期方針")
        self.summary("初回")
        self.cli("record", "--role", "main", "--type", "superseded",
                 "--title", "終了", "--replaces", "1")
        notice, summary = self.cli("briefing").split("## 全体の要約")
        self.assertIn("要約後の決定", notice)
        self.assertIn("撤回 #1 初期方針 → #3 終了", notice)
        current = summary.split("## 有効な決定")[1].split("## 未完了")[0]
        self.assertNotIn("初期方針", current)
        self.assertEqual(self.cli("decisions"), "")

    def test_briefing_marks_decisions_since_latest_summary(self):
        self.record("3担当")
        self.assertNotIn("要約後の決定", self.cli("briefing"))
        self.summary("3担当で開発")
        self.cli("record", "--role", "main", "--type", "completed", "--title", "検証終了")
        self.assertNotIn("要約後の決定", self.cli("briefing"))
        self.record("4担当", "--replaces", "1")
        notice = self.cli("briefing").split("## 全体の要約")[0]
        self.assertIn("要約後の決定", notice)
        self.assertIn("変更 #1 3担当 → #4 4担当", notice)
        self.record("新しい分担")
        report = self.cli("briefing")
        notice, summary = report.split("## 全体の要約")
        self.assertIn("要約後の決定", notice)
        self.assertIn("変更 #1 3担当 → #4 4担当", notice)
        self.assertIn("追加 #5 新しい分担", notice)
        self.assertNotIn("検証終了", notice)
        current = summary.split("## 有効な決定")[1].split("## 未完了")[0]
        self.assertIn("4担当", current)
        self.assertNotIn("3担当", current)
        self.summary("4担当と新しい分担を反映")
        self.assertNotIn("要約後の決定", self.cli("briefing"))
        self.record("5担当", "--replaces", "4")
        notice = self.cli("briefing").split("## 全体の要約")[0]
        self.assertIn("要約後の決定", notice)
        self.assertEqual([line for line in notice.splitlines() if line.startswith("- ")],
                         ["- 変更 #4 4担当 → #7 5担当"])

    def test_briefing_keeps_withdrawal_beyond_recent_history(self):
        self.record("当初の方針")
        self.summary("初回")
        self.record("変更した方針", "--replaces", "1")
        self.cli("record", "--role", "main", "--type", "superseded", "--title", "試行終了",
                 "--replaces", "3")
        for i in range(5):
            self.cli("record", "--role", "main", "--type", "completed", "--title", f"作業{i}")
        self.cli("ack", "--role", "orchestrator", "3", "4")
        report = self.cli("briefing")
        notice = report.split("## 全体の要約")[0]
        self.assertIn("変更 #1 当初の方針 → #3 変更した方針", notice)
        self.assertIn("撤回 #3 変更した方針 → #4 試行終了", notice)
        self.assertEqual(self.cli("decisions"), "")
        self.summary("撤回を反映")
        self.assertNotIn("要約後の決定", self.cli("briefing"))

    def test_ack_is_explicit_atomic_and_per_role(self):
        self.record("初期決定")
        self.record("更新", "--replaces", "1")
        args = ("--role", "orchestrator")
        self.assertNotIn("初期決定", self.cli("decisions"))
        self.assertIn("初期決定", self.cli("history"))
        self.cli("ack", *args, "1", "999", fail=True)
        self.assertIn("初期決定", self.cli("inbox", *args))
        self.cli("ack", *args, "1", "2")
        self.assertEqual(self.cli("inbox", *args), "")
        self.assertIn("更新", self.cli("inbox", "--role", "performance"))
        self.cli("record", "--role", "main", "--type", "superseded", "--title", "廃止",
                 "--replaces", "2")
        self.assertEqual(self.cli("decisions"), "")
        self.cli("record", "--role", "main", "--type", "decision", "--title", "推測",
                 "--actor", "inferred", fail=True)

    def test_routes_filter_digest_and_priority(self):
        args = ("--role", "game-design")
        for title in ("経過1", "経過2"):
            self.cli("record", "--role", "main", "--type", "completed", "--title", title)
        self.record("共有規則")
        self.cli("record", "--role", "main", "--type", "proposal", "--title", "素材",
                 "--to", "game-design:ACTION", "--to", "all:FYI", "--to", "orchestrator:DECISION")
        self.cli("record", "--role", "main", "--type", "blocked", "--title", "停止",
                 "--to", "game-design:BLOCKED")
        self.record("優先", "--priority", "urgent", "--to", "game-design:FYI")
        text = self.cli("inbox", *args)
        self.assertIn("FYI 参考 2件", text)
        self.assertNotIn("経過1", text)
        self.assertIn("経過2", text)
        self.assertIn("経過1", self.cli("inbox", *args, "--expand"))
        self.assertIn("経過1", self.cli("inbox", *args, "--need", "FYI"))
        self.assertNotIn("共有規則", self.cli("inbox", *args, "--need", "action"))
        self.assertEqual([line.split("・")[0] for line in text.splitlines()[:4]],
                         ["[FYI", "[BLOCKED", "[ACTION", "[ACK"])
        self.assertIn("orchestrator DECISION", self.cli("delivery", "4"))
        self.assertNotIn("停止", self.cli("inbox", "--role", "performance", "--expand"))
        self.assertIn("素材", self.cli("inbox", "--role", "performance", "--need", "FYI"))
        self.assertEqual(self.cli("inbox", "--role", "main"), "")
        self.assertIn("BLOCKED 1 / ACTION 1 / ACK 1 / FYI 3", self.cli("briefing"))

    def test_invalid_targets_are_atomic_and_frozen(self):
        for bad in ("retired:ACK", "main:ACK", "all:BAD", "orchestrator:ACK", "game-design"):
            self.cli("record", "--role", "main", "--type", "completed", "--title", "除外",
                     "--to", "orchestrator:FYI", "--to", bad, fail=True)
        self.assertEqual(self.cli("history"), "")
        self.record("全員")
        self.record("限定", "--to", "game-design:ACK")
        self.cli("ack", "--role", "performance", "1", "2", fail=True)
        self.assertIn("全員", self.cli("inbox", "--role", "performance"))
        with store.database(self.home / backup.DB) as db:
            self.assertEqual(list(store.inbox(db, "future-chief")), [])
            self.assertEqual(db.execute("SELECT count(*) FROM receipts").fetchone()[0], 0)

    def test_team_workflow(self):
        # Same task, contributor and integrator. Count writes, not read-only checks.
        for compact in (False, True):
            folder = self.root / ("team" if compact else "broadcast")
            self.cli("init", home=folder)
            who = ("--role", "game-design")
            operations = [
                ("task", "--role", "orchestrator", "MAP", "--title", "航路", "--state", "open",
                 "--owner", "game-design", "--integrator", "main", "--to", "game-design:ACTION"),
            ]
            if not compact:
                operations.append(("ack", *who, "1"))
            operations.append(("respond", *who, "1", "--confirm-accept" if compact else "--accept"))
            for state in ("running", "review"):
                operations.append(("task", *who, "MAP", "--state", state, *(["--team"] if compact else [])))
            operations.extend([
                ("record", *who, "--type", "completed", "--title", "照合済み",
                 "--to", "orchestrator:FYI", "--to", "main:FYI"),
                ("respond", *who, "1", "--result", "4"),
            ])
            for op in operations:
                self.cli(*op, home=folder)
            self.assertEqual(len(operations), 6 if compact else 7)
            with store.database(folder / backup.DB) as db:
                store.check(db)
                counts = dict(db.execute("SELECT need,count(*) FROM deliveries GROUP BY need"))
                self.assertEqual(counts, {"ACTION": 1, "FYI": 6 if compact else 2 * (len(store.ROLES) - 1) + 2})
                self.assertEqual(db.execute("SELECT count(*) FROM receipts").fetchone()[0], 1)
                self.assertEqual(db.execute("SELECT result FROM deliveries WHERE accepted IS NOT NULL").fetchone()[0], 4)
                self.assertEqual(len(list(store.inbox(db, "performance"))), 0 if compact else 2)
                saved = store.export(db)
            latest = max((folder / "backups").glob("auto-*"))
            self.assertEqual(backup.verify(latest), saved)
            self.assertEqual(backup.verify(latest, True), saved)

    def test_team_transition_and_empty_audience(self):
        task = ("task", "--role", "orchestrator", "A", "--team")
        self.cli(*task, "--title", "地図", "--state", "open", fail=True)
        self.cli(*task, "--title", "地図", "--state", "open", "--owner", "main", "--to", "main:ACK", fail=True)
        self.cli(*task, "--title", "地図", "--state", "open", "--owner", "game-design",
                 "--edit", "performance", "map.js", "--integrator", "main")
        self.cli(*task, "--owner", "graphic-design", "--edit", "graphic-design", "art.js",
                 "--integrator", "performance")
        self.cli(*task, "--clear-plan", "--owner", "none")
        with store.database(self.home / backup.DB) as db:
            def recipients(event):
                return {r[0] for r in db.execute("SELECT recipient FROM deliveries WHERE event=?", (event,))}
            self.assertEqual(recipients(1), {"game-design", "performance", "main"})
            self.assertEqual(recipients(2), recipients(1) | {"graphic-design"})
            self.assertEqual(recipients(3), {"graphic-design", "performance"})
            self.assertIsNone(plans.get(db, 3))

    def test_latest_keeps_requests_and_history(self):
        task = ("task", "--role", "main", "A")
        self.cli(*task, "--title", "依頼", "--state", "open", "--to", "game-design:ACTION")
        self.cli(*task, "--title", "旧題", "--state", "running", "--owner", "game-design", "--team")
        self.cli("task", "--role", "main", "B", "--title", "別件", "--state", "open")
        self.cli(*task, "--title", "新題", "--state", "review", "--team")
        self.cli(*task, "--title", "確認", "--to", "game-design:ACK")
        self.record("重要", "--priority", "important", "--to", "game-design:FYI")
        inbox = ("inbox", "--role", "game-design")
        before = (self.home / backup.DB).read_bytes()
        text = self.cli(*inbox, "--latest")
        for part in ("依頼", "別件", "新題", "ACK・未確認", "重要", "2件中の最新", "history --task"):
            self.assertIn(part, text)
        self.assertNotIn("旧題", text)
        self.assertIn("旧題", self.cli("history", "--task", "A"))
        self.assertIn("旧題", self.cli(*inbox, "--need", "FYI"))
        self.assertNotIn("新題", self.cli(*inbox, "--latest", "--need", "ACTION"))
        self.assertEqual((self.home / backup.DB).read_bytes(), before)

    def test_confirm_accept_is_atomic(self):
        who = ("--role", "game-design")
        self.record("依頼", "--to", "game-design:ACTION", "--to", "performance:ACK")
        self.record("参考", "--to", "game-design:FYI")
        for role, event in [("performance", "1"), ("game-design", "2"), ("main", "1"), ("game-design", "9")]:
            self.cli("respond", "--role", role, event, "--confirm-accept", fail=True)
        with store.database(self.home / backup.DB) as db:
            self.assertEqual(db.execute("SELECT count(*) FROM receipts").fetchone()[0], 0)
        reply = ("respond", *who, "1", "--confirm-accept")
        self.cli(*reply, "--result", "2", fail=True)
        self.cli(*reply)
        self.cli(*reply, fail=True)
        self.assertIn("ACTION・受諾済み", self.cli("inbox", *who))
        self.assertIn("performance ACK 未確認", self.cli("delivery", "1"))
        self.cli("record", *who, "--type", "completed", "--title", "確認済み", "--to", "main:FYI")
        self.cli("respond", *who, "1", "--result", "3")
        self.cli(*reply, fail=True)
        self.assertIn("対応済み → #3", self.cli("delivery", "1"))

    def test_turn_only_audit_requires_manual_check(self):
        cursor = self.home / "cursor-main.json"
        cursor.write_text(json.dumps(dict(head="a"*40, thread="local", event=0, turn="first")))
        before = cursor.read_bytes()
        from contextlib import redirect_stdout
        from io import StringIO
        args = SimpleNamespace(role="main", turn="second", mark=False)
        output = StringIO()
        with store.database(self.home / backup.DB) as db, redirect_stdout(output), \
             patch.object(coord, "worktrees", return_value={"main": self.root}), \
             patch.object(coord, "git", side_effect=["local", "a"*40, "local", "b"*40]):
            coord.audit(db, self.home, args)
            coord.audit(db, self.home, args)
        self.assertIn("共有漏れ候補（ターンのみ更新", output.getvalue())
        self.assertIn("共有漏れ候補（HEAD 変更", output.getvalue())
        self.assertEqual(cursor.read_bytes(), before)

    def test_confirm_accept_and_result_are_distinct(self):
        self.cli("task", "--role", "main", "ART", "--title", "素材確認", "--state", "open",
                 "--to", "game-design:ACTION", "--to", "graphic-design:ACK")
        who = ("--role", "game-design")
        reply = ("respond", *who, "1")
        self.cli(*reply, "--accept", fail=True)
        self.cli("ack", *who, "1")
        self.assertIn("確認済み・未受諾", self.cli("inbox", *who))
        self.cli("respond", "--role", "graphic-design", "1", "--accept", fail=True)
        self.cli(*reply, "--accept")
        self.cli(*reply, "--accept", fail=True)
        self.assertIn("ACTION・受諾済み", self.cli("inbox", *who))
        self.record("別担当", "--to", "orchestrator:FYI")
        for result in ("1", "2", "999"):
            self.cli(*reply, "--result", result, fail=True)
        self.cli("record", *who, "--type", "completed", "--title", "照合済み", "--to", "main:ACK")
        self.cli(*reply, "--result", "3")
        self.cli(*reply, "--result", "3", fail=True)
        self.assertEqual(self.cli("inbox", *who), "")
        status = self.cli("delivery", "1")
        self.assertIn("対応済み → #3", status)
        self.assertIn("graphic-design ACK 未確認", status)
        self.assertIn("ART [open]", self.cli("tasks"))
        generation = Path(self.cli("backup"))
        for mode in ((), ("--from-json",)):
            other = self.root / ("json" if mode else "sqlite")
            self.cli("restore", generation, *mode, home=other)
            self.assertEqual(status, self.cli("delivery", "1", home=other))
            self.assertEqual(self.cli("inbox", *who, home=other), "")

    def test_consistent_generation_and_restore(self):
        self.cli("task", "--role", "main", "T1", "--title", "保留事項", "--state", "deferred")
        self.cli("task", "--role", "main", "T2", "--title", "試作", "--state", "running")
        self.cli("ack", "--role", "orchestrator", "1")
        folder = Path(self.cli("backup", "--reason", "migration"))
        self.assertEqual(folder.parent, self.destination.resolve())
        self.assertTrue((self.destination / "README.md").is_file())
        meta = backup.read_json(self.destination / "metadata.json")
        self.assertEqual(meta["counts"]["tasks"], 2)
        self.assertEqual(meta, backup.read_json(folder / "manifest.json"))
        self.cli("verify", folder)
        self.cli("restore", folder, fail=True)
        new = self.root / "new"
        self.cli("restore", folder, home=new)
        report = self.cli("briefing", home=new)
        self.assertIn("T1 [deferred]", report)
        self.assertIn("担当 未定 / 期日 未定", report)
        self.assertIn("T2 [review]", report)
        self.assertNotIn("保留事項", self.cli("inbox", "--role", "orchestrator", home=new))
        self.assertFalse((new / "config.json").exists())
        self.assertIn("T2 [running]", self.cli("briefing"))
        self.cli("doctor")

    def test_corruption_and_json_fallback(self):
        self.record("引き継ぐ")
        folder = Path(self.cli("backup"))
        (folder / backup.DB).write_bytes(b"broken")
        new = self.root / "other"
        self.cli("restore", folder, home=new, fail=True)
        self.assertFalse((new / backup.DB).exists())
        self.cli("restore", folder, "--from-json", home=new)
        self.assertIn("引き継ぐ", self.cli("decisions", home=new))
        (folder / "export.json").write_text("{}")
        self.cli("verify", folder, "--from-json", fail=True)

    def test_serial_writers_and_retention(self):
        manual = Path(self.cli("backup"))
        with ThreadPoolExecutor(4) as pool:
            list(pool.map(self.record, ["a", "b", "c", "d"]))
        self.assertEqual(len(self.cli("decisions").splitlines()), 4)
        self.cli("verify", manual)
        self.assertEqual(len(list(self.destination.glob("auto-*"))), 1)
        self.cli("doctor")

    def test_scope_and_backup_failure(self):
        self.cli("config", "--backup-dir", ROOT / "public", fail=True)
        (self.destination / "README.md").write_text("別の用途")
        error = self.cli("record", "--role", "main", "--type", "discovery", "--title", "保存済",
                         fail=True)
        self.assertIn("DB 反映済み", error)
        self.assertIn("保存済", self.cli("history"))
        self.assertEqual((self.destination / "README.md").read_text(), "別の用途")

    def test_search_and_history(self):
        self.cli("task", "--role", "main", "T10", "--state", "done", "--title", "別件")
        self.cli("task", "--role", "main", "T1", "--state", "open", "--title", "旧題",
                 "--owner", "main", "--due", "2027-01-01", "--ref", "ABC%_")
        self.cli("task", "--role", "game-design", "T1", "--title", "新題")
        for term in ("旧題", "abc%_", "新題", "t1"):
            matches = self.cli("tasks", "--owner", "main", "--state", "open", "--search", term)
            self.assertIn("T1 [open] 新題 担当 main / 期日 2027-01-01", matches)
            self.assertNotIn("別件", matches)
        self.assertIn("1 件", self.cli("tasks", "--search", "%"))
        self.assertIn("0 件", self.cli("tasks", "--search", "' OR 1=1"))
        history = self.cli("history", "--task", "T1").splitlines()
        self.assertEqual(len(history), 2)
        self.assertIn("新題", history[0])
        self.assertIn("旧題", history[1])
        self.assertEqual(history[0], self.cli("history", "--task", "T1", "--role", "game-design"))
        self.cli("task", "--role", "main", "T1", "--owner", "none", "--due", "none")
        self.assertIn("新題 担当 未定 / 期日 未定", self.cli("tasks", "--owner", "none"))

    def test_link_lifecycle_and_restore(self):
        url = issues.PREFIX + "123"
        cmd = ("task", "--role", "main")
        for code in ("T1", "T2"):
            self.cli(*cmd, code, "--state", "deferred", "--title", "試行")
        self.cli(*cmd, "T1", "--state", "linked", fail=True)
        self.cli(*cmd, "T1", "--issue", url)
        self.cli(*cmd, "T1", "--ref", "追記")
        self.cli(*cmd, "T2", "--issue", url, fail=True)
        self.cli(*cmd, "T1", "--issue", url + "4", fail=True)
        self.cli(*cmd, "T1", "--state", "done", fail=True)
        self.cli(*cmd, "T1", "--unlink", fail=True)
        self.assertEqual(len(self.cli("history", "--task", "T1").splitlines()), 3)
        self.assertIn(url + " (未確認)", self.cli("tasks", "--state", "linked"))
        self.assertIn("GitHub で追跡中", self.cli("briefing"))
        folder = Path(self.cli("backup"))
        new = self.root / "linked"
        self.cli("restore", folder, "--from-json", home=new)
        self.assertEqual(self.cli("tasks"), self.cli("tasks", home=new))
        self.assertEqual(self.cli("history", "--task", "T1"),
                         self.cli("history", "--task", "T1", home=new))
        self.cli(*cmd, "T1", "--unlink", "--state", "open")
        self.assertNotIn(url, self.cli("tasks"))
        self.assertIn("リンク解除 " + url, self.cli("history", "--task", "T1"))
        self.cli("doctor")

    def test_issue_lookup_is_opt_in_and_sends_only_issue_number(self):
        url = issues.PREFIX + "5"
        with store.database(self.home / backup.DB, "rw") as db, patch.object(subprocess, "run") as call:
            store.task(db, "main", "LOCAL", "open", "架空の非公開メモ", ref="非公開の参照")
            for bad in (url + "?query=abc", url + "#abc", url + "/x", issues.PREFIX + "0",
                        url.replace("github.com", "example.org"), url.replace("/issues/", "/pull/"),
                        url.replace("/dopada/", "/other/")):
                with self.assertRaises(ValueError):
                    store.task(db, "main", "LOCAL", None, issue=bad)
            store.task(db, "main", "LOCAL", None, issue=url)
            row, = store.tasks(db)
            store.briefing(db)
            self.assertIn("未確認", store.task_line(row))
            call.assert_not_called()
            call.return_value.stdout = json.dumps(dict(state="closed", html_url=url, title="外部の題名"))
            line = store.task_line(row, github=True)
            self.assertIn("(closed)", line)
            self.assertNotIn("外部の題名", line)
            call.assert_called_once_with(
                ["gh", "api", "--hostname", "github.com", "--method", "GET",
                 f"repos/{issues.REPOSITORY}/issues/5"], capture_output=True, timeout=10, check=True)
            for data in (dict(pull_request={}, state="open", html_url=url),
                         dict(state="open", html_url=url + "1"), {}):
                call.return_value.stdout = json.dumps(data)
                self.assertIn("未確認", issues.status(url))
            call.side_effect = OSError("offline")
            self.assertIn("未確認", issues.status(url))
            self.assertEqual(list(store.tasks(db))[0]["state"], "linked")

    def review_args(self, name="trial", lens="correctness"):
        head = subprocess.check_output(["git", "-C", ROOT, "rev-parse", "HEAD"], text=True).strip()
        base = subprocess.check_output(["git", "-C", ROOT, "rev-parse", "HEAD^1"], text=True).strip()
        return ("review", name, "--role", "main", "--pr", "12", "--lens", lens,
                "--base", base, "--start", base, "--head", head)

    def test_pending_review_and_follow_up(self):
        args = self.review_args()
        self.cli(*args)
        self.assertIn("PENDING", self.cli("reviews"))
        self.cli(*args, fail=True)
        result = ("--verdict", "PASS", "--summary", "4条件を確認",
                  "--finding", "SHOULD", "再確認が必要")
        self.cli(*args, "--lens", "privacy", *result, fail=True)
        self.cli(*args, *result)
        self.cli(*args, *result, fail=True)
        action = ("review-action", "trial", "1", "--role", "main")
        self.cli(*action, "--action", "accepted", "--reason", "再現", "--task", "T1", fail=True)
        self.cli("task", "--role", "main", "T1", "--state", "deferred", "--title", "追試")
        self.cli(*action, "--action", "accepted", "--reason", "再現", "--task", "T1")
        self.cli("task", "--role", "main", "T1", "--state", "done")
        self.assertIn("SHOULD 1", self.cli("briefing"))
        self.assertIn("T1", self.cli("reviews", "--open"))
        self.cli(*action, "--action", "resolved", "--reason", "修正確認")
        self.cli(*action, "--action", "rejected", "--reason", "重複", fail=True)
        self.assertEqual("該当なし", self.cli("reviews", "--open"))
        self.cli(*action, "--action", "reopened", "--reason", "再発")
        history = self.cli("reviews", "--pr", "12", "--history")
        for phrase in ("accepted 再現 T1", "resolved 修正確認 T1", "reopened 再発 T1", "未照合"):
            self.assertIn(phrase, history)
        self.assertEqual("該当なし", self.cli("reviews", "--pr", "11"))
        self.cli("reviews", "--pr", "0", fail=True)
        generation = Path(self.cli("backup"))
        for mode in ((), ("--from-json",)):
            new = self.root / ("json" if mode else "copy")
            self.cli("restore", generation, *mode, home=new)
            self.assertEqual(history, self.cli("reviews", "--history", home=new))
        self.cli("doctor")

    def test_briefing_shows_outstanding_reviews_but_keeps_all_history(self):
        args = self.review_args()
        self.cli(*args)
        self.assertIn("PENDING", self.cli("briefing"))
        self.cli(*args, "--verdict", "INCONCLUSIVE", "--summary", "条件の確認待ち")
        self.cli(*self.review_args("other", "privacy"), "--verdict", "PASS", "--summary", "確認")
        self.assertIn("INCONCLUSIVE", self.cli("briefing"))
        self.cli(*self.review_args("retry"), "--verdict", "PASS", "--summary", "再確認")
        self.assertNotIn("独立レビュー", self.cli("briefing"))
        self.assertIn("INCONCLUSIVE", self.cli("reviews"))

    def test_reject_invalid_review_atomically(self):
        args = self.review_args()
        ok = ("--verdict", "PASS", "--summary", "確認")
        for extra in (("--head", "abcd"), ("--pr", "0"), ("--start", "a"*40),
                      ("--finding", "NOTE", "未回答"), (*ok, "--finding", "MUST", "不整合"),
                      (*ok, "--finding", "NOTE", "最初", "--finding", "NOTE", " "),
                      ("--verdict", "CHANGES_REQUESTED", "--summary", "指摘なし")):
            self.cli(*args, *extra, fail=True)
        self.assertEqual(self.cli("reviews"), "該当なし")
        self.cli(*args, "--verdict", "CHANGES_REQUESTED", "--summary", "修正が必要",
                 "--finding", "MUST", "条件未達")
        self.cli("review-action", "trial", "1", "--role", "main",
                 "--action", "deferred", "--reason", "後日", fail=True)
        self.assertIn("BLOCKED", self.cli("reviews"))

    def test_migrate_five_preserves_targeted_delivery(self):
        self.cli("record", "--role", "main", "--type", "proposal", "--title", "相談",
                 "--to", "game-design:DECISION")
        self.cli("ack", "--role", "game-design", "1")
        self.cli("respond", "--role", "game-design", "1", "--accept")
        with store.database(self.home / backup.DB, "rw") as db:
            self.drop_plans(db)
            db.execute("PRAGMA user_version=5")
            before = store.export(db)
        self.cli("migrate")
        self.cli("migrate")
        saved, = self.destination.glob("schema-*")
        self.assertEqual(backup.verify(saved), before)
        with store.database(self.home / backup.DB) as db:
            self.assertEqual(store.export(db)["tables"], dict(before["tables"], plans=[], edits=[], checkpoint=[]))
        self.assertIn("受諾済み", self.cli("inbox", "--role", "game-design"))
        self.assertEqual(self.cli("inbox", "--role", "performance"), "")
        self.cli("doctor")

    def test_edit_plan_round_trip_and_replacement(self):
        task = ("task", "--role", "orchestrator", "ART")
        initial = ("--state", "open", "--title", "島の制作")
        for args in (("main", "../file"), ("main", "/tmp/file"), ("main", "./file"),
                     ("main", ".git/config"), ("main", "x/*"), ("orchestrator", "file")):
            self.cli(*task, *initial, "--edit", *args, fail=True)
        self.assertEqual(self.cli("history"), "")
        self.cli(*task, *initial, "--edit", "graphic-design", "public/島 a.png",
                 "--edit", "game-design", "public/map.js")
        self.cli(*task, "--integrator", "game-design")
        self.cli(*task, "--state", "running")
        self.cli(*task, "--edit", "main", "public/art.svg")
        self.cli(*task, "--clear-plan", "--integrator", "main", fail=True)
        self.cli(*task, "--clear-plan")
        generation = Path(self.cli("backup"))
        restored = self.root / "restored"
        self.cli("restore", generation, "--from-json", home=restored)
        for folder in (restored, self.home):
            with store.database(folder / backup.DB) as db:
                original = plans.get(db, 1)
                self.assertIsNone(original[0])
                self.assertEqual(len(original[1]), 2)
                self.assertEqual(plans.get(db, 3), ("game-design", original[1]))
                self.assertEqual(plans.get(db, 4), ("game-design", [("main", "public/art.svg")]))
                self.assertIsNone(plans.get(db, 5))

    def test_schema_four_keeps_retired_receipts_and_rejects_invalid_delivery(self):
        self.record("方針")
        with store.database(self.home / backup.DB, "rw") as db:
            self.drop_plans(db)
            db.execute("DROP TABLE deliveries")
            db.execute("INSERT INTO receipts VALUES(1,'former','2026-01-01')")
            db.execute("PRAGMA user_version=4")
        self.cli("migrate")
        self.assertIn("former ACK 確認済み", self.cli("delivery", "1"))
        with self.assertRaises(ValueError), store.database(self.home / backup.DB, "rw") as db:
            db.execute("DELETE FROM deliveries WHERE recipient='former'")
            store.check(db)
        self.cli("doctor")

    def test_schema_four_preserves_review_and_pending_ids(self):
        self.cli(*self.review_args())
        self.record("決定")
        self.record("変更", "--replaces", "1")
        self.cli("task", "--role", "main", "T1", "--state", "done", "--title", "旧作業")
        self.cli("ack", "--role", "performance", "1")
        path = self.home / backup.DB
        with store.database(path, "rw") as db:
            self.drop_plans(db)
            db.execute("DROP TABLE deliveries")
            db.execute("PRAGMA user_version=4")
            before = store.export(db)
            expected = {r: [e["id"] for e in store.inbox(db, r)] for r in store.ROLES}
        self.cli("migrate")
        self.cli("migrate")
        saved, = self.destination.glob("schema-*")
        self.assertEqual(backup.verify(saved), before)
        with store.database(path) as db:
            tables = store.export(db)["tables"]
            self.assertEqual({k: tables[k] for k in store.V4}, before["tables"])
            for role, ids in expected.items():
                self.assertCountEqual([e["id"] for e in store.inbox(db, role)], ids)
        inbox = self.cli("inbox", "--role", "orchestrator")
        self.assertIn("後続 #2", inbox)
        self.assertIn("FYI 参考 1件", inbox)
        self.assertNotIn("ACTION", inbox)
        self.cli("restore", saved, "--from-json", home=self.root / "old")
        self.assertEqual(inbox, self.cli("inbox", "--role", "orchestrator", home=self.root / "old"))
        self.cli("doctor")

    def test_schema_three_keeps_links_and_every_event(self):
        task = ("task", "--role", "main", "T1")
        self.cli(*task, "--state", "open", "--title", "Issue 参照")
        self.cli(*task, "--issue", issues.PREFIX + "11")
        self.cli("ack", "--role", "orchestrator", "1")
        path = self.home / backup.DB
        with store.database(path, "rw") as db:
            self.legacy_tables(db)
            db.execute("PRAGMA user_version=3")
            before = store.export(db)
        self.cli("migrate")
        self.cli("migrate")
        generation, = self.destination.glob("schema-*")
        self.assertEqual(backup.verify(generation), before)
        with store.database(path) as db:
            after = store.export(db)["tables"]
            self.assertEqual({k: after[k] for k in before["tables"]}, before["tables"])
            self.assertEqual(reviews.load(db), {})
        new = self.root / "legacy"
        self.cli("restore", generation, "--from-json", home=new)
        self.assertEqual(self.cli("tasks"), self.cli("tasks", home=new))
        self.cli("doctor")

    @staticmethod
    def drop_plans(db):
        db.execute("DROP TABLE checkpoint")
        db.execute("DROP TABLE edits")
        db.execute("DROP TABLE plans")

    @staticmethod
    def legacy_tables(db):
        Coordination.drop_plans(db)
        db.execute("DROP TABLE deliveries")
        for table in reversed(reviews.TABLES):
            db.execute(f"DROP TABLE {table}")

    def test_migrate_preserves_history_and_receipts(self):
        self.record("初期決定")
        self.record("更新", "--replaces", "1")
        self.cli("ack", "--role", "game-design", "1", "2")
        self.cli("task", "--role", "main", "T1", "--state", "open", "--title", "開始")
        self.cli("task", "--role", "main", "T1", "--state", "running", "--title", "続行")
        with store.database(self.home / backup.DB, "rw") as db:
            self.legacy_tables(db)
            db.execute("PRAGMA user_version=1")
            before = store.export(db)
        self.cli("migrate")
        self.cli("migrate")
        saved, = self.destination.glob("schema-*")
        self.assertEqual(backup.verify(saved), before)
        with store.database(self.home / backup.DB) as db:
            self.assertEqual(store.export(db), dict(schema=store.VERSION, tables=dict(
                before["tables"], reviews=[], findings=[], finding_actions=[],
                edits=[], plans=[], checkpoint=[], deliveries=store.upgraded(before)["tables"]["deliveries"])))
        self.cli("restore", saved, home=self.root / "old")
        self.assertEqual(len(self.cli("history", "--task", "T1").splitlines()), 2)
        self.cli("doctor")

    def test_real_legacy_columns(self):
        path = self.home / backup.DB
        with store.database(path, "rw") as db:
            self.legacy_tables(db)
            db.executescript("""
                DROP TABLE tasks;
                DROP TABLE receipts;
                DROP TABLE events;
                CREATE TABLE events(id INTEGER PRIMARY KEY, created, role, kind, title, body,
                                    priority, actor, ref, replaces);
                CREATE TABLE receipts(event, role, processed);
                CREATE TABLE tasks(code, event, state, owner, due);
                INSERT INTO events VALUES
                 (1,'2026-01-01','main','task','試作','T1 open 担当 未定 期日 未定','normal','chief','',NULL),
                 (2,'2026-01-02','main','task','改訂','T1 review 担当 main 期日 未定','normal','chief','',NULL);
                INSERT INTO tasks VALUES ('T1',2,'review','main',NULL);
                INSERT INTO receipts VALUES (1,'orchestrator','2026-01-02');
                PRAGMA user_version=2;
            """)
        self.cli("migrate")
        self.assertIn("試作", self.cli("history", "--task", "T1"))
        self.assertIn("改訂", self.cli("tasks", "--search", "試作"))
        self.assertNotIn("試作", self.cli("inbox", "--role", "orchestrator"))
        self.cli("doctor")

    def test_failed_migration_rolls_back(self):
        self.record("保持")
        path = self.home / backup.DB
        with store.database(path, "rw") as db:
            self.legacy_tables(db)
            db.execute("PRAGMA user_version=1")
            data = store.export(db)
        del data["tables"]["events"][0]["title"]
        with self.assertRaises(ValueError), store.database(path, "rw", versions=(1,)) as db:
            store.load(db, data, upgrade=True)
        with store.database(path, versions=(1,)) as db:
            self.assertIn("保持", store.briefing(db))

    def test_retired_chief(self):
        role = "old-chief"
        with patch.object(store, "ROLES", (*store.ROLES, role)):
            with store.database(self.home / backup.DB, "rw") as db:
                store.task(db, role, "OLD", "running", "引継ぎ対象", owner=role)
            folder = backup.snapshot(self.home / backup.DB, self.destination, "manual")
        self.cli("doctor")
        self.assertIn("引継ぎ対象", self.cli("history", "--role", role))
        self.cli("ack", "--role", role, "1", fail=True)
        self.cli("task", "--role", "main", "OLD", "--state", "open", "--owner", role, fail=True)
        new = self.root / "new"
        self.cli("restore", folder, home=new)
        self.assertIn("OLD [review] 引継ぎ対象 担当 main", self.cli("briefing", home=new))
        self.cli("task", "--role", "main", "OLD", "--state", "open", "--owner", "main")
        self.cli("doctor")

    def test_schema(self):
        with store.database(self.home / backup.DB, "rw") as db:
            db.execute("PRAGMA user_version=77")
        self.cli("briefing", fail=True)
        self.cli("backup", fail=True)
        self.cli("init", fail=True)


class Rotation(unittest.TestCase):
    def test_daily_weekly_monthly_union(self):
        dates = [date(2026, 12, 15) - timedelta(days=i) for i in range(450)]
        names = [f"auto-{d:%Y%m%d}T000000000000Z-abcdef01" for d in dates]
        drop = set(backup.expired(names))
        keep = [d for d, n in zip(dates, names) if n not in drop]
        self.assertEqual(keep[:14], dates[:14])
        self.assertEqual(len({(d.year, d.month) for d in keep}), 12)
        for n in range(8):
            self.assertIn(dates[7*n].isocalendar()[:2], {d.isocalendar()[:2] for d in keep})
        self.assertIn(names[-1], drop)


if __name__ == "__main__":
    unittest.main()

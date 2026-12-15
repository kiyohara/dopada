"""Run against isolated local stores. Never use the developer's live DB."""
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts.coordination import backup, store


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

    def test_migrate_preserves_history_and_receipts(self):
        self.record("初期決定")
        self.record("更新", "--replaces", "1")
        self.cli("ack", "--role", "game-design", "1", "2")
        self.cli("task", "--role", "main", "T1", "--state", "running", "--title", "続行")
        with store.database(self.home / backup.DB, "rw") as db:
            db.execute("PRAGMA user_version=1")
            before = store.export(db)
        self.cli("migrate")
        self.cli("migrate")
        saved, = self.destination.glob("schema-*")
        self.assertEqual(backup.verify(saved), before)
        with store.database(self.home / backup.DB) as db:
            self.assertEqual(store.export(db), dict(before, schema=store.VERSION))
        self.cli("restore", saved, home=self.root / "old")
        self.cli("doctor")

    def test_failed_migration_rolls_back(self):
        self.record("保持")
        path = self.home / backup.DB
        with store.database(path, "rw") as db:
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

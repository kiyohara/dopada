"""Local handoff tests. No QA service or browser is started."""
from contextlib import redirect_stderr, redirect_stdout
import io
import json
from pathlib import Path
import os
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import qa

SHA = "a" * 40


class Handoff(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name).resolve()
        self.addCleanup(os.chdir, Path.cwd())
        os.chdir(self.root)
        for change in (patch.object(qa, "ROOT", self.root),
                       patch.object(qa, "revision", return_value=SHA)):
            change.start()
            self.addCleanup(change.stop)

    def cli(self, code, *args):
        out = io.StringIO()
        with patch.object(sys, "argv", ["qa.py", *args]), redirect_stdout(out), redirect_stderr(out):
            actual = qa.main()
        self.assertEqual(code, actual, out.getvalue())
        return out.getvalue().strip()

    def start(self, scope="static"):
        run = self.cli(0, "init", "--scope", scope)
        self.assertRegex(run, "^q-[a-f0-9]{32}$")
        self.assertEqual(self.cli(0, "check", run, "--scope", scope), SHA)
        self.run_id = run
        self.base = self.root / ".qa-runs" / run
        self.dest = self.base / scope
        return run

    def submit(self, scope="static", status="complete"):
        dest = self.base / scope
        first = f"{self.run_id} {scope} {SHA}\n"
        key = scope + "-001"
        ref = "evidence/" + ("first-look.md" if scope == "ui" else "notes.md")
        observed = status != "blocked"
        report = "架空の確認 " + (key if observed else "未実施")
        (dest / "report.md").write_text(first + report, encoding="utf-8")
        (dest / ref).write_text(first + "架空の条件と記録", encoding="utf-8")
        result = dict(run_id=self.run_id, scope=scope, sha=SHA, status=status,
                      environment="隔離した架空環境", coverage=["表示"] if observed else [],
                      unverified=[] if status == "complete" else ["操作を確認できない"],
                      evidence=[ref], findings=[dict(id=key, basis="static", severity="low",
                          confidence="medium", steps="初期状態", expected="空", actual="表示",
                          impact="判別が難しい", evidence=[ref])] if observed else [])
        (dest / "result.json").write_text(json.dumps(result), encoding="utf-8")
        return result

    def check(self, code=1, scope="static"):
        return self.cli(code, "validate", self.run_id, "--scope", scope)

    def test_single(self):
        first = self.start()
        self.submit()
        self.check(0)
        self.check(1, "all")
        self.check(1, "ui")
        self.cli(1, "check", first, "--scope", "static")
        self.assertNotEqual(self.start(), first)
        self.cli(0, "validate", first, "--scope", "static")

    def test_batch(self):
        self.start("all")
        self.submit("ui")
        self.check(0, "ui")
        self.check(1, "all")
        for name in qa.SCOPES[1:]:
            self.submit(name)
        self.check(0, "all")
        self.submit("static", "partial")
        self.check(2, "all")
        self.submit("ui", "blocked")
        self.check(2, "ui")
        (self.base / "performance/report.md").unlink()
        self.check(1, "all")

    def test_wrong_identity(self):
        self.start()
        self.submit()
        for bad in ("..", "../" + self.run_id, self.run_id + "/.", self.run_id.upper()):
            self.cli(1, "validate", bad, "--scope", "static")
        with patch.object(qa, "revision", return_value="b"*40):
            self.check()
        meta = self.base / "run.json"
        meta.write_text(meta.read_text().replace(SHA, "c"*40))
        self.check()

    def test_bad_json_and_coverage(self):
        self.start()
        path = self.dest / "result.json"
        for raw in ("{", "[]", '{"x":1,"x":2}', "null"):
            path.write_text(raw)
            self.check()
        for key, value in (("scope","ui"), ("run_id","q-"+"1"*32), ("sha","a"),
                           ("other",0), ("environment",{}), ("status","ok"),
                           ("unverified",["未観察"]), ("coverage",[]), ("coverage", [None]),
                           ("findings",[{}]), ("evidence",[])):
            result = self.submit()
            result[key] = value
            path.write_text(json.dumps(result))
            self.check()

    def test_finding(self):
        self.start()
        path = self.dest / "result.json"
        for key, value in (("id","ui-001"), ("basis","ok"), ("steps"," "), ("impact",1),
                           ("severity",""), ("confidence",False), ("evidence",["evidence/b.md"])):
            result = self.submit()
            result["findings"][0][key] = value
            path.write_text(json.dumps(result))
            self.check()
        result = self.submit()
        result["findings"] *= 2
        path.write_text(json.dumps(result))
        self.check()
        self.submit()
        p = self.dest / "report.md"
        p.write_text(p.read_text().replace("001", "123"))
        self.check()

    def test_evidence(self):
        self.start()
        for ref in ("../outside.md", "/tmp/example.md", "evidence/../report.md",
                    "evidence/a/b.md", "evidence\\notes.md", "evidence/missing.md"):
            result = self.submit()
            result["evidence"] = result["findings"][0]["evidence"] = [ref]
            (self.dest / "result.json").write_text(json.dumps(result))
            self.check()
        self.submit()
        p = self.dest / "evidence/notes.md"
        p.write_text(p.read_text().splitlines()[0] + "\n")
        self.check()
        p.write_bytes(b"\xff")
        self.check()
        self.submit()
        (self.dest / "evidence/unused.md").write_text("追加")
        self.check()

    def test_cross_run(self):
        self.start()
        self.submit()
        old = self.dest
        self.start()
        for leaf in ("evidence/notes.md", "report.md", "result.json"):
            self.submit()
            (self.dest / leaf).write_bytes((old / leaf).read_bytes())
            self.check()

    def test_links_at_every_level(self):
        self.start()
        self.submit()
        for p in (self.base.parent, self.base, self.base / "run.json", self.dest,
                  self.dest / "report.md", self.dest / "result.json",
                  self.dest / "evidence", self.dest / "evidence/notes.md"):
            other = self.root / "other"
            p.rename(other)
            p.symlink_to(other)
            self.check()
            p.unlink()
            other.rename(p)
        os.link(self.dest / "report.md", self.root / "alias")
        self.check()

    def test_init_link(self):
        target = self.root / "other"
        target.mkdir()
        (self.root / ".qa-runs").symlink_to(target)
        self.cli(1, "init", "--scope", "all")
        self.assertEqual(list(target.iterdir()), [])

    def test_outside_link_in_report(self):
        self.start()
        self.submit()
        path = self.dest / "report.md"
        path.write_text(path.read_text() + "\n[資料](../../other.md)")
        self.check()

    def test_ui_first_look(self):
        self.start("ui")
        result = self.submit("ui")
        (self.dest / "evidence/first-look.md").rename(self.dest / "evidence/notes.md")
        result["evidence"] = result["findings"][0]["evidence"] = ["evidence/notes.md"]
        (self.dest / "result.json").write_text(json.dumps(result))
        self.check(1, "ui")


class Skills(unittest.TestCase):
    def test_language_review_after_first_look(self):
        folder = ROOT / ".claude/skills"
        checklist = "docs/qa/language.md"
        table = (ROOT / checklist).read_text()
        for scope in ("ui", "concept", "all"):
            text = (folder / ("dopada-qa-" + scope) / "SKILL.md").read_text()
            self.assertIn("対象画面・状態・根拠・修正例", text)
            if scope == "all":
                self.assertIn("ui と concept", text)
                self.assertIn("事前にはチェック項目や例を渡さない", text)
            else:
                self.assertIn(checklist, text)
            if scope == "ui":
                before, after = text.split("## 答え合わせと提出")
                self.assertNotIn(checklist, before)
                self.assertIn("初回記録を固定した後に限り", after)
        for marker in ("星の起源", "星の雫", "規定100打", "30日後"):
            self.assertIn(marker, table)
            for entry in ("ui", "all"):
                self.assertNotIn(marker, (folder / ("dopada-qa-" + entry) / "SKILL.md").read_text())
            self.assertNotIn(marker, (ROOT / "docs/qa/report.md").read_text())

    def test_discovery(self):
        for name in (*qa.SCOPES, "all", "triage"):
            platform = ".agents" if name == "triage" else ".claude"
            slug = "dopada-qa-" + name
            path = ROOT / platform / "skills" / slug / "SKILL.md"
            front, body = path.read_text(encoding="utf-8").split("---\n", 2)[1:]
            self.assertIn("name: " + slug, front.splitlines())
            self.assertRegex(front, r"description: \S")
            self.assertIn("docs/qa/report.md", body)
            if name in qa.SCOPES:
                coordinator = path.parents[1] / "dopada-qa-all/SKILL.md"
                self.assertIn(path.relative_to(ROOT).as_posix(), coordinator.read_text())
                self.assertIn("validate <run-id> --scope " + name, body)


if __name__ == "__main__":
    unittest.main()

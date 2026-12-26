"""配信ファイルと検査入口の回帰テスト。配信用の原本は変更しない。"""
from contextlib import redirect_stdout
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from scripts import browser, pages


class Assets(unittest.TestCase):
    def test_missing_files(self):
        files = pages.site_files()
        for image in ("unlock-rainbow", "romaji-neko", "romaji-senaka"):
            with self.subTest(image=image):
                subset = files.copy()
                del subset[f"assets/{image}.svg"]
                with self.assertRaisesRegex(SystemExit, f"js/.* → assets/{image}.svg"):
                    pages.references(subset)

    def test_relative_paths_and_candidates(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp).resolve()
            for name, text in {
                "index.html": '<script src="js/test.js"></script><link href="css/test.css">',
                "js/test.js": "const art = './assets/one.svg?ver=1#first';",
                "css/test.css": "body { background:url(../assets/two.svg) }",
                "assets/one.svg": "", "assets/two.svg": "", "assets/three.svg": ""
            }.items():
                path = root / name
                path.parent.mkdir(exist_ok=True)
                path.write_text(text)
            out = io.StringIO()
            with redirect_stdout(out):
                pages.check(pages.site_files(root))
            self.assertIn("未使用候補（要確認） assets/three.svg", out.getvalue())
            self.assertNotIn("one.svg", out.getvalue())
            self.assertNotIn("two.svg", out.getvalue())


class Suites(unittest.TestCase):
    def test_coverage(self):
        node = browser.NODE_ONLY
        all_cases = browser.cases("all")
        self.assertEqual(sorted(node.union(all_cases)),
                         sorted(p.stem for p in (ROOT / "tests").glob("*.cjs")))
        self.assertTrue(set(browser.SMOKE) < set(all_cases))
        self.assertIn("whale", all_cases)
        workflow = (ROOT / ".github/workflows/pages.yml").read_text()
        for name in node:
            self.assertIn(f"run: node tests/{name}.cjs", workflow)

    def test_failure_survives_later_success(self):
        with patch.object(sys, "argv", ["browser.py", "smoke"]), \
             patch.object(browser.shutil, "which", return_value="chrome"), \
             patch.object(browser, "run", side_effect=[False]+[True]*(len(browser.SMOKE)-1)) as run, \
             patch("sys.stderr", io.StringIO()), redirect_stdout(io.StringIO()):
            self.assertEqual(browser.main(), 1)
            self.assertEqual(run.call_count, len(browser.SMOKE))


if __name__ == "__main__":
    unittest.main()

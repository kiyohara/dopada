"""配信ファイルと検査入口の回帰テスト。配信用の原本は変更しない。"""
from contextlib import redirect_stdout
import io
import os
from pathlib import Path
import shutil
import subprocess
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

    def test_public_preview(self):
        files = pages.site_files()
        image = "assets/replay-cover.png"
        self.assertIn(image, pages.references(files))
        self.assertEqual(files[image].read_bytes()[:24], bytes.fromhex(
            "89504e470d0a1a0a0000000d49484452000004b000000276"))
        with self.assertRaisesRegex(SystemExit, "index.html → assets/replay-cover.png"):
            pages.references({k: v for k, v in files.items() if k != image})
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp, "index.html")
            html = files["index.html"].read_text()
            for target in ("", "?x=1", "#replay=abc"):
                bad = html.replace(pages.URL + image, pages.URL + image + target, 1)
                if not target:
                    bad = html.replace(pages.URL + image, "", 1)
                path.write_text(bad)
                with self.assertRaisesRegex(SystemExit, "共有画像"):
                    pages.references({"index.html": path})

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


class Generated(unittest.TestCase):
    def test_offline(self):
        subprocess.run(["node", ROOT / "scripts/generated.cjs"], check=True)

    def test_check_mode(self):
        # 小さな代役で生成手順の分岐を試す。実物の再ビルド検査は別途行う。
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for folder in ("hands", "vendor", "public/wasm", "public/vendor", "three/build", "terser/dist"):
                (root / folder).mkdir(parents=True)
            for script in ("hands/build.sh", "vendor/pack.cjs"):
                shutil.copy(ROOT / script, root / script)
            rustc = root / "rustc"
            rustc.write_text('#!/bin/sh\nif [ "$1" = --version ]; then echo "rustc 1.98.0 (test)"; exit; fi\n'
                             'for output do :; done\nprintf test > "$output"\n')
            rustc.chmod(0o700)
            env = dict(os.environ, PATH=tmp + os.pathsep + os.environ["PATH"])
            (root / "three/package.json").write_text('{"name":"three","version":"0.180.0"}')
            (root / "terser/package.json").write_text('{"name":"terser","version":"5.44.1"}')
            (root / "three/LICENSE").write_text("Test license\n")
            (root / "three/build/three.cjs").write_text("exports.REVISION='180';")
            (root / "terser/dist/bundle.min.js").write_text("this.Terser={minify:code=>({code})};")
            opts = dict(cwd=root, env=env, capture_output=True)
            for cmd, args, dest in [
                (["sh", "hands/build.sh"], [], "public/wasm/glass.wasm.js"),
                (["node", "vendor/pack.cjs"], ["three", "terser"], "public/vendor/three.min.js"),
            ]:
                with self.subTest(dest=dest):
                    subprocess.run(cmd + args, check=True, **opts)
                    check = cmd + ["--check"] + args
                    subprocess.run(check, check=True, **opts)
                    output = root / dest
                    output.write_bytes(b"unchanged")
                    self.assertNotEqual(subprocess.run(check, **opts).returncode, 0)
                    self.assertEqual(output.read_bytes(), b"unchanged")
            (root / "terser/package.json").write_text('{"name":"terser","version":"0.0.0"}')
            result = subprocess.run(["node", "vendor/pack.cjs", "three", "terser"], **opts)
            self.assertNotEqual(result.returncode, 0)
            self.assertIn(b"terser@5.44.1", result.stderr)
            self.assertEqual((root / "public/vendor/three.min.js").read_bytes(), b"unchanged")

    def test_drift(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            for name in ("scripts/generated.cjs", "hands/glass.rs", "hands/build.sh",
                         "public/wasm/glass.wasm.js", "vendor/pack.cjs", "public/vendor/three.min.js"):
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(ROOT / name, root / name)
            for name, before, after, expected in [
                ("hands/glass.rs", b"", b" ", "hands/glass.rs"),
                ("hands/build.sh", b"", b"#", "hands/build.sh"),
                ("public/wasm/glass.wasm.js", b"AGFz", b"AAAA", "Wasm"),
                ("vendor/pack.cjs", b"5.44.1", b"0.0.0", "vendor/pack.cjs"),
                ("public/vendor/three.min.js", b"MIT License", b"Test License", "許諾文"),
                ("public/vendor/three.min.js", b'"180"', b'"181"', "three.min.js"),
            ]:
                with self.subTest(name=name, change=before):
                    file = root / name
                    original = file.read_bytes()
                    file.write_bytes(original.replace(before, after, 1))
                    result = subprocess.run(["node", "scripts/generated.cjs"], cwd=root,
                                            capture_output=True, text=True)
                    file.write_bytes(original)
                    self.assertNotEqual(result.returncode, 0)
                    self.assertIn(expected, result.stderr)


class Suites(unittest.TestCase):
    def test_coverage(self):
        node = browser.NODE_ONLY
        self.assertTrue({"hands", "flight", "replay-link", "score", "spelling", "tone-contract"} <= node)
        all_cases = browser.cases("all")
        self.assertEqual(sorted(node.union(all_cases)),
                         sorted(p.stem for p in (ROOT / "tests").glob("*.cjs")))
        self.assertTrue(set(browser.SMOKE) < set(all_cases))
        release = browser.cases("release")
        self.assertEqual(len(set(release)), len(release))
        self.assertTrue(set(browser.SMOKE) < set(release) < set(all_cases))
        self.assertTrue({"island-contract", "profile-conflict", "replay", "dopa"} <= set(release))
        self.assertIn("whale", all_cases)
        workflow = (ROOT / ".github/workflows/pages.yml").read_text()
        gate = workflow.index("run: python3 scripts/browser.py release")
        self.assertLess(gate, workflow.index("uses: actions/upload-pages-artifact"))
        step = workflow[workflow.rindex("      - ", 0, gate):workflow.index("\n      - ", gate)]
        self.assertIn("if: github.ref_type == 'tag'\n", step)
        self.assertNotIn("continue-on-error", step)
        self.assertTrue(step.rstrip().endswith("run: python3 scripts/browser.py release"))
        for name in node:
            self.assertIn(f"run: node tests/{name}.cjs", workflow)

    def test_index(self):
        index = (ROOT / "docs/qa/implementation.md").read_text().split("## 機能ごとの責務と検査")[1].split("###")[0]
        listed = {name for line in index.splitlines() if line.startswith("| ") and "、" in line
                  for name in line.split("|")[-2].strip().split("、")}
        self.assertEqual(listed, {p.stem for p in (ROOT / "tests").glob("*.cjs")})

    def test_failure_survives_later_success(self):
        with patch.object(sys, "argv", ["browser.py", "smoke"]), \
             patch.object(browser.shutil, "which", return_value="chrome"), \
             patch.object(browser, "run", side_effect=[False]+[True]*(len(browser.SMOKE)-1)) as run, \
             patch("sys.stderr", io.StringIO()), redirect_stdout(io.StringIO()):
            self.assertEqual(browser.main(), 1)
            self.assertEqual(run.call_count, len(browser.SMOKE))


if __name__ == "__main__":
    unittest.main()

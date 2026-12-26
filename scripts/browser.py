"""Chrome を使う回帰検査を、リポジトリのルートで順に実行する。"""
import argparse
import os
from pathlib import Path
import shutil
import signal
import subprocess
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
NODE_ONLY = {"flight", "hands", "replay-link", "score", "spelling", "tone-contract"}
SMOKE = ("alternate", "arena", "ascent-motion")


# 配信前は短時間版に加え、実際の保存・地図・購入・録画を通す。
RELEASE = SMOKE + ("island-contract", "keyboard-flow", "resume-island",
                   "profile-conflict", "result-goal", "dopa", "replay")


def cases(suite):
    if suite == "release":
        return list(RELEASE)
    if suite == "smoke":
        return list(SMOKE)
    return sorted(p.stem for p in (ROOT / "tests").glob("*.cjs") if p.stem not in NODE_ONLY)


def run(name, chrome, env, timeout):
    # whale は引数なしだとモデル検査だけで終了する。Chrome のパスを必ず渡す。
    with subprocess.Popen(["node", f"tests/{name}.cjs", chrome], cwd=ROOT, env=env,
                          stdin=subprocess.DEVNULL, start_new_session=True) as child:
        try:
            return child.wait(timeout=timeout) == 0
        except (subprocess.TimeoutExpired, KeyboardInterrupt) as exc:
            # この検査で起動したプロセスだけを対象にする。
            try:
                os.killpg(child.pid, signal.SIGKILL)
            except ProcessLookupError:
                pass
            if isinstance(exc, KeyboardInterrupt):
                raise
            print(f"{name}: {timeout} 秒で中断", file=sys.stderr)
            return False


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("suite", choices=["smoke", "release", "all"])
    parser.add_argument("--list", action="store_true", help="検査名のみ表示")
    parser.add_argument("--timeout", type=int, default=180, help="1件の上限秒数")
    args = parser.parse_args()
    names = cases(args.suite)
    if args.timeout < 1 or not set(SMOKE) <= set(names) or len(names) != len(set(names)):
        parser.error("制限時間または検査一覧を確認してください")
    if args.list:
        print(*names, sep="\n")
        return 0
    chrome = shutil.which(os.environ.get("CHROME_BIN") or "google-chrome")
    if not chrome and not os.environ.get("CHROME_BIN"):
        chrome = shutil.which("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    if not chrome or not shutil.which("node"):
        parser.error("Node.js と Chrome が必要です。Chrome の実行ファイルは CHROME_BIN で指定できます")
    env = dict(os.environ, CHROME_BIN=os.path.abspath(chrome))
    for key in ("COST_ENTRY", "COST_REVERSE", "MAP_ENTRY", "MAP_DIAG", "MAP_DPR", "HORIZON_SHOTS", "READING_SHOTS", "READING_FLAT"):
        env.pop(key, None)
    failed = []
    for i, name in enumerate(names, 1):
        start = time.monotonic()
        print(f"[{i}/{len(names)}] {name}", flush=True)
        ok = run(name, env["CHROME_BIN"], env, args.timeout)
        if not ok:
            failed.append(name)
        print(f"{name} {'OK' if ok else 'FAIL'} {time.monotonic()-start:.1f}s", flush=True)
    print(f"{len(names)-len(failed)}/{len(names)} 件成功", flush=True)
    if failed:
        print("失敗:", ", ".join(failed), file=sys.stderr)
    return int(bool(failed))


if __name__ == "__main__":
    sys.exit(main())

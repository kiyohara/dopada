"""DOPADA の作業状況を集約する。既定ではローカルの読み取りだけを行う。"""
import argparse
import json
import sqlite3
from pathlib import Path
import subprocess
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.preview import ROOT, ROLES, git, preview_status, worktrees
from scripts.coordination import store
from scripts.coord import DEFAULT_HOME
from scripts.coordination.backup import DB


def distance(root, ref):
    counts = git(root, "rev-list", "--left-right", "--count", f"{ref}...HEAD").split()
    if len(counts) != 2:
        return "比較不可"
    behind, ahead = counts
    return f"+{ahead}/-{behind}"


def pull_requests(branch, head):
    if not branch or branch == "main":
        return "—"
    try:
        result = subprocess.run(
            ["gh", "pr", "list", "--base", "main", "--head", branch,
             "--state", "open", "--json", "number,headRefOid,statusCheckRollup"],
            cwd=ROOT, capture_output=True, text=True, timeout=15, check=True)
        rows = json.loads(result.stdout)
    except (OSError, subprocess.SubprocessError, ValueError):
        return "取得不可"
    reports = []
    for row in rows:
        checks = row.get("statusCheckRollup") or []
        states = sorted({c.get("conclusion") or c.get("state") or c.get("status") or "?"
                         for c in checks})
        match = "" if row["headRefOid"] == head else " (手元と別のHEAD)"
        reports.append(f'#{row["number"]}{match} CI {",".join(states) or "未報告"}')
    return " / ".join(reports) or "PRなし"


def summary(role, root, github=False):
    branch = git(root, "branch", "--show-current")
    head = git(root, "rev-parse", "--verify", "HEAD")
    if not head:
        return f"{role}  HEAD取得不可"
    changes = subprocess.run(
        ["git", "--no-optional-locks", "-C", root, "status", "--porcelain", "-z"],
        capture_output=True)
    dirty = "取得不可" if changes.returncode else "あり" if changes.stdout else "なし"
    ref = "origin/main" if role == "main" else "main"
    preview, _ = preview_status(root)
    line = (f"{role}  {branch or 'detached'}@{head[:8]}  対{ref} {distance(root, ref)}"
            f"  未コミット {dirty}  {ROLES[role][1]} {preview}")
    if github:
        line += "  " + pull_requests(branch, head)
    return line


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sessions", action="store_true", help="端末内でのみ使うセッションIDと作業場所も表示")
    parser.add_argument("--github", action="store_true", help="gh で main 宛ての未マージ PR と CI を照会")
    args = parser.parse_args()
    roots = worktrees()
    if (DEFAULT_HOME / DB).is_file():
        try:
            with store.database(DEFAULT_HOME / DB) as db:
                counts = [f"{r} {len(list(store.inbox(db, r)))}" for r in store.ROLES]
                print("未処理  " + " / ".join(counts))
        except (sqlite3.Error, ValueError, OSError):
            print("共有DB未確認。python3 scripts/coord.py doctor で確認してください")
    for role in ROLES:
        print(summary(role, roots[role], args.github) if role in roots else f"{role}  worktree未登録")
    if args.sessions:
        for role in ("orchestrator", *ROLES):
            thread = git(ROOT, "config", "--local", "--get", f"dopada.thread-{role}")
            root = roots.get("main" if role == "orchestrator" else role)
            print(f"{role}  {thread or '未登録'}  {root or '場所不明'}")


if __name__ == "__main__":
    main()

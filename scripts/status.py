"""DOPADA の作業状況を集約する。既定ではローカルの読み取りだけを行う。"""
import argparse
import sqlite3
from pathlib import Path
import subprocess
import sys

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.preview import ROOT, ROLES, git, preview_status, worktrees
from scripts.coordination import dashboard, delivery, issues, overview, reviews, store
from scripts.coord import DEFAULT_HOME
from scripts.coordination.backup import DB


def distance(root, ref):
    counts = git(root, "rev-list", "--left-right", "--count", f"{ref}...HEAD").split()
    if len(counts) != 2:
        return "比較不可"
    behind, ahead = counts
    return f"+{ahead}/-{behind}"


def summary(role, root, branches=None):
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
    if branches is not None and branch:
        branches[branch] = (role, head)
    return line


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sessions", action="store_true", help="端末内でのみ使うセッションIDと作業場所も表示")
    parser.add_argument("--github", action="store_true", help="gh で Issue・PR・CI を確認。--overview では直近の Pages 配信も照会")
    parser.add_argument("--overview", action="store_true", help="代表用の判断待ち・停滞・競合候補を表示")
    parser.add_argument("--details", action="store_true", help="--overview で分岐・統合の候補も全件表示")
    parser.add_argument("--stale-days", type=int, help="停滞候補にする日数。既定7日")
    args = parser.parse_args()
    if args.details and not args.overview:
        parser.error("--details は --overview と一緒に指定してください")
    if args.stale_days is not None and (not args.overview or args.stale_days < 1):
        parser.error("--stale-days は --overview と一緒に1以上を指定してください")
    roots = worktrees()
    if args.overview:
        for line in overview.report(DEFAULT_HOME, roots, args.stale_days or 7, args.github, details=args.details):
            print(line)
    else:
        standard(roots, args.github)
    if args.sessions:
        for role in ("orchestrator", *ROLES):
            thread = git(ROOT, "config", "--local", "--get", f"dopada.thread-{role}")
            root = roots.get("main" if role == "orchestrator" else role)
            print(f"{role}  {thread or '未登録'}  {root or '場所不明'}")


def standard(roots, github):
    branches = {}
    links = None
    groups = None
    if (DEFAULT_HOME / DB).is_file():
        try:
            with store.database(DEFAULT_HOME / DB) as db:
                db.execute("BEGIN")
                counts = [f"{r}  {delivery.counts(store.inbox(db, r))}" for r in store.ROLES]
                if github:
                    links = {int(issues.number(row["issue_url"])): row
                             for row in store.tasks(db, state="linked")}
                groups = reviews.load(db)
            print("受信箱", *counts, sep="\n  ")
        except (sqlite3.Error, ValueError, OSError):
            print("共有DB未確認。python3 scripts/coord.py doctor で確認してください")
    for role in ROLES:
        print(summary(role, roots[role], branches) if role in roots else f"{role}  worktree未登録")
    if github:
        for line in dashboard.report(links, branches, groups):
            print(line)
    elif groups:
        for pr, rows in groups.items():
            print(f"PR #{pr}  " + reviews.compact(rows))


if __name__ == "__main__":
    main()

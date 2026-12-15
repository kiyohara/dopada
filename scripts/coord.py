"""DOPADA のチーフ間の共有記録と引っ越し。Python 標準ライブラリのみ。"""
import argparse
import fcntl
import os
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory

if not __package__:
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from scripts.coordination import backup, store
from scripts.preview import ROOT, git, worktrees

DEFAULT_HOME = Path.home() / ".local/share/dopada"


def options():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--home", type=Path, default=DEFAULT_HOME, help="隔離した検証・復元先")
    sub = parser.add_subparsers(dest="command", required=True)
    for name in ("init", "briefing", "decisions", "doctor", "migrate"):
        sub.add_parser(name)
    sub.add_parser("config").add_argument("--backup-dir", type=Path)
    sub.add_parser("backup").add_argument("--reason", choices=("manual", "migration", "schema"),
                                          default="manual")
    for name in ("verify", "restore"):
        p = sub.add_parser(name)
        p.add_argument("folder", type=Path)
        p.add_argument("--from-json", action="store_true")
    p = sub.add_parser("history")
    p.add_argument("--role", help="廃止した担当の記録も照会可能")
    p.add_argument("--limit", type=int, default=20)
    for name in ("record", "inbox", "ack", "task"):
        p = sub.add_parser(name)
        p.add_argument("--role", required=True, choices=store.ROLES)
        if name == "ack":
            p.add_argument("ids", nargs="+", type=int)
        if name in ("record", "task"):
            p.add_argument("--title", required=name == "record")
            p.add_argument("--actor", choices=store.ACTORS, default="chief")
            p.add_argument("--ref", default="", help="関連する資料、コミット、依頼ID")
        if name == "task":
            p.add_argument("code")
            p.add_argument("--state", choices=store.STATES, required=True)
            p.add_argument("--owner", choices=store.ROLES)
            p.add_argument("--due")
        if name == "record":
            p.add_argument("--type", choices=store.KINDS[:-1], required=True)
            p.add_argument("--body", default="")
            p.add_argument("--priority", choices=store.PRIORITIES, default="normal")
            p.add_argument("--replaces", type=int)
    p = sub.add_parser("audit", help="代表が確認したターンとGitの差分を比較")
    p.add_argument("--role", required=True, choices=store.ROLES[1:])
    p.add_argument("--turn", help="Codex で確認した最新ターンID")
    p.add_argument("--mark", action="store_true", help="共有漏れを確認した後に確認位置を保存")
    return parser.parse_args()


def report(db, args):
    if args.command == "briefing":
        print(store.briefing(db), end="")
        return
    if args.command == "decisions":
        rows = db.execute(store.ACTIVE + " ORDER BY id")
    elif args.command == "inbox":
        rows = store.inbox(db, args.role)
    else:
        rows = db.execute("SELECT * FROM events WHERE (? IS NULL OR role=?) ORDER BY id DESC LIMIT ?",
                          (args.role, args.role, args.limit))
    for row in rows:
        print(store.display(row))


def audit(db, home, args):
    role = args.role
    root = worktrees().get(role)
    thread = git(ROOT, "config", "--local", "--get", f"dopada.thread-{role}")
    if not root or not thread:
        raise ValueError("worktree または会話IDが未登録です")
    cursor = home / f"cursor-{role}.json"
    last = backup.read_json(cursor) if cursor.exists() else {}
    head = git(root, "rev-parse", "--verify", "HEAD")
    event = db.execute("SELECT coalesce(max(id),0) FROM events WHERE role=?", (role,)).fetchone()[0]
    if last.get("thread") != thread:
        last = {}
    changed = head != last.get("head") or (args.turn and args.turn != last.get("turn"))
    print(f"{role} 前回ターン {last.get('turn','未確認')} / HEAD {head[:8]} / 最終報告 #{event}")
    if not args.turn:
        print("会話未照合。read_thread で最新の完了ターンを確認してください")
    if not last:
        print("初回または会話変更。引継ぎを確認してください")
    elif changed:
        print("共有漏れ候補" if event == last["event"] else "更新あり。報告と変更を照合してください")
    elif args.turn:
        print("変更なし")
    if args.mark:
        if not args.turn or not head:
            raise ValueError("確認したターンIDと HEAD が必要です")
        backup.write_json(cursor, dict(thread=thread, turn=args.turn, head=head, event=event,
                                       checked=store.now()))


def doctor(db, folder):
    store.check(db)
    print(f"DB OK / schema {store.VERSION} / イベント {db.execute('SELECT count(*) FROM events').fetchone()[0]}")
    roots = worktrees()
    for role in store.ROLES:
        session = git(ROOT, "config", "--local", "--get", f"dopada.thread-{role}")
        root = roots.get("main" if role == "orchestrator" else role)
        print(role, "会話登録あり（要照合）" if session else "会話未登録",
              "作業場所あり" if root else "作業場所なし")
    for role, root in roots.items():
        ahead = git(root, "rev-list", "--count", "origin/main..HEAD")
        dirty = git(root, "status", "--porcelain")
        print(role, "origin/main にないコミット", ahead or "不明", "未コミットあり" if dirty else "差分なし")
    print("保存先", folder)
    if not (folder / "metadata.json").exists():
        raise ValueError("バックアップ未確認。backup で作成してください")
    meta = backup.read_json(folder / "metadata.json")
    name = meta["generation"]
    if Path(name).name != name or name in ("", ".", ".."):
        raise ValueError("世代名が不正です")
    if backup.read_json(folder / name / "manifest.json") != meta:
        raise ValueError("保存先のメタデータが一致しません")
    if backup.verify(folder / name) != store.export(db):
        raise ValueError("最新のバックアップと現在のDBが異なります。保存先を確認してください")
    print("最新世代を照合済み", name)


def change(db, args):
    if args.command == "init":
        store.initialize(db)
        return "初期化完了"
    db.execute("BEGIN IMMEDIATE")
    if args.command == "ack":
        store.acknowledge(db, args.role, args.ids)
        return f"処理済み {args.ids}"
    if args.command == "task":
        event = store.task(db, args.role, args.code, args.state, args.title, args.owner,
                           args.due, args.actor, args.ref)
    else:
        event = store.record(db, args.role, args.type, args.title, args.body, args.priority,
                             args.actor, args.ref, args.replaces)
    return f"記録 #{event}"


def run(args):
    home = backup.outside_git(args.home)
    config = home / "config.json"
    path = home / backup.DB
    cmd = args.command
    if cmd == "verify":
        data = backup.verify(args.folder, args.from_json)
        with TemporaryDirectory() as tmp:
            backup.rebuild(Path(tmp) / backup.DB, data, False)
        print("検証・復元テスト OK", args.folder)
        return
    if cmd in ("init", "restore", "config"):
        home.mkdir(parents=True, mode=0o700, exist_ok=True)
    if not home.is_dir():
        raise ValueError("共有DBが未設定です。移行時は restore、新規作成時は init を使ってください")
    # Serialize writers through verification and rotation. No lock or writes on normal reads.
    writing = cmd in ("init", "restore", "backup", "record", "ack", "task", "migrate") or (
        cmd == "config" and args.backup_dir) or (cmd == "audit" and args.mark)
    if writing:
        with (home / "write.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX)
            execute(args, home, path, config)
    else:
        execute(args, home, path, config)


def execute(args, home, path, config):
    cmd = args.command
    if cmd == "config" and args.backup_dir:
        folder = backup.outside_git(args.backup_dir)
        if folder == home:
            raise ValueError("DB 本体と保存先は別ディレクトリにしてください")
        backup.prepare(folder)
        backup.write_json(config, {"backup_dir": str(folder)})
    folder = Path(backup.read_json(config)["backup_dir"]) if config.exists() else home / "backups"
    if not folder.is_absolute():
        raise ValueError("backup_dir は絶対パスで設定してください")
    if cmd == "config":
        print(config, "→", folder)
        return
    if cmd == "restore":
        backup.restore(args.folder, path, args.from_json)
        for role in store.ROLES[1:]:
            (home / f"cursor-{role}.json").unlink(missing_ok=True)
        print("復元済み。会話・作業場所・保存先を照合し、backup と doctor を実行してください")
        return
    if cmd == "init" and path.exists():
        raise ValueError("既存の DB は初期化できません")
    if cmd != "init" and not path.is_file():
        raise ValueError("DB がありません。移行時は restore、新規作成時は init を使ってください")
    if cmd == "backup":
        print(backup.snapshot(path, folder, args.reason))
    elif cmd in ("init", "record", "ack", "task", "migrate"):
        if cmd == "migrate":
            with store.database(path, "rw", versions=store.SUPPORTED) as db:
                if store.version(db) == store.VERSION:
                    print("移行済み")
                    return
                saved = backup.snapshot(path, folder, "schema")
                print("移行前の保存先", saved, flush=True)
                store.load(db, backup.verify(saved), upgrade=True)
                message = f"schema {store.VERSION} に移行済み"
        else:
            with store.database(path, "rwc" if cmd == "init" else "rw") as db:
                message = change(db, args)
        print(message, flush=True)
        try:
            backup.snapshot(path, folder, "auto")
        except Exception as exc:
            raise ValueError(f"DB 反映済み。自動保存に失敗したので backup のみ再実行してください。{exc}") from exc
    else:
        with store.database(path) as db:
            if cmd == "doctor":
                doctor(db, folder)
            elif cmd == "audit":
                audit(db, home, args)
            else:
                report(db, args)


if __name__ == "__main__":
    os.umask(0o077)
    try:
        run(options())
    except (sqlite3.Error, OSError, ValueError, KeyError, TypeError) as exc:
        sys.exit(f"coord: {exc}")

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
from scripts.coordination import backup, delivery, handover, reviews, store
from scripts.preview import ROOT, git, worktrees

DEFAULT_HOME = Path.home() / ".local/share/dopada"
CHANGES = ("init", "record", "ack", "task", "respond", "review", "review-action", "migrate", "checkpoint")


def options():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--home", type=Path, default=DEFAULT_HOME, help="隔離した検証・復元先")
    sub = parser.add_subparsers(dest="command", required=True)
    reviews.options(sub)
    p = sub.add_parser("delta", help="代表の前回確認以降の差分と現在の要点を読む")
    p.add_argument("--expand", action="store_true", help="折り畳んだ差分をすべて表示")
    p = sub.add_parser("checkpoint", help="代表が確認位置を保存。全体要約も同時に更新可能")
    p.add_argument("--role", choices=("orchestrator",), required=True)
    p.add_argument("--token", required=True, help="確認した delta に表示される値")
    for field, label in (("goal", "目標"), ("progress", "進捗"), ("pending", "判断待ち"), ("next", "次の担当と行動")):
        p.add_argument("--" + field, help=label + "（100字以内）")
    p.add_argument("--source", nargs="+", type=int, help="根拠となる記録番号（8件以内）")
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
    p.add_argument("--task", help="指定 ID の全更新を表示")
    p.add_argument("--limit", type=int)
    p = sub.add_parser("tasks", help="課題一覧・履歴を含む文字検索")
    p.add_argument("--state", choices=store.STATES)
    p.add_argument("--owner", choices=(*store.ROLES, "none"))
    p.add_argument("--search", help="ID・件名・本文・参照の部分一致")
    p.add_argument("--github", action="store_true", help="リンク済み Issue の状態を読み取る")
    sub.add_parser("delivery", help="記録の内容、宛先別の分類と応答を照会").add_argument("id", type=int)
    for name in ("record", "inbox", "ack", "task", "respond"):
        p = sub.add_parser(name)
        p.add_argument("--role", required=True, choices=store.ROLES)
        if name == "inbox":
            p.add_argument("--need", type=str.upper, choices=delivery.NEEDS)
            view = p.add_mutually_exclusive_group()
            view.add_argument("--expand", action="store_true", help="参考情報も全件展開")
            view.add_argument("--latest", action="store_true", help="通常の参考通知を課題別にまとめて最新を表示")
        if name == "respond":
            p.add_argument("id", type=int)
            reply = p.add_mutually_exclusive_group(required=True)
            reply.add_argument("--accept", action="store_true", help="確認した依頼を受諾")
            reply.add_argument("--confirm-accept", action="store_true", help="指定した依頼1件を確認して受諾")
            reply.add_argument("--result", type=int, help="結果を記録したイベント番号")
        if name == "ack":
            p.add_argument("ids", nargs="+", type=int)
        if name in ("record", "task"):
            routes = p.add_mutually_exclusive_group()
            if name == "task":
                routes.add_argument("--team", action="store_true", help="代表と変更前後の主担当・編集者・組み込み担当だけに FYI")
            routes.add_argument("--to", action="append", metavar="担当:分類",
                                help="複数指定可。all は記録者以外の全員。分類は " + ", ".join(delivery.NEEDS))
            p.add_argument("--title", required=name == "record")
            p.add_argument("--actor", choices=store.ACTORS, default="chief")
            p.add_argument("--ref", default="", help="関連する資料、コミット、依頼ID")
        if name == "task":
            p.add_argument("code")
            p.add_argument("--edit", nargs=2, action="append", metavar=("担当", "相対パス"),
                           help="編集予定の全組を指定。複数回指定可")
            p.add_argument("--integrator", choices=(*store.ROLES[1:], "none"), help="素材の組み込み担当")
            p.add_argument("--clear-plan", action="store_true", help="編集予定と組み込み担当を解除")
            p.add_argument("--state", choices=store.STATES, help="新規登録時は必須")
            p.add_argument("--owner", choices=(*store.ROLES, "none"))
            p.add_argument("--due", help="期日。none で解除")
            link = p.add_mutually_exclusive_group()
            link.add_argument("--issue", help="既存 Issue の URL をローカルに登録")
            link.add_argument("--unlink", action="store_true", help="--state でローカルに戻す")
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
    if args.command == "reviews":
        db.execute("BEGIN")
        groups = reviews.load(db, args.pr)
        db.commit()
        print("\n".join(reviews.details(groups, args.open, args.history)) or "該当なし")
        return
    if args.command == "tasks":
        owner = "" if args.owner == "none" else args.owner
        rows = list(store.tasks(db, state=args.state, owner=owner, search=args.search))
        for row in rows:
            print(store.task_line(row, args.github), f'更新 {row["created"][:10]} #{row["event"]}')
        print(f"{len(rows)} 件")
        return
    if args.command in ("briefing", "delta"):
        # Keep one snapshot, but release the read lock before a slow pipe can block.
        db.execute("BEGIN")
        text = store.briefing(db) if args.command == "briefing" else handover.report(db, args.expand)
        db.commit()
        print(text, end="")
        return
    if args.command == "delivery":
        rows = delivery.details(db, args.id)
        print(store.display(rows[0]))
        for row in rows:
            print(row["recipient"], row["need"], delivery.state(row))
        return
    if args.command == "decisions":
        rows = db.execute(store.ACTIVE + " ORDER BY id")
    elif args.command == "inbox":
        lines = list(delivery.render(store.inbox(db, args.role), store.display, args.need, args.expand, args.latest))
        for line in lines:
            print(line)
        return
    else:
        limit = args.limit if args.limit is not None else (-1 if args.task else 20)
        rows = db.execute("""SELECT * FROM events WHERE (? IS NULL OR role=?)
                           AND (? IS NULL OR task_code=?) ORDER BY id DESC LIMIT ?""",
                          (args.role, args.role, args.task, args.task, limit))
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
        if event != last["event"]:
            print("更新あり。報告と変更を照合してください")
        elif head and head == last.get("head"):
            print("共有漏れ候補（ターンのみ更新、HEAD・報告は同じ）。相談だけか、未コミットの作業や共有すべき決定があるか確認してください")
        else:
            print("共有漏れ候補（HEAD 変更または未確認、報告は同じ）。差分と会話を確認してください")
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
    if args.command == "checkpoint":
        return handover.save(db, args)
    if args.command == "review":
        return reviews.register(db, args, store.now())
    if args.command == "review-action":
        return reviews.act(db, args, store.now())
    if args.command == "respond":
        if args.confirm_accept:
            # The same transaction rolls the receipt back if the request is invalid.
            store.acknowledge(db, args.role, [args.id])
        return delivery.respond(db, args.role, args.id, args.result, store.now())
    if args.command == "ack":
        store.acknowledge(db, args.role, args.ids)
        return f"確認済み {args.ids}"
    if args.command == "task":
        if not any((args.state, args.title, args.owner, args.due, args.issue, args.unlink, args.ref,
                    args.edit, args.integrator, args.clear_plan)):
            raise ValueError("変更する項目を指定してください")
        owner = "" if args.owner == "none" else args.owner
        due = "" if args.due == "none" else args.due
        event = store.task(db, args.role, args.code, args.state, args.title, owner,
                           due, args.actor, args.ref, issue=args.issue, unlink=args.unlink, to=args.to,
                           edits=args.edit, integrator=args.integrator, clear=args.clear_plan, team=args.team)
    else:
        event = store.record(db, args.role, args.type, args.title, args.body, args.priority,
                             args.actor, args.ref, args.replaces, to=args.to)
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
    writing = cmd in (*CHANGES, "restore", "backup") or (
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
    elif cmd in CHANGES:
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

"""Portable data only. Local chat bindings stay in Git config."""
from contextlib import contextmanager
from datetime import datetime, timezone
import re
import sqlite3
from uuid import uuid4

from ..roles import ROLES
from . import delivery, handover, issues, plans, reviews

VERSION = 7
SUPPORTED = (1, 2, 3, 4, 5, 6, VERSION)
KINDS = ("decision", "requirement", "feedback", "discovery", "completed", "blocked",
         "proposal", "superseded", "summary", "task")
STATES = ("deferred", "open", "running", "review", "done", "linked")
ACTORS = ("user", "chief", "orchestrator", "inferred")
PRIORITIES = ("normal", "important", "urgent")
LEGACY = ("project", "events", "receipts", "tasks")
V4 = LEGACY + reviews.TABLES
V5 = V4 + ("deliveries",)
V6 = V5 + plans.TABLES
TABLES = V6 + ("checkpoint",)


def tables_for(schema):
    if schema < 4:
        return LEGACY
    if schema == 4:
        return V4
    if schema == 5:
        return V5
    return V6 if schema == 6 else TABLES


SCHEMA = f"""
CREATE TABLE project(id TEXT PRIMARY KEY NOT NULL);
CREATE TABLE events(
 id INTEGER PRIMARY KEY, created TEXT NOT NULL, role TEXT NOT NULL CHECK(length(role)>0),
 kind TEXT NOT NULL CHECK(kind IN {KINDS}), title TEXT NOT NULL, body TEXT NOT NULL,
 priority TEXT NOT NULL CHECK(priority IN {PRIORITIES}), actor TEXT NOT NULL CHECK(actor IN {ACTORS}),
 ref TEXT NOT NULL, task_code TEXT, replaces INTEGER UNIQUE REFERENCES events(id),
 CHECK((kind='task') = (task_code IS NOT NULL)),
 CHECK(replaces IS NULL OR (replaces < id AND kind IN ('decision','superseded')))
);
CREATE TABLE receipts(
 event INTEGER REFERENCES events(id) NOT NULL, role TEXT NOT NULL CHECK(length(role)>0),
 processed TEXT NOT NULL, PRIMARY KEY(event,role)
);
CREATE TABLE tasks(
 code TEXT PRIMARY KEY NOT NULL, event INTEGER NOT NULL REFERENCES events(id),
 state TEXT NOT NULL CHECK(state IN {STATES}), owner TEXT CHECK(length(owner)>0), due TEXT,
 issue_url TEXT UNIQUE, CHECK((state='linked') = (issue_url IS NOT NULL))
);
CREATE INDEX task_history ON events(task_code,id);
{reviews.SCHEMA}
{delivery.SCHEMA}
{plans.SCHEMA}
{handover.SCHEMA}
PRAGMA user_version={VERSION};
"""
ACTIVE = """SELECT * FROM events WHERE kind='decision' AND NOT EXISTS
            (SELECT 1 FROM events newer WHERE newer.replaces=events.id)"""


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def database(path, mode="ro", versions=(VERSION,)):
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=" + mode, uri=True, timeout=15)
    try:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        if mode != "rwc" and version(db) not in versions:
            raise ValueError("未対応のスキーマです。旧版の DB は coord.py migrate で移行してください")
        with db:
            yield db
    finally:
        db.close()


def version(db):
    return db.execute("PRAGMA user_version").fetchone()[0]


def check(db):
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok" or db.execute(
            "PRAGMA foreign_key_check").fetchone():
        raise ValueError("DB の整合性エラー")
    if db.execute("SELECT count(*) FROM project").fetchone()[0] != 1:
        raise ValueError("プロジェクトIDが不正です")
    if version(db) >= 3:
        check_tasks(db)
    if version(db) >= 4:
        reviews.check(db)
    if version(db) >= 5:
        delivery.check(db)
    if version(db) >= 6:
        plans.check(db)
    if version(db) >= 7:
        handover.check(db)


def check_tasks(db):
    if db.execute("""SELECT 1 FROM tasks t WHERE t.event IS NOT
                     (SELECT max(id) FROM events WHERE task_code=t.code)""").fetchone() or db.execute(
            "SELECT 1 FROM events WHERE kind='task' AND task_code NOT IN (SELECT code FROM tasks)").fetchone():
        raise ValueError("タスクと履歴の不一致")
    for row in db.execute("SELECT issue_url FROM tasks WHERE issue_url IS NOT NULL"):
        issues.number(row[0])


def record(db, role, kind, title, body="", priority="normal", actor="chief", ref="", replaces=None,
           *, task_code=None, to=None):
    if role not in ROLES:
        raise ValueError("未登録の役割です")
    if not title.strip():
        raise ValueError("件名が必要です")
    if replaces is not None and not db.execute(ACTIVE + " AND id=?", (replaces,)).fetchone():
        raise ValueError("置き換え先が有効な決定ではありません")
    if kind == "superseded" and replaces is None:
        raise ValueError("廃止する決定を --replaces で指定してください")
    if kind == "summary" and role != "orchestrator":
        raise ValueError("全体要約は代表が更新します")
    if actor == "inferred" and kind in ("decision", "superseded"):
        raise ValueError("推定は proposal として記録してください")
    routes = delivery.targets(role, kind, priority, to, ROLES)
    event = db.execute("""INSERT INTO events(created,role,kind,title,body,priority,actor,ref,replaces,task_code)
        VALUES(?,?,?,?,?,?,?,?,?,?)""",
        (now(), role, kind, title, body, priority, actor, ref, replaces, task_code)).lastrowid
    db.executemany("INSERT INTO deliveries(event,recipient,need) VALUES(?,?,?)",
                   [(event, recipient, need) for recipient, need in routes.items()])
    return event


def task(db, role, code, state, title=None, owner=None, due=None, actor="chief", ref="",
         *, issue=None, unlink=False, to=None, edits=None, integrator=None, clear=False, team=False):
    old = db.execute("SELECT tasks.*, title FROM tasks JOIN events ON events.id=tasks.event WHERE code=?",
                     (code,)).fetchone()
    if not old and (not code.strip() or not title or not state or issue is not None or unlink):
        raise ValueError("新規登録には ID・--title・--state が必要です。Issue は登録後に指定してください")
    previous = old["issue_url"] if old else None
    if old:
        title = title or old["title"]
        owner = old["owner"] if owner is None else owner
        due = old["due"] if due is None else due
    owner = owner or None
    due = due or None
    if owner and owner not in ROLES:
        raise ValueError("現在の担当に引き継いでください")
    if issue is not None:
        issues.number(issue)
        if previous and previous != issue:
            raise ValueError("既存のリンクを解除してから変更してください")
        if db.execute("SELECT 1 FROM tasks WHERE issue_url=? AND code<>?", (issue, code)).fetchone():
            raise ValueError("別の課題に登録済みの Issue です")
        state = state or "linked"
    if unlink and (not previous or issue is not None or not state or state == "linked"):
        raise ValueError("登録済みのリンクを解除するには --unlink と移行先の --state を指定してください")
    url = None if unlink else issue or previous
    if state is None:
        state = old["state"]
    if (state == "linked") != bool(url):
        raise ValueError("linked には --issue が必要です。ローカル管理に戻すには --unlink を指定してください")
    body = f"{code} {state} 担当 {owner or '未定'} 期日 {due or '未定'}"
    if url:
        body += f" {url}"
    if unlink:
        body += f" リンク解除 {previous}"
    plan = plans.update(db, old["event"] if old else None, edits, integrator, clear)
    if plan:
        target, paths = plan
        body += " 編集 " + (", ".join(f"{r}={p}" for r, p in paths) or "未定")
        if target or any(r == "graphic-design" for r, _ in paths):
            body += f" 組み込み {target if target and target != 'none' else '未定'}"
    elif clear:
        body += " 編集予定を解除"
    if team:
        if to is not None:
            raise ValueError("--team と --to は併用できません")
        recipients = {"orchestrator", owner}
        if old:
            recipients.add(old["owner"])
        previous_plan = plans.get(db, old["event"]) if old else None
        for assignment in (previous_plan, plan):
            if assignment:
                lead, paths = assignment
                recipients.add(lead)
                recipients.update(editor for editor, _ in paths)
        to = [f"{r}:FYI" for r in ROLES if r in recipients and r != role]
        if not to:
            raise ValueError("関係者に送れる宛先がありません。--to で指定してください")
    event = record(db, role, "task", title, body, actor=actor, ref=ref, task_code=code, to=to)
    if plan:
        plans.save(db, event, plan)
    db.execute("""INSERT INTO tasks(code,event,state,owner,due,issue_url) VALUES(?,?,?,?,?,?)
               ON CONFLICT(code) DO UPDATE SET event=excluded.event,state=excluded.state,
               owner=excluded.owner,due=excluded.due,issue_url=excluded.issue_url""",
               (code, event, state, owner, due, url))
    return event


def tasks(db, *, state=None, owner=None, search=None):
    # Match literal text (including Japanese and SQL wildcard characters) across revisions.
    matches = None
    if search:
        needle = search.casefold()
        matches = {r["task_code"] for r in db.execute(
            "SELECT task_code,title,body,ref FROM events WHERE kind='task'")
            if any(needle in r[k].casefold() for k in ("task_code", "title", "body", "ref"))}
    for row in db.execute("""SELECT tasks.*,title,created FROM tasks JOIN events ON events.id=tasks.event
                             ORDER BY code"""):
        if state and row["state"] != state:
            continue
        if owner is not None and (row["owner"] or "") != owner:
            continue
        if matches is None or row["code"] in matches:
            yield row


def task_line(row, github=False):
    text = (f'{row["code"]} [{row["state"]}] {row["title"]} '
            f'担当 {row["owner"] or "未定"} / 期日 {row["due"] or "未定"}')
    if row["state"] == "linked":
        url = row["issue_url"]
        text += f" {url} ({issues.status(url) if github else '未確認'})"
    return text


def initialize(db):
    db.executescript(SCHEMA)
    db.execute("INSERT INTO project VALUES(?)", (str(uuid4()),))


def inbox(db, role):
    if version(db) >= 5:
        return delivery.pending(db, role)
    # Snapshot the pre-migration database with its original inbox semantics.
    return db.execute("""SELECT * FROM events WHERE role<>? AND NOT EXISTS
        (SELECT 1 FROM receipts WHERE receipts.event=events.id AND receipts.role=?)
        ORDER BY CASE priority WHEN 'urgent' THEN 1 WHEN 'important' THEN 2 ELSE 3 END, id""",
                      (role, role))


def acknowledge(db, role, ids):
    if role not in ROLES:
        raise ValueError("未登録の役割です")
    for event in ids:
        if not db.execute("SELECT 1 FROM deliveries WHERE event=? AND recipient=?", (event, role)).fetchone():
            raise ValueError(f"対象外のイベント {event}")
        db.execute("INSERT OR IGNORE INTO receipts VALUES(?,?,?)", (event, role, now()))


def display(row):
    source = f'{row["role"]}/{row["actor"]}'
    suffix = f' ← #{row["replaces"]}' if row["replaces"] else ""
    return (f'#{row["id"]} {row["created"][:10]} [{row["priority"]}・{row["kind"]}] '
            f'{source} {row["title"]}{suffix} {row["body"]} {row["ref"]}').rstrip()


def decision_changes(db, after):
    # Include intermediate decisions and withdrawals even when none remain active.
    rows = db.execute("""
        SELECT e.id, e.kind, e.title, e.replaces, previous.title AS previous_title
        FROM events e LEFT JOIN events previous ON previous.id = e.replaces
        WHERE e.id > ? AND e.kind IN ('decision', 'superseded') ORDER BY e.id
    """, (after,))
    for row in rows:
        target = f'#{row["id"]} {row["title"]}'
        if row["replaces"] is None:
            yield f"- 追加 {target}"
        else:
            change = "撤回" if row["kind"] == "superseded" else "変更"
            yield f'- {change} #{row["replaces"]} {row["previous_title"]} → {target}'


def briefing(db):
    lines = ["# DOPADA 開発引継ぎ"]
    summary = db.execute("SELECT * FROM events WHERE kind='summary' ORDER BY id DESC LIMIT 1").fetchone()
    if summary:
        changes = list(decision_changes(db, summary["id"]))
        if changes:
            lines.extend(["", "## 注意　要約後の決定", *changes,
                          "現在の方針は「有効な決定」で確認してください。"])
    lines.extend(["", "## 全体の要約"])
    lines.append(display(summary) if summary else "代表による要約は未登録")
    lines.extend(["", "## 有効な決定"])
    lines.extend("- " + display(row) for row in db.execute(ACTIVE + " ORDER BY id"))
    lines.extend(["", "## 未完了・保留中のタスク"])
    current = list(tasks(db))
    lines.extend("- " + task_line(row) for row in current if row["state"] not in ("done", "linked"))
    if any(row["state"] == "linked" for row in current):
        lines.extend(["", "## GitHub で追跡中"])
        lines.extend("- " + row["code"] + " " + row["issue_url"] for row in current if row["state"] == "linked")
    if version(db) >= 4:
        groups = {pr: rows for pr, rows in reviews.load(db).items() if reviews.needs_attention(rows)}
        if groups:
            lines.extend(["", "## 独立レビュー（ローカル記録）"])
            lines.extend(f"- PR #{pr}  " + reviews.compact(rows) for pr, rows in groups.items())
    lines.extend(["", "## 最近の動き"])
    lines.extend("- " + display(row) for row in db.execute("SELECT * FROM events ORDER BY id DESC LIMIT 5"))
    lines.extend(["", "## 未処理件数"])
    for role in ROLES:
        rows = inbox(db, role)
        counts = delivery.counts(rows) if version(db) >= 5 else len(list(rows))
        lines.append(f"- {role}　{counts}")
    return "\n".join(lines) + "\n"


def export(db):
    return {"schema": version(db), "tables": {
        table: [dict(row) for row in db.execute(f"SELECT * FROM {table} ORDER BY rowid")]
        for table in tables_for(version(db))}}


def upgraded(data):
    if data["schema"] == VERSION:
        return data
    tables = data["tables"].copy()
    tables["checkpoint"] = []
    if data["schema"] < 6:
        tables.update({table: [] for table in plans.TABLES})
    if data["schema"] < 5:
        tables["deliveries"] = list(delivery.legacy(tables, ROLES))
    if data["schema"] < 4:
        tables.update({table: [] for table in reviews.TABLES})
    if data["schema"] >= 3:
        return {"schema": VERSION, "tables": tables}
    # v1/v2 kept only the latest event ID in tasks. Prior IDs were encoded in the task body.
    codes = {row["code"] for row in tables["tasks"]}
    events = []
    for row in tables["events"]:
        code = None
        if row["kind"] == "task":
            match = re.match(r"^(.+?) (?:deferred|open|running|review|done) 担当 ", row["body"], re.S)
            if not match or match[1] not in codes:
                raise ValueError("旧タスク履歴を特定できません。移行を中止します")
            code = match[1]
        events.append(dict(row, task_code=code))
    tables["events"] = events
    tables["tasks"] = [dict(row, issue_url=None) for row in tables["tasks"]]
    return {"schema": VERSION, "tables": tables}


def load(db, data, *, upgrade=False):
    if data["schema"] not in SUPPORTED or set(data["tables"]) != set(tables_for(data["schema"])):
        raise ValueError("未対応のエクスポート形式です")
    # The schema and all rows change in one transaction. Keep retired roles in history.
    if upgrade and (version(db) != data["schema"] or version(db) == VERSION):
        raise ValueError("移行元のスキーマが一致しません")
    if upgrade and data["schema"] >= 3:
        # Append the missing tables in one transaction without rewriting history.
        extra = reviews.SCHEMA if data["schema"] == 3 else ""
        if data["schema"] < 5:
            extra += delivery.SCHEMA
        if data["schema"] < 6:
            extra += plans.SCHEMA
        db.executescript("BEGIN IMMEDIATE;" + extra + handover.SCHEMA + f"PRAGMA user_version={VERSION};")
        expected = upgraded(data)
        if data["schema"] < 5:
            db.executemany("INSERT INTO deliveries(event,recipient,need) VALUES(:event,:recipient,:need)",
                           expected["tables"]["deliveries"])
        check(db)
        if export(db) != expected:
            raise ValueError("移行時に既存の記録が変化しました")
        return
    data = upgraded(data)
    reset = "".join(f"DROP TABLE {t};" for t in reversed(LEGACY)) if upgrade else ""
    db.executescript("BEGIN IMMEDIATE;" + reset + SCHEMA)
    for table in TABLES:
        columns = [col[1] for col in db.execute(f"PRAGMA table_info({table})")]
        sql = f"INSERT INTO {table} VALUES(" + ",".join("?" for _ in columns) + ")"
        for row in data["tables"][table]:
            if set(row) != set(columns):
                raise ValueError(f"{table} の項目不一致")
            db.execute(sql, [row[col] for col in columns])
    check(db)
    if export(db) != data:
        raise ValueError("移行・復元後の内容が一致しません")

"""Portable data only. Local chat bindings stay in Git config."""
from contextlib import contextmanager
from datetime import datetime, timezone
import sqlite3
from uuid import uuid4

VERSION = 1
ROLES = ("orchestrator", "main", "game-design", "performance")
KINDS = ("decision", "requirement", "feedback", "discovery", "completed", "blocked",
         "proposal", "superseded", "summary", "task")
STATES = ("deferred", "open", "running", "review", "done")
ACTORS = ("user", "chief", "orchestrator", "inferred")
PRIORITIES = ("normal", "important", "urgent")
TABLES = ("project", "events", "receipts", "tasks")
SCHEMA = f"""
CREATE TABLE project(id TEXT PRIMARY KEY NOT NULL);
CREATE TABLE events(
 id INTEGER PRIMARY KEY, created TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN {ROLES}),
 kind TEXT NOT NULL CHECK(kind IN {KINDS}), title TEXT NOT NULL, body TEXT NOT NULL,
 priority TEXT NOT NULL CHECK(priority IN {PRIORITIES}), actor TEXT NOT NULL CHECK(actor IN {ACTORS}),
 ref TEXT NOT NULL, replaces INTEGER UNIQUE REFERENCES events(id),
 CHECK(replaces IS NULL OR (replaces < id AND kind IN ('decision','superseded')))
);
CREATE TABLE receipts(
 event INTEGER REFERENCES events(id) NOT NULL, role TEXT NOT NULL CHECK(role IN {ROLES}),
 processed TEXT NOT NULL, PRIMARY KEY(event,role)
);
CREATE TABLE tasks(
 code TEXT PRIMARY KEY NOT NULL, event INTEGER NOT NULL REFERENCES events(id),
 state TEXT NOT NULL CHECK(state IN {STATES}), owner TEXT CHECK(owner IN {ROLES}), due TEXT
);
PRAGMA user_version={VERSION};
"""
ACTIVE = """SELECT * FROM events WHERE kind='decision' AND NOT EXISTS
            (SELECT 1 FROM events newer WHERE newer.replaces=events.id)"""


def now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def database(path, mode="ro"):
    db = sqlite3.connect(path.resolve().as_uri() + "?mode=" + mode, uri=True, timeout=15)
    try:
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        db.execute("PRAGMA trusted_schema=OFF")
        if mode != "rwc" and db.execute("PRAGMA user_version").fetchone()[0] != VERSION:
            raise ValueError("未対応のスキーマです。元の DB を保持してください")
        with db:
            yield db
    finally:
        db.close()


def check(db):
    if db.execute("PRAGMA integrity_check").fetchone()[0] != "ok" or db.execute(
            "PRAGMA foreign_key_check").fetchone():
        raise ValueError("DB の整合性エラー")
    if db.execute("SELECT count(*) FROM project").fetchone()[0] != 1:
        raise ValueError("プロジェクトIDが不正です")


def record(db, role, kind, title, body="", priority="normal", actor="chief", ref="", replaces=None):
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
    return db.execute("""INSERT INTO events(created,role,kind,title,body,priority,actor,ref,replaces)
        VALUES(?,?,?,?,?,?,?,?,?)""", (now(), role, kind, title, body, priority, actor, ref, replaces)).lastrowid


def task(db, role, code, state, title=None, owner=None, due=None, actor="chief", ref=""):
    old = db.execute("SELECT * FROM tasks JOIN events ON events.id=tasks.event WHERE code=?",
                     (code,)).fetchone()
    if old:
        title = title or old["title"]
        owner = owner or old["owner"]
        due = due or old["due"]
    if not code.strip() or not title:
        raise ValueError("新しいタスクには ID と --title が必要です")
    body = f"{code} {state} 担当 {owner or '未定'} 期日 {due or '未定'}"
    event = record(db, role, "task", title, body, actor=actor, ref=ref)
    db.execute("""INSERT INTO tasks VALUES(?,?,?,?,?) ON CONFLICT(code) DO UPDATE SET
        event=excluded.event,state=excluded.state,owner=excluded.owner,due=excluded.due""",
               (code, event, state, owner, due))
    return event


def initialize(db):
    db.executescript(SCHEMA)
    db.execute("INSERT INTO project VALUES(?)", (str(uuid4()),))


def inbox(db, role):
    return db.execute("""SELECT * FROM events WHERE role<>? AND NOT EXISTS
        (SELECT 1 FROM receipts WHERE receipts.event=events.id AND receipts.role=?)
        ORDER BY CASE priority WHEN 'urgent' THEN 1 WHEN 'important' THEN 2 ELSE 3 END, id""",
                      (role, role))


def acknowledge(db, role, ids):
    for event in ids:
        if not db.execute("SELECT 1 FROM events WHERE id=? AND role<>?", (event, role)).fetchone():
            raise ValueError(f"対象外のイベント {event}")
        db.execute("INSERT OR IGNORE INTO receipts VALUES(?,?,?)", (event, role, now()))


def display(row):
    source = f'{row["role"]}/{row["actor"]}'
    suffix = f' ← #{row["replaces"]}' if row["replaces"] else ""
    return (f'#{row["id"]} {row["created"][:10]} [{row["priority"]}・{row["kind"]}] '
            f'{source} {row["title"]}{suffix} {row["body"]} {row["ref"]}').rstrip()


def briefing(db):
    lines = ["# DOPADA 開発引継ぎ", "", "## 全体の要約"]
    summary = db.execute("SELECT * FROM events WHERE kind='summary' ORDER BY id DESC LIMIT 1").fetchone()
    lines.append(display(summary) if summary else "代表による要約は未登録")
    lines.extend(["", "## 有効な決定"])
    lines.extend("- " + display(row) for row in db.execute(ACTIVE + " ORDER BY id"))
    lines.extend(["", "## 未完了・保留中のタスク"])
    for row in db.execute("""SELECT * FROM tasks JOIN events ON tasks.event=events.id
                             WHERE state!='done' ORDER BY code"""):
        lines.append(f'- {row["code"]} [{row["state"]}] {row["title"]} '
                     f'担当 {row["owner"] or "未定"} / 期日 {row["due"] or "未定"}')
    lines.extend(["", "## 最近の動き"])
    lines.extend("- " + display(row) for row in db.execute("SELECT * FROM events ORDER BY id DESC LIMIT 5"))
    lines.extend(["", "## 未処理件数"])
    for role in ROLES:
        lines.append(f"- {role}　{len(list(inbox(db, role)))}")
    return "\n".join(lines) + "\n"


def export(db):
    return {"schema": VERSION, "tables": {
        table: [dict(row) for row in db.execute(f"SELECT * FROM {table} ORDER BY rowid")]
        for table in TABLES}}


def load(db, data):
    if data["schema"] != VERSION or set(data["tables"]) != set(TABLES):
        raise ValueError("未対応のエクスポート形式です")
    db.executescript(SCHEMA)
    for table in TABLES:
        columns = [col[1] for col in db.execute(f"PRAGMA table_info({table})")]
        sql = f"INSERT INTO {table} VALUES(" + ",".join("?" for _ in columns) + ")"
        for row in data["tables"][table]:
            if set(row) != set(columns):
                raise ValueError(f"{table} の項目不一致")
            db.execute(sql, [row[col] for col in columns])
    check(db)

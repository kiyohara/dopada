"""Versioned file assignments on task events, independent of checkout locations."""
from pathlib import PurePosixPath

from ..roles import CHIEFS

TABLES = ("plans", "edits")
SCHEMA = """
CREATE TABLE plans(
 event INTEGER PRIMARY KEY REFERENCES events(id),
 integrator TEXT CHECK(length(integrator)>0)
);
CREATE TABLE edits(
 event INTEGER NOT NULL REFERENCES plans(event),
 editor TEXT NOT NULL CHECK(length(editor)>0),
 path TEXT NOT NULL CHECK(length(path)>0),
 PRIMARY KEY(event,editor,path)
);
"""


def validate(path):
    p = PurePosixPath(path)
    if (not path.strip() or not path.isprintable() or p.is_absolute() or str(p) != path
            or not p.parts or any(part in ("..", ".git") for part in p.parts)
            or any(c in path for c in "\\*?[]") or path.startswith("~") or path[1:2] == ":"):
        raise ValueError("編集予定はリポジトリ相対のファイル名で指定してください")


def check(db):
    if db.execute("""SELECT 1 FROM plans JOIN events ON plans.event=events.id
                     WHERE events.kind<>'task'""").fetchone():
        raise ValueError("編集予定に対応する課題がありません")
    for row in db.execute("SELECT DISTINCT path FROM edits"):
        validate(row[0])


def get(db, event):
    row = db.execute("SELECT integrator FROM plans WHERE event=?", (event,)).fetchone()
    if not row:
        return None
    edits = db.execute("SELECT editor,path FROM edits WHERE event=? ORDER BY editor,path", (event,))
    return row[0], [tuple(edit) for edit in edits]


def update(db, previous, edits, integrator, clear):
    if clear:
        if edits or integrator is not None:
            raise ValueError("計画の解除と編集予定・組み込み担当の指定は併用できません")
        return None
    old = get(db, previous) if previous else None
    if not old and not edits and integrator is None:
        return None
    old_role, old_edits = old or (None, [])
    if edits:
        for role, path in edits:
            if role not in CHIEFS:
                raise ValueError("編集担当には登録中のチーフを指定してください")
            validate(path)
    if integrator is not None and integrator not in (*CHIEFS, "none"):
        raise ValueError("組み込み担当には登録中のチーフまたは none を指定してください")
    role = old_role if integrator is None else integrator
    return role, sorted(set(map(tuple, edits or old_edits)))


def save(db, event, plan):
    role, edits = plan
    db.execute("INSERT INTO plans VALUES(?,?)", (event, role))
    db.executemany("INSERT INTO edits VALUES(?,?,?)", [(event, r, p) for r, p in edits])

"""Independent reviews. Store short local evidence, never raw prompts or transcripts."""
from collections import Counter, defaultdict
import re

from ..review import LENSES, comparison
from ..roles import ROLES

VERDICTS = ("PENDING", "PASS", "CHANGES_REQUESTED", "INCONCLUSIVE")
LEVELS = ("MUST", "SHOULD", "NOTE")
ACTIONS = ("accepted", "deferred", "resolved", "rejected", "reopened")
CLOSED = ("resolved", "rejected")
TABLES = ("reviews", "findings", "finding_actions")
SCHEMA = f"""
CREATE TABLE reviews(
 id TEXT PRIMARY KEY NOT NULL CHECK(length(id)>0 AND id NOT GLOB '*[^a-z0-9_]*'),
 pr INTEGER NOT NULL CHECK(pr>0), lens TEXT NOT NULL CHECK(lens IN {tuple(LENSES)}),
 base TEXT NOT NULL CHECK(length(base)=40 AND base NOT GLOB '*[^a-f0-9]*'),
 start TEXT NOT NULL CHECK(length(start)=40 AND start NOT GLOB '*[^a-f0-9]*'),
 head TEXT NOT NULL CHECK(length(head)=40 AND head NOT GLOB '*[^a-f0-9]*' AND head<>start AND head<>base),
 role TEXT NOT NULL, created TEXT NOT NULL, verdict TEXT NOT NULL CHECK(verdict IN {VERDICTS}),
 summary TEXT NOT NULL, reported TEXT, CHECK((verdict='PENDING') = (reported IS NULL))
);
CREATE INDEX reviews_pr ON reviews(pr);
CREATE TABLE findings(
 review TEXT NOT NULL REFERENCES reviews(id), number INTEGER NOT NULL CHECK(number BETWEEN 1 AND 3),
 level TEXT NOT NULL CHECK(level IN {LEVELS}), detail TEXT NOT NULL, PRIMARY KEY(review,number)
);
CREATE TABLE finding_actions(
 id INTEGER PRIMARY KEY, review TEXT NOT NULL, number INTEGER NOT NULL,
 action TEXT NOT NULL CHECK(action IN {ACTIONS}), reason TEXT NOT NULL,
 task TEXT REFERENCES tasks(code), role TEXT NOT NULL, created TEXT NOT NULL,
 FOREIGN KEY(review,number) REFERENCES findings(review,number)
);
"""


def options(sub):
    p = sub.add_parser("reviews", help="独立レビューの判定と指摘をローカルで確認")
    p.add_argument("--pr", type=int)
    p.add_argument("--open", action="store_true", help="未解決の指摘に絞る")
    p.add_argument("--history", action="store_true", help="対応の履歴も表示")
    p = sub.add_parser("review", help="独立レビューを登録。判定の省略で依頼中")
    p.add_argument("id")
    p.add_argument("--role", required=True, choices=ROLES)
    p.add_argument("--pr", type=int, required=True)
    p.add_argument("--lens", required=True, choices=LENSES)
    for name in ("base", "start", "head"):
        p.add_argument("--" + name, required=True, help="依頼文の完全な SHA")
    p.add_argument("--verdict", choices=VERDICTS, default="PENDING")
    p.add_argument("--summary", default="")
    p.add_argument("--finding", nargs=2, action="append", metavar=("LEVEL", "指摘"), default=[])
    p = sub.add_parser("review-action", help="指摘への対応を追記")
    p.add_argument("id")
    p.add_argument("number", type=int, choices=(1, 2, 3))
    p.add_argument("--role", required=True, choices=ROLES)
    p.add_argument("--action", required=True, choices=ACTIONS)
    p.add_argument("--reason", required=True, help="判断根拠・再検討時点・検証結果")
    p.add_argument("--task", help="既存のローカル課題 ID")


def short(text):
    if not text.strip() or len(text) > 500 or not text.replace("　", " ").isprintable():
        raise ValueError("要約・指摘・根拠は1行500文字以内で記録してください")
    return text.strip()


def register(db, args, now):
    if not re.fullmatch("[a-z0-9_]+", args.id) or not 0 < args.pr < 2**63:
        raise ValueError("依頼IDと PR 番号を確認してください")
    if any(not re.fullmatch("[a-f0-9]{40}", s) for s in (args.base, args.start, args.head)):
        raise ValueError("完全な SHA が必要です")
    start, _ = comparison(args.base, args.head)
    if args.start != start:
        raise ValueError("比較元 SHA が共通祖先と一致しません")
    pending = args.verdict == "PENDING"
    if pending and (args.summary or args.finding):
        raise ValueError("判定前は結果を登録できません")
    if len(args.finding) > 3 or any(level not in LEVELS for level, _ in args.finding):
        raise ValueError("指摘は MUST・SHOULD・NOTE のいずれかで最大3件です")
    if any(level == "MUST" for level, _ in args.finding) != (args.verdict == "CHANGES_REQUESTED"):
        raise ValueError("MUST と CHANGES_REQUESTED は一緒に指定してください")
    scope = (args.pr, args.lens, args.base, args.start, args.head, args.role)
    result = (args.verdict, "" if pending else short(args.summary), None if pending else now)
    previous = db.execute("SELECT * FROM reviews WHERE id=?", (args.id,)).fetchone()
    if previous:
        fields = ("pr", "lens", "base", "start", "head", "role")
        if pending or previous["verdict"] != "PENDING" or tuple(previous[k] for k in fields) != scope:
            raise ValueError("登録済みの依頼IDです。対象変更・再レビューは新しいIDを使ってください")
        db.execute("UPDATE reviews SET verdict=?,summary=?,reported=? WHERE id=?", (*result, args.id))
    else:
        db.execute("INSERT INTO reviews VALUES(?,?,?,?,?,?,?,?,?,?,?)", (args.id, *scope, now, *result))
    for n, (level, detail) in enumerate(args.finding, 1):
        db.execute("INSERT INTO findings VALUES(?,?,?,?)", (args.id, n, level, short(detail)))
    return f"PR #{args.pr}  {args.id}  {args.verdict}  指摘 {len(args.finding)}件"


def act(db, args, now):
    key = (args.id, args.number)
    finding = db.execute("SELECT level FROM findings WHERE review=? AND number=?", key).fetchone()
    if not finding:
        raise ValueError("対象の指摘がありません")
    if finding["level"] == "MUST" and args.action == "deferred":
        raise ValueError("MUST は保留できません")
    last = db.execute("""SELECT action,task FROM finding_actions WHERE review=? AND number=?
                         ORDER BY id DESC LIMIT 1""", key).fetchone()
    closed = last is not None and last["action"] in CLOSED
    if closed != (args.action == "reopened"):
        raise ValueError("終了済みの指摘のみ reopened で再開できます")
    task = args.task if args.task is not None else (last["task"] if last else None)
    if task and not db.execute("SELECT 1 FROM tasks WHERE code=?", (task,)).fetchone():
        raise ValueError("対応するローカル課題がありません")
    db.execute("""INSERT INTO finding_actions(review,number,action,reason,task,role,created)
                  VALUES(?,?,?,?,?,?,?)""", (*key, args.action, short(args.reason), task, args.role, now))
    return f"{args.id}/{args.number}  {args.action}"


def load(db, pr=None):
    """Keep each result once, even if its PR references several Issues."""
    if pr is not None and not 0 < pr < 2**63:
        raise ValueError("PR 番号を確認してください")
    rows = {}
    groups = defaultdict(list)
    for row in db.execute("SELECT * FROM reviews WHERE ? IS NULL OR pr=? ORDER BY rowid", (pr, pr)):
        rows[row["id"]] = dict(row, findings=[])
        groups[row["pr"]].append(rows[row["id"]])
    if not rows:
        return {}
    findings = {}
    for f in db.execute("SELECT * FROM findings ORDER BY rowid"):
        if f["review"] in rows:
            item = dict(f, actions=[], action="open", task=None)
            findings[f["review"], f["number"]] = item
            rows[f["review"]]["findings"].append(item)
    for a in db.execute("SELECT * FROM finding_actions ORDER BY id"):
        item = findings.get((a["review"], a["number"]))
        if item:
            item["actions"].append(a)
            item.update(action=a["action"], task=a["task"])
    return dict(groups)


def unresolved(rows):
    return [f for r in rows for f in r["findings"] if f["action"] not in CLOSED]


def needs_attention(rows):
    """Limit the offline handover to open findings and reviews still needing answers."""
    latest = {r["lens"]: r["verdict"] for r in rows}
    return bool(unresolved(rows)) or "INCONCLUSIVE" in latest.values() or any(
        r["verdict"] == "PENDING" for r in rows)


def check(db):
    for rows in load(db).values():
        for r in rows:
            pending = r["verdict"] == "PENDING"
            if pending and (r["findings"] or r["summary"]):
                raise ValueError("依頼中のレビューに結果があります")
            if not pending:
                short(r["summary"])
            must = any(f["level"] == "MUST" for f in r["findings"])
            if must != (r["verdict"] == "CHANGES_REQUESTED"):
                raise ValueError("レビュー判定と重要度が一致しません")
            for f in r["findings"]:
                short(f["detail"])
                closed = False
                for a in f["actions"]:
                    short(a["reason"])
                    if closed != (a["action"] == "reopened") or (
                            f["level"] == "MUST" and a["action"] == "deferred"):
                        raise ValueError("指摘の対応履歴を確認してください")
                    closed = a["action"] in CLOSED


def compact(rows, pull=None):
    """Display individual verdicts separately from open work. No implicit merge approval."""
    results = []
    for r in rows:
        status = r["verdict"]
        if not pull or not pull.get("baseRefOid") or not pull.get("headRefOid"):
            status += "（未照合）"
        elif (r["base"], r["head"]) != (pull["baseRefOid"], pull["headRefOid"]):
            status = f'STALE（旧判定 {status}）'
        results.append(f'{r["lens"]}@{r["head"][:8]} {status}')
    remaining = unresolved(rows)
    totals = Counter(f["level"] for f in remaining)
    tasks = sorted({f["task"] for f in remaining if f["task"]})
    counts = " / ".join(f"{level} {totals[level]}" for level in LEVELS)
    suffix = "  " + ", ".join(tasks) if tasks else ""
    if totals["MUST"]:
        suffix += "  BLOCKED（MUST 対応）"
    elif any(f["action"] in ("open", "reopened") and f["level"] == "SHOULD" for f in remaining):
        suffix += "  採否を確認"
    return "独立レビュー  " + "  |  ".join(results) + "  未解決 " + counts + suffix


def details(groups, only_open=False, history=False):
    for pr, rows in groups.items():
        if only_open and not unresolved(rows):
            continue
        yield f"PR #{pr}  " + compact(rows)
        for r in rows:
            if only_open and not unresolved([r]):
                continue
            yield f'  {r["id"]}  {r["role"]}  {r["lens"]}  {r["verdict"]}  {r["summary"]}'.rstrip()
            yield f'    登録 {r["created"]}  回答登録 {r["reported"] or "未登録"}'
            yield f'    BASE {r["base"]}  比較元 {r["start"]}  HEAD {r["head"]}'
            for f in r["findings"]:
                if only_open and f["action"] in CLOSED:
                    continue
                yield f'    {f["number"]} {f["level"]} [{f["action"]}] {f["detail"]}'
                for a in f["actions"] if history else f["actions"][-1:]:
                    yield f'      {a["created"]} {a["role"]} {a["action"]} {a["reason"]} {a["task"] or ""}'.rstrip()

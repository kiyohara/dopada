"""Local, per-recipient expectations. Nothing here sends messages to other chats."""
from collections import Counter, defaultdict

NEEDS = ("BLOCKED", "DECISION", "ACTION", "ACK", "FYI")
REQUESTS = NEEDS[:3]
SCHEMA = f"""
CREATE TABLE deliveries(
 event INTEGER NOT NULL REFERENCES events(id),
 recipient TEXT NOT NULL CHECK(length(recipient)>0),
 need TEXT NOT NULL CHECK(need IN {NEEDS}),
 accepted TEXT, result INTEGER REFERENCES events(id),
 PRIMARY KEY(event,recipient),
 CHECK(result IS NULL OR result>event),
 CHECK(need IN {REQUESTS} OR (accepted IS NULL AND result IS NULL))
);
CREATE INDEX deliveries_by_recipient ON deliveries(recipient,event);
"""


def targets(sender, kind, priority, specs, roles):
    """Expand all at write time. Named roles override the broadcast default."""
    if not specs:
        confirm = kind in ("decision", "superseded", "blocked") or priority != "normal"
        specs = ["all:ACK" if confirm else "all:FYI"]
    routes = {}
    for spec in specs:
        role, _, need = spec.partition(":")
        need = need.upper()
        if role in routes or role == sender or (role != "all" and role not in roles) or need not in NEEDS:
            raise ValueError(f"宛先は重複・自分を除く 担当:分類 または all:分類 で指定してください ({spec})")
        routes[role] = need
    return {r: routes.get(r, routes.get("all")) for r in roles
            if r != sender and (r in routes or "all" in routes)}


def legacy(tables, roles):
    # Before schema 5 every other active role had an inbox. Keep past receipts too.
    former = defaultdict(set)
    for row in tables["receipts"]:
        if row["role"] not in roles:
            former[row["event"]].add(row["role"])
    for row in tables["events"]:
        recipients = (*roles, *sorted(former[row["id"]]))
        for role, need in targets(row["role"], row["kind"], row["priority"], None, recipients).items():
            yield dict(event=row["id"], recipient=role, need=need, accepted=None, result=None)


def check(db):
    if db.execute("""SELECT 1 FROM events e LEFT JOIN deliveries d ON e.id=d.event
                     WHERE d.recipient IS NULL OR e.role=d.recipient""").fetchone():
        raise ValueError("配送先がないか、自分が宛先です")
    if db.execute("""SELECT 1 FROM receipts r LEFT JOIN deliveries d
                     ON r.event=d.event AND r.role=d.recipient WHERE d.event IS NULL""").fetchone():
        raise ValueError("宛先のない確認記録です")
    if db.execute("""SELECT 1 FROM deliveries d LEFT JOIN receipts r
                     ON r.event=d.event AND r.role=d.recipient
                     LEFT JOIN events e ON e.id=d.result
                     WHERE ((accepted IS NOT NULL OR result IS NOT NULL) AND r.event IS NULL)
                        OR (result IS NOT NULL AND e.role<>recipient)""").fetchone():
        raise ValueError("依頼の応答と確認記録・結果の担当が一致しません")


SELECT = """SELECT e.*,d.recipient,d.need,d.accepted,d.result,r.processed,
                   (SELECT id FROM events next WHERE next.replaces=e.id) AS successor
            FROM deliveries d JOIN events e ON e.id=d.event
            LEFT JOIN receipts r ON r.event=d.event AND r.role=d.recipient"""


def pending(db, role):
    return db.execute(SELECT + f"""
        WHERE d.recipient=? AND (r.event IS NULL OR (d.need IN {REQUESTS} AND d.result IS NULL))
        ORDER BY CASE e.priority WHEN 'urgent' THEN 0 WHEN 'important' THEN 1 ELSE 2 END,
                 CASE d.need WHEN 'BLOCKED' THEN 0 WHEN 'DECISION' THEN 1
                             WHEN 'ACTION' THEN 2 WHEN 'ACK' THEN 3 ELSE 4 END, e.id""", (role,))


def state(row):
    if row["result"] is not None:
        return f'対応済み → #{row["result"]}'
    if row["accepted"]:
        return "受諾済み"
    if row["processed"]:
        return "確認済み・未受諾" if row["need"] in REQUESTS else "確認済み"
    return "未確認" if row["need"] != "FYI" else "参考"


def details(db, event):
    rows = list(db.execute(SELECT + " WHERE e.id=? ORDER BY d.recipient", (event,)))
    if not rows:
        raise ValueError("記録が見つかりません")
    return rows


def respond(db, role, event, result, now):
    row = db.execute(SELECT + " WHERE d.recipient=? AND d.event=?", (role, event)).fetchone()
    if not row or row["need"] not in REQUESTS or row["result"] is not None:
        raise ValueError("未完の依頼が対象です")
    if not row["processed"]:
        raise ValueError("内容を確認してから ack してください")
    if result is None:
        if row["accepted"]:
            raise ValueError("受諾済みです")
        db.execute("UPDATE deliveries SET accepted=? WHERE recipient=? AND event=?", (now, role, event))
        return f"受諾 #{event}"
    if result <= event or not db.execute(
            "SELECT 1 FROM events WHERE id=? AND role=?", (result, role)).fetchone():
        raise ValueError("依頼より後に自分が記録した結果の番号を指定してください")
    db.execute("UPDATE deliveries SET result=? WHERE recipient=? AND event=?", (result, role, event))
    return f"対応済み #{event} → #{result}"


def counts(rows):
    counts = Counter(row["need"] for row in rows)
    return " / ".join(f"{key} {counts[key]}" for key in NEEDS if counts[key]) or "0"


def render(rows, display, need=None, expand=False, latest=False):
    tasks = defaultdict(list)
    digest = defaultdict(list)
    for row in rows:
        if need and row["need"] != need:
            continue
        if latest and row["task_code"] and row["need"] == "FYI" and row["priority"] == "normal":
            tasks[row["task_code"]].append(row)
            continue
        if not expand and not need and row["need"] == "FYI" and row["priority"] == "normal":
            digest[row["kind"]].append(row)
            continue
        successor = f' （後続 #{row["successor"]} を参照）' if row["successor"] else ""
        yield f'[{row["need"]}・{state(row)}] {display(row)}{successor}'
    for code, items in sorted(tasks.items(), key=lambda pair: -pair[1][-1]["id"]):
        yield f'[FYI・課題 {code} 未確認の参考{len(items)}件中の最新] {display(items[-1])}'
    if tasks:
        yield "経緯・現在の状態は history --task 課題ID で確認"
    if digest:
        yield f'FYI 参考 {sum(map(len, digest.values()))}件（--need FYI で展開）'
        for kind, items in digest.items():
            last = items[-1]
            yield f'  {kind} {len(items)}件　最新 #{last["id"]} {last["title"]}'

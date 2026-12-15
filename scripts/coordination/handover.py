"""A short read-only handover and one explicit, portable orchestrator checkpoint."""
from collections import Counter
import hashlib
import json

from . import delivery, reviews

SCHEMA = """
CREATE TABLE checkpoint(
 id INTEGER PRIMARY KEY CHECK(id=1), revision INTEGER NOT NULL CHECK(revision>0),
 checked TEXT NOT NULL, event INTEGER REFERENCES events(id), observed TEXT NOT NULL
);
"""


def observations(db):
    """Monotone keys for updates without an event ID. Never compare wall clocks."""
    for event, role in db.execute("SELECT event,role FROM receipts ORDER BY event,role"):
        yield ("ack", event, role), f"#{event} {role} 確認"
    for event, role, accepted, result in db.execute(
            "SELECT event,recipient,accepted,result FROM deliveries ORDER BY event,recipient"):
        if accepted:
            yield ("accept", event, role), f"#{event} {role} 受諾"
        if result:
            yield ("result", event, role, result), f"#{event} {role} 対応済み → #{result}"
    for row in db.execute("SELECT id,pr,lens,verdict FROM reviews ORDER BY rowid"):
        key = row["id"]
        text = f'PR #{row["pr"]} {key} {row["lens"]}'
        yield ("review", key), f"{text} 依頼"
        if row["verdict"] != "PENDING":
            yield ("verdict", key), text + " " + row["verdict"]
    for row in db.execute("""SELECT a.*,r.pr FROM finding_actions a JOIN reviews r ON r.id=a.review
                             ORDER BY a.id"""):
        yield ("action", row["id"]), (f'PR #{row["pr"]} {row["review"]} 指摘{row["number"]} '
                                      f'{row["action"]} {row["task"] or ""}').strip()


def previous(db):
    row = db.execute("SELECT * FROM checkpoint").fetchone()
    if not row:
        return None, set()
    keys = json.loads(row["observed"])
    if not isinstance(keys, list) or not all(isinstance(key, list) for key in keys):
        raise ValueError("差分の確認位置が不正です")
    return row, {tuple(key) for key in keys}


def check(db):
    _, seen = previous(db)
    if seen and not seen.issubset(dict(observations(db))):
        raise ValueError("差分の確認位置と記録が一致しません")


def token(db):
    # Includes project, prior checkpoint, deliveries, reviews and the complete event range.
    from . import store
    state = json.dumps(store.export(db), sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(state.encode()).hexdigest()[:20]


def compact(text, limit):
    text = " ".join(text.split())
    return text if len(text) <= limit else text[:limit - 1] + "…"


def numbers(rows):
    return " ".join(f'#{r["id"]}' for r in rows[:8]) + (" …" if len(rows) > 8 else "")


def report(db, expand=False):
    from . import store
    prior, seen = previous(db)
    summary = db.execute("SELECT * FROM events WHERE kind='summary' ORDER BY id DESC LIMIT 1").fetchone()
    baseline = summary["id"] if summary else 0
    after = (prior["event"] or 0) if prior else baseline
    events = list(db.execute("SELECT * FROM events WHERE id>? ORDER BY id", (after,)))
    last = events[-1]["id"] if events else after
    origin = f'前回確認 {prior["checked"]}' if prior else "初回・直近の要約を基準" if summary else "初回・全期間"
    lines = [f"DOPADA  {origin}  #{after} の後から #{last}  新規記録 {len(events)}件"]

    def section(title, entries, limit=3, width=90):
        items = list(entries)
        if not items:
            return
        folded = 0 if expand else max(0, len(items) - limit)
        more = f"（ほか{folded}件は --expand）" if folded else ""
        lines.append(f"■ {title} {len(items)}件{more}")
        lines.extend("  " + (s if expand else compact(s, width)) for s in items[:len(items)-folded])

    if summary:
        warnings = list(store.decision_changes(db, baseline))
        # The changes themselves appear below. Keep this warning even after a checkpoint.
        if warnings:
            lines.append(f"■ 注意　要約後の決定 {len(warnings)}件。decisions で現行方針を確認")
            if expand:
                lines.extend(warnings)
            elif after > baseline:
                # A withdrawal is absent from both the active list and the next event range.
                carried = db.execute("""SELECT id FROM events WHERE id>? AND id<=?
                                       AND kind IN ('decision','superseded') ORDER BY id DESC""",
                                     (baseline, after)).fetchall()
                if carried:
                    lines.append("  前回までの決定・撤回 " + numbers(carried))
        text = f'#{baseline} {summary["title"]} {summary["body"]} {summary["ref"]}'.strip()
        lines.append("■ 最新要約" + ("（要更新）" if warnings else ""))
        lines.append("  " + (text if expand else compact(text, 100 if warnings else 600)))
    else:
        lines.append("■ 要約未登録")
    active = list(db.execute(store.ACTIVE + " ORDER BY id DESC"))
    if expand:
        section("有効な決定", map(store.display, active))
    else:
        lines.append(f"■ 有効な決定 {len(active)}件  " + numbers(active))
    inbox = list(store.inbox(db, "orchestrator"))
    lines.append("■ 代表の未処理  " + delivery.counts(inbox))
    checks = [r for r in inbox if r["need"] == "ACK"]
    if checks and not expand:
        lines.append("  ACK " + numbers(checks))
    section("未処理の内訳" if expand else "依頼・緊急",
            (f'#{r["id"]} {r["need"]} {delivery.state(r)} {r["title"]}'
             for r in inbox if expand or r["need"] in delivery.REQUESTS or r["priority"] == "urgent"))
    work = list(store.tasks(db))
    section("未完了", (f'#{r["event"]} {store.task_line(r)}' for r in work
                    if r["state"] in ("open", "running", "review")))
    totals = Counter(r["state"] for r in work)
    lines.append(f"■ 保留 {totals['deferred']} / GitHub連携 {totals['linked']}（状態未照会）")

    def outstanding():
        for pr, rows in reviews.load(db).items():
            if reviews.needs_attention(rows):
                must = sum(f["level"] == "MUST" for f in reviews.unresolved(rows))
                yield f"PR #{pr} 未解決MUST {must}件 " + reviews.compact(rows)

    section("未解決レビュー", outstanding())

    lines.append("■ 今回の差分")
    if expand:
        section("記録順", map(store.display, events))
    else:
        # A task can change many times between checks. Keep its latest state and count every update.
        tasks, results, other, important = {}, [], [], []
        names = {"decision": "追加", "superseded": "撤回", "blocked": "障害"}
        for row in reversed(events):
            kind = row["kind"]
            title = f'#{row["id"]} {row["role"]} {row["title"]}'
            if kind == "task":
                tasks.setdefault(row["task_code"], f'#{row["id"]} {row["body"]} {row["title"]}')
            elif kind == "completed" and row["priority"] == "normal":
                results.append(title)
            elif kind in ("blocked", "decision", "superseded") or row["priority"] != "normal":
                change = "変更" if kind == "decision" and row["replaces"] else names.get(kind, kind)
                if row["priority"] == "urgent":
                    change = "緊急 " + change
                old = f'#{row["replaces"]} → ' if row["replaces"] else ""
                important.append(f"{change} {old}{title}")
            else:
                other.append(f"{kind} {title}")
        section("決定・撤回・障害・重要", sorted(important, key=lambda s: not s.startswith("緊急 ")))
        section("完了報告", results)
        updates = sum(r["kind"] == "task" for r in events)
        section(f"課題更新 {updates}回・最新状態", tasks.values())
        section("その他", other, 2)

    if not prior:
        lines.append("  初回は確認・応答・レビューの過去分を含む")
    changes = [(key, text) for key, text in observations(db) if key not in seen]
    for name, kinds in (("応答", ("accept", "result")), ("レビュー更新", ("review", "verdict", "action")),
                        ("確認", ("ack",))):
        entries = [s for k, s in reversed(changes) if k[0] in kinds]
        if entries and not expand and (not prior or name == "確認"):
            lines.append(f"  {name} {len(entries)}件（--expand で展開）")
        else:
            section(name, entries)
    if not changes and not events:
        lines.append("  差分なし")
    lines.append("詳細は delta --expand / delivery 番号 / decisions / reviews --history")
    lines.append("確認用 --token " + token(db))
    return "\n".join(lines) + "\n"


def save(db, args):
    """Called inside BEGIN IMMEDIATE. A summary and its checkpoint succeed or fail together."""
    from . import store
    if args.role != "orchestrator" or args.token != token(db):
        raise ValueError("代表が最新の delta で変更を再確認し、表示された --token を指定してください")
    fields = (args.goal, args.progress, args.pending, args.next)
    message = "確認位置のみ更新"
    if any(x is not None for x in (*fields, args.source)):
        if not args.source or not all(s and s.strip() and len(s) <= 100 and s.replace("　", " ").isprintable()
                                      for s in fields):
            raise ValueError("要約には --goal --progress --pending --next（各1行100字以内）と --source が必要です")
        sources = list(dict.fromkeys(args.source))
        if len(sources) > 8 or not all(0 < i < 2**63 and db.execute(
                "SELECT 1 FROM events WHERE id=?", (i,)).fetchone() for i in sources):
            raise ValueError("根拠には存在する記録番号を8件以内で指定してください")
        ref = "根拠 " + " ".join(f"#{i}" for i in sources)
        body = f"進捗 {args.progress} ／ 判断待ち {args.pending} ／ 次 {args.next}"
        event = store.record(db, "orchestrator", "summary", args.goal, body, actor="orchestrator", ref=ref)
        message = f"全体要約 #{event} と確認位置を更新"
    current = db.execute("SELECT max(id) FROM events").fetchone()[0]
    keys = json.dumps([k for k, _ in observations(db)], separators=(",", ":"))
    db.execute("""INSERT INTO checkpoint VALUES(1,1,?,?,?) ON CONFLICT(id) DO UPDATE SET
                  revision=revision+1,checked=excluded.checked,event=excluded.event,observed=excluded.observed""",
               (store.now(), current, keys))
    return message

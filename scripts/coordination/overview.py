"""Read-only briefing for the orchestrator. Never advance receipts or audit cursors."""
from collections import Counter
from datetime import date, datetime, timezone
import json
import re
import sqlite3
import subprocess

from ..roles import CHIEFS
from . import backup, changes, dashboard, delivery, issues, plans, reviews, store


def snapshot(path):
    # Finish the read transaction before touching Git, the network, or stdout.
    with store.database(path) as db:
        db.execute("BEGIN")
        work = list(store.tasks(db))
        return dict(
            tasks=work,
            checkpoint=db.execute("SELECT event,checked FROM checkpoint").fetchone(),
            plans={t["code"]: plans.get(db, t["event"]) for t in work
                   if t["state"] not in ("done", "deferred")},
            incoming={r: list(store.inbox(db, r)) for r in store.ROLES},
            reports=list(db.execute("""SELECT id,role,ref FROM events
                WHERE kind='completed' OR id IN (SELECT event FROM tasks WHERE state='done')
                ORDER BY id DESC""")),
            reported=dict(db.execute("SELECT role,max(id) FROM events GROUP BY role")),
            groups=reviews.load(db),
            last=db.execute("SELECT max(id) FROM events").fetchone()[0],
            since=dict(db.execute("""SELECT kind,count(*) FROM events
                WHERE id>coalesce((SELECT max(id) FROM events WHERE kind='summary'),0)
                GROUP BY kind""")),
            summary=db.execute("SELECT max(id) FROM events WHERE kind='summary'").fetchone()[0],
        )


def elapsed(timestamp, now):
    try:
        return (now - datetime.fromisoformat(timestamp)).days
    except (ValueError, TypeError):
        return None


def requests(data, now, days, attention, active):
    states = {t["code"]: t["state"] for t in data["tasks"]}
    for role, rows in data["incoming"].items():
        for row in rows:
            need = row["need"]
            if need not in delivery.REQUESTS:
                if row["priority"] == "urgent":
                    attention.append(f'緊急 {need} #{row["id"]} → {role} {row["title"]}')
                continue
            age = elapsed(row["accepted"] or row["created"], now)
            note = f'{need} #{row["id"]} {row["role"]} → {role} {delivery.state(row)}  {row["title"]}'
            if row["priority"] == "urgent":
                note = "緊急 " + note
            if states.get(row["task_code"]) in ("done", "deferred"):
                active.append(note + "（課題は完了・保留、依頼は未解決）")
            elif age is None:
                attention.append(note + "（経過日数未確認）")
            elif age >= days:
                stage = "受諾後" if row["accepted"] else "未受諾"
                attention.append(f"停滞候補 {stage}{age}日  {note}")
            elif need in ("DECISION", "BLOCKED") or row["priority"] == "urgent":
                attention.append(note)
            else:
                active.append(note)


def work_items(data, remote, now, days, attention, active):
    assignments = []
    for row in data["tasks"]:
        state, code, owner = row["state"], row["code"], row["owner"]
        if state in ("done", "deferred"):
            continue
        plan = data["plans"][code]
        if state == "linked":
            number = int(issues.number(row["issue_url"]))
            issue = (remote or {}).get(number)
            if not issue:
                if plan:
                    attention.append(f"{code} Issue #{number} 未確認、編集予定は照合保留")
                continue
            if issue["state"] != "OPEN":
                continue
            state = f"Issue #{number}"
        if not owner or owner not in store.ROLES:
            attention.append(f"{code} 主担当を決定")
        if state in ("running", "review"):
            age = elapsed(row["created"], now)
            if age is None:
                attention.append(f"{code} 更新日未確認")
            elif age >= days:
                attention.append(f"停滞候補 {code}  課題の更新から{age}日")
        if row["due"]:
            try:
                if date.fromisoformat(row["due"]) < now.astimezone().date():
                    attention.append(f'{code} 期日超過 {row["due"]}')
            except ValueError:
                attention.append(f"{code} 期日未確認")
        line = f'{code} [{state}] {owner or "担当未定"}  {row["title"]}  #{row["event"]}'
        if plan:
            integrator, edits = plan
            by_editor = Counter(r for r, _ in edits)
            line += "  編集 " + (" / ".join(f"{r} {n}件" for r, n in by_editor.items()) or "未定")
            if integrator in CHIEFS:
                line += f"  組み込み {integrator}"
            if integrator not in CHIEFS and (integrator or "graphic-design" in by_editor):
                attention.append(f"{code} 組み込み担当を決定")
            for role, path in edits:
                if role not in CHIEFS:
                    attention.append(f"{code} 編集担当を再設定 {path}")
                assignments.append((path, role, code))
        active.append(line)
    return assignments


def pages():
    def api(path):
        result = subprocess.run(["gh", "api", "--hostname", "github.com", "--method", "GET",
                                 f"repos/{issues.REPOSITORY}/deployments" + path],
                                capture_output=True, timeout=15, check=True)
        return json.loads(result.stdout)

    latest = api("?environment=github-pages&per_page=1")
    if not isinstance(latest, list):
        raise ValueError
    if not latest:
        return "Pages 配信記録なし"
    item = latest[0]
    number = item["id"]
    if type(number) is not int or number < 1 or item["environment"] != "github-pages":
        raise ValueError
    statuses = api(f"/{number}/statuses?per_page=1")
    if not isinstance(statuses, list):
        raise ValueError
    state = statuses[0]["state"] if statuses else None
    if state not in ("success", "failure", "error", "in_progress", "pending", "inactive", "queued"):
        state = "未確認"
    return f'Pages 直近の配信試行 @{dashboard.sha(item["sha"])[:8]} {state}'


def online(branches, groups, attention):
    main = dashboard.attempt(lambda: dashboard.main_line(branches)) or "main CI 未確認"
    remote = dashboard.attempt(dashboard.read_issues)
    pulls = dashboard.attempt(dashboard.read_pulls)
    status = [main, dashboard.attempt(pages) or "Pages 未確認"]
    for name, rows in (("Issue", remote), ("PR", pulls)):
        status.append(f"{name} 未確認" if rows is None else
                      f"{name} OPEN {sum(r['state']=='OPEN' for r in rows.values())}件")
    for n, pr in (pulls or {}).items():
        if pr["state"] != "OPEN":
            continue
        status.append(dashboard.pull_line(pr, branches))
        # Historical rounds remain visible in 'reviews', but do not invalidate newer reviews.
        latest = {r["lens"]: r for r in groups.get(n, [])}
        for lens, row in latest.items():
            if not pr.get("baseRefOid"):
                attention.append(f"PR #{n} {lens} BASE 未確認")
            elif (row["head"], row["base"]) != (pr["headRefOid"], pr["baseRefOid"]):
                attention.append(f"PR #{n} {lens} STALE  対象変更、再レビューを確認")
        if pr.get("mergeable") == "CONFLICTING":
            attention.append(f"PR #{n} GitHub で競合を検出")
        if pr["ci"] in ("FAILURE", "ERROR"):
            attention.append(f"PR #{n} CI {pr['ci']}")
    return remote, status


def report(home, roots, days, github=False, now=None, *, details=False):
    history = []
    now = now or datetime.now(timezone.utc)
    attention, active, unknown, trees = [], [], [], []
    try:
        data = snapshot(home / backup.DB)
    except (sqlite3.Error, ValueError, OSError):
        data = None
        unknown.append("共有DB 未確認（coord.py doctor で確認）")
    main = dashboard.attempt(lambda: changes.read(roots["main"], "rev-parse", "--verify", "refs/heads/main"))
    for role in CHIEFS:
        tree = main and dashboard.attempt(lambda: changes.inspect(roots[role], role, main))
        if not tree:
            unknown.append(f"{role} 作業場所・差分未確認")
            continue
        trees.append(tree)
        if role == "main" and tree.branch != "main":
            attention.append("統合用の作業場所で main 以外を使用中")
        if tree.behind and tree.local:
            attention.append(f"{role} main から{tree.behind}コミット遅れ、手元に変更あり")
        elif tree.behind and tree.ahead:
            history.append(f"{role} main から{tree.behind}コミット遅れ、独自コミットあり")
        if data:
            note = changes.audit(roots[role], home, tree, main, data["reported"].get(role, 0))
            if note:
                attention.append(note)
    if not main:
        unknown.append("main 未確認")
    elif data:
        try:
            attention.extend(changes.integration(roots["main"], main, data["reports"], history=history))
        except (OSError, subprocess.SubprocessError):
            unknown.append("完了報告の統合未確認")
    branches = {t.branch: (t.role, t.head) for t in trees if t.branch}
    groups = data["groups"] if data else {}
    remote, network = online(branches, groups, attention) if github else (None, [])
    assignments = []
    if data:
        requests(data, now, days, attention, active)
        assignments = work_items(data, remote, now, days, attention, active)
        for pr, rows in groups.items():
            for row in rows:
                if row["verdict"] == "PENDING":
                    age = elapsed(row["created"], now)
                    if age is not None and age >= days:
                        attention.append(f"停滞候補 PR #{pr} {row['lens']} 回答待ち{age}日")
            if reviews.needs_attention(rows):
                attention.append(f"PR #{pr} 独立レビュー要確認  未解決 {len(reviews.unresolved(rows))}件")
    attention.extend(changes.conflicts(trees, assignments, history=history))
    yield f"DOPADA  代表用一覧  停滞の目安 {days}日"
    yield f"■ 判断・確認候補 {len(attention)}件" + (f" / 未確認 {len(unknown)}件" if unknown else "")
    for text in attention + unknown:
        yield "  " + text
    if data:
        totals = Counter(t["state"] for t in data["tasks"])
        yield (f"■ 課題と依頼  未着手 {totals['open']} / 進行中 {totals['running']} / 確認待ち {totals['review']} / "
               f"保留 {totals['deferred']} / GitHub連携 {totals['linked']}（終了分含む）")
        for text in active:
            yield "  " + text
        last = f"#{data['last']}" if data["last"] else "なし"
        summary = f"#{data['summary']}" if data["summary"] else "なし"
        yield f"■ 受信箱  最新記録 {last} / 全体要約 {summary}"
        position = data["checkpoint"]
        point = f'#{position["event"] or 0} ({position["checked"]})' if position else "未登録"
        yield f"  代表の前回確認 {point}  差分は coord.py delta"
        since = data["since"]
        decisions = since.get("decision", 0) + since.get("superseded", 0)
        period = "要約以後" if data["summary"] else "開始以後"
        yield (f"  {period}  決定・撤回 {decisions} / 完了報告 {since.get('completed', 0)}"
               f" / 課題更新 {since.get('task', 0)}")
        for role, rows in data["incoming"].items():
            ids = [f"#{r['id']}" for r in rows if r["need"] == "ACK" and role == "orchestrator"]
            note = ("  確認 " + " ".join(ids[:6]) + (" …" if len(ids) > 6 else "")) if ids else ""
            yield f"  {role}  {delivery.counts(rows)}{note}"
    if history:
        yield f"■ 分岐・統合の照合候補 {len(history)}件（未判定、--details で詳細）"
        if details:
            for text in history:
                yield "  " + text
    yield "■ 作業場所  対 main"
    for t in trees:
        yield (f"  {t.role} {changes.label(t.branch or 'detached')}@{t.head[:8]}  +{t.ahead}/-{t.behind}  "
               f"独自差分 {len(t.committed)} / 手元 {len(t.local)}ファイル")
    if main:
        root = roots["main"]
        distance = dashboard.attempt(lambda: changes.read(
            root, "rev-list", "--left-right", "--count", f"refs/remotes/origin/main...{main}"))
        if distance:
            behind, ahead = distance.split()
            yield f"  main 対 origin/main（ローカル参照） +{ahead}/-{behind}"
        else:
            yield "  origin/main 未確認"
        yield "  " + (dashboard.attempt(lambda: changes.release(root, main)) or "タグ未確認")
    yield "■ GitHub" if github else "■ GitHub・CI・Pages 未照会（--github で確認）"
    for text in network:
        yield "  " + text

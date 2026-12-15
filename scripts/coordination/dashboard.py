"""Read a fixed GitHub repository. Join its public numbers with local data in memory only."""
from collections import defaultdict
import json
import re
import subprocess

from .issues import REPOSITORY
from . import reviews

OWNER, NAME = REPOSITORY.split("/")
COMMIT = "oid statusCheckRollup { state }"
MAIN = 'ref(qualifiedName:"refs/heads/main") { target { ... on Commit { ' + COMMIT + ' } } }'
ISSUES = """issues(first:50, after:$endCursor) {
  pageInfo { hasNextPage endCursor }
  nodes { number state labels(first:100) { nodes { name } } }
}"""
PULLS = """pullRequests(first:50, after:$endCursor, baseRefName:"main") {
  pageInfo { hasNextPage endCursor }
  nodes {
    number state body baseRefOid headRefName headRefOid isCrossRepository isDraft reviewDecision mergeable
    commits(last:1) { nodes { commit { """ + COMMIT + """ } } }
  }
}"""
AREAS = ("area:game", "area:graphics", "area:performance", "area:infra")


def fetch(fields, connection=None):
    # No worktree name, branch, DB value or text from a response enters the query.
    variables = "($endCursor: String)" if connection else ""
    query = (f'query{variables} {{ repository(owner:"{OWNER}", name:"{NAME}") '
             f'{{ nameWithOwner {fields} }} }}')
    cmd = ["gh", "api", "--hostname", "github.com", "graphql", "-f", "query=" + query]
    if connection:
        cmd += ["--paginate", "--slurp"]
    result = subprocess.run(cmd, capture_output=True, timeout=20, check=True)
    data = json.loads(result.stdout)
    pages = data if connection else [data]
    if not isinstance(pages, list) or not pages:
        raise ValueError
    rows = []
    for index, page in enumerate(pages):
        repo = page["data"]["repository"]
        if page.get("errors") or repo["nameWithOwner"] != REPOSITORY:
            raise ValueError
        if not connection:
            return repo["ref"]["target"]
        group = repo[connection]
        if group["pageInfo"]["hasNextPage"] is not (index + 1 < len(pages)):
            raise ValueError
        if not isinstance(group["nodes"], list):
            raise ValueError
        rows.extend(group["nodes"])
    return rows


def references(body):
    """Only standalone Refs lines. Examples in comments or fenced code are not links."""
    refs = set()
    fence = ""
    for line in re.sub(r"<!--.*?(?:-->|\Z)", "", body, flags=re.S).splitlines():
        if fence:
            if line.strip().startswith(fence) and not line.strip().strip(fence[0]):
                fence = ""
            continue
        marker = re.match(r" {0,3}(`{3,}|~{3,})", line)
        if marker:
            fence = marker[1]
            continue
        match = re.fullmatch(r" {0,3}Refs[ \t]+#([1-9][0-9]{0,18})[ \t]*", line, re.I)
        if match:
            refs.add(int(match[1]))
    return refs


def ci(commit, head):
    if not commit or commit.get("oid") != head:
        return "未確認（対象SHA不一致）"
    if "statusCheckRollup" not in commit:
        return "未確認"
    rollup = commit["statusCheckRollup"]
    if rollup is None:
        return "未報告"
    state = rollup["state"]
    return state if state in ("SUCCESS", "FAILURE", "ERROR", "PENDING", "EXPECTED") else "未確認"


def sha(value):
    if not re.fullmatch("[0-9a-f]{40}", value):
        raise ValueError
    return value


def numbers(fields, connection, states):
    rows = {}
    for row in fetch(fields, connection):
        n = row["number"]
        if type(n) is not int or n <= 0 or n in rows or row["state"] not in states:
            raise ValueError
        rows[n] = row
    return rows


def read_issues():
    rows = numbers(ISSUES, "issues", ("OPEN", "CLOSED"))
    for row in rows.values():
        labels = {label["name"] for label in row["labels"]["nodes"]}
        row["areas"] = " ".join(a for a in AREAS if a in labels) or "領域未設定"
    return rows


def read_pulls():
    rows = numbers(PULLS, "pullRequests", ("OPEN", "MERGED", "CLOSED"))
    for row in rows.values():
        row["refs"] = references(row.pop("body"))
        head = sha(row["headRefOid"])
        commits = row["commits"]["nodes"]
        row["ci"] = ci(commits[0]["commit"] if len(commits) == 1 else None, head)
        row["branch"] = row["headRefName"] if row["isCrossRepository"] is False else None
        match = re.fullmatch(r"(?:feature|design|perf|infra)/([1-9][0-9]{0,18})-.+", row["branch"] or "")
        row["hint"] = int(match[1]) if match else None
    return rows


def pull_line(pr, branches):
    state = pr["state"]
    head = pr["headRefOid"]
    notes = []
    if state == "OPEN":
        if pr.get("isDraft"):
            notes.append("下書き")
        if pr.get("mergeable") == "CONFLICTING":
            notes.append("競合を解消")
        if pr.get("reviewDecision") in ("CHANGES_REQUESTED", "REVIEW_REQUIRED", "APPROVED"):
            notes.append(pr["reviewDecision"])
        if pr["branch"] in branches:
            role, local = branches[pr["branch"]]
            notes.append(role + (" 手元と別のHEAD" if head != local else " HEAD一致"))
        if pr["ci"] in ("ERROR", "FAILURE"):
            notes.append("失敗を確認")
        if not pr["refs"]:
            notes.append("Refs なし" + (f'（ブランチ候補 #{pr["hint"]}）' if pr["hint"] else ""))
        elif pr["hint"] and pr["hint"] not in pr["refs"]:
            notes.append(f'ブランチ番号 #{pr["hint"]} と不一致')
    return "  ".join([f'PR #{pr["number"]} {state} @{head[:8]}  CI {pr["ci"]}', *notes])


def attempt(read):
    # Keep the other sections usable. Do not print API errors or raw response data.
    try:
        return read()
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError, AttributeError):
        return None


def main_line(branches):
    commit = fetch(MAIN)
    head = sha(commit["oid"])
    note = ""
    if "main" in branches and branches["main"][1] != head:
        note = "  手元と別のHEAD"
    return f"main@{head[:8]}  CI {ci(commit, head)}{note}"


def issue_note(issue, related):
    active = any(p["state"] == "OPEN" for p in related)
    if issue["state"] == "CLOSED":
        return "  終了済み・未統合PRあり" if active else ""
    if active:
        return ""
    if any(p["state"] == "MERGED" for p in related):
        return "  統合後の完了条件を確認"
    return "  未統合のままPR終了" if related else "  関連PRなし"


def report(links, branches, groups=None):
    """None means unavailable, an empty mapping means verified empty."""
    yield "GitHub  " + (attempt(lambda: main_line(branches)) or "main CI 未確認")
    issues = attempt(read_issues)
    pulls = attempt(read_pulls)
    counts = []
    for name, rows in (("Issue", issues), ("PR", pulls)):
        if rows is None:
            counts.append(f"{name} 一覧未確認")
        else:
            count = sum(row["state"] == "OPEN" for row in rows.values())
            counts.append(f"{name} OPEN {count}件")
    counts.append("共有DBのリンク未確認" if links is None else f"DB連携 {len(links)}件")
    yield "  /  ".join(counts)
    by_issue = defaultdict(list)
    unlinked = []
    visible = set(links or {})
    visible.update(n for n, row in (issues or {}).items() if row["state"] == "OPEN")
    for pr in (pulls or {}).values():
        for ref in pr["refs"]:
            by_issue[ref].append(pr)
        if pr["state"] == "OPEN":
            visible.update(pr["refs"])
            if not pr["refs"]:
                unlinked.append(pr)
    for n in sorted(visible):
        issue = (issues or {}).get(n)
        linked = (links or {}).get(n)
        info = f'{issue["state"]}  {issue["areas"]}' if issue else "未確認"
        if linked:
            info += f'  {linked["code"]}  担当 {linked["owner"] or "未定"}'
        elif links is not None:
            info += "  DB未連携"
        related = by_issue[n]
        if not issue and issues is not None:
            info += "  参照先を確認"
        if issue and pulls is not None:
            info += issue_note(issue, related)
        yield f"Issue #{n}  {info}"
        for pr in related:
            yield "  " + pull_line(pr, branches)
    if unlinked:
        yield "Issue 参照のない公開中の PR"
        for pr in unlinked:
            yield "  " + pull_line(pr, branches)
    if groups is not None:
        for n in sorted(set(groups) | {n for n, p in (pulls or {}).items() if p["state"] == "OPEN"}):
            if n not in groups:
                yield f"PR #{n}  独立レビュー未登録"
            else:
                yield f"PR #{n}  " + reviews.compact(groups[n], (pulls or {}).get(n))

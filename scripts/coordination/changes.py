"""Inspect local worktrees without fetching, refreshing the index or modifying branches."""
from collections import defaultdict
from dataclasses import dataclass, field
import os
import re
import subprocess
import unicodedata

from . import backup


def read(root, *args):
    result = subprocess.run(["git", "--no-optional-locks", "-C", root, *args],
                            capture_output=True, check=True, timeout=15)
    return os.fsdecode(result.stdout).rstrip("\n")


def names(root, base, head):
    data = read(root, "diff", "--no-renames", "--name-only", "-z", base, head, "--")
    return set(data.split("\0")) - {""}


def label(path):
    return path if path.isprintable() else ascii(path)


@dataclass
class Tree:
    role: str
    branch: str
    head: str
    local: set = field(default_factory=set)
    committed: set = field(default_factory=set)
    upstream: set = field(default_factory=set)
    unresolved: set = field(default_factory=set)
    ahead: int = 0
    behind: int = 0


def inspect(root, role, main):
    head = read(root, "rev-parse", "--verify", "HEAD")
    tree = Tree(role, read(root, "branch", "--show-current"), head)
    # No rename folding: both the deleted and added path can overlap another editor.
    status = read(root, "status", "--porcelain=v1", "-z", "--no-renames", "--untracked-files=all")
    for item in filter(None, status.split("\0")):
        tree.local.add(item[3:])
        if item[:2] in ("DD", "AU", "UD", "UA", "DU", "AA", "UU"):
            tree.unresolved.add(item[3:])
    if head != main:
        base = read(root, "merge-base", main, head)
        tree.committed = names(root, base, head)
        tree.upstream = names(root, base, main)
        tree.behind, tree.ahead = map(int, read(root, "rev-list", "--left-right", "--count",
                                               f"{main}...{head}").split())
    return tree


def conflicts(trees, assignments, *, history=None):
    active = set()
    edits = defaultdict(lambda: defaultdict(set))

    def add(path, role, source):
        edits[unicodedata.normalize("NFC", path)][role].add(source)

    for path, role, code in assignments:
        active.add(unicodedata.normalize("NFC", path))
        add(path, role, f"予定 {code}")
    for tree in trees:
        for path in sorted(tree.unresolved):
            yield f"未解消 {tree.role}  {label(path)}"
        for path in tree.committed:
            add(path, tree.role, "ブランチ差分")
        for path in tree.local:
            active.add(unicodedata.normalize("NFC", path))
            add(path, tree.role, "手元")
    for tree in trees:
        for path in tree.upstream:
            key = unicodedata.normalize("NFC", path)
            if tree.role in edits.get(key, {}):
                add(path, "main", "分岐後に変更")
    for path, owners in sorted(edits.items()):
        if len(owners) > 1:
            details = " / ".join(f"{role}（{', '.join(sorted(sources))}）"
                                 for role, sources in sorted(owners.items()))
            note = f"重複候補 {label(path)}  {details}"
            if history is not None and path not in active:
                history.append(note)
            else:
                yield note


def release(root, main):
    tags = read(root, "tag", "--merged", main, "--sort=-version:refname").splitlines()
    tag = next((t for t in tags if re.fullmatch(r"v[0-9]+\.[0-9]+\.[0-9]+", t)), None)
    if not tag:
        return "main 上のリリースタグなし"
    ref = "refs/tags/" + tag
    count = read(root, "rev-list", "--count", f"{ref}..{main}")
    files = names(root, ref, main)
    public = sum(p.startswith("public/") for p in files)
    return f"最大版タグ {tag}  以後 {count}コミット / public/ 差分 {public}ファイル"


def integration(root, main, reports, *, history=None):
    # Only an explicit leading commit reference is evidence. A squash may change the ID.
    checked = set()
    for row in reports:
        match = re.match(r"^([0-9a-f]{7,40})(?:\s|$)", row["ref"])
        if not match or match[1] in checked:
            continue
        sha = match[1]
        checked.add(sha)
        try:
            commit = read(root, "rev-parse", "--verify", sha + "^{commit}")
            read(root, "merge-base", "--is-ancestor", commit, main)
        except subprocess.CalledProcessError as error:
            note = "main 未包含" if error.returncode == 1 else "包含未確認"
            text = f"統合確認 #{row['id']} {row['role']} {sha[:8]}  {note}"
            if error.returncode == 1 and history is not None:
                history.append(text)
            else:
                yield text


def audit(root, home, tree, main, reported):
    """Only flag new work beyond main, never a shared fast-forward or a chat's contents."""
    file = home / f"cursor-{tree.role}.json"
    if not tree.ahead:
        return None
    if not file.is_file():
        return f"{tree.role} 独自コミットあり・共有照合位置なし"
    try:
        last = backup.read_json(file)
        if not re.fullmatch("[0-9a-f]{40}", last["head"]) or last["thread"] != read(
                root, "config", "--local", "--get", f"dopada.thread-{tree.role}"):
            raise ValueError
        if reported <= last["event"] and read(root, "rev-list", "-1", tree.head, "--not", main, last["head"]):
            return f"共有漏れ候補 {tree.role}  前回照合後の独自コミットあり・報告更新なし"
    except (OSError, subprocess.SubprocessError, ValueError, KeyError, TypeError):
        return f"{tree.role} 共有照合位置を要確認"

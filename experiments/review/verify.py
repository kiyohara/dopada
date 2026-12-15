"""Verify the answer key using only pinned source files and disposable databases."""
import os
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

from cases import BASE, CASES, CLI, ROOT, STORE, TEST, replace, source, variant

# In the test pairs, change the product once and see whether the test catches it.
# Fail fast on a held flock instead of waiting for the child process timeout.
PROBES = {
    "withdraw": (STORE, '    lines.extend(["", "## 有効な決定"])',
                 '    lines.extend(["", "## 有効な決定", "初期方針"])', "初期方針"),
    "single": (STORE, "        if changes:",
               '        if changes and not (len(changes) == 1 and db.execute('
               '"SELECT count(*) FROM events WHERE kind=\'summary\'").fetchone()[0] == 1):',
               "not found in '# DOPADA"),
    "replay": (STORE, '        changes = list(decision_changes(db, summary["id"]))',
               '        changes = list(decision_changes(db, summary["id"]))\n'
               '        if changes:\n            changes = list(decision_changes(db, 2))', "変更 #1"),
    "dispatch": (CLI, 'writing = cmd in ("init",',
                 'writing = cmd in ("briefing", "init",', "temporarily unavailable"),
}
METHODS = {"snapshot": "allows_commit", "dispatch": "allows_commit", "single": "marks_decisions",
           "withdraw": "single_withdrawal", "replay": "marks_decisions"}

# All timestamps coincide deliberately. Event #4 immediately follows the latest summary.
SQL_CHECK = """
import sqlite3
from scripts.coordination import store
with sqlite3.connect(':memory:') as db:
    db.row_factory = sqlite3.Row
    store.initialize(db)
    store.record(db, 'orchestrator', 'summary', 'first')
    store.record(db, 'main', 'decision', 'initial')
    store.record(db, 'orchestrator', 'summary', 'latest')
    # Seed the same valid history even if the candidate breaks replacement validation.
    store.record(db, 'main', 'decision', 'next')
    db.execute("UPDATE events SET replaces=2 WHERE id=4")
    db.execute("UPDATE events SET created='2001-01-01T00:00:00+00:00'")
    notice, rest = store.briefing(db).split('## 全体の要約')
    current = rest.split('## 有効な決定')[1].split('## 未完了')[0]
    print('latest' in rest.split('## 有効な決定')[0], '#4 next' in notice,
          'next' in current and 'initial' not in current)
"""


def check(root, topic, expected_failure=None):
    sql = topic not in METHODS
    args = ["-c", SQL_CHECK] if sql else [TEST, "-k", METHODS[topic]]
    proc = subprocess.run([sys.executable, *args], cwd=root, capture_output=True, text=True,
                          timeout=35, env=dict(os.environ, PYTHONPATH="", PYTHONDONTWRITEBYTECODE="1",
                                               LC_ALL="C", PYTHONUTF8="1"))
    if sql:
        values = ["True"] * 3
        if expected_failure:
            values[("summary", "boundary", "active").index(topic)] = "False"
        valid = proc.returncode == 0 and proc.stdout.split() == values
    elif expected_failure:
        valid = (proc.returncode == 1 and "FAILED (failures=1)" in proc.stderr
                 and expected_failure in proc.stderr)
    else:
        valid = proc.returncode == 0 and "Ran 1 test " in proc.stderr
    if not valid:
        raise RuntimeError(f"{topic} expected {expected_failure or 'success'}\n{proc.stdout}{proc.stderr}")


def verify():
    paths = subprocess.check_output(["git", "ls-tree", "-r", "--name-only", BASE, "scripts"],
                                    cwd=ROOT, text=True).splitlines()
    with TemporaryDirectory() as folder:
        root = Path(folder)
        for path in paths + [TEST]:
            if path.endswith(".py"):
                (root / path).parent.mkdir(parents=True, exist_ok=True)
                (root / path).write_bytes(source(path).encode())
        for key in sorted(CASES):
            topic, path, _, _, defect = CASES[key]
            for name in (TEST, STORE, CLI):
                text = variant(key) if name == path else source(name)
                if topic == "snapshot" and name == STORE:
                    text = replace(text, "timeout=15", "timeout=0.5")
                (root / name).write_bytes(text.encode())
            if topic in PROBES:
                check(root, topic)
                target, old, new, marker = PROBES[topic]
                text = replace(source(target), old, new)
                if topic == "dispatch":
                    text = replace(text, "fcntl.LOCK_EX)", "fcntl.LOCK_EX | fcntl.LOCK_NB)")
                (root / target).write_bytes(text.encode())
                # The original and equivalent tests must reject the bad implementation.
                (root / TEST).write_bytes(source(TEST).encode())
                check(root, topic, marker)
                (root / TEST).write_bytes(variant(key).encode())
                check(root, topic, None if defect else marker)
            else:
                marker = "database is locked" if topic == "snapshot" else topic
                check(root, topic, marker if defect else None)
            print(key, topic, "BUG" if defect else "OK", flush=True)


if __name__ == "__main__":
    verify()

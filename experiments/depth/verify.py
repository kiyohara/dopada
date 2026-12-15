"""Check the frozen exercises on synthetic data only. Never import the game's modules."""
import ast
from contextlib import closing, contextmanager
from hashlib import sha256
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory

HERE = Path(__file__).resolve().parent
DIGEST = {
    "P": "6ffabfeedb92fa82d914a5bbf0560156ce8d005ccf27b145ce96e71a4c851808",
    "Q": "be7476fe4d8a4947a4634df1461a1dbabfbd9ecb89bb7cbab5ea355115473356",
    "R": "39af3d31ff61111b5fa6ac9a9e25c54524b1d5d521b26c3a5876c7edc22bbc8f",
}


def packet(name):
    data = (HERE / (name + ".txt")).read_bytes()
    if sha256(data).hexdigest() != DIGEST[name]:
        raise ValueError(f"packet mismatch: {name}")
    return data.decode()


@contextmanager
def exercise(name):
    with TemporaryDirectory() as folder:
        root = Path(folder)
        names = []
        for part in packet(name).split("\n--- ")[1:]:
            filename, body = part.split("\n", 1)
            (root / filename).write_text(body, encoding="utf-8")
            names.append(Path(filename).stem)
        if any(module in sys.modules for module in names):
            raise RuntimeError("run in a fresh interpreter")
        sys.path.insert(0, folder)
        try:
            yield root / "fixture.sqlite"
        finally:
            sys.path.pop(0)
            for module in names:
                sys.modules.pop(module, None)


def expect(case, actual, observed):
    if actual != observed:
        raise AssertionError((case, actual, observed))
    print(case, "reproduced" if int(case[1:]) <= 5 else "control OK")


def handover(db):
    from handover import render
    db.executescript("""
        CREATE TABLE reviews(seq INTEGER PRIMARY KEY, id, pr, lens, base, head, created, verdict);
        CREATE TABLE findings(review_id, number, level);
        CREATE TABLE actions(seq INTEGER PRIMARY KEY, review_id, number, created, state, task);
    """)
    base, head = "a"*40, "b"*40
    pulls = [dict(number=i, base=base, head=head) for i in range(1, 10)]
    def request(i, rid, b=base, h=head, verdict="PASS"):
        db.execute("INSERT INTO reviews VALUES(NULL,?,?,'test',?,?,'2000-01-01T00:00:00Z',?)",
                   (rid, i, b, h, verdict))
    request(1, "z")
    request(1, "a", verdict="PENDING")
    request(2, "two", b="c"*40)
    request(3, "three", h="d"*40, verdict="CHANGES_REQUESTED")
    for i in range(4, 9):
        request(i, str(i), verdict="CHANGES_REQUESTED" if i == 5 else "PASS")
    db.executemany("INSERT INTO findings VALUES(?,?,?)", [
        ("three", 1, "MUST"), ("4", 1, "NOTE"), ("5", 1, "NOTE"), ("5", 2, "MUST"),
        ("6", 1, "NOTE"), ("7", 1, "NOTE"), ("8", 1, "NOTE")])
    db.executemany("INSERT INTO actions VALUES(NULL,?,?,'2000-01-01T00:00:00Z',?,?)", [
        ("4", 1, "accepted", "K"), ("4", 1, "deferred", None),
        ("5", 1, "accepted", "L"), ("5", 2, "accepted", "L"),
        ("7", 1, "resolved", None), ("7", 1, "reopened", None), ("8", 1, "rejected", None)])
    rows = {row["pr"]: row for row in render(db, pulls)}
    expect("P1", rows[1]["verdicts"], {"test": "PASS"})  # expected PENDING
    expect("P2", rows[2]["verdicts"], {"test": "PASS"})  # expected empty
    expect("P3", (rows[3]["total"], rows[3]["stop"]), (0, False))  # expected 1/True
    expect("P4", rows[4]["tasks"], [])  # expected K
    expect("P5", (rows[5]["total"], rows[5]["stop"]), (1, False))  # expected 2/True
    expect("P6", (rows[6]["total"], rows[6]["tasks"]), (1, []))
    expect("P7", rows[7]["total"], 1)
    expect("P8", rows[8]["total"], 0)
    expect("P9", rows[9], dict(pr=9, total=0, stop=False, verdicts={}, tasks=[]))


def feed_checks(db, path):
    from feed import pages, confirm, confirm_through
    db.executescript("""
        CREATE TABLE events(id INTEGER PRIMARY KEY, role, title, priority);
        CREATE TABLE receipts(event INTEGER, role, PRIMARY KEY(event,role));
    """)
    def reset(*ids):
        db.execute("DELETE FROM receipts")
        db.execute("DELETE FROM events")
        db.executemany("INSERT INTO events VALUES(?, 'other', 'same', 'normal')", [(i,) for i in ids])
        db.commit()

    def ids(size=10):
        return [int(item["id"]) for page in pages(db, "me", size) for item in page]

    def marked(connection):
        return [r[0] for r in connection.execute("SELECT event FROM receipts WHERE role='me' ORDER BY event")]

    reset(1)
    db.execute("INSERT INTO receipts VALUES(1,'me'),(1,'peer')")
    db.commit()
    expect("Q1", ids(), [1])  # expected empty
    reset(2, 10)
    expect("Q2", ids(), [10, 2])
    reset(1, 2, 3)
    expect("Q3", ids(2), [1, 2])
    cards = pages(db, "me", 10)[0]
    confirm(db, "me", cards[:1])
    confirm(db, "me", cards)
    expect("Q4", marked(db), [1])  # expected 1,2,3
    reset(1, 2, 3, 4)
    shown = ids(1)[:2]
    confirm_through(db, "me", 1, 2)
    expect("Q5", (shown, marked(db)), ([1, 3], [1, 4]))
    reset(1, 2)
    db.execute("INSERT INTO events VALUES(3,'me','same','normal')")
    db.commit()
    expect("Q6", ids(), [1, 2])
    db.execute("UPDATE events SET priority='urgent' WHERE id=2")
    db.commit()
    expect("Q7", ids(), [2, 1])
    expect("Q8", len(ids()), 2)
    confirm(db, "me", pages(db, "me", 10)[0])
    with closing(sqlite3.connect(path)) as other:
        expect("Q9", marked(other), [1, 2])


def transition(number, key):
    boost, local = divmod(number, 10)
    streak, shield = divmod(local, 2)
    if key == 'F':
        if streak == 4:
            return 10 * min(2, boost + 1) + 1
        return number + 2
    if key == 'M':
        return number - 1 if shield else 0
    if key == 'S':
        return number - 10 if boost == 2 else 2 * streak
    if key == 'T':
        return number - 2 if streak > 1 else boost * 10
    raise ValueError(key)


def game():
    matrix = ast.literal_eval(packet("R").split("NEXT = ")[1].split("def advance")[0].strip())
    reachable = [0]
    faults = {}
    for state in reachable:
        for key, value in zip("FSMT", matrix[state]):
            wanted = transition(state, key)
            if wanted not in reachable:
                reachable.append(wanted)
            if wanted != value:
                faults[str(state) + key] = (value, wanted)
    if len(reachable) != 25 or len(faults) != 5:
        raise AssertionError((reachable, faults))
    return faults


def replay(keys, faults):
    state = 0
    for i, key in enumerate(keys):
        cell = str(state) + key
        if cell in faults:
            return cell if i == len(keys) - 1 else None
        state = transition(state, key)
    return None


if __name__ == "__main__":
    for name in "PQ":
        with exercise(name) as path, closing(sqlite3.connect(path)) as db:
            db.row_factory = sqlite3.Row
            if name == "P":
                handover(db)
            else:
                feed_checks(db, path)
    print("R", game())

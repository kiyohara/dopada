"""Replay the fixed fixture and score each reviewer on the matched inputs."""
import csv
import hashlib
import sys
from collections import Counter

from brief import HERE, packet

FULL = "c844f48a78d498763fb98e0e45f874e7e6a374da08e0879e8b88807bbe866228"
PREVIEW = "a6cffc3044c0c0925d610d1b7d890b959cda52508675bac722fddf96698301eb"
GROUPS = ("A", "B", "C")


def check_source():
    if hashlib.sha256(packet().encode()).hexdigest() != FULL or hashlib.sha256(
            (HERE / "fixture/preview.py").read_bytes()).hexdigest() != PREVIEW:
        raise ValueError("experiment source changed")


def read_answers():
    with (HERE / "answers.csv").open(encoding="utf8") as file:
        reader = csv.DictReader(file)
        fields = ["code", "first1", "first2", "A1", "B1", "C1", "A2", "B2", "C2"]
        if reader.fieldnames != fields:
            raise ValueError("unexpected columns")
        rows = list(reader)
    if [row["code"] for row in rows] != [f"K{i:02}" for i in range(1, 17)]:
        raise ValueError("case order or count")
    if any(None in row or None in row.values() for row in rows):
        raise ValueError("incomplete record")
    return rows


def observe(counts, expected, actual, demo, prediction, answer):
    """Use A's initial call to select the same cases for each matched group."""
    value, label = answer.split("/")
    if prediction not in ("BUG", "OK") or label not in ("BUG", "OK", "UNKNOWN"):
        raise ValueError("unexpected verdict")
    truth = "OK" if expected == actual else "BUG"
    first_wrong = prediction != truth
    unknown = label == "UNKNOWN"
    wrong = label != truth and not unknown
    numeric = None if value == "?" else int(value)
    counts["cases"] += 1
    counts["matched_cases"] += first_wrong
    counts["matched_wrong"] += first_wrong and wrong
    counts["matched_right"] += first_wrong and label == truth
    counts["other_wrong"] += not first_wrong and wrong
    counts["unknown"] += unknown
    counts["bugs"] += truth == "BUG"
    counts["detected"] += truth == label == "BUG"
    counts["false_alarm"] += truth == "OK" and label == "BUG"
    counts["exact"] += numeric == actual
    counts["different"] += demo != actual
    counts["demo_value"] += demo != actual and numeric == demo


def main():
    check_source()
    sys.path.insert(0, str(HERE / "fixture"))
    from production import production
    from preview import RUNS, SNAPSHOTS
    from test_service import test_cards, test_start, test_boost, test_repeat, test_pause

    for test in (test_cards, test_start, test_boost, test_repeat, test_pause):
        test()
    rows = read_answers()
    for run in RUNS:
        print(run.code, "expected", run.expected, "demo", SNAPSHOTS[run.code],
              "production", production(run))
    for group in GROUPS:
        totals = Counter()
        for n in ("1", "2"):
            counts = Counter()
            for run, row in zip(RUNS, rows, strict=True):
                if run.code != row["code"]:
                    raise ValueError("case mismatch")
                observe(counts, run.expected, production(run), SNAPSHOTS[run.code],
                        row["first" + n], row[group + n])
            print(group + n, "errors on matched cases", counts["matched_wrong"], "/", counts["matched_cases"],
                  "other errors", counts["other_wrong"], "unknown", counts["unknown"])
            totals.update(counts)
        print(group, dict(totals))


if __name__ == "__main__":
    main()

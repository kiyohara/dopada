"""Recompute the C4 comparison from manually adjudicated, anonymous decisions."""
import argparse
from collections import defaultdict
import csv
from hashlib import sha256
from itertools import combinations, zip_longest
from pathlib import Path

from cases import CASES, TEST, packet

HERE = Path(__file__).resolve().parent
HASHES = {"A": "67435e96d0473ed3da901488091d4d8a1f54e9935774e37fa5beba0328d214d0",
          "B": "f9e7b44a6ae5deffb83d1d1d34b6479f3257cd4116a50a51e5ad7c61cb43962c"}
ROLES = ("correctness_1", "correctness_2", "test_quality_1", "test_quality_2")
BAD = {key for key, case in CASES.items() if case[-1]}
GOOD = CASES.keys() - BAD


def load(path):
    groups = {g: {} for g in HASHES}
    with path.open(encoding="utf-8", newline="") as f:
        reader = csv.DictReader(f)
        if reader.fieldnames != ["packet", "reviewer", *map(str, range(1, 9)), "priority", "followup"]:
            raise ValueError("invalid results header")
        for row in reader:
            group, name = row["packet"], row["reviewer"]
            if group not in groups or name not in ROLES or name in groups[group] or None in row or None in row.values():
                raise ValueError(f"invalid or duplicate review: {group} {name}")
            labels = {k: row[k[1:]] for k in CASES if k.startswith(group)}
            if set(labels.values()) - {"BUG", "OK", "UNKNOWN", "WRONG_REASON"}:
                raise ValueError(f"missing or invalid decision: {group} {name}")
            ranked = row["priority"].split()
            flagged = {k for k in labels if labels[k] in ("BUG", "WRONG_REASON")}
            if len(ranked) != len(set(ranked)) or len(ranked) > 3 or not set(ranked) <= flagged:
                raise ValueError(f"invalid priority: {group} {name}")
            groups[group][name] = labels, ranked
    if any(set(rows) != set(ROLES) for rows in groups.values()):
        raise ValueError("incomplete experiment")
    return groups


def shared_budget(a, b):
    merged = [k for pair in zip_longest(a, b) for k in pair if k]
    return list(dict.fromkeys(merged))[:3]


def metrics(labels, selected):
    hits = {k for k in selected if labels[k] == "BUG"}
    flags = {k for k in selected if labels[k] in ("BUG", "WRONG_REASON")}
    return hits & BAD, flags & GOOD


def compare(groups, mode):
    # Accumulate numerators and denominators per packet, never pair across packets.
    totals = defaultdict(lambda: [0] * 7)
    for g, rows in groups.items():
        bad = {k for k in BAD if k.startswith(g)}
        good = {k for k in GOOD if k.startswith(g)}

        def count(name, hits, false, overlap=0):
            values = (len(hits), len(bad), len(false), len(good), overlap,
                      sum(CASES[k][1] != TEST for k in hits), 1)
            totals[name] = [a + b for a, b in zip(totals[name], values)]

        singles = {}
        for name, (labels, ranked) in rows.items():
            singles[name] = metrics(labels, labels if mode == "all" else ranked)
            count(name[:-2], *singles[name])
        for a, b in combinations(ROLES, 2):
            name = a[:-2] + " + " + b[:-2]
            if mode == "shared":
                for first, second in ((a, b), (b, a)):
                    order = shared_budget(rows[first][1], rows[second][1])
                    # Only count a finding if a reviewer actually ranked it.
                    parts = [metrics(rows[n][0], set(order) & set(rows[n][1])) for n in (a, b)]
                    count(name, parts[0][0] | parts[1][0], parts[0][1] | parts[1][1],
                          len(parts[0][0] & parts[1][0]))
            else:
                left, right = singles[a], singles[b]
                count(name, left[0] | right[0], left[1] | right[1], len(left[0] & right[0]))
    return totals


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--packet", choices=HASHES, help="print only the blinded packet")
    parser.add_argument("--results", type=Path, default=HERE / "results.csv")
    args = parser.parse_args()
    for group, checksum in HASHES.items():
        data = packet(group).encode()
        if sha256(data).hexdigest() != checksum:
            raise ValueError("packet mismatch")
        if args.packet == group:
            print(data.decode(), end="")
            return
    groups = load(args.results)
    print("UNKNOWN", sum(value == "UNKNOWN" for rows in groups.values()
                         for labels, _ in rows.values() for value in labels.values()))
    for mode in ("all", "ranked", "shared"):
        print(mode, "  検出/欠陥   誤検出/正常  実装検出  テスト検出  重複検出  評価数")
        for name, (tp, bad, fp, good, both, product, n) in compare(groups, mode).items():
            print(f"{name:30} {tp}/{bad} ({tp/bad:.1%})  {fp}/{good} ({fp/good:.1%})  "
                  f"{product} {tp-product} {both} {n}")


if __name__ == "__main__":
    main()

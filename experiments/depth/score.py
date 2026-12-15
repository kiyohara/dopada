"""Recompute the paired comparisons and replay the independently reported inputs."""
import csv
from collections import defaultdict
from itertools import combinations, zip_longest
from statistics import mean

from verify import HERE, game, replay

PEOPLE = ("F1", "F2", "R1", "R2")


def read_results():
    faults = game()
    with (HERE / "sequences.csv").open(encoding="utf-8") as file:
        inputs = list(csv.DictReader(file))
    if sorted(r["reviewer"] for r in inputs) != list(PEOPLE):
        raise ValueError("missing or duplicate witness set")
    for row in inputs:
        reviewer = row.pop("reviewer")
        if set(row) != set(faults):
            raise ValueError("witness keys do not match the reachable faults")
        for cell, keys in row.items():
            if replay(keys, faults) != cell:
                raise ValueError(f"counterexample did not reproduce: {reviewer} {cell}")

    data = {k: {} for k in "PQR"}
    with (HERE / "results.csv").open(encoding="utf-8") as file:
        for row in csv.DictReader(file):
            group, name = row["packet"], row["reviewer"]
            if name not in PEOPLE or name in data[group]:
                raise ValueError("invalid or duplicate reviewer")
            ids = set(faults) if group == "R" else {group + str(n) for n in range(1, 10)}
            rounds = row["first"].split(), row["second"].split()
            if any(set(r) - ids or len(r) != len(set(r)) for r in rounds):
                raise ValueError("invalid or duplicate finding")
            data[group][name] = rounds
    if any(set(rows) != set(PEOPLE) for rows in data.values()):
        raise ValueError("incomplete experiment")
    return data


def merge(left, right):
    order = (x for pair in zip_longest(left[:3], right[:3]) for x in pair if x)
    return list(dict.fromkeys(order))[:3]


def compare(rows, targets):
    out = defaultdict(list)
    def add(label, full, reported, capped):
        out[label].append((len(set(full) & targets), len(set(full) - targets),
                           len(set(reported) & targets), len(set(capped) & targets)))

    for name, (first, second) in rows.items():
        add("single", first, first[:3], first[:3])
        add("repeat/switch" if name[1] == "1" else "repeat/same", second, second[:3], second[:3])
    for a, b in combinations(PEOPLE, 2):
        x, y = rows[a][0], rows[b][0]
        label = "pair/same" if a[0] == b[0] else "pair/switch"
        add(label, x + y, x[:3] + y[:3], merge(x, y))
        add(label, x + y, x[:3] + y[:3], merge(y, x))
    return out


def report(data, groups):
    totals = defaultdict(list)
    for group in groups:
        keys = set(game()) if group == "R" else {group + str(n) for n in range(1, 6)}
        for label, values in compare(data[group], keys).items():
            totals[label].extend(values)
    print(groups, "mean per exercise: detected, false alarms, top 3 each, top 3 total")
    for label, values in totals.items():
        print(f"{label:16}", *(f"{mean(col):.2f}" for col in zip(*values)))
    delta = [set(second) - set(first) for g in groups for first, second in data[g].values()]
    print("new findings on second pass:", sum(map(len, delta)))


if __name__ == "__main__":
    results = read_results()
    report(results, "PQ")
    report(results, "R")

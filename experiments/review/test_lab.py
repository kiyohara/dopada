"""Regression checks for pairing, false alarms, missing input and packet isolation."""
from pathlib import Path
import tempfile
import unittest

from cases import CASES, packet
from score import HERE, ROLES, compare, load, shared_budget


class Comparison(unittest.TestCase):
    def test_disagreement(self):
        # A2 is shared, A4 and A5 are complementary, A3 is a shared false alarm.
        rows = {}
        for i, name in enumerate(ROLES):
            labels = {k: "OK" for k in CASES if k.startswith("A")}
            labels.update(A2="BUG", A3="BUG", A6="UNKNOWN", A8="OK")
            third = "A4" if i < 2 else "A5"
            labels[third] = "BUG"
            rows[name] = labels, ["A2", "A3", third]
        for mode in ("all", "ranked"):
            result = compare({"A": rows}, mode)
            self.assertEqual(result["correctness + correctness"][:5], [2, 4, 1, 4, 2])
            self.assertEqual(result["correctness + test_quality"][:5], [12, 16, 4, 16, 4])
        limited = compare({"A": rows}, "shared")
        self.assertEqual(limited["correctness + test_quality"][:5], [16, 32, 8, 32, 8])
        self.assertEqual(shared_budget(["A2", "A4"], ["A2", "A6"]), ["A2", "A4", "A6"])
        self.assertEqual(shared_budget([], ["A2"]), ["A2"])

    def test_invalid_data(self):
        data = (HERE / "results.csv").read_text()
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "responses.csv"
            for invalid in (data + data.splitlines()[1], data.rsplit("\n", 2)[0],
                            data.replace("A5 A2 A6", "A5 A5"), data.replace("BUG", "")):
                path.write_text(invalid)
                with self.assertRaises(ValueError):
                    load(path)

    def test_separate_packets(self):
        for group in "AB":
            text = packet(group)
            for key in CASES:
                self.assertEqual(text.count(f"=== {key} ==="), int(key.startswith(group)))
            self.assertNotIn("results.csv", text)


if __name__ == "__main__":
    unittest.main()

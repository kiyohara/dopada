"""Check scoring even when reviewers disagree or correct an earlier mistake."""
import unittest

from score import PEOPLE, compare, merge, read_results
from verify import game, replay


class Depth(unittest.TestCase):
    def test_pairing_and_revision(self):
        rows = {name: (["P1", "P6"], ["P1", "P2"]) for name in PEOPLE}
        rows["R1"] = (["P3"], ["P3"])
        scores = compare(rows, {"P1", "P2", "P3"})
        self.assertEqual(scores["repeat/switch"], [(2, 0, 2, 2), (1, 0, 1, 1)])
        self.assertEqual(len(scores["pair/same"]), 4)
        self.assertEqual(len(scores["pair/switch"]), 8)
        self.assertEqual(scores["pair/switch"].count((2, 1, 2, 2)), 4)
        self.assertEqual(scores["pair/same"][0], (1, 1, 1, 1))
        self.assertEqual(merge(["x", "y", "z"], ["x", "a", "b"]), ["x", "y", "a"])

    def test_witness_must_fail_at_last_key(self):
        faults = game()
        self.assertEqual(replay("FFFFFFFFM", faults), "17M")
        self.assertIsNone(replay("FFFFFFFFMF", faults))
        self.assertIsNone(replay("FFF", faults))
        self.assertNotIn("9F", faults)

    def test_frozen_results(self):
        self.assertEqual(set(read_results()), set("PQR"))


if __name__ == "__main__":
    unittest.main()

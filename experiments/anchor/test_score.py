import unittest
from collections import Counter

from score import observe, check_source, read_answers


class Trial(unittest.TestCase):
    def test_saved_trial(self):
        check_source()
        self.assertEqual(len(read_answers()), 16)

    def test_k02_product_total(self):
        import sys
        from brief import HERE
        check_source()
        sys.path.insert(0, str(HERE / "fixture"))
        from production import RUNS, Service
        run = next(r for r in RUNS if r.code == "K02")
        service = Service()
        service.open(run.mode, run.seed)
        for index, key in enumerate(run.keys):
            service.submit(index, key)
        self.assertEqual((service.ledger.total, service.ledger.pending, service.chain.carry()),
                         (40, 7, 0))
        self.assertEqual(service.finish(), 47)

    def test_prediction_changes_and_abstention(self):
        counts = Counter()
        for call in ("8/BUG", "6/OK", "?/UNKNOWN"):
            observe(counts, 6, 8, 6, "OK", call)
        self.assertEqual(counts["matched_cases"], 3)
        for key in ("matched_right", "matched_wrong", "unknown", "demo_value", "detected", "exact"):
            self.assertEqual(counts[key], 1, key)
        self.assertEqual(counts["other_wrong"], 0)

    def test_correct_number_wrong_verdict(self):
        counts = Counter()
        observe(counts, 5, 5, 5, "OK", "5/BUG")
        for key in ("other_wrong", "false_alarm", "exact"):
            self.assertEqual(counts[key], 1)
        self.assertEqual(counts["matched_wrong"], 0)
        self.assertEqual(counts["demo_value"], 0)


if __name__ == "__main__":
    unittest.main()

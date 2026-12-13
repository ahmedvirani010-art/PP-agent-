import json
import subprocess
import sys
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from score_audit import POINTS, score
from validate_listing import validate


class Review(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((ROOT / 'tests/reviewed.json').read_text())

    def test_positive(self):
        self.assertTrue(validate(self.data)[2]["publish_ready"])

    def test_null_title(self):
        self.assertTrue(validate(dict(self.data, title=None))[0])

    def test_null_description(self):
        self.assertTrue(validate(dict(self.data, description=None))[0])

    def test_tag_symbols(self):
        for tag in ["cvc & short e", "-word", "'word", "two/three", None, 5]:
            self.assertTrue(validate(dict(self.data, tags=[tag]))[0])

    def test_valid_tags(self):
        self.assertFalse(validate(dict(self.data, tags=["child's book", "short-e", "école"]))[0])

    def test_legacy_review(self):
        review = self.data.pop("audit_v4")
        review.update(parent="revise", teacher="unknown")
        self.assertFalse(validate(dict(self.data, audit_v3=review))[2]["publish_ready"])

    def test_missing_review(self):
        self.data.pop("audit_v4")
        self.assertFalse(validate(self.data)[2]["publish_ready"])

    def test_required_checks(self):
        for check in ("parent", "teacher", "seo", "aeo", "accuracy"):
            for value in ("revise", "unknown"):
                review = dict(self.data["audit_v4"], **{check: value})
                self.assertFalse(validate(dict(self.data, audit_v4=review))[2]["publish_ready"])

    def test_policy_override(self):
        self.data["policy_checks"]["actual_content_preview"] = False
        self.assertFalse(validate(self.data)[2]["publish_ready"])

    def test_cli(self):
        for title, expected in [(self.data["title"], True), (None, False)]:
            result = subprocess.run([sys.executable, str(ROOT / "scripts/validate_listing.py")],
                                    input=json.dumps(dict(self.data, title=title)), text=True, capture_output=True)
            self.assertIs(json.loads(result.stdout)["publish_ready"], expected)


class Grades(unittest.TestCase):
    def test_weights(self):
        result = score({"current": dict.fromkeys(POINTS, 1)})["current"]
        self.assertEqual(result["total_100"], 100)
        self.assertEqual([v["earned"] for v in result["dimensions"].values()], [30,25,25,15,5])

    def test_hidden(self):
        result = score({"current":{"S3":None, "A2":0}})["current"]
        self.assertEqual(result["assessable"], 5)
        self.assertIsNone(result["total_100"])

    def test_common(self):
        data = {"current":{"S1":1,"A1":0.5,"C1":None},"proposed":{"S1":1,"A1":1,"C1":1}}
        comparison = score(data)["comparison"]
        self.assertEqual(comparison["delta"], 2.5)
        self.assertEqual(comparison["assessable"], 11)

    def test_no_overlap(self):
        self.assertIsNone(score({"current":{"A1":1},"proposed":{"S1":0}})["comparison"]["delta"])

    def test_bad_input(self):
        for row in [{"S6":1},{"T1":True},{"A2":0.1},[]]:
            with self.assertRaises(ValueError):
                score({"proposed":row})

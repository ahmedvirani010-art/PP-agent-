"""Regression checks for structural limits and separate policy readiness."""
import copy
import importlib.util
import json
from pathlib import Path
import unittest

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('validator', ROOT / 'scripts/validate_listing.py')
module = importlib.util.module_from_spec(spec)
spec.loader.exec_module(module)

class ValidationTests(unittest.TestCase):
    def setUp(self):
        self.data = json.loads((ROOT / 'tests/sample_valid.json').read_text())

    def test_complete(self):
        errors, warnings, metrics = module.validate(self.data)
        self.assertEqual((errors, warnings), ([], []))
        self.assertEqual(metrics['readiness']['status'], 'Ready')

    def test_fewer_tags_permitted(self):
        self.data['tags'] = self.data['tags'][:12]
        errors, warnings, _ = module.validate(self.data)
        self.assertFalse(errors)
        self.assertTrue(any('optimization target' in w for w in warnings))

    def test_platform_limits(self):
        self.data['title'] = 'x' * 141
        self.data['tags'] += ['x' * 21]
        errors, _, _ = module.validate(self.data)
        self.assertEqual(len(errors), 3)

    def test_unknown_provenance(self):
        del self.data['policy_checks']
        errors, _, metrics = module.validate(self.data)
        self.assertFalse(errors)
        self.assertEqual(metrics['readiness']['status'], 'Needs confirmation')

    def test_disclosure_does_not_clear_instructions(self):
        checks = self.data['policy_checks']
        checks.update(item_uses_ai=True, functional_instructions=True,
                      instructions_generated_by_ai=True, ai_disclosure_text='AI generated the teacher guide.')
        self.data['description'] += ' AI generated the teacher guide.'
        _, _, metrics = module.validate(self.data)
        self.assertEqual(metrics['readiness']['status'], 'Policy issue identified')
        self.assertTrue(any('instructions' in s for s in metrics['readiness']['issues']))

    def test_ai_disclosure_missing(self):
        self.data['policy_checks']['item_uses_ai'] = True
        _, _, metrics = module.validate(self.data)
        self.assertTrue(any('disclosure' in s for s in metrics['readiness']['issues']))

    def test_ai_art_disclosed(self):
        note = 'I used AI to generate the illustrations.'
        self.data['description'] += ' ' + note
        self.data['policy_checks'].update(item_uses_ai=True, ai_disclosure_text=note)
        errors, _, metrics = module.validate(self.data)
        self.assertFalse(errors)
        self.assertEqual(metrics['readiness']['status'], 'Ready')

    def test_photo_only_is_advisory(self):
        self.data['policy_checks']['listing_photo_ai_edited'] = True
        errors, warnings, metrics = module.validate(self.data)
        self.assertFalse(errors)
        self.assertTrue(any('Best practice' in w for w in warnings))
        self.assertEqual(metrics['readiness']['status'], 'Ready')

    def test_ambiguous_guide_overrides_ready_claim(self):
        self.data['policy_checks']['policy_scope_uncertain'] = True
        self.data['audit_v3'] = dict(parent='pass', teacher='pass', readiness='Ready')
        errors, _, metrics = module.validate(self.data)
        self.assertTrue(any('conflicts' in e for e in errors))
        self.assertEqual(metrics['readiness']['status'], 'Needs confirmation')

    def test_incomplete_editorial_notes(self):
        self.data['audit_v3'] = dict(parent='pass')
        errors, warnings, _ = module.validate(self.data)
        self.assertFalse(errors)
        self.assertTrue(any('teacher' in w for w in warnings))
        self.assertTrue(any('readiness decision' in w for w in warnings))

    def test_delivery_and_media(self):
        self.data['delivery']['files'] *= 6
        self.data['delivery']['files'][0]['size_mb'] = 24
        self.data['media'].update(photo_count=21, video_durations_seconds=[4, 10, 16], alt_texts=['x' * 251])
        errors, _, metrics = module.validate(self.data)
        self.assertTrue(any('five files' in e for e in errors))
        self.assertTrue(any('20MB' in e for e in errors))
        self.assertTrue(any('Photo count' in e for e in errors))
        self.assertNotEqual(metrics['readiness']['status'], 'Ready')

    def test_preview_and_variations(self):
        self.data['policy_checks']['actual_content_preview'] = False
        self.data['delivery']['digital_variations'] = True
        _, _, metrics = module.validate(self.data)
        self.assertEqual(len(metrics['readiness']['issues']), 2)

    def test_malformed(self):
        for data in ([], {'tags':None, 'policy_checks':[], 'delivery':[], 'media':[]}):
            errors, _, _ = module.validate(data)
            self.assertTrue(errors)

if __name__ == '__main__':
    unittest.main()

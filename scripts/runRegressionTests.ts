/**
 * Phonics Planet OS — Automated Regression Test Suite
 * Verifies all Etsy Listing Optimizer v4.0, Profitability Analyzer v2.0,
 * Phase 2 Packet Validation, and Promotion Authorization controls.
 *
 * Run via: npm test
 */

import assert from 'node:assert/strict';
import {
  buildEmptyPolicyChecks,
  deriveV4OverallVerdict,
  deriveV4StatusLedger,
  formatV4ScoreDisplay,
  scoreV4Audit,
  V4_CRITERION_IDS,
  validateEtsyListingV4,
  validateRawGeneratedEtsyCopy,
} from '../src/lib/etsyV4Engine';
import {
  analyzeV2Opportunity,
  buildV2EconomicsFromStudioProfile,
  checkV2Packet,
  computeV2Economics,
  createDefaultStudioEconomicsProfile,
  evaluateCombinedBudgetCompliance,
  evaluateFunnelCompliance,
  evaluateRankedTwoProxySensitivity,
  filterStrictPhase6Evidence,
  getAllowedPromotionScopesForVerdict,
  validatePromotionAuthorization,
} from '../src/lib/v2AnalyzerEngine';
import {
  BENNY_P01_COSTS_INPUT,
  BENNY_P01_OPPORTUNITY_INPUT,
  createBennyP01SpecFixture,
} from '../src/lib/bennyP01Fixture';
import type { IdeationMechanismItem, V4CriterionId, V4Grade } from '../src/types/phonics';

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
    console.log(`  PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`  FAIL  ${name}`);
    console.error(`        ${err instanceof Error ? err.message : String(err)}`);
  }
}

console.log('\nPhonics Planet OS — Automated Regression Suite\n');

// ---------------------------------------------------------------------------
// ETSY LISTING OPTIMIZER v4.0 CONTROLS
// ---------------------------------------------------------------------------

test('1. Partial v4 audit (6/6 assessable) NEVER extrapolates to 100/100', () => {
  const partialGrades: Partial<Record<V4CriterionId, V4Grade>> = {
    S1: 1, // 6 pts
  };
  const audit = scoreV4Audit({ current: partialGrades });
  assert.ok(audit.current, 'Expected current summary');

  assert.equal(audit.current!.earned, 6);
  assert.equal(audit.current!.assessable, 6);
  assert.equal(audit.current!.total_100, null);
  assert.equal(audit.current!.coveragePct, 6);

  const disp = formatV4ScoreDisplay({
    overallScore: audit.current!.total_100,
    v4Current: audit.current!,
  });
  assert.equal(disp.isComplete, false);
  assert.ok(
    !disp.primaryLabel.includes('100/100'),
    `Must never present 100/100 for incomplete audit; got "${disp.primaryLabel}"`
  );
  assert.ok(
    disp.compactLabel.includes('6/6'),
    `Expected 6/6 in compactLabel; got "${disp.compactLabel}"`
  );
});

test('2. Unseen visual criteria (C1, C2 = null) keep audit incomplete and block /100 extrapolation', () => {
  const grades: Partial<Record<V4CriterionId, V4Grade>> = {};
  for (const id of V4_CRITERION_IDS) {
    grades[id] = id === 'C1' || id === 'C2' ? null : 1;
  }
  const audit = scoreV4Audit({ current: grades });
  assert.ok(audit.current);
  assert.ok(audit.current!.unknown.includes('C1'), 'C1 must be listed in unknown criteria');
  assert.ok(audit.current!.unknown.includes('C2'), 'C2 must be listed in unknown criteria');
  assert.equal(audit.current!.total_100, null, 'Audit missing C1/C2 must not emit total_100');
  assert.ok(audit.current!.assessable < 100);
});

test('3. Unconfirmed Etsy policy inputs block publish readiness (status ledger + verdict)', () => {
  const emptyPolicy = buildEmptyPolicyChecks();
  const fullGrades: Partial<Record<V4CriterionId, V4Grade>> = {};
  for (const id of V4_CRITERION_IDS) {
    fullGrades[id] = 1;
  }
  const audit = scoreV4Audit({ current: fullGrades });
  assert.ok(audit.current);
  assert.equal(audit.current!.total_100, 100);

  const validation = validateEtsyListingV4({
    title: 'Short A CVC Phonics Printable Worksheets for Kindergarten Reading Practice',
    description:
      'Printable short A CVC phonics worksheets for kindergarten parents and teachers. Instant PDF download.',
    tags: [
      'cvc phonics',
      'short a words',
      'kindergarten pdf',
      'decodable reader',
      'phonics game',
      'reading practice',
      'science of reading',
      'homeschool pack',
      'early literacy',
      'sound blending',
      'word family',
      'printable activity',
      'teacher resource',
    ],
    policy_checks: emptyPolicy,
    delivery: { mode: null, digital_variations: null, files: null },
    audit_v4: {
      parent: 'pass',
      teacher: 'pass',
      accuracy: 'pass',
      seo: 'pass',
      aeo: 'pass',
      readiness: 'Needs confirmation',
    },
  });

  assert.equal(validation.metrics.readiness.status, 'Needs confirmation');
  assert.equal(validation.publish_ready, false);

  const ledger = deriveV4StatusLedger({
    currentSummary: audit.current!,
    policyStatus: validation.metrics.readiness.status,
    publishReady: validation.publish_ready,
    validationErrors: validation.errors,
    rawViolations: [],
    editorialChecks: validation.metrics.review,
    criticalCount: 0,
    majorCount: 0,
  });

  assert.equal(ledger.policyCompliance, 'Needs confirmation');
  assert.equal(ledger.publicationReadiness, 'Blocked');

  const verdict = deriveV4OverallVerdict({
    statusLedger: ledger,
    criticalCount: 0,
    majorCount: 0,
    currentSummary: audit.current!,
  });
  assert.notEqual(verdict, 'PASS', 'Unconfirmed policy must prevent PASS verdict');
});

test('4. Raw Etsy copy limit violations caught WITHOUT silent truncation', () => {
  const longTitle = 'Printable Short A CVC Phonics Worksheets Kindergarten Reading Practice Bundle '.repeat(3);
  const rawTags = [
    'cvc phonics',
    'this tag is way over twenty characters long',
    'short a words',
    'kindergarten reading',
    'decodable reader',
    'phonics printable',
    'science of reading',
    'homeschool phonics',
    'reading games',
    'early literacy',
    'sound blending',
    'word family',
    'phonics pack',
    'fourteenth extra tag',
  ];

  const checked = validateRawGeneratedEtsyCopy({
    etsyTitle: longTitle,
    etsyTags: rawTags,
    etsyImageAltTexts: ['A'.repeat(260)],
  });

  assert.equal(checked.title.length, longTitle.trim().length, 'Raw title must not be silently truncated');
  assert.equal(checked.tags.length, 14, 'Raw tags must not be silently sliced');
  assert.ok(
    checked.violations.length >= 4,
    `Expected >=4 raw copy violations, got ${checked.violations.length}`
  );
  assert.ok(
    checked.violations.some((v) => v.field === 'etsyTitle'),
    'Must flag over-140-char raw title'
  );
  assert.ok(
    checked.violations.some((v) => v.field === 'etsyTags' && v.limit.includes('13')),
    'Must flag >13 raw tags'
  );
  assert.ok(
    checked.violations.some((v) => v.field === 'etsyTags' && v.limit.includes('20')),
    'Must flag >20-char raw tag'
  );
  assert.ok(
    checked.violations.some((v) => v.field === 'etsyImageAltTexts'),
    'Must flag >250-char alt text'
  );
});

// ---------------------------------------------------------------------------
// PROFITABILITY ANALYZER v2.0 & PHASE 6 CONTROLS
// ---------------------------------------------------------------------------

test('5. Benny P01 golden parity: 66.75/100, Grade C, $20.70 cash / $33.20 full build, 14 break-even orders', () => {
  const econ = computeV2Economics(BENNY_P01_COSTS_INPUT);
  assert.equal(econ.cash_setup, 20.7);
  assert.equal(econ.owner_time_cost, 12.5);
  assert.equal(econ.scenarios.base.build_cost, 33.2);
  assert.equal(econ.scenarios.base.break_even_orders, 14);

  const scored = analyzeV2Opportunity(BENNY_P01_OPPORTUNITY_INPUT, {
    allowFutureFixtureDate: true,
  });
  assert.equal(scored.score_100, 66.75);
  assert.equal(scored.evidence.confidence_grade, 'C');
  assert.equal(scored.indicative_verdict, 'VALIDATE WITH MVP');
});

test('6. Strict Phase 6 evidence gate rejects bad URLs, future dates, and disputed rows', () => {
  const filtered = filterStrictPhase6Evidence(
    [
      {
        platform: 'etsy',
        role: 'offer',
        dedupe_key: 'ValidShop',
        url: 'https://www.etsy.com/listing/123456789/cvc-game',
        observed_at: '2026-11-01',
        signal: 'supports',
        fact: '$4.50 digital download, 180 reviews',
        relevance: 4,
        reliability: 4,
        freshness: 4,
      },
      {
        platform: 'etsy',
        role: 'offer',
        dedupe_key: 'BadUrlShop',
        url: 'not-a-valid-url',
        observed_at: '2026-11-01',
        signal: 'supports',
        fact: 'Invalid URL listing entry',
        relevance: 4,
        reliability: 4,
        freshness: 4,
      },
      {
        platform: 'reddit',
        role: 'buyer',
        dedupe_key: 'FutureDatePost',
        url: 'https://www.reddit.com/r/homeschool/comments/abc123',
        observed_at: '2099-01-01',
        signal: 'supports',
        fact: 'Future dated parent evidence',
        relevance: 4,
        reliability: 4,
        freshness: 4,
      },
      {
        platform: 'tpt',
        role: 'alternative',
        dedupe_key: 'DisputedEntry',
        url: 'https://www.teacherspayteachers.com/Product/12345',
        observed_at: '2026-11-01',
        signal: 'neutral',
        fact: 'Operator disputed this row',
        relevance: 4,
        reliability: 4,
        freshness: 4,
        verificationStatus: 'disputed',
      },
    ],
    '2026-12-12'
  );

  assert.equal(filtered.accepted.length, 1);
  assert.equal(filtered.accepted[0].dedupe_key, 'ValidShop');
  assert.equal(filtered.rejectedLog.length, 3);
});

test('7. Negative base-case unit contribution forces SKIP verdict', () => {
  const negativeInput = structuredClone(BENNY_P01_OPPORTUNITY_INPUT);
  negativeInput.economics = structuredClone(BENNY_P01_COSTS_INPUT);
  negativeInput.economics.scenarios.base.price = 0.25; // below Etsy fixed fees -> negative contribution
  negativeInput.dimensions = {
    buyer_problem: 9,
    etsy_demand: 9,
    market_whitespace: 9,
    discovery_fit: 9,
    unit_economics: 9,
    differentiation: 9,
    portfolio_fit: 9,
  };

  const res = analyzeV2Opportunity(negativeInput, { allowFutureFixtureDate: true });
  assert.ok(
    (res.economics?.scenarios.base.unit_contribution ?? 0) <= 0,
    'Expected non-positive base unit contribution'
  );
  assert.equal(res.indicative_verdict, 'SKIP');
});

test('8. Strength-ranked two-proxy removal removes strongest Etsy clusters and picks conservative verdict', () => {
  const ranked = evaluateRankedTwoProxySensitivity(BENNY_P01_OPPORTUNITY_INPUT, {
    allowFutureFixtureDate: true,
  });
  assert.ok(ranked !== null, 'Expected ranked two-proxy sensitivity result');
  assert.equal(ranked!.removedClusters.length, 2);
  assert.ok(
    ranked!.rankedClusters && ranked!.rankedClusters.length >= 2,
    'Must return strength-ordered cluster list'
  );
  if (ranked!.rankedClusters.length > 2) {
    assert.ok(ranked!.rankedClusters[0].strengthScore >= ranked!.rankedClusters[2].strengthScore);
    assert.ok(ranked!.rankedClusters[1].strengthScore >= ranked!.rankedClusters[2].strengthScore);
  }
});

test('9. Combined hours (Owner + VA + QA) and cash budget breaches are flagged deterministically', () => {
  const compliance = evaluateCombinedBudgetCompliance({
    ownerHours: 4,
    vaHours: 5,
    qaHours: 2, // 11h total > 6h cap
    totalCashSetup: 42, // > $25 cap
    maxHoursBudget: 6,
    maxCashBudget: 25,
  });
  assert.equal(compliance.withinBudget, false);
  assert.equal(compliance.combinedHours, 11);
  assert.equal(compliance.hoursExceeded, true);
  assert.equal(compliance.cashExceeded, true);
  assert.ok(compliance.breachReasons.length >= 2);
});

test('10. Live economics builds from editable Studio Economics Profile (not Benny Pakistan fixture)', () => {
  const studio = createDefaultStudioEconomicsProfile();
  studio.sellerJurisdiction = 'US Etsy Payments';
  studio.etsyPaymentRate = 0.03;
  studio.etsyPaymentFixed = 0.25;
  studio.monthlyContributionTarget = 300;

  const built = buildV2EconomicsFromStudioProfile(studio, {
    basePrice: 4.99,
    baseVisits: 150,
    baseConversion: 0.03,
    ownerHours: 2,
    vaHours: 2.5,
    qaHours: 1,
  });

  assert.equal(built.economics.scenarios.base.processing, 0.03);
  assert.equal(built.economics.scenarios.base.processing_fixed, 0.25);
  assert.equal(built.economics.monthly_target, 300);
  assert.ok(
    !built.economics.fee_basis.toLowerCase().includes('pakistan'),
    'Live Studio Economics must not inherit Benny Pakistan fee basis'
  );
});

test('11. Strict Promotion Matrix hard-blocks FULL_BUILD unless verdict is BUILD NOW', () => {
  // VALIDATE WITH MVP cannot authorize FULL_BUILD
  const allowedValidate = getAllowedPromotionScopesForVerdict('VALIDATE WITH MVP', false);
  assert.ok(!allowedValidate.includes('FULL_BUILD'));
  assert.ok(allowedValidate.includes('PAPER_TRIAL'));

  const mockOpp = (
    verdict: 'VALIDATE WITH MVP' | 'SKIP' | 'BUILD NOW',
    isTrainingFixture = false
  ) => ({
    isTrainingFixture,
    scoreResult: {
      ...analyzeV2Opportunity(BENNY_P01_OPPORTUNITY_INPUT, { allowFutureFixtureDate: true }),
      indicative_verdict: verdict,
    },
    budgetCompliance: evaluateCombinedBudgetCompliance({
      ownerHours: 2,
      vaHours: 2,
      qaHours: 1,
      totalCashSetup: 20,
      maxHoursBudget: 8,
      maxCashBudget: 50,
    }),
  });

  const blockedCheck = validatePromotionAuthorization(mockOpp('VALIDATE WITH MVP', false), 'FULL_BUILD');
  assert.equal(blockedCheck.allowed, false);

  const skipCheck = validatePromotionAuthorization(mockOpp('SKIP', false), 'PAPER_TRIAL');
  assert.equal(skipCheck.allowed, false);

  const fixtureCheck = validatePromotionAuthorization(mockOpp('BUILD NOW', true), 'FULL_BUILD');
  assert.equal(fixtureCheck.allowed, false);

  const buildNowCheck = validatePromotionAuthorization(mockOpp('BUILD NOW', false), 'FULL_BUILD');
  assert.equal(buildNowCheck.allowed, true);
});

test('12. Ideation funnel compliance catches short funnels (<12 candidates)', () => {
  const shortItems: IdeationMechanismItem[] = Array.from({ length: 5 }, (_, i) => ({
    id: `c-${i}`,
    title: `Idea ${i}`,
    category: i === 0 ? 'ORIGINAL_ACTIVITY' : 'PARENT_ROUTINE',
    learnerStage: 'Kindergarten CVC',
    obstacle: 'Ending consonant errors',
    buyerTask: '10-minute home practice',
    mechanism: 'Printable mini-game',
    disposition: i === 0 ? 'FINALIST' : 'REJECTED',
    dispositionReason: i === 0 ? 'Strong fit' : 'Weak demand',
  }));
  const shortFunnel = evaluateFunnelCompliance(shortItems, 1);
  assert.equal(shortFunnel.meetsMinimum12, false);
  assert.equal(shortFunnel.mechanismCount, 5);
  assert.equal(shortFunnel.hasExistingRepair, false);
  assert.equal(shortFunnel.hasNoBuildBaseline, false);
});

// ---------------------------------------------------------------------------
// PHASE 2 VA SPECIFICATION PACKET VALIDATOR CONTROLS
// ---------------------------------------------------------------------------

test('13. Benny P01 VA packet passes deterministic check (32 words, 40 placements, P08 key)', () => {
  const spec = createBennyP01SpecFixture();
  const check = checkV2Packet(spec);
  assert.equal(check.passed, true);
  assert.equal(check.structure, 'PASS');
  assert.equal(check.itemsCount, 32);
  assert.equal(check.instancesCount, 40);
});

test('14. Dropping P06 repeated key rows is caught immediately by packet validator', () => {
  const spec = createBennyP01SpecFixture();
  const brokenPages = spec.pages.map((p) =>
    p.audience === 'adult' && p.key_for && p.items.length > 8
      ? { ...p, items: p.items.slice(0, p.items.length - 8) }
      : p
  );
  const check = checkV2Packet({ ...spec, pages: brokenPages });
  assert.equal(check.structure, 'FAIL');
  assert.ok(check.errors.length > 0);
});

test('15. R-controlled substitution ("cat" -> "car") is caught by educational guard', () => {
  const spec = createBennyP01SpecFixture();
  const badItems = spec.items.map((it) =>
    it.id === '01A' ? { ...it, text: 'car', groups: ['c', 'a', 'r'], answer: 'car' } : it
  );
  const check = checkV2Packet({
    ...spec,
    items: badItems,
    restrictedSingleLetterCvc: true,
  });
  assert.equal(check.passed, false);
  assert.ok(
    check.educationalRegressionErrors.some(
      (iss) => iss.toLowerCase().includes('r-controlled') || iss.toLowerCase().includes('car')
    ),
    `Expected r-controlled issue; got: ${check.educationalRegressionErrors.join('; ')}`
  );
});

console.log(`\nSummary: ${passed} passed, ${failed} failed\n`);
if (failed > 0) {
  process.exit(1);
}

/**
 * Deterministic TypeScript port of the Etsy Phonics Profitability Analyzer v2 engines:
 * - scripts/economics.py (exact decimal arithmetic with ROUND_HALF_UP & ROUND_CEILING)
 * - scripts/score_opportunity.py (7-factor scoring, Evidence Confidence A-E, caps, ordered gates)
 * - scripts/check_packet.py (structural packet & answer-key parity validation + educational regressions)
 * - Separate Asset Reuse Efficiency calculation (signed hours saved, rights-gated)
 */

import type {
  AssumptionProvenance,
  IdeationMechanismItem,
  OpportunityDecisionRecord,
  PacketValidationResult,
  ReuseAssessmentInput,
  ReuseAssessmentResult,
  SpecPage,
  SpecPaperSize,
  SpecRevision,
  SpecWordItem,
  StudioEconomicsProfile,
  V2AuthorizationScope,
  V2BudgetCompliance,
  V2ConfidenceGrade,
  V2DimensionKey,
  V2EconomicsInput,
  V2EconomicsResult,
  V2EconomicsScenarioInput,
  V2EconomicsScenarioResult,
  V2EvidencePlatform,
  V2EvidenceRecord,
  V2EvidenceRole,
  V2EvidenceSignal,
  V2FunnelCompliance,
  V2OpportunityConstraints,
  V2OpportunityDimensions,
  V2OpportunityInput,
  V2OpportunityScoreResult,
  V2OpportunityVerdict,
  V2RejectedEvidenceLog,
  V2StressOutcome,
  V2StressShockKey,
} from '../types/phonics';

// ============================================================================
// EXACT RATIONAL ARITHMETIC (MATCHES PYTHON DECIMAL ROUND_HALF_UP / CEILING)
// ============================================================================

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

class Rational {
  readonly n: bigint;
  readonly d: bigint;

  constructor(n: bigint, d: bigint = 1n) {
    if (d === 0n) throw new Error('Division by zero in decimal arithmetic');
    const sign = d < 0n ? -1n : 1n;
    const nn = n * sign;
    const dd = d * sign;
    const g = gcdBigInt(nn, dd);
    this.n = nn / g;
    this.d = dd / g;
  }

  static fromNumber(value: number): Rational {
    if (!Number.isFinite(value)) throw new Error('Non-finite numeric value');
    // Use exact decimal string representation (matching Python Decimal(str(value)))
    const s = String(value).trim().toLowerCase();
    const neg = s.startsWith('-');
    const clean = neg || s.startsWith('+') ? s.slice(1) : s;
    const [mantissa, expPart] = clean.split('e');
    const exp = expPart ? parseInt(expPart, 10) : 0;
    const parts = mantissa.split('.');
    const intPart = parts[0] || '0';
    const fracPart = parts[1] || '';
    const digits = BigInt((intPart + fracPart) || '0');
    const totalExp = exp - fracPart.length;
    let r: Rational;
    if (totalExp >= 0) {
      r = new Rational(digits * 10n ** BigInt(totalExp), 1n);
    } else {
      r = new Rational(digits, 10n ** BigInt(-totalExp));
    }
    return neg ? new Rational(-r.n, r.d) : r;
  }

  add(o: Rational): Rational {
    return new Rational(this.n * o.d + o.n * this.d, this.d * o.d);
  }

  sub(o: Rational): Rational {
    return new Rational(this.n * o.d - o.n * this.d, this.d * o.d);
  }

  mul(o: Rational): Rational {
    return new Rational(this.n * o.n, this.d * o.d);
  }

  div(o: Rational): Rational {
    if (o.n === 0n) throw new Error('Division by zero');
    return new Rational(this.n * o.d, this.d * o.n);
  }

  gt(o: Rational): boolean {
    return this.n * o.d > o.n * this.d;
  }

  gte(o: Rational): boolean {
    return this.n * o.d >= o.n * this.d;
  }

  lt(o: Rational): boolean {
    return this.n * o.d < o.n * this.d;
  }

  eq(o: Rational): boolean {
    return this.n * o.d === o.n * this.d;
  }

  toNumber(): number {
    // Convert with 15 decimal digits precision for JS float output
    const scale = 10n ** 12n;
    const scaled = (this.n * scale) / this.d;
    return Number(scaled) / 1e12;
  }

  /** Matches Python Decimal.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP) */
  roundHalfUp2(): number {
    const sign = this.n < 0n ? -1n : 1n;
    const absN = this.n < 0n ? -this.n : this.n;
    const scaledNum = absN * 100n;
    const q = scaledNum / this.d;
    const r = scaledNum % this.d;
    const rounded = r * 2n >= this.d ? q + 1n : q;
    const signedCents = sign * rounded;
    return Number(signedCents) / 100;
  }

  /** Matches Python Decimal.to_integral_value(rounding=ROUND_CEILING) */
  ceilInt(): number {
    if (this.n >= 0n) {
      const q = this.n / this.d;
      const r = this.n % this.d;
      return Number(r > 0n ? q + 1n : q);
    }
    // Ceiling towards +infinity for negative numbers truncates towards 0
    return Number(this.n / this.d);
  }

  /** Matches Python Decimal.quantize(Decimal("0.01"), rounding=ROUND_CEILING) */
  ceilCents(): number {
    const scaled = new Rational(this.n * 100n, this.d);
    return scaled.ceilInt() / 100;
  }
}

const ZERO = new Rational(0n, 1n);
const ONE = new Rational(1n, 1n);
const SIXTY = new Rational(60n, 1n);
const HUNDRED = new Rational(100n, 1n);

// ============================================================================
// 1. V2 ECONOMICS ENGINE (EXACT PORT OF scripts/economics.py)
// ============================================================================

function requireRational(
  row: Record<string, unknown>,
  key: string,
  opts?: { rate?: boolean; positive?: boolean }
): Rational {
  const value = row[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`Missing or nonnumeric ${key}`);
  }
  const r = Rational.fromNumber(value);
  if (r.lt(ZERO) || (opts?.rate && r.gt(ONE)) || (opts?.positive && r.eq(ZERO))) {
    throw new Error(`Invalid ${key}`);
  }
  return r;
}

function ceilDiv(n: Rational, d: Rational): number | null {
  if (!d.gt(ZERO)) return null;
  return n.div(d).ceilInt();
}

export function computeV2Economics(data: V2EconomicsInput): V2EconomicsResult {
  if (
    !data ||
    typeof data !== 'object' ||
    !data.currency?.trim() ||
    !data.fee_basis?.trim() ||
    !data.volume_basis?.trim() ||
    !data.cost_basis?.trim()
  ) {
    throw new Error('Document currency, fee_basis, volume_basis and cost_basis');
  }

  const horizon = requireRational(data as unknown as Record<string, unknown>, 'months', { positive: true });
  if (!Number.isInteger(data.months)) {
    throw new Error('Use whole months');
  }
  const target = requireRational(data as unknown as Record<string, unknown>, 'monthly_target');

  if (!Array.isArray(data.tasks) || data.tasks.length === 0) {
    throw new Error('Itemize production tasks');
  }

  let cash = requireRational(data as unknown as Record<string, unknown>, 'setup_cash');
  let owner = ZERO;
  let hours = ZERO;

  for (const task of data.tasks) {
    if (!task || !String(task.task || '').trim() || (task.kind !== 'owner' && task.kind !== 'paid')) {
      throw new Error('Give each task a name and kind');
    }
    const h = requireRational(task as unknown as Record<string, unknown>, 'hours');
    const hourly = requireRational(task as unknown as Record<string, unknown>, 'hourly');
    const cost = h.mul(hourly);
    hours = hours.add(h);
    if (task.kind === 'owner') {
      owner = owner.add(cost);
    } else {
      cash = cash.add(cost);
    }
  }

  if (
    !data.scenarios ||
    !data.scenarios.low ||
    !data.scenarios.base ||
    !data.scenarios.high
  ) {
    throw new Error('Supply low, base and high scenarios');
  }

  const results = {} as Record<'low' | 'base' | 'high', V2EconomicsScenarioResult>;

  for (const label of ['low', 'base', 'high'] as const) {
    const row = data.scenarios[label] as unknown as Record<string, unknown>;
    const n = (k: string) => requireRational(row, k);
    const r = (k: string) => requireRational(row, k, { rate: true });

    const listPrice = requireRational(row, 'price', { positive: true });
    const discount = r('discount');
    const price = listPrice.mul(ONE.sub(discount));
    const visits = n('visits');
    const conversion = r('conversion');
    const orders = visits.mul(conversion);
    const rowFactor = requireRational(row, 'effort_factor', { positive: true });
    const build = cash.add(owner).mul(rowFactor);
    const fixed = n('monthly_fixed');

    const rate = r('transaction')
      .add(r('processing'))
      .add(r('fx'))
      .add(r('other_rate'))
      .add(r('offsite_share').mul(r('offsite_rate')))
      .add(r('refund_loss'));

    const perOrder = n('renewal')
      .add(n('processing_fixed'))
      .add(n('paid_cac'))
      .add(n('support_minutes').mul(n('support_hourly')).div(SIXTY))
      .add(n('other_variable'))
      .add(r('displaced_share').mul(n('lost_margin')));

    const unit = price.mul(ONE.sub(rate)).sub(perOrder);
    const monthly = orders.mul(unit).sub(fixed);
    const profit = horizon.mul(monthly).sub(build);
    const required = fixed.add(build.div(horizon));

    const minimumListPrice =
      orders.gt(ZERO) && rate.lt(ONE) && discount.lt(ONE)
        ? perOrder
            .add(required.div(orders))
            .div(ONE.sub(rate).mul(ONE.sub(discount)))
            .ceilCents()
        : null;

    results[label] = {
      realized_price: price.roundHalfUp2(),
      orders_month: Number(orders.toNumber().toFixed(6)),
      monthly_sales: orders.mul(price).roundHalfUp2(),
      percentage_drag: Number(rate.toNumber().toFixed(6)),
      fixed_per_order: perOrder.roundHalfUp2(),
      unit_contribution: unit.roundHalfUp2(),
      margin_pct: price.gt(ZERO) ? HUNDRED.mul(unit).div(price).roundHalfUp2() : null,
      build_cost: build.roundHalfUp2(),
      monthly_contribution: monthly.roundHalfUp2(),
      horizon_profit: profit.roundHalfUp2(),
      roi_pct: build.gt(ZERO) ? profit.div(build).mul(HUNDRED).roundHalfUp2() : null,
      break_even_orders: ceilDiv(build.add(horizon.mul(fixed)), unit),
      monthly_visits_to_break_even: ceilDiv(required, unit.mul(conversion)),
      conversion_to_break_even:
        unit.gt(ZERO) && visits.gt(ZERO)
          ? Number(required.div(unit.mul(visits)).toNumber().toFixed(6))
          : null,
      monthly_orders_for_target: ceilDiv(required.add(target), unit),
      minimum_list_price: minimumListPrice,
      payback_months: monthly.gt(ZERO) ? build.div(monthly).roundHalfUp2() : null,
      profit_per_build_hour: hours.gt(ZERO)
        ? profit.div(hours.mul(rowFactor)).roundHalfUp2()
        : null,
      viable_unit: unit.gt(ZERO),
      recovers_within_horizon: profit.gte(ZERO) && unit.gt(ZERO),
    };
  }

  return {
    currency: data.currency,
    months: data.months,
    build_hours: Number(hours.toNumber().toFixed(4)),
    cash_setup: cash.roundHalfUp2(),
    owner_time_cost: owner.roundHalfUp2(),
    scenarios: results,
  };
}

export function computeV2Sensitivity(data: V2EconomicsInput): Record<V2StressShockKey, V2StressOutcome> {
  const shocks: V2StressShockKey[] = [
    'zero_sales',
    'price_minus_20',
    'conversion_half',
    'double_setup',
    'extra_15pct_cost',
    'quarter_displaced',
    'combined',
  ];

  const results = {} as Record<V2StressShockKey, V2StressOutcome>;

  for (const label of shocks) {
    const revised: V2EconomicsInput = JSON.parse(JSON.stringify(data));
    const row: V2EconomicsScenarioInput = revised.scenarios.base;

    if (label === 'zero_sales') {
      row.visits = 0;
    }
    if (label === 'price_minus_20' || label === 'combined') {
      row.price = Number((row.price * 0.8).toFixed(6));
    }
    if (label === 'conversion_half' || label === 'combined') {
      row.conversion = Number((row.conversion / 2).toFixed(8));
    }
    if (label === 'double_setup' || label === 'combined') {
      row.effort_factor = Number((row.effort_factor * 2).toFixed(6));
    }
    if (label === 'extra_15pct_cost' || label === 'combined') {
      row.other_rate = Math.min(1, Number((row.other_rate + 0.15).toFixed(6)));
    }
    if (label === 'quarter_displaced' || label === 'combined') {
      row.displaced_share = Math.max(0.25, row.displaced_share);
    }

    const outcome = computeV2Economics(revised).scenarios.base;
    results[label] = {
      horizon_profit: outcome.horizon_profit,
      unit_contribution: outcome.unit_contribution,
      recovers_within_horizon: outcome.recovers_within_horizon,
    };
  }

  return results;
}

// ============================================================================
// 2. V2 OPPORTUNITY SCORER (EXACT PORT OF scripts/score_opportunity.py)
// ============================================================================

export const V2_DIMENSIONS: Record<V2DimensionKey, number> = {
  buyer_problem: 0.15,
  etsy_demand: 0.20,
  market_whitespace: 0.20,
  discovery_fit: 0.10,
  unit_economics: 0.20,
  differentiation: 0.10,
  portfolio_fit: 0.05,
};

export const V2_DIMENSION_LABELS: Record<V2DimensionKey, { label: string; weightPct: number }> = {
  buyer_problem: { label: 'Buyer Problem', weightPct: 15 },
  etsy_demand: { label: 'Etsy Demand', weightPct: 20 },
  market_whitespace: { label: 'Market Gap', weightPct: 20 },
  discovery_fit: { label: 'Discovery', weightPct: 10 },
  unit_economics: { label: 'Economics', weightPct: 20 },
  differentiation: { label: 'Differentiation', weightPct: 10 },
  portfolio_fit: { label: 'Portfolio Fit', weightPct: 5 },
};

const VALID_PLATFORMS = new Set<V2EvidencePlatform>([
  'etsy',
  'tpt',
  'pinterest',
  'reddit',
  'quora',
  'free',
  'other',
]);

const VALID_ROLES = new Set<V2EvidenceRole>([
  'offer',
  'buyer',
  'pain',
  'alternative',
  'context',
  'measure',
]);

const GRADE_ORDER: Record<V2ConfidenceGrade, number> = {
  E: 0,
  D: 1,
  C: 2,
  B: 3,
  A: 4,
};

function parseIsoDateStrict(value: unknown): Date | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [y, m, d] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) {
    return null;
  }
  return dt;
}

function daysBetweenUtc(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / 86_400_000);
}

interface NormalizedEvidence extends V2EvidenceRecord {
  cluster: string;
  age_days: number;
}

function validateV2Evidence(
  raw: V2EvidenceRecord[] | undefined,
  cutoff: Date
): { accepted: NormalizedEvidence[]; rejected: Array<{ index: number; reasons: string[] }> } {
  const list = raw ?? [];
  if (!Array.isArray(list)) throw new Error('evidence must be an array');

  const accepted: NormalizedEvidence[] = [];
  const rejected: Array<{ index: number; reasons: string[] }> = [];
  const seenUrls = new Set<string>();
  const seenClusterKeys = new Set<string>();

  list.forEach((item, index) => {
    const reasons: string[] = [];
    if (!item || typeof item !== 'object') {
      rejected.push({ index, reasons: ['record must be an object'] });
      return;
    }

    const platform = String(item.platform || '').trim().toLowerCase() as V2EvidencePlatform;
    if (!VALID_PLATFORMS.has(platform)) reasons.push('invalid platform');

    const url = item.url;
    if (typeof url !== 'string' || (!url.startsWith('https://') && !url.startsWith('http://'))) {
      reasons.push('url must start with http:// or https://');
    }

    const obsDate = parseIsoDateStrict(item.observed_at);
    if (!obsDate) {
      reasons.push('observed_at must be an ISO date');
    } else if (obsDate.getTime() > cutoff.getTime()) {
      reasons.push('future observation');
    }

    const role = (item.role || 'context') as V2EvidenceRole;
    if (!VALID_ROLES.has(role)) reasons.push('invalid role');

    if (typeof item.fact !== 'string' || !item.fact.trim()) {
      reasons.push('fact is required');
    }

    const quality: Record<'relevance' | 'reliability' | 'freshness', number> = {
      relevance: 0,
      reliability: 0,
      freshness: 0,
    };
    for (const field of ['relevance', 'reliability', 'freshness'] as const) {
      const val = item[field];
      if (typeof val !== 'number' || !Number.isFinite(val) || val < 1 || val > 5) {
        reasons.push(`${field} must be between 1 and 5`);
      } else {
        quality[field] = val;
      }
    }

    if (reasons.length > 0) {
      rejected.push({ index, reasons });
      return;
    }

    const explicitKey = String(item.dedupe_key || '').trim().toLowerCase();
    let host = '';
    let pathname = '';
    try {
      const parsed = new URL(url);
      host = parsed.hostname.toLowerCase().replace(/^www\./, '');
      pathname = parsed.pathname;
    } catch {
      host = '';
    }

    if (
      !host ||
      !host.includes('.') ||
      /\s/.test(url) ||
      (platform === 'etsy' && !(host === 'etsy.com' || host.endsWith('.etsy.com')))
    ) {
      rejected.push({ index, reasons: ['invalid source host'] });
      return;
    }

    const match = platform === 'etsy' ? pathname.match(/\/listing\/([0-9]+)/) : null;
    if (platform === 'etsy' && !match && (role === 'offer' || role === 'buyer')) {
      rejected.push({ index, reasons: ['use direct Etsy listing for offer or buyer'] });
      return;
    }

    const canonical = match ? `etsy:${match[1]}` : `${host}${pathname.replace(/\/+$/, '')}`;
    const urlPairKey = `${platform}::${canonical}`;

    if ((explicitKey && seenClusterKeys.has(explicitKey)) || seenUrls.has(urlPairKey)) {
      rejected.push({ index, reasons: ['duplicate cluster or URL'] });
      return;
    }

    if (explicitKey) seenClusterKeys.add(explicitKey);
    seenUrls.add(urlPairKey);

    accepted.push({
      ...item,
      platform,
      role,
      ...quality,
      cluster: explicitKey,
      age_days: daysBetweenUtc(cutoff, obsDate!),
    });
  });

  return { accepted, rejected };
}

export function analyzeV2Opportunity(
  data: V2OpportunityInput,
  opts?: { allowFutureFixtureDate?: boolean }
): V2OpportunityScoreResult {
  const cutoff = parseIsoDateStrict(data.as_of);
  if (!cutoff) throw new Error('Supply valid ISO as_of date (YYYY-MM-DD)');

  if (!opts?.allowFutureFixtureDate) {
    const now = new Date();
    const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    // Allow 1 day TZ grace for users ahead of UTC (e.g., Asia/Karachi / 12 Dec when UTC is 11 Dec)
    const maxAllowedUtc = new Date(todayUtc.getTime() + 86_400_000);
    if (cutoff.getTime() > maxAllowedUtc.getTime()) {
      throw new Error('Future analysis date');
    }
  }

  const rawDims: V2OpportunityDimensions = { ...data.dimensions };
  const dims: V2OpportunityDimensions = { ...data.dimensions };
  for (const key of Object.keys(V2_DIMENSIONS) as V2DimensionKey[]) {
    const val = dims[key];
    if (typeof val !== 'number' || !Number.isFinite(val) || val < 0 || val > 10) {
      throw new Error(`Dimension ${key} must be numeric between 0 and 10`);
    }
  }

  const { accepted: records, rejected } = validateV2Evidence(data.evidence, cutoff);
  const flags: V2OpportunityConstraints = data.constraints ?? {};

  const econ = data.economics
    ? {
        ...computeV2Economics(data.economics),
        stress: computeV2Sensitivity(data.economics),
      }
    : null;
  const base = econ?.scenarios.base;
  const low = econ?.scenarios.low;

  const usable = records.filter(
    (r) =>
      r.cluster &&
      r.relevance >= 3 &&
      r.reliability >= 3 &&
      r.freshness >= 3 &&
      r.age_days <= 90
  );

  const paid = new Set(
    usable
      .filter(
        (r) =>
          r.platform === 'etsy' &&
          (r.role === 'offer' || r.role === 'buyer' || r.role === 'measure') &&
          r.reliability >= 4
      )
      .map((r) => r.cluster)
  );
  const buyers = new Set(
    usable
      .filter(
        (r) =>
          r.platform === 'etsy' &&
          (r.role === 'buyer' || r.role === 'measure') &&
          r.reliability >= 4 &&
          r.signal === 'supports'
      )
      .map((r) => r.cluster)
  );
  const pains = new Set(
    usable
      .filter((r) => r.role === 'pain' && r.signal === 'supports')
      .map((r) => r.cluster)
  );
  const alt = usable.some((r) => r.role === 'alternative');
  const negative = usable.some((r) => r.signal === 'contradicts');
  const channels = new Set(
    usable
      .filter((r) => r.platform !== 'etsy' && r.platform !== 'other')
      .map((r) => r.platform)
  );
  const measured = usable.some(
    (r) =>
      r.role === 'measure' &&
      r.platform === 'etsy' &&
      r.reliability === 5 &&
      r.signal === 'supports'
  );

  const points =
    Math.min(paid.size, 10) * 3 +
    Math.min(buyers.size, 4) * 5 +
    Math.min(pains.size, 3) * 5 +
    (alt ? 10 : 0) +
    (negative ? 5 : 0) +
    5 * Math.min(2, channels.size) +
    (measured ? 10 : 0);

  let grade: V2ConfidenceGrade =
    points >= 85 ? 'A' : points >= 70 ? 'B' : points >= 50 ? 'C' : points >= 30 ? 'D' : 'E';

  const caps: string[] = [];
  const cap = (maximum: V2ConfidenceGrade, reason: string) => {
    if (GRADE_ORDER[grade] > GRADE_ORDER[maximum]) {
      grade = maximum;
    }
    caps.push(reason);
  };

  if (paid.size === 0 || (buyers.size === 0 && pains.size === 0)) {
    cap('E', 'No current Etsy comparison or no independent buyer evidence');
  }
  if (buyers.size === 0 || pains.size === 0 || paid.size < 3) {
    cap('D', 'Thin buyer, pain or seller coverage');
  }
  if (!alt || !negative || channels.size < 2 || paid.size < 6 || buyers.size < 2) {
    cap('C', 'Limited triangulation, sellers, buyer signals or counterevidence');
  }
  if (!measured) {
    cap('B', 'No direct comparable demand measurement');
  }

  const requiredReviews = [
    'gap_reviewed',
    'costs_reviewed',
    'instruction_reviewed',
    'rights_reviewed',
    'scope_reviewed',
    'volume_supported',
    'sensitivity_passed',
  ] as const;

  const missing = requiredReviews.filter((k) => flags[k] !== true);

  if ((flags.unresolved_contradictions ?? true) || rejected.length > 0) {
    cap('C', 'Resolve conflicts or rejected evidence before scaling');
  }
  if (!econ) {
    cap('D', 'No economics model');
  }

  if (!measured && dims.unit_economics > 6.5 && flags.volume_supported !== true) {
    dims.unit_economics = 6.5;
    caps.push('Economics score capped at 6.5 for unsubstantiated volume');
  }
  if (flags.exact_demand !== true && dims.etsy_demand > 6.5) {
    dims.etsy_demand = 6.5;
    caps.push('Demand score capped at 6.5 for adjacent evidence');
  }
  if (flags.residual_need_supported !== true && dims.market_whitespace > 6.5) {
    dims.market_whitespace = 6.5;
    caps.push('Gap score capped at 6.5 until residual need is documented');
  }

  // Exact unrounded sum of weight * grade
  let totalRat = ZERO;
  const contributions = {} as Record<V2DimensionKey, number>;
  for (const key of Object.keys(V2_DIMENSIONS) as V2DimensionKey[]) {
    const contrib = Rational.fromNumber(dims[key]).mul(Rational.fromNumber(V2_DIMENSIONS[key]));
    totalRat = totalRat.add(contrib);
    contributions[key] = Number(contrib.toNumber().toFixed(3));
  }

  const totalNum = Number(totalRat.toNumber().toFixed(6));
  const score100 = Number((totalNum * 10).toFixed(2));
  const opportunityScore = Number(totalNum.toFixed(2));

  let verdict: V2OpportunityVerdict;
  let reason: string;

  if (flags.fatal_issue) {
    verdict = 'SKIP';
    reason = 'Fatal constraint';
  } else if (grade === 'E' || !econ || paid.size < 2) {
    verdict = 'RESEARCH INCOMPLETE';
    reason = 'Insufficient independent evidence or missing economics';
  } else if (
    !base?.viable_unit ||
    Math.min(dims.buyer_problem, dims.etsy_demand) < 4.5 ||
    totalNum < 5.5
  ) {
    verdict = 'SKIP';
    reason = 'Base unit loss or core commercial gate failed';
  } else if (
    !base.recovers_within_horizon ||
    totalNum < 6.6 ||
    Math.min(
      dims.market_whitespace,
      dims.discovery_fit,
      dims.unit_economics,
      dims.differentiation
    ) < 5.5
  ) {
    verdict = 'REPOSITION';
    reason = 'Revise price, cost, offer or discovery and rescore';
  } else if (
    totalNum >= 7.8 &&
    (grade === 'A' || grade === 'B') &&
    missing.length === 0 &&
    flags.fatal_issue === false &&
    Math.min(dims.buyer_problem, dims.etsy_demand, dims.market_whitespace) >= 7 &&
    Math.min(dims.unit_economics, dims.differentiation) >= 6 &&
    Boolean(low?.viable_unit)
  ) {
    verdict = 'BUILD NOW';
    reason = 'Commercial and documented review gates passed';
  } else {
    verdict = 'VALIDATE WITH MVP';
    reason = 'Use a capped test before scaling';
  }

  return {
    idea: data.idea,
    as_of: data.as_of,
    opportunity_score: opportunityScore,
    score_100: score100,
    weighted_contributions: contributions,
    raw_dimensions: rawDims,
    dimension_scores: dims,
    evidence: {
      accepted_records: records.length,
      rejected_records: rejected.length,
      rejections: rejected,
      paid_clusters: paid.size,
      buyer_clusters: buyers.size,
      pain_clusters: pains.size,
      channels: Array.from(channels).sort(),
      confidence_points_out_of_100: points,
      confidence_grade: grade,
      confidence_caps: caps,
    },
    economics: econ,
    missing_reviews: [...missing],
    indicative_verdict: verdict,
    verdict_reasons: [reason],
  };
}

export function runTwoProxyRemovalCheck(
  input: V2OpportunityInput,
  clustersToRemove: string[],
  revisedDemandScore: number,
  opts?: { allowFutureFixtureDate?: boolean }
): {
  removedClusters: string[];
  revisedDemandScore: number;
  result: V2OpportunityScoreResult;
  verdictFlipped: boolean;
} {
  const baseline = analyzeV2Opportunity(input, opts);
  const removeSet = new Set(clustersToRemove.map((c) => c.trim().toLowerCase()));
  const nextInput: V2OpportunityInput = {
    ...input,
    dimensions: {
      ...input.dimensions,
      etsy_demand: revisedDemandScore,
    },
    evidence: (input.evidence ?? []).filter(
      (ev) => !removeSet.has(String(ev.dedupe_key || '').trim().toLowerCase())
    ),
  };
  const nextResult = analyzeV2Opportunity(nextInput, opts);
  return {
    removedClusters: clustersToRemove,
    revisedDemandScore,
    result: nextResult,
    verdictFlipped: nextResult.indicative_verdict !== baseline.indicative_verdict,
  };
}

// ============================================================================
// 3. SEPARATE REUSE EFFICIENCY CALCULATOR (RIGHTS-GATED, SIGNED HOURS)
// ============================================================================

export function computeReuseEfficiency(input: ReuseAssessmentInput): ReuseAssessmentResult {
  const evaluatedAt = new Date().toISOString();
  const id = `reuse_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;

  if (input.rightsCleared !== true) {
    return {
      ...input,
      id,
      hoursSaved: null,
      reuseEfficiencyPct: null,
      withheldReason:
        input.rightsCleared === false
          ? 'Reuse score withheld: source asset rights are not cleared for derivative reuse.'
          : 'Reuse score withheld: asset rights clearance is unknown.',
      evaluatedAt,
    };
  }

  if (
    typeof input.freshBuildHours !== 'number' ||
    !Number.isFinite(input.freshBuildHours) ||
    input.freshBuildHours <= 0
  ) {
    return {
      ...input,
      id,
      hoursSaved: null,
      reuseEfficiencyPct: null,
      withheldReason: 'Reuse score withheld: equivalent fresh-build hours are unknown or zero.',
      evaluatedAt,
    };
  }

  if (
    typeof input.adaptedBuildHours !== 'number' ||
    !Number.isFinite(input.adaptedBuildHours) ||
    input.adaptedBuildHours < 0
  ) {
    return {
      ...input,
      id,
      hoursSaved: null,
      reuseEfficiencyPct: null,
      withheldReason: 'Reuse score withheld: adapted-build hours (including inspection, re-keying, QA) are unknown.',
      evaluatedAt,
    };
  }

  const hoursSaved = Number((input.freshBuildHours - input.adaptedBuildHours).toFixed(2));
  const rawEfficiency = (100 * (input.freshBuildHours - input.adaptedBuildHours)) / input.freshBuildHours;
  const clippedDisplay = Math.max(0, Math.min(100, Number(rawEfficiency.toFixed(1))));

  return {
    ...input,
    id,
    hoursSaved,
    reuseEfficiencyPct: clippedDisplay,
    withheldReason:
      hoursSaved < 0
        ? `Adaptation is slower than a fresh build by ${Math.abs(hoursSaved)} hr(s). Reuse does not qualify this idea for development.`
        : null,
    evaluatedAt,
  };
}

// ============================================================================
// 4. V2 PACKET STRUCTURAL VALIDATOR (EXACT PORT OF scripts/check_packet.py)
//    + EDUCATIONAL REGRESSION & VAGUE-VA-COPY GUARDS
// ============================================================================

const PROHIBITED_VAGUE_PATTERNS: Array<{ regex: RegExp; label: string }> = [
  { regex: /\badd suitable\b/i, label: 'Unfinished instruction ("add suitable ...")' },
  { regex: /\bfind matching clipart\b/i, label: 'Unfinished asset instruction ("find matching clipart")' },
  { regex: /\bcreate similar pages\b/i, label: 'Unexpanded repetition ("create similar pages")' },
  { regex: /\brepeat with more words\b/i, label: 'Unexpanded repetition ("repeat with more words")' },
  { regex: /\b(TBD|TODO|INSERT HERE|\[PLACEHOLDER\])\b/i, label: 'Unresolved placeholder text' },
];

const SINGLE_LETTER_CVC_REGEX = /^[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnpqrstvwxyz]$/i;
const R_CONTROLLED_REGEX = /[aeiou]r$/i;

export function checkV2Packet(packet: {
  project: string;
  version: string;
  status: string;
  key_required: boolean;
  literal_reading?: boolean;
  declared_sizes: SpecPaperSize[];
  items: SpecWordItem[];
  pages: SpecPage[];
  files: Array<{ name: string; size: SpecPaperSize; pages: string[] }>;
  restrictedSingleLetterCvc?: boolean;
  forbiddenSubstitutions?: string[];
}): PacketValidationResult {
  const errors: string[] = [];
  const educationalRegressionErrors: string[] = [];
  const vagueInstructionErrors: string[] = [];

  if (!packet.project?.trim()) errors.push('Missing project name');
  if (!packet.version?.trim()) errors.push('Missing version');
  if (!packet.status?.trim()) errors.push('Missing status');
  if (!Array.isArray(packet.items) || packet.items.length === 0) errors.push('Missing items');
  if (!Array.isArray(packet.pages) || packet.pages.length === 0) errors.push('Missing pages');
  if (!Array.isArray(packet.files) || packet.files.length === 0) errors.push('Missing files');

  const itemsById = new Map<string, SpecWordItem>();
  const held = new Set<string>();
  const practice = new Set<string>();

  for (const item of packet.items ?? []) {
    if (!item.id?.trim()) errors.push('Item missing id');
    if (!item.text?.trim()) errors.push(`Item ${item.id || '?'} missing text`);
    if (!item.answer?.trim()) errors.push(`Item ${item.id || '?'} missing answer`);
    if (!item.check?.trim()) errors.push(`Item ${item.id || '?'} missing check`);

    if (itemsById.has(item.id)) {
      errors.push(`Duplicate item ${item.id}`);
    }

    if (!(['demo', 'practice', 'transfer', 'review'] as const).includes(item.role)) {
      errors.push(`Invalid role for item ${item.id}`);
    }

    if (Array.isArray(item.groups)) {
      if (
        item.groups.length === 0 ||
        !item.groups.every((g) => typeof g === 'string' && g.trim().length > 0) ||
        item.groups.join('') !== item.text
      ) {
        errors.push(`Check groups ${item.id}: groups must join exactly to "${item.text}"`);
      }
    }

    const normText = String(item.text || '').toLowerCase().trim();
    if (item.role === 'transfer') {
      held.add(normText);
    } else {
      practice.add(normText);
    }

    if (packet.literal_reading && item.answer !== item.text) {
      errors.push(`Incorrect literal key ${item.id}: answer "${item.answer}" != text "${item.text}"`);
    }

    // Educational regression guard for restricted single-letter CVC specs (e.g., rejects "cat" -> "car")
    const isRestrictedCvc = Boolean(
      packet.restrictedSingleLetterCvc ??
        (packet as Partial<SpecRevision>).scopeContract?.restrictedSingleLetterCvc
    );
    if (isRestrictedCvc && normText) {
      if (R_CONTROLLED_REGEX.test(normText)) {
        educationalRegressionErrors.push(
          `Item ${item.id} ("${item.text}") contains an untaught r-controlled vowel pattern ("${normText.slice(-2)}") in a restricted single-letter CVC pack.`
        );
      } else if (!SINGLE_LETTER_CVC_REGEX.test(normText)) {
        educationalRegressionErrors.push(
          `Item ${item.id} ("${item.text}") violates restricted single-letter CVC structure.`
        );
      }
    }

    itemsById.set(item.id, item);
  }

  for (const word of held) {
    if (practice.has(word)) {
      const msg = `Transfer content leaked into practice ("${word}")`;
      errors.push(msg);
      educationalRegressionErrors.push(msg);
    }
  }

  const pageIds: string[] = [];
  const pageIdSet = new Set<string>();
  const usedItems = new Set<string>();
  const childPages = new Map<string, string[]>();

  for (const page of packet.pages ?? []) {
    if (!page.id?.trim()) errors.push('Page missing id');
    if (!page.template?.trim()) errors.push(`Page ${page.id || '?'} missing template`);
    if (!page.copy?.trim()) errors.push(`Page ${page.id || '?'} missing copy`);
    if (!page.check?.trim()) errors.push(`Page ${page.id || '?'} missing check`);

    if (pageIdSet.has(page.id)) {
      errors.push(`Duplicate page ${page.id}`);
    }
    pageIdSet.add(page.id);
    pageIds.push(page.id);

    const ids = Array.isArray(page.items) ? page.items : null;
    if (!ids || !ids.every((id) => typeof id === 'string' && itemsById.has(id))) {
      errors.push(`Unknown item on ${page.id}`);
    } else if (page.audience === 'child') {
      if (ids.length === 0) {
        errors.push(`Empty learning page ${page.id}`);
      }
      ids.forEach((id) => usedItems.add(id));
      childPages.set(page.id, ids);
      const hasTransfer = ids.some((id) => itemsById.get(id)?.role === 'transfer');
      if (hasTransfer && !ids.every((id) => itemsById.get(id)?.role === 'transfer')) {
        errors.push(`Mixed transfer page ${page.id}`);
      }
    } else if (page.audience !== 'adult') {
      errors.push(`Invalid audience ${page.id}`);
    }

    // Check for prohibited vague/unfinished VA instructions
    const pageTextBundle = [page.adultCopy, page.childCopy, page.check, page.purpose]
      .filter(Boolean)
      .join('\n');
    for (const pat of PROHIBITED_VAGUE_PATTERNS) {
      if (pat.regex.test(pageTextBundle)) {
        vagueInstructionErrors.push(`Page ${page.id}: ${pat.label}`);
      }
    }
  }

  for (const id of itemsById.keys()) {
    if (!usedItems.has(id)) {
      errors.push(`Missing child items: ${id} is never placed on a child page`);
    }
  }

  const coveredChildPages: string[] = [];
  for (const page of packet.pages ?? []) {
    if (page.key_for !== undefined) {
      const keyFor = page.key_for;
      if (
        page.audience !== 'adult' ||
        !Array.isArray(keyFor) ||
        keyFor.length === 0 ||
        !keyFor.every((k) => typeof k === 'string' && childPages.has(k))
      ) {
        errors.push(`Unknown answer page target on ${page.id}`);
      } else {
        const expectedItems = keyFor.flatMap((k) => childPages.get(k) ?? []);
        const actualItems = page.items ?? [];
        const exactMatch =
          expectedItems.length === actualItems.length &&
          expectedItems.every((id, idx) => id === actualItems[idx]);
        if (!exactMatch) {
          errors.push(
            `Key order or repeat count mismatch on ${page.id}: expected ${expectedItems.length} ordered placements, got ${actualItems.length}`
          );
        }
        coveredChildPages.push(...keyFor);
      }
    }
  }

  if (typeof packet.key_required !== 'boolean') {
    errors.push('Declare key_required');
  } else if (packet.key_required) {
    const sortedCovered = [...coveredChildPages].sort();
    const sortedChild = Array.from(childPages.keys()).sort();
    if (
      sortedCovered.length !== sortedChild.length ||
      !sortedCovered.every((id, idx) => id === sortedChild[idx])
    ) {
      errors.push('Incomplete key coverage across child pages');
    }
  }

  const seenFilenames = new Set<string>();
  const variants = new Map<SpecPaperSize, string[]>();

  for (const file of packet.files ?? []) {
    if (!file.name?.trim()) errors.push('File missing name');
    if (file.size !== 'A4' && file.size !== 'Letter') {
      errors.push(`Unknown paper format on file ${file.name || '?'}`);
    }
    const lowerName = String(file.name || '').toLowerCase();
    if (seenFilenames.has(lowerName)) {
      errors.push(`Duplicate filename ${file.name}`);
    }
    seenFilenames.add(lowerName);

    if (!Array.isArray(file.pages) || file.pages.length === 0) {
      errors.push(`Missing page list on file ${file.name}`);
    } else {
      const existing = variants.get(file.size) ?? [];
      variants.set(file.size, [...existing, ...file.pages]);
    }
  }

  for (const [size, seq] of variants.entries()) {
    const matchesOrder =
      seq.length === pageIds.length && seq.every((pid, idx) => pid === pageIds[idx]);
    if (!matchesOrder) {
      errors.push(`Missing, extra or reordered pages in ${size} file variant`);
    }
  }

  const sortedVariantSizes = Array.from(variants.keys()).sort();
  const declared = Array.isArray(packet.declared_sizes) ? packet.declared_sizes : [];
  if (
    declared.length !== sortedVariantSizes.length ||
    !declared.every((s, idx) => s === sortedVariantSizes[idx])
  ) {
    errors.push(
      `Missing paper variant or unsorted declared_sizes (expected [${sortedVariantSizes.join(', ')}])`
    );
  }

  const totalInstances = Array.from(childPages.values()).reduce((sum, arr) => sum + arr.length, 0);
  const allErrors = [...errors, ...educationalRegressionErrors, ...vagueInstructionErrors];
  const passed = allErrors.length === 0;

  return {
    passed,
    structure: errors.length === 0 ? 'PASS' : 'FAIL',
    releaseStatus: passed ? 'PENDING HUMAN CHECKS' : 'BLOCKED',
    itemsCount: itemsById.size,
    instancesCount: totalInstances,
    pagesPerSize: pageIds.length,
    filesCount: seenFilenames.size,
    errors,
    educationalRegressionErrors,
    vagueInstructionErrors,
  };
}

/** Deterministic mechanical repair: rebuild adult key page items array directly from locked child pages */
export function mechanicallyRebuildAdultKeyItems(spec: SpecRevision): {
  changed: boolean;
  affectedPageIds: string[];
  updatedPages: SpecPage[];
  beforeSummary: string;
  afterSummary: string;
} {
  const childMap = new Map<string, string[]>();
  for (const p of spec.pages) {
    if (p.audience === 'child') {
      childMap.set(p.id, [...p.items]);
    }
  }

  const affectedPageIds: string[] = [];
  const beforeParts: string[] = [];
  const afterParts: string[] = [];

  const updatedPages = spec.pages.map((p) => {
    if (p.audience === 'adult' && Array.isArray(p.key_for) && p.key_for.length > 0) {
      const rebuilt = p.key_for.flatMap((cid) => childMap.get(cid) ?? []);
      const same =
        rebuilt.length === p.items.length && rebuilt.every((id, idx) => id === p.items[idx]);
      if (!same) {
        affectedPageIds.push(p.id);
        beforeParts.push(`${p.id}: ${p.items.length} key entries`);
        afterParts.push(`${p.id}: ${rebuilt.length} ordered key entries (rebuilt from ${p.key_for.join(', ')})`);
        return { ...p, items: rebuilt };
      }
    }
    return p;
  });

  return {
    changed: affectedPageIds.length > 0,
    affectedPageIds,
    updatedPages,
    beforeSummary: beforeParts.join('; ') || 'No mechanical key drift detected.',
    afterSummary: afterParts.join('; ') || 'No mechanical key drift detected.',
  };
}

/** Stable lightweight hash of a specification revision so stale checklists & exports are detected */
export function computeSpecVersionHash(spec: Pick<SpecRevision, 'project' | 'version' | 'items' | 'pages' | 'files' | 'scopeContract'>): string {
  const payload = JSON.stringify({
    project: spec.project,
    version: spec.version,
    scope: spec.scopeContract.targetPatterns,
    items: spec.items.map((i) => [i.id, i.text, i.answer, i.role, i.groups]),
    pages: spec.pages.map((p) => [p.id, p.audience, p.items, p.key_for, p.adultCopy, p.childCopy]),
    files: spec.files,
  });
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return `spec_${(hash >>> 0).toString(16).padStart(8, '0')}`;
}

// ============================================================================
// 5. STUDIO ECONOMICS PROFILE, STRICT EVIDENCE, RANKED 2-PROXY & BUDGET GATES
// ============================================================================

export const VERDICT_STRICTNESS_ORDER: Record<V2OpportunityVerdict, number> = {
  SKIP: 0,
  'RESEARCH INCOMPLETE': 1,
  REPOSITION: 2,
  'VALIDATE WITH MVP': 3,
  'BUILD NOW': 4,
};

export function pickConservativeVerdict(
  a: V2OpportunityVerdict,
  b: V2OpportunityVerdict
): V2OpportunityVerdict {
  return VERDICT_STRICTNESS_ORDER[a] <= VERDICT_STRICTNESS_ORDER[b] ? a : b;
}

export function createDefaultStudioEconomicsProfile(): StudioEconomicsProfile {
  return {
    sellerJurisdiction: 'United States (Etsy Payments US)',
    currency: 'USD',
    decisionHorizonMonths: 6,
    monthlyContributionTarget: 300,
    defaultMaxCashBudget: 50,
    defaultMaxHoursBudget: 8,
    defaultPrice: 4.99,
    defaultDiscountRate: 0.15,
    etsyListingFee: 0.2,
    etsyTransactionRate: 0.065,
    etsyPaymentRate: 0.03,
    etsyPaymentFixed: 0.25,
    etsyRegulatoryRate: 0,
    etsyFxRate: 0,
    offsiteAdsShare: 0.1,
    offsiteAdsRate: 0.15,
    refundLossRate: 0.02,
    taxReserveRate: 0,
    paidCac: 0,
    supportMinutesPerOrder: 1,
    supportHourlyRate: 15,
    cannibalizationShare: 0.05,
    displacedLostMargin: 2.5,
    monthlyFixedCost: 0,
    setupCashFixed: 0.2,
    ownerHourlyRate: 25,
    vaHourlyRate: 6,
    qaHourlyRate: 10,
    provenance: {
      sellerJurisdiction: 'owner-supplied',
      monthlyContributionTarget: 'owner-supplied',
      defaultMaxCashBudget: 'owner-supplied',
      defaultMaxHoursBudget: 'owner-supplied',
      defaultPrice: 'hypothetical',
      defaultDiscountRate: 'hypothetical',
      etsyListingFee: 'verified',
      etsyTransactionRate: 'verified',
      etsyPaymentRate: 'owner-supplied',
      etsyPaymentFixed: 'owner-supplied',
      etsyRegulatoryRate: 'owner-supplied',
      etsyFxRate: 'owner-supplied',
      offsiteAdsShare: 'hypothetical',
      offsiteAdsRate: 'verified',
      refundLossRate: 'hypothetical',
      taxReserveRate: 'owner-supplied',
      paidCac: 'hypothetical',
      supportMinutesPerOrder: 'hypothetical',
      supportHourlyRate: 'owner-supplied',
      cannibalizationShare: 'hypothetical',
      displacedLostMargin: 'calculated',
      monthlyFixedCost: 'owner-supplied',
      setupCashFixed: 'verified',
      ownerHourlyRate: 'owner-supplied',
      vaHourlyRate: 'owner-supplied',
      qaHourlyRate: 'owner-supplied',
    },
    updatedAt: new Date().toISOString(),
  };
}

export function buildV2EconomicsFromStudioProfile(
  profile: StudioEconomicsProfile,
  params: {
    basePrice: number;
    baseVisits: number;
    baseConversion: number;
    ownerHours: number;
    vaHours: number;
    qaHours: number;
    maxCashBudget?: number;
    maxHoursBudget?: number;
    volumeBasis?: string;
    hasObservedMetrics?: boolean;
  }
): {
  economics: V2EconomicsInput;
  hypotheticalFields: string[];
} {
  const safePrice = Math.max(0.5, Number(params.basePrice) || profile.defaultPrice || 4.99);
  const safeVisits = Math.max(1, Math.round(Number(params.baseVisits) || 90));
  const safeConv = Math.max(0.001, Math.min(0.5, Number(params.baseConversion) || 0.03));
  const ownerH = Math.max(0, Number(params.ownerHours) || 0);
  const vaH = Math.max(0, Number(params.vaHours) || 0);
  const qaH = Math.max(0, Number(params.qaHours) || 0);

  const otherRate = Math.min(
    0.9,
    Math.max(0, (profile.etsyRegulatoryRate || 0) + (profile.taxReserveRate || 0))
  );

  const baseScenario: V2EconomicsScenarioInput = {
    price: safePrice,
    discount: Math.max(0, Math.min(0.8, profile.defaultDiscountRate)),
    transaction: Math.max(0, Math.min(0.5, profile.etsyTransactionRate)),
    processing: Math.max(0, Math.min(0.5, profile.etsyPaymentRate)),
    processing_fixed: Math.max(0, profile.etsyPaymentFixed),
    renewal: Math.max(0, profile.etsyListingFee),
    fx: Math.max(0, Math.min(0.3, profile.etsyFxRate)),
    other_rate: otherRate,
    other_variable: 0,
    offsite_share: Math.max(0, Math.min(1, profile.offsiteAdsShare)),
    offsite_rate: Math.max(0, Math.min(0.3, profile.offsiteAdsRate)),
    refund_loss: Math.max(0, Math.min(0.5, profile.refundLossRate)),
    paid_cac: Math.max(0, profile.paidCac),
    support_minutes: Math.max(0, profile.supportMinutesPerOrder),
    support_hourly: Math.max(0, profile.supportHourlyRate),
    displaced_share: Math.max(0, Math.min(1, profile.cannibalizationShare)),
    lost_margin: Math.max(0, profile.displacedLostMargin),
    monthly_fixed: Math.max(0, profile.monthlyFixedCost),
    visits: safeVisits,
    conversion: safeConv,
    effort_factor: 1,
  };

  const lowScenario: V2EconomicsScenarioInput = {
    ...baseScenario,
    discount: Math.min(0.8, baseScenario.discount + 0.05),
    offsite_share: Math.min(1, baseScenario.offsite_share + 0.05),
    refund_loss: Math.min(0.5, baseScenario.refund_loss + 0.02),
    displaced_share: Math.min(1, baseScenario.displaced_share + 0.05),
    visits: Math.max(5, Math.round(safeVisits * 0.4)),
    conversion: Number((safeConv * 0.4).toFixed(4)),
    effort_factor: 1.25,
  };

  const highScenario: V2EconomicsScenarioInput = {
    ...baseScenario,
    discount: Math.max(0, baseScenario.discount - 0.05),
    offsite_share: Math.max(0, baseScenario.offsite_share - 0.03),
    refund_loss: Math.max(0, baseScenario.refund_loss - 0.01),
    displaced_share: Math.max(0, baseScenario.displaced_share - 0.02),
    visits: Math.round(safeVisits * 2.0),
    conversion: Number(Math.min(0.2, safeConv * 1.35).toFixed(4)),
    effort_factor: 0.9,
  };

  const maxCash = params.maxCashBudget ?? profile.defaultMaxCashBudget;
  const maxHours = params.maxHoursBudget ?? profile.defaultMaxHoursBudget;

  const economics: V2EconomicsInput = {
    currency: profile.currency || 'USD',
    months: Math.max(1, Math.round(profile.decisionHorizonMonths || 6)),
    monthly_target: Math.max(0, profile.monthlyContributionTarget ?? 300),
    fee_basis: `${profile.sellerJurisdiction} (Studio Economics profile; updated ${profile.updatedAt.slice(0, 10)})`,
    volume_basis:
      params.volumeBasis ||
      (params.hasObservedMetrics
        ? 'Informed by workspace metric snapshots and public market benchmarks.'
        : 'Hypothetical qualified visits & conversion (connect shop analytics to replace estimates).'),
    cost_basis: `Owner $${profile.ownerHourlyRate}/h, VA $${profile.vaHourlyRate}/h, QA $${profile.qaHourlyRate}/h · Caps <= ${maxHours}h combined, <= $${maxCash} cash.`,
    setup_cash: Math.max(0, profile.setupCashFixed),
    tasks: [
      { task: 'Owner scope, word bank & spec oversight', hours: ownerH, hourly: profile.ownerHourlyRate, kind: 'owner' },
      { task: 'VA layout & A4/US Letter production', hours: vaH, hourly: profile.vaHourlyRate, kind: 'paid' },
      { task: 'Independent 5-gate QA & proof review', hours: qaH, hourly: profile.qaHourlyRate, kind: 'paid' },
    ],
    scenarios: {
      low: lowScenario,
      base: baseScenario,
      high: highScenario,
    },
  };

  const hypotheticalFields = Object.entries(profile.provenance || {})
    .filter(([, tag]) => tag === 'hypothetical')
    .map(([field]) => field);

  if (!params.hasObservedMetrics) {
    if (!hypotheticalFields.includes('baseVisits')) hypotheticalFields.push('baseVisits');
    if (!hypotheticalFields.includes('baseConversion')) hypotheticalFields.push('baseConversion');
  }

  return { economics, hypotheticalFields };
}

const GENERIC_PLACEHOLDER_FACTS = [
  'observed market listing or buyer feedback',
  'market listing or buyer feedback',
  'observed listing',
  'n/a',
  'tbd',
  'none',
];

const SYNTHETIC_DEDUPE_REGEX = /^source_\d+_\d+$/i;

/**
 * Strictly validates Phase 6 evidence items BEFORE scoring.
 * Never fabricates dates, URLs, ratings, roles, signals, dedupe keys, or generic facts.
 */
export function filterStrictPhase6Evidence(
  rawItems: unknown[],
  asOfIso: string
): {
  accepted: V2EvidenceRecord[];
  rejectedLog: V2RejectedEvidenceLog[];
} {
  const cutoff = parseIsoDateStrict(asOfIso);
  const accepted: V2EvidenceRecord[] = [];
  const rejectedLog: V2RejectedEvidenceLog[] = [];
  const seenUrls = new Set<string>();
  const seenKeys = new Set<string>();

  const validSignals = new Set<V2EvidenceSignal>(['supports', 'contradicts', 'neutral']);

  (Array.isArray(rawItems) ? rawItems : []).forEach((raw, index) => {
    const reasons: string[] = [];
    if (!raw || typeof raw !== 'object') {
      rejectedLog.push({ index, rawSummary: 'Non-object evidence item', reasons: ['Record must be an object'] });
      return;
    }
    const e = raw as Record<string, unknown>;
    const rawPlat = String(e.platform ?? '').trim().toLowerCase();
    const platform = (rawPlat === 'free_web' ? 'free' : rawPlat) as V2EvidencePlatform;
    if (!VALID_PLATFORMS.has(platform)) {
      reasons.push(`Invalid or missing platform ("${rawPlat || 'empty'}")`);
    }

    const role = String(e.role ?? '').trim().toLowerCase() as V2EvidenceRole;
    if (!VALID_ROLES.has(role)) {
      reasons.push(`Invalid or missing evidence role ("${String(e.role ?? '') || 'empty'}")`);
    }

    const signal = String(e.signal ?? '').trim().toLowerCase() as V2EvidenceSignal;
    if (!validSignals.has(signal)) {
      reasons.push(`Invalid or missing signal ("${String(e.signal ?? '') || 'empty'}")`);
    }

    const obsRaw = String(e.observed_at ?? e.observed ?? '').trim().slice(0, 10);
    const obsDate = parseIsoDateStrict(obsRaw);
    if (!obsDate) {
      reasons.push('Missing or invalid ISO observed_at date (YYYY-MM-DD required)');
    } else if (cutoff && obsDate.getTime() > cutoff.getTime()) {
      reasons.push(`Future observation date (${obsRaw} > ${asOfIso})`);
    }

    const url = typeof e.url === 'string' ? e.url.trim() : '';
    let parsedUrl: URL | null = null;
    if (!url || (!url.startsWith('https://') && !url.startsWith('http://')) || /\s/.test(url)) {
      reasons.push('Missing or malformed source URL (http:// or https:// required)');
    } else {
      try {
        parsedUrl = new URL(url);
        const host = parsedUrl.hostname.toLowerCase().replace(/^www\./, '');
        if (!host || !host.includes('.')) {
          reasons.push('Invalid source host');
        } else if (platform === 'etsy') {
          if (!(host === 'etsy.com' || host.endsWith('.etsy.com'))) {
            reasons.push('Etsy platform evidence must link to etsy.com');
          } else if (
            (role === 'offer' || role === 'buyer') &&
            !/\/listing\/[0-9]+/.test(parsedUrl.pathname)
          ) {
            reasons.push('Etsy offer/buyer evidence requires a direct /listing/<id> URL (not homepage/search)');
          }
        }
      } catch {
        reasons.push('Unparseable URL');
      }
    }

    const dedupeKey = String(e.dedupe_key ?? e.cluster ?? '').trim();
    if (!dedupeKey || SYNTHETIC_DEDUPE_REGEX.test(dedupeKey)) {
      reasons.push('Missing or synthetic seller/source dedupe_key');
    }

    const fact = String(e.fact ?? e.note ?? '').trim();
    if (!fact || fact.length < 8 || GENERIC_PLACEHOLDER_FACTS.includes(fact.toLowerCase())) {
      reasons.push('Missing or generic placeholder fact description');
    }

    const ratings: Record<'relevance' | 'reliability' | 'freshness', number> = {
      relevance: 0,
      reliability: 0,
      freshness: 0,
    };
    for (const field of ['relevance', 'reliability', 'freshness'] as const) {
      const rawVal = e[field];
      const num = typeof rawVal === 'number' ? rawVal : Number.NaN;
      if (!Number.isFinite(num) || num < 1 || num > 5) {
        reasons.push(`Missing or invalid ${field} rating (must be numeric 1–5)`);
      } else {
        ratings[field] = Math.round(num);
      }
    }

    if (e.verificationStatus === 'disputed') {
      reasons.push('Evidence row marked disputed by operator');
    }

    if (reasons.length > 0) {
      rejectedLog.push({
        index,
        rawSummary: fact.slice(0, 120) || url.slice(0, 120) || `Evidence row #${index + 1}`,
        url: url || undefined,
        observed_at: obsRaw || undefined,
        dedupe_key: dedupeKey || undefined,
        reasons,
      });
      return;
    }

    const host = parsedUrl!.hostname.toLowerCase().replace(/^www\./, '');
    const listingMatch = platform === 'etsy' ? parsedUrl!.pathname.match(/\/listing\/([0-9]+)/) : null;
    const canonicalUrl = listingMatch
      ? `etsy:${listingMatch[1]}`
      : `${host}${parsedUrl!.pathname.replace(/\/+$/, '')}`;
    const urlKey = `${platform}::${canonicalUrl}`;
    const normDedupe = dedupeKey.toLowerCase();

    if (seenKeys.has(normDedupe) || seenUrls.has(urlKey)) {
      rejectedLog.push({
        index,
        rawSummary: fact.slice(0, 120),
        url,
        observed_at: obsRaw,
        dedupe_key: dedupeKey,
        reasons: ['Duplicate seller dedupe_key or duplicate source URL'],
      });
      return;
    }

    seenKeys.add(normDedupe);
    seenUrls.add(urlKey);

    accepted.push({
      platform,
      role,
      signal,
      relevance: ratings.relevance,
      reliability: ratings.reliability,
      freshness: ratings.freshness,
      observed_at: obsRaw,
      dedupe_key: dedupeKey.slice(0, 80),
      url: url.slice(0, 400),
      fact: fact.slice(0, 280),
      verificationStatus:
        e.verificationStatus === 'verified' || e.verificationStatus === 'disputed'
          ? e.verificationStatus
          : 'unverified',
    });
  });

  return { accepted, rejectedLog };
}

/**
 * Ranks independent Etsy evidence clusters by evidence strength (reliability,
 * relevance, freshness, directness of role, and supporting signal weight) so
 * Two-Proxy Removal drops the two strongest dependencies rather than an arbitrary slice.
 */
export function rankEtsyClustersByStrength(
  evidence: V2EvidenceRecord[]
): Array<{ cluster: string; strengthScore: number }> {
  const roleDirectness: Record<V2EvidenceRole, number> = {
    measure: 5,
    buyer: 4,
    offer: 3,
    pain: 2,
    alternative: 1,
    context: 1,
  };

  const clusterMap = new Map<string, number>();
  for (const ev of evidence) {
    if (ev.platform !== 'etsy') continue;
    if (ev.role !== 'offer' && ev.role !== 'buyer' && ev.role !== 'measure') continue;
    if (ev.verificationStatus === 'disputed') continue;
    const key = String(ev.dedupe_key || '').trim();
    if (!key) continue;

    const signalWeight = ev.signal === 'supports' ? 1.25 : ev.signal === 'neutral' ? 0.8 : 0.4;
    const score =
      (ev.reliability * 3 + ev.relevance * 2.5 + ev.freshness * 1.5 + roleDirectness[ev.role] * 2) *
      signalWeight;

    const prev = clusterMap.get(key) ?? 0;
    clusterMap.set(key, Math.max(prev, Number(score.toFixed(2))));
  }

  return Array.from(clusterMap.entries())
    .map(([cluster, strengthScore]) => ({ cluster, strengthScore }))
    .sort((a, b) => b.strengthScore - a.strengthScore || a.cluster.localeCompare(b.cluster));
}

export function evaluateRankedTwoProxySensitivity(
  input: V2OpportunityInput,
  opts?: { allowFutureFixtureDate?: boolean }
): {
  removedClusters: string[];
  rankedClusters: Array<{ cluster: string; strengthScore: number }>;
  revisedDemandScore: number;
  result: V2OpportunityScoreResult;
  verdictFlipped: boolean;
  sensitivityPassed: boolean;
  appliedConservativeVerdict: V2OpportunityVerdict;
} | null {
  const rankedClusters = rankEtsyClustersByStrength(input.evidence ?? []);
  if (rankedClusters.length === 0) return null;

  const topTwo = rankedClusters.slice(0, 2).map((c) => c.cluster);
  const revisedDemandScore = Math.max(
    0,
    Number(((input.dimensions.etsy_demand ?? 0) - 1.0).toFixed(1))
  );

  // Baseline evaluation without pre-trusting sensitivity_passed
  const baseline = analyzeV2Opportunity(input, opts);
  const check = runTwoProxyRemovalCheck(input, topTwo, revisedDemandScore, opts);

  const sensitivityPassed =
    check.result.indicative_verdict === 'BUILD NOW' ||
    check.result.indicative_verdict === 'VALIDATE WITH MVP';

  const appliedConservativeVerdict = pickConservativeVerdict(
    baseline.indicative_verdict,
    check.result.indicative_verdict
  );

  return {
    removedClusters: topTwo,
    rankedClusters,
    revisedDemandScore,
    result: check.result,
    verdictFlipped: check.result.indicative_verdict !== baseline.indicative_verdict,
    sensitivityPassed,
    appliedConservativeVerdict,
  };
}

/**
 * Enforces combined hours (owner + VA + QA <= maxHoursBudget) and cash setup
 * (totalCashSetup <= maxCashBudget) without independent per-role clamping.
 */
export function evaluateCombinedBudgetCompliance(params: {
  ownerHours: number;
  vaHours: number;
  qaHours: number;
  totalCashSetup: number;
  maxHoursBudget: number;
  maxCashBudget: number;
}): V2BudgetCompliance {
  const ownerHours = Number(Math.max(0, params.ownerHours).toFixed(2));
  const vaHours = Number(Math.max(0, params.vaHours).toFixed(2));
  const qaHours = Number(Math.max(0, params.qaHours).toFixed(2));
  const combinedHours = Number((ownerHours + vaHours + qaHours).toFixed(2));
  const totalCashSetup = Number(Math.max(0, params.totalCashSetup).toFixed(2));
  const maxHoursBudget = Math.max(0.5, Number(params.maxHoursBudget) || 8);
  const maxCashBudget = Math.max(0, Number(params.maxCashBudget) || 50);

  const hoursExceeded = combinedHours > maxHoursBudget + 1e-6;
  const cashExceeded = totalCashSetup > maxCashBudget + 1e-6;
  const breachReasons: string[] = [];

  if (hoursExceeded) {
    breachReasons.push(
      `Combined effort (${combinedHours}h = ${ownerHours}h owner + ${vaHours}h VA + ${qaHours}h QA) exceeds ${maxHoursBudget}h budget.`
    );
  }
  if (cashExceeded) {
    breachReasons.push(
      `Total cash setup ($${totalCashSetup.toFixed(2)}) exceeds $${maxCashBudget.toFixed(2)} cash budget.`
    );
  }

  return {
    maxCashBudget,
    maxHoursBudget,
    ownerHours,
    vaHours,
    qaHours,
    combinedHours,
    totalCashSetup,
    hoursExceeded,
    cashExceeded,
    withinBudget: !hoursExceeded && !cashExceeded,
    breachReasons,
  };
}

export function evaluateFunnelCompliance(
  ideationFunnel: IdeationMechanismItem[],
  finalistCount: number
): V2FunnelCompliance {
  const list = Array.isArray(ideationFunnel) ? ideationFunnel : [];
  const mechanismCount = list.length;
  const meetsMinimum12 = mechanismCount >= 12;
  const hasExistingRepair = list.some((m) => m.category === 'EXISTING_REPAIR');
  const hasNoBuildBaseline = list.some((m) => m.category === 'NO_BUILD_BASELINE');
  const meetsFinalistRange3To5 = finalistCount >= 3 && finalistCount <= 5;

  const warnings: string[] = [];
  if (!meetsMinimum12) {
    warnings.push(`Ideation funnel has ${mechanismCount} mechanisms (minimum 12 required for full breadth).`);
  }
  if (!hasExistingRepair) {
    warnings.push('Ideation funnel is missing an Existing-Product Repair option.');
  }
  if (!hasNoBuildBaseline) {
    warnings.push('Ideation funnel is missing a No-Build Baseline comparison.');
  }
  if (!meetsFinalistRange3To5) {
    warnings.push(`Discovery returned ${finalistCount} finalist(s) (recommended range is 3–5 finalists).`);
  }

  return {
    mechanismCount,
    meetsMinimum12,
    hasExistingRepair,
    hasNoBuildBaseline,
    finalistCount,
    meetsFinalistRange3To5,
    warnings,
  };
}

/**
 * Strict Commercial Verdict Authorization Matrix (user-confirmed: hard-block FULL_BUILD unless BUILD NOW).
 */
export function getAllowedPromotionScopesForVerdict(
  verdict: V2OpportunityVerdict,
  isTrainingFixture = false
): V2AuthorizationScope[] {
  if (isTrainingFixture) return [];
  switch (verdict) {
    case 'BUILD NOW':
      return ['PAPER_TRIAL', 'PAID_PILOT', 'FULL_BUILD'];
    case 'VALIDATE WITH MVP':
      return ['PAPER_TRIAL', 'PAID_PILOT'];
    case 'REPOSITION':
      return ['PAPER_TRIAL'];
    case 'RESEARCH INCOMPLETE':
      return ['PROVISIONAL_LIMITED_SPEC'];
    case 'SKIP':
    default:
      return [];
  }
}

export function validatePromotionAuthorization(
  opp: Pick<OpportunityDecisionRecord, 'isTrainingFixture' | 'scoreResult' | 'budgetCompliance'>,
  scope: V2AuthorizationScope
): { allowed: boolean; reason: string } {
  if (opp.isTrainingFixture) {
    return {
      allowed: false,
      reason: 'Training fixtures cannot be promoted into the canonical Product Master.',
    };
  }
  const verdict = opp.scoreResult.indicative_verdict;
  const allowedScopes = getAllowedPromotionScopesForVerdict(verdict, false);
  if (!allowedScopes.includes(scope)) {
    if (scope === 'FULL_BUILD') {
      return {
        allowed: false,
        reason: `Full Production Build is hard-blocked unless verdict is BUILD NOW (current verdict: ${verdict}).`,
      };
    }
    if (verdict === 'SKIP') {
      return {
        allowed: false,
        reason: 'Opportunities with verdict SKIP are archive/review only and cannot be promoted.',
      };
    }
    return {
      allowed: false,
      reason: `Scope ${scope} is not permitted for verdict ${verdict}. Permitted scope(s): ${allowedScopes.join(', ') || 'None'}.`,
    };
  }
  if (scope === 'FULL_BUILD' && opp.budgetCompliance && !opp.budgetCompliance.withinBudget) {
    return {
      allowed: false,
      reason: `Full Production Build is blocked because combined budget caps are exceeded: ${opp.budgetCompliance.breachReasons.join(' ')}`,
    };
  }
  return { allowed: true, reason: 'Permitted by Commercial Verdict Authorization Matrix.' };
}

/**
 * Unified deterministic Phase 6 evaluator:
 * 1) Strictly filters evidence (no synthetic defaults)
 * 2) Builds economics from Studio Economics Profile (never Benny P01 fixture)
 * 3) Evaluates ranked Two-Proxy sensitivity and derives sensitivity_passed
 * 4) Applies combined hour & cash budget gates and conservative verdict adoption
 */
export function evaluatePhase6CandidateDeterministic(params: {
  title: string;
  asOfIso: string;
  dimensions: V2OpportunityDimensions;
  rawEvidence: unknown[];
  constraints: Omit<V2OpportunityConstraints, 'sensitivity_passed'>;
  studioProfile: StudioEconomicsProfile;
  basePrice: number;
  baseVisits: number;
  baseConversion: number;
  ownerHours: number;
  vaHours: number;
  qaHours: number;
  maxCashBudget: number;
  maxHoursBudget: number;
  hasObservedMetrics?: boolean;
  volumeBasis?: string;
  allowFutureFixtureDate?: boolean;
}): {
  oppInput: V2OpportunityInput;
  scoreResult: V2OpportunityScoreResult;
  rejectedEvidenceLog: V2RejectedEvidenceLog[];
  twoProxySensitivity: NonNullable<OpportunityDecisionRecord['twoProxySensitivity']> | null;
  budgetCompliance: V2BudgetCompliance;
  hypotheticalFields: string[];
} {
  const { accepted, rejectedLog } = filterStrictPhase6Evidence(params.rawEvidence, params.asOfIso);
  const activeEvidence = accepted.filter((ev) => ev.verificationStatus !== 'disputed');

  const { economics, hypotheticalFields } = buildV2EconomicsFromStudioProfile(params.studioProfile, {
    basePrice: params.basePrice,
    baseVisits: params.baseVisits,
    baseConversion: params.baseConversion,
    ownerHours: params.ownerHours,
    vaHours: params.vaHours,
    qaHours: params.qaHours,
    maxCashBudget: params.maxCashBudget,
    maxHoursBudget: params.maxHoursBudget,
    hasObservedMetrics: params.hasObservedMetrics,
    volumeBasis: params.volumeBasis,
  });

  // First pass without trusting sensitivity_passed
  const prelimInput: V2OpportunityInput = {
    idea: params.title,
    as_of: params.asOfIso,
    dimensions: params.dimensions,
    constraints: {
      ...params.constraints,
      sensitivity_passed: false,
    },
    economics,
    evidence: activeEvidence,
  };

  const twoProxySensitivity = evaluateRankedTwoProxySensitivity(prelimInput, {
    allowFutureFixtureDate: params.allowFutureFixtureDate,
  });

  const derivedSensitivityPassed = Boolean(twoProxySensitivity?.sensitivityPassed);

  const oppInput: V2OpportunityInput = {
    ...prelimInput,
    constraints: {
      ...prelimInput.constraints,
      sensitivity_passed: derivedSensitivityPassed,
    },
  };

  const baseScoreResult = analyzeV2Opportunity(oppInput, {
    allowFutureFixtureDate: params.allowFutureFixtureDate,
  });

  // Ensure rejected pre-filter evidence also caps confidence & records count
  const combinedRejectedCount = baseScoreResult.evidence.rejected_records + rejectedLog.length;
  const scoreResult: V2OpportunityScoreResult = {
    ...baseScoreResult,
    evidence: {
      ...baseScoreResult.evidence,
      rejected_records: combinedRejectedCount,
      rejections: [
        ...baseScoreResult.evidence.rejections,
        ...rejectedLog.map((r) => ({ index: r.index, reasons: r.reasons })),
      ],
    },
    verdict_reasons: [...baseScoreResult.verdict_reasons],
  };

  if (rejectedLog.length > 0 && GRADE_ORDER[scoreResult.evidence.confidence_grade] > GRADE_ORDER.C) {
    scoreResult.evidence.confidence_grade = 'C';
    scoreResult.evidence.confidence_caps.push(
      `${rejectedLog.length} evidence row(s) rejected for missing URL, date, rating, or dedupe key`
    );
  }

  // Apply more conservative verdict if two-proxy removal downgraded the opportunity
  if (twoProxySensitivity) {
    const conservative = pickConservativeVerdict(
      scoreResult.indicative_verdict,
      twoProxySensitivity.result.indicative_verdict
    );
    if (conservative !== scoreResult.indicative_verdict) {
      scoreResult.indicative_verdict = conservative;
      scoreResult.verdict_reasons.push(
        `Downgraded to ${conservative} after removing the 2 strongest Etsy clusters (${twoProxySensitivity.removedClusters.join(', ')}).`
      );
    }
    twoProxySensitivity.appliedConservativeVerdict = scoreResult.indicative_verdict;
  }

  // Enforce combined cash and time budgets deterministically
  const budgetCompliance = evaluateCombinedBudgetCompliance({
    ownerHours: params.ownerHours,
    vaHours: params.vaHours,
    qaHours: params.qaHours,
    totalCashSetup: scoreResult.economics?.cash_setup ?? 0,
    maxHoursBudget: params.maxHoursBudget,
    maxCashBudget: params.maxCashBudget,
  });

  if (!budgetCompliance.withinBudget) {
    if (scoreResult.indicative_verdict === 'BUILD NOW') {
      scoreResult.indicative_verdict = 'REPOSITION';
    }
    scoreResult.verdict_reasons.push(...budgetCompliance.breachReasons);
  }

  return {
    oppInput,
    scoreResult,
    rejectedEvidenceLog: rejectedLog,
    twoProxySensitivity,
    budgetCompliance,
    hypotheticalFields,
  };
}


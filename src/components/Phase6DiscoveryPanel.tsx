import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  ExternalLink,
  FlaskConical,
  Loader2,
  Plus,
  RefreshCw,
  Scale,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  MetricSnapshot,
  OpportunityDecisionRecord,
  ProductMaster,
  ResearchEntry,
  ReuseAssessmentResult,
  StudioEconomicsProfile,
  V2AuthorizationScope,
  V2DimensionKey,
  V2EconomicsInput,
  V2EvidenceVerificationStatus,
  VaChecklistState,
} from '../types/phonics';
import {
  PHONICS_FAMILIES,
  PRODUCT_TYPES,
} from '../types/phonics';
import {
  analyzeV2Opportunity,
  computeReuseEfficiency,
  evaluateCombinedBudgetCompliance,
  evaluatePhase6CandidateDeterministic,
  evaluateRankedTwoProxySensitivity,
  getAllowedPromotionScopesForVerdict,
  runTwoProxyRemovalCheck,
  V2_DIMENSIONS,
  validatePromotionAuthorization,
} from '../lib/v2AnalyzerEngine';
import {
  authorizeAndPromoteOpportunity,
  saveOpportunityDecision,
  saveReuseAssessment,
  updateOpportunityEvidenceVerification,
} from '../lib/studioStore';

interface Phase6DiscoveryPanelProps {
  opportunities: OpportunityDecisionRecord[];
  reuseAssessments: ReuseAssessmentResult[];
  products: ProductMaster[];
  research: ResearchEntry[];
  metricsByProduct: Record<string, MetricSnapshot[]>;
  vaChecklistsBySpecId: Record<string, VaChecklistState>;
  studioEconomics: StudioEconomicsProfile;
  onOpenStudioEconomics: () => void;
  selectedOppId: string | null;
  onSelectOpp: (id: string) => void;
  onOpenSpecForOpportunity: (opp: OpportunityDecisionRecord) => void;
  onLoadBennyFixture: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const DIM_LABELS: Record<V2DimensionKey, string> = {
  buyer_problem: 'Buyer Problem Urgency (15%)',
  etsy_demand: 'Etsy Commercial Demand (20%)',
  market_whitespace: 'Market Whitespace (20%)',
  discovery_fit: 'Discovery & AEO Fit (10%)',
  unit_economics: 'Unit Economics & Payback (20%)',
  differentiation: 'Differentiation vs Free (10%)',
  portfolio_fit: 'Portfolio & Execution Fit (5%)',
};

const STRESS_LABELS: Record<string, string> = {
  zero_sales: 'Zero sales (full loss test)',
  price_minus_20: 'Price -20%',
  conversion_half: 'Conversion 0.5x',
  double_setup: 'Setup cost 2x',
  extra_15pct_cost: 'Extra +15% order drag',
  quarter_displaced: '25% catalog cannibalization',
  combined: 'Combined (Price -15%, Conv 0.7x, Setup 1.25x)',
};

export function Phase6DiscoveryPanel({
  opportunities,
  reuseAssessments,
  products,
  research,
  metricsByProduct,
  vaChecklistsBySpecId,
  studioEconomics,
  onOpenStudioEconomics,
  selectedOppId,
  onSelectOpp,
  onOpenSpecForOpportunity,
  onLoadBennyFixture,
  onNotify,
}: Phase6DiscoveryPanelProps) {
  // Discovery form (initialized from editable Studio Economics Profile)
  const [focusQuery, setFocusQuery] = useState(
    'ending consonant sounds CVC printable game kindergarten parents'
  );
  const [buyerMarket, setBuyerMarket] = useState('US');
  const [sellerJurisdiction, setSellerJurisdiction] = useState(
    studioEconomics.sellerJurisdiction || 'US Etsy Payments (3.0% + $0.25 processing)'
  );
  const [maxCashBudget, setMaxCashBudget] = useState(String(studioEconomics.defaultMaxCashBudget));
  const [maxHoursBudget, setMaxHoursBudget] = useState(
    String(studioEconomics.defaultMaxHoursBudget)
  );
  const [discovering, setDiscovering] = useState(false);
  const [quotaNotice, setQuotaNotice] = useState<string | null>(null);
  const [citedSources, setCitedSources] = useState<Array<{ title: string; uri: string }>>([]);

  // Zero-AI Manual Opportunity & Evidence Scorer (always available, highlighted on 429)
  const [manualScorerOpen, setManualScorerOpen] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualFamily, setManualFamily] = useState<string>(PHONICS_FAMILIES[0]);
  const [manualType, setManualType] = useState<string>(PRODUCT_TYPES[0]);
  const [manualPromise, setManualPromise] = useState('');
  const [manualPrice, setManualPrice] = useState('4.50');
  const [manualVisits, setManualVisits] = useState('180');
  const [manualConv, setManualConv] = useState('0.03');
  const [manualOwnerHrs, setManualOwnerHrs] = useState('2.5');
  const [manualVaHrs, setManualVaHrs] = useState('3.0');
  const [manualQaHrs, setManualQaHrs] = useState('1.0');
  const [manualDims, setManualDims] = useState<Record<V2DimensionKey, string>>({
    buyer_problem: '7.5',
    etsy_demand: '7.0',
    market_whitespace: '7.5',
    discovery_fit: '7.5',
    unit_economics: '7.0',
    differentiation: '7.5',
    portfolio_fit: '8.0',
  });
  const [manualEvidenceRows, setManualEvidenceRows] = useState<
    Array<{
      platform: 'etsy' | 'tpt' | 'pinterest' | 'reddit' | 'quora' | 'free' | 'other';
      role: 'offer' | 'buyer' | 'pain' | 'alternative' | 'context' | 'measure';
      dedupe_key: string;
      url: string;
      observed_at: string;
      signal: 'supports' | 'contradicts' | 'neutral';
      fact: string;
      relevance: number;
      reliability: number;
      freshness: number;
    }>
  >([
    {
      platform: 'etsy',
      role: 'offer',
      dedupe_key: '',
      url: '',
      observed_at: new Date().toISOString().slice(0, 10),
      signal: 'supports',
      fact: '',
      relevance: 4,
      reliability: 4,
      freshness: 5,
    },
  ]);

  // Sub-view for selected opportunity
  const [detailTab, setDetailTab] = useState<
    'scorecard' | 'economics' | 'evidence' | 'funnel' | 'reuse' | 'authorize'
  >('scorecard');
  const [rejectedLogOpen, setRejectedLogOpen] = useState(false);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [showComparePanel, setShowComparePanel] = useState(false);
  const [scenarioPreview, setScenarioPreview] = useState<'low' | 'base' | 'high'>('base');
  const [showStressShocks, setShowStressShocks] = useState(false);

  const toggleCompareId = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) {
        onNotify('Compare up to 3 product ideas at once.', 'error');
        return prev;
      }
      return [...prev, id];
    });
  };

  const comparedOpps = useMemo(
    () =>
      compareIds
        .map((id) => opportunities.find((o) => o.id === id))
        .filter((o): o is OpportunityDecisionRecord => Boolean(o)),
    [compareIds, opportunities]
  );

  // Two-proxy removal interactive inputs
  const [proxyRemoveInput, setProxyRemoveInput] = useState('');
  const [revisedDemandInput, setRevisedDemandInput] = useState('5.5');

  // Scope authorization inputs
  const [authScope, setAuthScope] = useState<V2AuthorizationScope>('PAPER_TRIAL');
  const [authProvisional, setAuthProvisional] = useState(false);
  const [authMaxCash, setAuthMaxCash] = useState(String(studioEconomics.defaultMaxCashBudget));
  const [authMaxHours, setAuthMaxHours] = useState(String(studioEconomics.defaultMaxHoursBudget));
  const [authNotes, setAuthNotes] = useState('');

  // Separate Reuse Efficiency Calculator state
  const [reuseSourceName, setReuseSourceName] = useState('');
  const [reuseRevision, setReuseRevision] = useState('v1.0');
  const [reuseFormat, setReuseFormat] = useState('Mini-Game Adaptation');
  const [reuseRights, setReuseRights] = useState<'CLEARED' | 'UNKNOWN' | 'DENIED'>('UNKNOWN');
  const [reuseFreshHrs, setReuseFreshHrs] = useState('6');
  const [reuseAdaptHrs, setReuseAdaptHrs] = useState('4');
  const [reuseIncludesQa, setReuseIncludesQa] = useState(true);
  const [reuseNotes, setReuseNotes] = useState('');

  const selectedOpp = useMemo(
    () => opportunities.find((o) => o.id === selectedOppId) ?? opportunities[0] ?? null,
    [opportunities, selectedOppId]
  );

  // Keep authScope synced to first allowed scope when selected opportunity changes
  useEffect(() => {
    if (!selectedOpp) return;
    const allowed = getAllowedPromotionScopesForVerdict(
      selectedOpp.scoreResult.indicative_verdict,
      Boolean(selectedOpp.isTrainingFixture)
    );
    if (allowed.length > 0 && !allowed.includes(authScope)) {
      setAuthScope(allowed[0]);
    }
  }, [selectedOpp?.id, selectedOpp?.scoreResult.indicative_verdict]);

  // Calibrate historical effort from actual VA effort logs
  const historicalActualHours = useMemo(() => {
    const totals: number[] = [];
    Object.values(vaChecklistsBySpecId).forEach((chk) => {
      if (chk.effortLog.length > 0) {
        const sum = chk.effortLog.reduce((acc, e) => acc + (Number(e.actualHours) || 0), 0);
        if (sum > 0) totals.push(sum);
      }
    });
    if (totals.length === 0) return null;
    return Number((totals.reduce((a, b) => a + b, 0) / totals.length).toFixed(2));
  }, [vaChecklistsBySpecId]);

  const handleRunDiscovery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!focusQuery.trim() || discovering) return;
    setDiscovering(true);
    setQuotaNotice(null);
    try {
      const catalogContext = products.slice(0, 15).map((p) => ({
        code: p.productCode,
        name: p.name,
        family: p.family,
        type: p.productType,
        status: p.status,
        skill: p.education.phonicsSkill,
      }));
      const feedbackContext = research.slice(0, 15).map((r) => ({
        type: r.entryType,
        family: r.family,
        title: r.title,
        summary: r.summary.slice(0, 220),
      }));
      const metricsContext = Object.values(metricsByProduct)
        .flat()
        .slice(0, 15)
        .map((m) => ({
          period: m.periodLabel,
          views: m.views,
          orders: m.orders,
          conversionRate: m.conversionRate,
          revenue: m.revenue,
        }));

      const res = await fetch('/api/phase6/discover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          focusQuery: focusQuery.trim(),
          buyerMarket,
          sellerFeeJurisdiction: sellerJurisdiction,
          maxCashBudget: Number(maxCashBudget) || studioEconomics.defaultMaxCashBudget,
          maxHoursBudget: Number(maxHoursBudget) || studioEconomics.defaultMaxHoursBudget,
          studioEconomics,
          catalogContext,
          feedbackContext,
          metricsContext,
          reuseContext: reuseAssessments.slice(0, 8),
          historicalEffortHours: historicalActualHours,
        }),
      });
      const data = await res.json();
      if (res.status === 429 || data?.code === 'QUOTA_EXHAUSTED') {
        const msg =
          data?.error ||
          'Gemini API quota limit reached. Wait a minute and retry, or use the zero-AI Manual Opportunity & Evidence Scorer below.';
        setQuotaNotice(msg);
        setManualScorerOpen(true);
        onNotify('Gemini API quota reached — switched to zero-AI Manual Scorer option.', 'error');
        return;
      }
      if (!res.ok || !Array.isArray(data.opportunities)) {
        throw new Error(data?.error || 'Opportunity discovery failed.');
      }
      for (const opp of data.opportunities as OpportunityDecisionRecord[]) {
        saveOpportunityDecision(opp);
      }
      setCitedSources(Array.isArray(data.citedSources) ? data.citedSources : []);
      if (data.opportunities[0]) {
        onSelectOpp(data.opportunities[0].id);
        setDetailTab('scorecard');
      }
      onNotify(
        `Scored ${data.opportunities.length} finalist opportunity(s) deterministically using v2 rules.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to run Phase 6 discovery.', 'error');
    } finally {
      setDiscovering(false);
    }
  };

  const handleManualScoreSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualTitle.trim()) {
      onNotify('Enter an opportunity title before running manual v2 scoring.', 'error');
      return;
    }
    const asOfIso = new Date().toISOString().slice(0, 10);
    const evaluated = evaluatePhase6CandidateDeterministic({
      title: manualTitle.trim(),
      asOfIso,
      dimensions: {
        buyer_problem: Number(manualDims.buyer_problem) || 5,
        etsy_demand: Number(manualDims.etsy_demand) || 5,
        market_whitespace: Number(manualDims.market_whitespace) || 5,
        discovery_fit: Number(manualDims.discovery_fit) || 5,
        unit_economics: Number(manualDims.unit_economics) || 5,
        differentiation: Number(manualDims.differentiation) || 5,
        portfolio_fit: Number(manualDims.portfolio_fit) || 5,
      },
      rawEvidence: manualEvidenceRows
        .filter((r) => r.dedupe_key.trim() || r.url.trim() || r.fact.trim())
        .map((r) => ({
          ...r,
          verificationStatus: 'verified' as const,
        })),
      constraints: {
        fatal_issue: false,
        unresolved_contradictions: false,
        gap_reviewed: false,
        costs_reviewed: false,
        instruction_reviewed: false,
        rights_reviewed: false,
        scope_reviewed: false,
        volume_supported: false,
      },
      studioProfile: studioEconomics,
      basePrice: Math.max(0.5, Number(manualPrice) || 4.5),
      baseVisits: Math.max(10, Number(manualVisits) || 180),
      baseConversion: Math.max(0.002, Math.min(0.3, Number(manualConv) || 0.03)),
      ownerHours: Math.max(0.25, Number(manualOwnerHrs) || 2.5),
      vaHours: Math.max(0, Number(manualVaHrs) || 3),
      qaHours: Math.max(0, Number(manualQaHrs) || 1),
      maxCashBudget: Number(maxCashBudget) || studioEconomics.defaultMaxCashBudget,
      maxHoursBudget: Number(maxHoursBudget) || studioEconomics.defaultMaxHoursBudget,
    });

    const slug = manualTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 32);
    const id = `opp_manual_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const nowIso = new Date().toISOString();
    const record: OpportunityDecisionRecord = {
      id,
      version: 1,
      promotionKey: `manual_${slug || 'opp'}_${asOfIso}`,
      title: manualTitle.trim(),
      family: manualFamily,
      productType: manualType,
      buyerJob: 'Parents & K-1 Teachers looking for explicit phonics practice',
      learnerPrerequisite: 'Letter-sound correspondence established',
      headlinePromise: manualPromise.trim() || 'Manually scored phonics product opportunity',
      strongestReasonToBuy: manualPromise.trim() || 'Targeted printable practice with adult support.',
      strongestContraryOffer: 'Free single-skill phonics worksheets available online.',
      discoveryPhrase: manualTitle.trim(),
      priceHypothesis: `$${(Number(manualPrice) || 4.5).toFixed(2)}`,
      buyerMarket,
      sellerFeeJurisdiction: studioEconomics.sellerJurisdiction,
      deliveryFormat: 'Instant digital PDF download (A4 and US Letter)',
      decisionHorizonMonths: studioEconomics.decisionHorizonMonths || 6,
      status: 'SHORTLISTED',
      input: evaluated.oppInput,
      scoreResult: evaluated.scoreResult,
      rejectedEvidenceLog: evaluated.rejectedEvidenceLog,
      budgetCompliance: evaluated.budgetCompliance,
      economicsProvenance: {
        source: 'manual',
        sellerJurisdiction: studioEconomics.sellerJurisdiction,
        hypotheticalFields: evaluated.hypotheticalFields,
      },
      dimensionRationales: {
        buyer_problem: { reason: 'Manually entered owner assessment.', counterpoint: 'Validate via buyer reviews.' },
        etsy_demand: { reason: 'Manually entered Etsy demand estimate.', counterpoint: 'Subject to live Etsy evidence.' },
        market_whitespace: { reason: 'Manually entered whitespace rating.', counterpoint: 'Audit sibling listings.' },
        discovery_fit: { reason: 'Manually entered SEO/AEO fit.', counterpoint: 'Test query specificity.' },
        unit_economics: { reason: 'Deterministic v2 calculation from Studio Economics.', counterpoint: 'Verify actual CVR.' },
        differentiation: { reason: 'Manually entered differentiation vs free packs.', counterpoint: 'Prove clear paid value.' },
        portfolio_fit: { reason: 'Manually entered catalog alignment.', counterpoint: 'Watch sibling cannibalization.' },
      },
      competitorFeatureColumns: ['Decodable Scope', 'Answer Key', 'A4 + Letter'],
      competitorMatrix: [],
      ideationFunnel: [],
      signalSnapshot: {
        capturedAt: nowIso,
        catalogAdjacency: {
          status: products.length > 0 ? 'AVAILABLE' : 'UNKNOWN',
          summary: `${products.length} catalog records`,
        },
        publicResearch: {
          status: 'AVAILABLE',
          summary: 'Manual evidence entry (zero AI quota)',
          failedSearches: [],
        },
        customerFeedback: {
          status: research.length > 0 ? 'AVAILABLE' : 'UNKNOWN',
          summary: `${research.length} shared research notes`,
          count: research.length,
        },
        sellerMetrics: {
          status: 'UNKNOWN',
          summary: 'Manual scorer baseline',
        },
        assetReuse: {
          status: reuseAssessments.length > 0 ? 'AVAILABLE' : 'UNKNOWN',
          summary: `${reuseAssessments.length} reuse records`,
        },
      },
      twoProxySensitivity: evaluated.twoProxySensitivity,
      reversalCondition: 'Verify >=3 independent Etsy evidence rows and pass all 7 pre-build reviews.',
      authorization: null,
      linkedProductId: null,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    saveOpportunityDecision(record);
    onSelectOpp(record.id);
    setDetailTab('scorecard');
    setManualScorerOpen(false);
    setManualTitle('');
    setManualPromise('');
    onNotify(
      `Manually scored "${record.title}" deterministically: ${record.scoreResult.score_100.toFixed(2)}/100 (${record.scoreResult.indicative_verdict}).`
    );
  };

  const handleEconomicsEdit = (
    field: 'price' | 'visits' | 'conversion' | 'discount',
    scenario: 'low' | 'base' | 'high',
    rawVal: string
  ) => {
    if (!selectedOpp || !selectedOpp.input.economics) return;
    const num = Number(rawVal);
    if (!Number.isFinite(num) || num < 0) return;

    const nextEcon: V2EconomicsInput = {
      ...selectedOpp.input.economics,
      scenarios: {
        ...selectedOpp.input.economics.scenarios,
        [scenario]: {
          ...selectedOpp.input.economics.scenarios[scenario],
          [field]: num,
        },
      },
    };
    const nextInput = { ...selectedOpp.input, economics: nextEcon };
    const nextScore = analyzeV2Opportunity(nextInput, {
      allowFutureFixtureDate: Boolean(selectedOpp.isTrainingFixture),
    });
    const ownerHours = nextEcon.tasks
      .filter((t) => t.kind === 'owner')
      .reduce((s, t) => s + t.hours, 0);
    const vaHours = nextEcon.tasks
      .filter((t) => t.kind === 'paid' && !/qa/i.test(t.task))
      .reduce((s, t) => s + t.hours, 0);
    const qaHours = nextEcon.tasks
      .filter((t) => t.kind === 'paid' && /qa/i.test(t.task))
      .reduce((s, t) => s + t.hours, 0);
    const nextBudget = evaluateCombinedBudgetCompliance({
      ownerHours,
      vaHours,
      qaHours,
      totalCashSetup: nextScore.economics?.cash_setup ?? 0,
      maxHoursBudget:
        selectedOpp.budgetCompliance?.maxHoursBudget ?? studioEconomics.defaultMaxHoursBudget,
      maxCashBudget:
        selectedOpp.budgetCompliance?.maxCashBudget ?? studioEconomics.defaultMaxCashBudget,
    });
    if (!nextBudget.withinBudget && nextScore.indicative_verdict === 'BUILD NOW') {
      nextScore.indicative_verdict = 'REPOSITION';
      nextScore.verdict_reasons = [...nextScore.verdict_reasons, ...nextBudget.breachReasons];
    }
    saveOpportunityDecision({
      ...selectedOpp,
      priceHypothesis:
        scenario === 'base' && field === 'price'
          ? `$${num.toFixed(2)}`
          : selectedOpp.priceHypothesis,
      input: nextInput,
      scoreResult: nextScore,
      budgetCompliance: nextBudget,
    });
  };

  const handleRunTwoProxy = () => {
    if (!selectedOpp) return;
    const clusters = proxyRemoveInput
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const check =
      clusters.length > 0
        ? {
            ...runTwoProxyRemovalCheck(
              selectedOpp.input,
              clusters,
              Math.max(0, Math.min(10, Number(revisedDemandInput) || 5.5)),
              { allowFutureFixtureDate: Boolean(selectedOpp.isTrainingFixture) }
            ),
          }
        : evaluateRankedTwoProxySensitivity(selectedOpp.input, {
            allowFutureFixtureDate: Boolean(selectedOpp.isTrainingFixture),
          });

    if (!check) {
      onNotify('Need at least one accepted Etsy evidence cluster to run two-proxy removal.', 'error');
      return;
    }

    saveOpportunityDecision({
      ...selectedOpp,
      twoProxySensitivity: check,
    });
    onNotify(
      `Two-proxy removal re-score complete: ${check.result.score_100}/100 (${check.result.indicative_verdict}).`
    );
  };

  const handleEvidenceVerification = (index: number, status: V2EvidenceVerificationStatus) => {
    if (!selectedOpp) return;
    const updated = updateOpportunityEvidenceVerification(selectedOpp.id, index, status);
    if (updated) {
      onNotify(
        status === 'disputed'
          ? `Disputed evidence row #${index + 1} excluded — opportunity re-scored (${updated.scoreResult.score_100.toFixed(2)}/100, ${updated.scoreResult.indicative_verdict}).`
          : `Marked evidence row #${index + 1} as ${status.toUpperCase()}.`
      );
    }
  };

  const handleSaveReuse = (e: React.FormEvent) => {
    e.preventDefault();
    const res = computeReuseEfficiency({
      sourceProductName: reuseSourceName.trim() || 'Untitled Source Asset',
      sourceRevision: reuseRevision.trim() || 'v1.0',
      proposedFormat: reuseFormat.trim() || 'Adapted Printable',
      rightsCleared: reuseRights === 'CLEARED' ? true : reuseRights === 'DENIED' ? false : null,
      freshBuildHours: reuseFreshHrs ? Number(reuseFreshHrs) : null,
      adaptedBuildHours: reuseAdaptHrs ? Number(reuseAdaptHrs) : null,
      includesInspectionAndQa: reuseIncludesQa,
      notes: reuseNotes.trim(),
    });
    saveReuseAssessment(res);
    if (selectedOpp) {
      saveOpportunityDecision({ ...selectedOpp, reuseAssessment: res });
    }
    onNotify(
      res.withheldReason
        ? `Reuse score withheld: ${res.withheldReason}`
        : `Saved Reuse Assessment: ${res.hoursSaved}h saved (${res.reuseEfficiencyPct}% display).`
    );
  };

  const handleAuthorizePromote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedOpp) return;
    try {
      const result = authorizeAndPromoteOpportunity(selectedOpp.id, {
        scope: authScope,
        provisional: authProvisional,
        maxApprovedCash: Number(authMaxCash) || 25,
        maxApprovedHours: Number(authMaxHours) || 6,
        approver: 'Studio Owner',
        notes: authNotes,
      });
      onNotify(
        result.createdNewProduct
          ? `Authorized scope & promoted "${result.product.productCode}" into Product Master (IDEA).`
          : `Updated authorization on existing Product Master record "${result.product.productCode}" (idempotent).`
      );
      onOpenSpecForOpportunity(result.opportunity);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to authorize scope.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Discovery Launcher */}
      <form
        onSubmit={handleRunDiscovery}
        className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
              What should Phonics Planet create next?
            </h1>
            <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
              Research real Etsy buyer demand, test whether an idea will make money before building,
              and compare up to 3 ideas side by side.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
            <button
              type="button"
              onClick={() => setManualScorerOpen((v) => !v)}
              className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-[#B8421B]" />
              Evaluate my own idea
            </button>
            {opportunities.length >= 2 && (
              <button
                type="button"
                onClick={() => {
                  if (compareIds.length < 2) {
                    setCompareIds(opportunities.slice(0, Math.min(3, opportunities.length)).map((o) => o.id));
                  }
                  setShowComparePanel((v) => !v);
                }}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Scale className="w-3.5 h-3.5 text-[#B8421B]" />
                {showComparePanel ? 'Hide comparison' : `Compare ideas (${Math.max(compareIds.length, 0)})`}
              </button>
            )}
            <button
              type="button"
              onClick={onLoadBennyFixture}
              className="h-10 inline-flex items-center gap-1.5 px-3 text-xs font-medium text-[#57534E] bg-[#FAF8F5] border border-[#E7E5E4] hover:text-[#1C1917] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Sample example
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
          <div className="md:col-span-6">
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Phonics Skill / Buyer Pain Query
            </label>
            <input
              type="text"
              value={focusQuery}
              onChange={(e) => setFocusQuery(e.target.value)}
              placeholder="e.g., silent e reading practice parents kindergarten printable"
              className="w-full px-3 py-2 text-sm bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B8421B]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#57534E] mb-1">Buyer Market</label>
            <input
              type="text"
              value={buyerMarket}
              onChange={(e) => setBuyerMarket(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#57534E] mb-1">Max Cash ($)</label>
            <input
              type="number"
              min="5"
              step="1"
              value={maxCashBudget}
              onChange={(e) => setMaxCashBudget(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
            />
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-[#57534E] mb-1">Max Hours</label>
            <input
              type="number"
              min="2"
              step="0.5"
              value={maxHoursBudget}
              onChange={(e) => setMaxHoursBudget(e.target.value)}
              className="w-full px-3 py-2 text-sm font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <div className="text-xs text-[#78716C] space-y-0.5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Economics profile:{' '}
                <strong className="text-[#1C1917] font-medium">
                  {studioEconomics.sellerJurisdiction}
                </strong>{' '}
                (Owner ${studioEconomics.ownerHourlyRate}/h · VA ${studioEconomics.vaHourlyRate}/h ·
                Target ${studioEconomics.monthlyContributionTarget}/mo)
              </span>
              <button
                type="button"
                onClick={onOpenStudioEconomics}
                className="inline-flex items-center gap-1 text-[#B8421B] font-medium hover:underline cursor-pointer"
              >
                <SlidersHorizontal className="w-3 h-3" />
                Edit Studio Economics
              </button>
            </p>
            <p>
              Effort calibration:{' '}
              <span className="font-mono text-[#1C1917]">
                {historicalActualHours !== null
                  ? `${historicalActualHours}h avg actual from completed VA checklists`
                  : 'UNKNOWN (no logged builds yet)'}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setManualScorerOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Calculator className="w-3.5 h-3.5 text-[#B8421B]" />
              {manualScorerOpen ? 'Hide Manual Scorer' : 'Manual v2 Scorer (Zero AI)'}
            </button>
            <button
              type="submit"
              disabled={discovering || !focusQuery.trim()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
            >
              {discovering ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Searching &amp; Scoring v2...
                </>
              ) : (
                <>
                  <Search className="w-3.5 h-3.5" />
                  Run Live Phase 6 Discovery
                </>
              )}
            </button>
          </div>
        </div>
      </form>

      {/* Clean Gemini 429 Quota Recovery Notice */}
      {quotaNotice && (
        <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-[#1C1917]">
                Live AI Discovery Quota Reached (HTTP 429)
              </p>
              <p className="text-[#57534E] mt-0.5">{quotaNotice}</p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setManualScorerOpen(true)}
              className="px-3 py-1.5 font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer whitespace-nowrap"
            >
              Use Manual v2 Scorer
            </button>
            <button
              type="button"
              onClick={() => setQuotaNotice(null)}
              className="px-2.5 py-1.5 font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Zero-AI Manual Opportunity & Evidence Scorer */}
      {manualScorerOpen && (
        <form
          onSubmit={handleManualScoreSubmit}
          className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7E5E4]">
            <div>
              <p className="text-xs font-medium text-[#B8421B]">
                Zero-AI Deterministic Fallback · Exact v2 Engine
              </p>
              <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Manual Opportunity &amp; Evidence Scorer
              </h3>
            </div>
            <span className="font-mono text-[11px] text-[#78716C]">
              Uses active Studio Economics Profile · No Gemini quota required
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-[#57534E] mb-1">Opportunity Title</label>
              <input
                type="text"
                value={manualTitle}
                onChange={(e) => setManualTitle(e.target.value)}
                placeholder="e.g., CVC Short-A Decodable Spin & Read Pack"
                className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Phonics Family</label>
              <select
                value={manualFamily}
                onChange={(e) => setManualFamily(e.target.value)}
                className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
              >
                {PHONICS_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Product Type</label>
              <select
                value={manualType}
                onChange={(e) => setManualType(e.target.value)}
                className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
              >
                {PRODUCT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[#57534E] mb-1">Headline Buyer Promise</label>
            <input
              type="text"
              value={manualPromise}
              onChange={(e) => setManualPromise(e.target.value)}
              placeholder="What specific phonics obstacle does this solve in 10 minutes?"
              className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
            <div>
              <label className="block text-[#57534E] mb-1">Base Price ($)</label>
              <input
                type="number"
                step="0.25"
                value={manualPrice}
                onChange={(e) => setManualPrice(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Base Visits/mo</label>
              <input
                type="number"
                step="10"
                value={manualVisits}
                onChange={(e) => setManualVisits(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Base Conv (0-1)</label>
              <input
                type="number"
                step="0.005"
                value={manualConv}
                onChange={(e) => setManualConv(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">Owner Hrs</label>
              <input
                type="number"
                step="0.25"
                value={manualOwnerHrs}
                onChange={(e) => setManualOwnerHrs(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">VA Hrs</label>
              <input
                type="number"
                step="0.25"
                value={manualVaHrs}
                onChange={(e) => setManualVaHrs(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
              />
            </div>
            <div>
              <label className="block text-[#57534E] mb-1">QA Hrs</label>
              <input
                type="number"
                step="0.25"
                value={manualQaHrs}
                onChange={(e) => setManualQaHrs(e.target.value)}
                className="w-full px-2.5 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
              />
            </div>
          </div>

          {/* 7 Dimension Ratings */}
          <div>
            <p className="font-semibold text-[#1C1917] mb-2">7 Rubric Dimension Ratings (0–10)</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2">
              {(Object.keys(V2_DIMENSIONS) as V2DimensionKey[]).map((key) => (
                <div key={key}>
                  <label className="block text-[11px] text-[#78716C] truncate mb-1" title={DIM_LABELS[key]}>
                    {key.replace('_', ' ')}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="10"
                    step="0.5"
                    value={manualDims[key]}
                    onChange={(e) => setManualDims((prev) => ({ ...prev, [key]: e.target.value }))}
                    className="w-full px-2 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-md"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Strict Verifiable Evidence Rows */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <p className="font-semibold text-[#1C1917]">
                Observed Evidence Rows (Strict URL, Date, Rating &amp; Dedupe Key Checked)
              </p>
              <button
                type="button"
                onClick={() =>
                  setManualEvidenceRows((prev) => [
                    ...prev,
                    {
                      platform: 'etsy',
                      role: 'offer',
                      dedupe_key: '',
                      url: '',
                      observed_at: new Date().toISOString().slice(0, 10),
                      signal: 'supports',
                      fact: '',
                      relevance: 4,
                      reliability: 4,
                      freshness: 5,
                    },
                  ])
                }
                className="inline-flex items-center gap-1 text-[#B8421B] font-medium hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Evidence Row
              </button>
            </div>
            {manualEvidenceRows.map((row, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-2.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
              >
                <select
                  value={row.platform}
                  onChange={(e) =>
                    setManualEvidenceRows((prev) =>
                      prev.map((r, i) =>
                        i === idx ? { ...r, platform: e.target.value as typeof row.platform } : r
                      )
                    )
                  }
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-[#E7E5E4] rounded"
                >
                  <option value="etsy">etsy</option>
                  <option value="tpt">tpt</option>
                  <option value="reddit">reddit</option>
                  <option value="pinterest">pinterest</option>
                  <option value="free">free</option>
                  <option value="other">other</option>
                </select>
                <input
                  type="text"
                  value={row.dedupe_key}
                  onChange={(e) =>
                    setManualEvidenceRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, dedupe_key: e.target.value } : r))
                    )
                  }
                  placeholder="Shop/Seller Name"
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-[#E7E5E4] rounded"
                />
                <input
                  type="url"
                  value={row.url}
                  onChange={(e) =>
                    setManualEvidenceRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, url: e.target.value } : r))
                    )
                  }
                  placeholder="https://www.etsy.com/listing/..."
                  className="sm:col-span-3 px-2 py-1.5 bg-white border border-[#E7E5E4] rounded font-mono"
                />
                <input
                  type="date"
                  value={row.observed_at}
                  onChange={(e) =>
                    setManualEvidenceRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, observed_at: e.target.value } : r))
                    )
                  }
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-[#E7E5E4] rounded font-mono"
                />
                <input
                  type="text"
                  value={row.fact}
                  onChange={(e) =>
                    setManualEvidenceRows((prev) =>
                      prev.map((r, i) => (i === idx ? { ...r, fact: e.target.value } : r))
                    )
                  }
                  placeholder="Observed price, reviews, or gap..."
                  className="sm:col-span-2 px-2 py-1.5 bg-white border border-[#E7E5E4] rounded"
                />
                <button
                  type="button"
                  onClick={() =>
                    setManualEvidenceRows((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="sm:col-span-1 flex items-center justify-center text-[#78716C] hover:text-[#B91C1C] cursor-pointer"
                  aria-label="Remove evidence row"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E7E5E4]">
            <button
              type="button"
              onClick={() => setManualScorerOpen(false)}
              className="px-3 py-2 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
            >
              <Calculator className="w-3.5 h-3.5" />
              Score &amp; Save Opportunity Deterministically
            </button>
          </div>
        </form>
      )}

      {/* Optional Side-by-Side Comparison of up to 3 Ideas */}
      {showComparePanel && comparedOpps.length >= 2 && (
        <section className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
          <div className="px-5 py-4 border-b border-[#E7E5E4] flex items-center justify-between gap-3">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Side-by-Side Idea Comparison ({comparedOpps.length} of 3)
              </h2>
              <p className="text-xs text-[#78716C]">
                Compare profitability, break-even effort, and evidence confidence before choosing
                what to build next.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowComparePanel(false)}
              className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-[#78716C]">
                  <th className="py-3 px-5 font-medium w-44">Metric</th>
                  {comparedOpps.map((o) => (
                    <th key={o.id} className="py-3 px-4 font-semibold text-[#1C1917]">
                      {o.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4]">
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Decision</td>
                  {comparedOpps.map((o) => (
                    <td key={o.id} className="py-2.5 px-4 font-semibold text-[#B8421B]">
                      {o.scoreResult.indicative_verdict}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Opportunity Score</td>
                  {comparedOpps.map((o) => (
                    <td key={o.id} className="py-2.5 px-4 font-mono tabular-nums font-semibold text-[#1C1917]">
                      {o.scoreResult.score_100.toFixed(1)}/100 · Grade {o.scoreResult.evidence.confidence_grade}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Profit per sale (Expected)</td>
                  {comparedOpps.map((o) => (
                    <td key={o.id} className="py-2.5 px-4 font-mono tabular-nums text-[#1C1917]">
                      {o.scoreResult.economics
                        ? `$${o.scoreResult.economics.scenarios.base.unit_contribution.toFixed(2)}`
                        : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Break-even sales</td>
                  {comparedOpps.map((o) => (
                    <td key={o.id} className="py-2.5 px-4 font-mono tabular-nums text-[#1C1917]">
                      {o.scoreResult.economics?.scenarios.base.break_even_orders ?? '—'} orders
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Est. 6-month profit (Expected)</td>
                  {comparedOpps.map((o) => {
                    const prof = o.scoreResult.economics?.scenarios.base.horizon_profit ?? null;
                    return (
                      <td
                        key={o.id}
                        className={`py-2.5 px-4 font-mono tabular-nums font-semibold ${
                          prof !== null && prof >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                        }`}
                      >
                        {prof !== null ? `$${prof.toFixed(2)}` : '—'}
                      </td>
                    );
                  })}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Total build cost (cash + time)</td>
                  {comparedOpps.map((o) => (
                    <td key={o.id} className="py-2.5 px-4 font-mono tabular-nums text-[#1C1917]">
                      {o.scoreResult.economics
                        ? `$${o.scoreResult.economics.scenarios.base.build_cost.toFixed(2)} (${o.scoreResult.economics.build_hours}h)`
                        : '—'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-5 text-[#57534E]">Max loss if zero sales</td>
                  {comparedOpps.map((o) => (
                    <td key={o.id} className="py-2.5 px-4 font-mono tabular-nums text-[#B91C1C]">
                      {o.scoreResult.economics?.stress?.zero_sales
                        ? `$${o.scoreResult.economics.stress.zero_sales.horizon_profit.toFixed(2)}`
                        : '—'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Ranked Opportunity Queue + Selected Inspector */}
      {opportunities.length === 0 ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 text-center">
          <Compass className="w-7 h-7 text-[#78716C] mx-auto mb-3" />
          <h3 className="font-editorial text-xl font-semibold text-[#1C1917] mb-1.5">
            No Product Ideas Scored Yet
          </h3>
          <p className="text-sm text-[#57534E] max-w-lg mx-auto mb-5">
            Search for a phonics skill above to discover opportunities, click &ldquo;Evaluate my
            own idea&rdquo; to test your own concept, or load the sample example to explore how the
            scorecard works.
          </p>
          <button
            type="button"
            onClick={onLoadBennyFixture}
            className="h-10 inline-flex items-center gap-2 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
          >
            <FlaskConical className="w-3.5 h-3.5" />
            Load Sample Example (Benny P01)
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Ranked Queue with Compare Selection */}
          <div className="@[760px]:col-span-4 bg-white border border-[#E7E5E4] rounded-xl overflow-hidden min-w-0">
            <div className="px-4 py-3 border-b border-[#E7E5E4] flex items-center justify-between">
              <span className="text-xs font-semibold text-[#1C1917]">
                Product Ideas ({opportunities.length})
              </span>
              <span className="text-xs font-mono text-[#78716C]">Score · Grade</span>
            </div>
            <div className="divide-y divide-[#E7E5E4]">
              {opportunities.map((opp) => {
                const active = selectedOpp?.id === opp.id;
                const checked = compareIds.includes(opp.id);
                return (
                  <div
                    key={opp.id}
                    className={`px-4 py-3.5 transition-colors flex items-start gap-2.5 ${
                      active ? 'bg-[#FAF8F5]' : 'hover:bg-[#FAF8F5]/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCompareId(opp.id)}
                      aria-label={`Compare ${opp.title}`}
                      className="mt-1 shrink-0 cursor-pointer"
                    />
                    <button
                      type="button"
                      onClick={() => onSelectOpp(opp.id)}
                      className="flex-1 min-w-0 text-left cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-[#1C1917] leading-snug">
                          {opp.title}
                        </p>
                        <span className="font-mono tabular-nums text-sm font-semibold text-[#B8421B] shrink-0">
                          {opp.scoreResult.score_100.toFixed(1)}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#57534E]">
                        <span className="truncate">
                          {opp.isTrainingFixture ? 'SAMPLE · ' : ''}
                          {opp.scoreResult.indicative_verdict}
                        </span>
                        <span className="font-mono text-[#1C1917] shrink-0">
                          Grade {opp.scoreResult.evidence.confidence_grade}
                        </span>
                      </div>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right Workspace: Selected Opportunity Details */}
          {selectedOpp && (
            <div className="@[760px]:col-span-8 space-y-4 min-w-0">
              {/* Summary Strip */}
              <div className="bg-white border border-[#E7E5E4] rounded-xl p-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 border-b border-[#E7E5E4]">
                  <div>
                    <div className="flex items-center gap-2 text-xs font-mono text-[#78716C] mb-1">
                      <span>{selectedOpp.family}</span>
                      <span>·</span>
                      <span>{selectedOpp.productType}</span>
                      {selectedOpp.isTrainingFixture && (
                        <>
                          <span>·</span>
                          <span className="font-semibold text-[#B8421B]">
                            INTERNAL TRAINING FIXTURE
                          </span>
                        </>
                      )}
                    </div>
                    <h3 className="font-editorial text-2xl font-semibold text-[#1C1917]">
                      {selectedOpp.title}
                    </h3>
                    <p className="text-sm text-[#57534E] mt-1">{selectedOpp.headlinePromise}</p>
                  </div>
                  <div className="text-left sm:text-right shrink-0">
                    <div className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
                      {selectedOpp.scoreResult.score_100.toFixed(2)}
                      <span className="text-xs text-[#78716C] font-normal"> / 100</span>
                    </div>
                    <p className="text-xs font-semibold text-[#B8421B]">
                      {selectedOpp.scoreResult.indicative_verdict}
                    </p>
                    <p className="text-xs font-mono text-[#57534E]">
                      Confidence {selectedOpp.scoreResult.evidence.confidence_grade} (
                      {selectedOpp.scoreResult.evidence.confidence_points_out_of_100}/100)
                    </p>
                  </div>
                </div>

                {/* 5-Stream Signal Snapshot Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-4 text-xs">
                  {(
                    [
                      ['Catalog', selectedOpp.signalSnapshot.catalogAdjacency.status],
                      ['Public Web', selectedOpp.signalSnapshot.publicResearch.status],
                      ['Feedback', selectedOpp.signalSnapshot.customerFeedback.status],
                      ['Seller Metrics', selectedOpp.signalSnapshot.sellerMetrics.status],
                      ['Asset Reuse', selectedOpp.signalSnapshot.assetReuse.status],
                    ] as const
                  ).map(([lbl, st]) => (
                    <div
                      key={lbl}
                      className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]"
                    >
                      <p className="text-[11px] text-[#78716C]">{lbl}</p>
                      <p
                        className={`font-mono font-semibold mt-0.5 ${
                          st === 'AVAILABLE' ? 'text-[#15803D]' : 'text-[#57534E]'
                        }`}
                      >
                        {st}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Plain-Language Sub-Tabs */}
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg mt-4">
                  {(
                    [
                      ['scorecard', 'Overview'],
                      ['economics', 'Will it make money?'],
                      ['evidence', `Is there demand? (${selectedOpp.scoreResult.evidence.accepted_records})`],
                      ['funnel', `All Ideas (${selectedOpp.ideationFunnel.length})`],
                      ['reuse', 'Reuse Check'],
                      ['authorize', 'Next Step'],
                    ] as const
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setDetailTab(id)}
                      className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        detailTab === id
                          ? 'bg-white text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* TAB 1: SCORECARD & TWO-PROXY */}
              {detailTab === 'scorecard' && (
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-5">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                          <th className="py-2 pr-3 font-medium">Dimension</th>
                          <th className="py-2 px-2 font-medium text-right">Raw</th>
                          <th className="py-2 px-2 font-medium text-right">Capped</th>
                          <th className="py-2 px-2 font-medium text-right">Weighted</th>
                          <th className="py-2 pl-3 font-medium">Rationale &amp; Counterpoint</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E5E4]">
                        {(Object.keys(V2_DIMENSIONS) as V2DimensionKey[]).map((key) => {
                          const raw = selectedOpp.scoreResult.raw_dimensions[key];
                          const eff = selectedOpp.scoreResult.dimension_scores[key];
                          const contrib = selectedOpp.scoreResult.weighted_contributions[key];
                          const rat = selectedOpp.dimensionRationales[key];
                          return (
                            <tr key={key} className="align-top">
                              <td className="py-2.5 pr-3 font-medium text-[#1C1917] whitespace-nowrap">
                                {DIM_LABELS[key]}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#57534E]">
                                {raw.toFixed(1)}
                              </td>
                              <td
                                className={`py-2.5 px-2 text-right font-mono tabular-nums font-semibold ${
                                  eff < raw ? 'text-[#B8421B]' : 'text-[#1C1917]'
                                }`}
                              >
                                {eff.toFixed(1)}
                              </td>
                              <td className="py-2.5 px-2 text-right font-mono tabular-nums text-[#1C1917]">
                                {(contrib * 10).toFixed(2)}
                              </td>
                              <td className="py-2.5 pl-3 text-[#57534E]">
                                <p className="text-[#1C1917]">{rat?.reason}</p>
                                {rat?.counterpoint && (
                                  <p className="text-[#78716C] mt-0.5">
                                    Counterpoint: {rat.counterpoint}
                                  </p>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Active Caps & Missing Reviews */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#E7E5E4]">
                    <div>
                      <p className="text-xs font-semibold text-[#1C1917] mb-1.5">
                        Active Confidence &amp; Score Caps
                      </p>
                      {selectedOpp.scoreResult.evidence.confidence_caps.length === 0 ? (
                        <p className="text-xs text-[#15803D]">No caps active.</p>
                      ) : (
                        <ul className="space-y-1 text-xs text-[#57534E]">
                          {selectedOpp.scoreResult.evidence.confidence_caps.map((cap, idx) => (
                            <li key={idx} className="flex items-start gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0 mt-0.5" />
                              <span>{cap}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div>
                      <p className="text-xs font-semibold text-[#1C1917] mb-1.5">
                        Missing Pre-Build Reviews ({selectedOpp.scoreResult.missing_reviews.length})
                      </p>
                      <p className="text-xs text-[#57534E]">
                        {selectedOpp.scoreResult.missing_reviews.length > 0
                          ? selectedOpp.scoreResult.missing_reviews.join(', ')
                          : 'All 7 required pre-build reviews completed.'}
                      </p>
                      <p className="text-xs text-[#78716C] mt-2">
                        Reversal condition: {selectedOpp.reversalCondition}
                      </p>
                    </div>
                  </div>

                  {/* Combined Budget Compliance Banner */}
                  {selectedOpp.budgetCompliance && (
                    <div
                      className={`p-3.5 rounded-lg border text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                        selectedOpp.budgetCompliance.withinBudget
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
                      }`}
                    >
                      <div>
                        <p className="font-semibold">
                          Combined Budget Check:{' '}
                          {selectedOpp.budgetCompliance.withinBudget ? 'WITHIN BUDGET' : 'BUDGET BREACHED'}
                        </p>
                        <p className="mt-0.5 font-mono">
                          Combined Hours: {selectedOpp.budgetCompliance.combinedHours}h /{' '}
                          {selectedOpp.budgetCompliance.maxHoursBudget}h (Owner{' '}
                          {selectedOpp.budgetCompliance.ownerHours}h + VA{' '}
                          {selectedOpp.budgetCompliance.vaHours}h + QA{' '}
                          {selectedOpp.budgetCompliance.qaHours}h) · Cash Setup: $
                          {selectedOpp.budgetCompliance.totalCashSetup.toFixed(2)} / $
                          {selectedOpp.budgetCompliance.maxCashBudget.toFixed(2)}
                        </p>
                        {selectedOpp.budgetCompliance.breachReasons.length > 0 && (
                          <p className="mt-1">{selectedOpp.budgetCompliance.breachReasons.join(' ')}</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Two-Proxy Removal Sensitivity Check */}
                  <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <p className="text-xs font-semibold text-[#1C1917] flex items-center gap-1.5">
                          <Scale className="w-3.5 h-3.5 text-[#B8421B]" />
                          Strength-Ranked Two-Proxy Removal Fragility Check
                        </p>
                        <p className="text-xs text-[#57534E] mt-0.5">
                          Ranks Etsy clusters by evidence strength (reliability × relevance × freshness),
                          removes the 2 strongest proxies, and applies the more conservative verdict.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={handleRunTwoProxy}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                        Run Strength-Ranked Re-Score
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] text-[#78716C] mb-1">
                          Clusters to Remove (blank = auto-pick 2 strongest Etsy clusters)
                        </label>
                        <input
                          type="text"
                          value={proxyRemoveInput}
                          onChange={(e) => setProxyRemoveInput(e.target.value)}
                          placeholder={
                            selectedOpp.twoProxySensitivity?.removedClusters.join(', ') ||
                            'Auto-rank 2 strongest Etsy clusters'
                          }
                          className="w-full px-2.5 py-1.5 bg-white border border-[#E7E5E4] rounded-md text-[#1C1917]"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[#78716C] mb-1">
                          Revised Etsy Demand (0–10)
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="10"
                          step="0.5"
                          value={revisedDemandInput}
                          onChange={(e) => setRevisedDemandInput(e.target.value)}
                          className="w-full px-2.5 py-1.5 font-mono bg-white border border-[#E7E5E4] rounded-md text-[#1C1917]"
                        />
                      </div>
                    </div>

                    {selectedOpp.twoProxySensitivity && (
                      <div className="space-y-2.5 pt-2 border-t border-[#E7E5E4] text-xs">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="p-2.5 bg-white rounded-md border border-[#E7E5E4]">
                            <p className="text-[#78716C]">Original Baseline Run</p>
                            <p className="font-mono font-semibold text-[#1C1917] mt-0.5">
                              {selectedOpp.scoreResult.score_100.toFixed(2)}/100 ·{' '}
                              {selectedOpp.scoreResult.indicative_verdict}
                            </p>
                          </div>
                          <div className="p-2.5 bg-white rounded-md border border-[#E7E5E4]">
                            <p className="text-[#78716C]">
                              Removed [{selectedOpp.twoProxySensitivity.removedClusters.join(', ')}] ·
                              Demand {selectedOpp.twoProxySensitivity.revisedDemandScore}
                            </p>
                            <p
                              className={`font-mono font-semibold mt-0.5 ${
                                selectedOpp.twoProxySensitivity.verdictFlipped
                                  ? 'text-[#B8421B]'
                                  : 'text-[#15803D]'
                              }`}
                            >
                              {selectedOpp.twoProxySensitivity.result.score_100.toFixed(2)}/100 ·{' '}
                              {selectedOpp.twoProxySensitivity.result.indicative_verdict}
                              {selectedOpp.twoProxySensitivity.verdictFlipped
                                ? ' (VERDICT FLIPPED)'
                                : ' (STABLE)'}
                            </p>
                          </div>
                        </div>
                        {selectedOpp.twoProxySensitivity.rankedClusters &&
                          selectedOpp.twoProxySensitivity.rankedClusters.length > 0 && (
                            <p className="text-[11px] font-mono text-[#78716C]">
                              Cluster strength ranking:{' '}
                              {selectedOpp.twoProxySensitivity.rankedClusters
                                .slice(0, 5)
                                .map((c) => `${c.cluster} (${c.strengthScore})`)
                                .join(' · ')}
                            </p>
                          )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: WILL IT MAKE MONEY? (Interactive Profitability Summary + Editable Scenarios + Collapsible 7 Shocks) */}
              {detailTab === 'economics' && selectedOpp.scoreResult.economics && (() => {
                const econ = selectedOpp.scoreResult.economics!;
                const activeSc = econ.scenarios[scenarioPreview];
                const monthlyProfit = Number((activeSc.horizon_profit / 6).toFixed(2));
                const monthlyGoal = studioEconomics.monthlyContributionTarget || 300;
                const goalPct =
                  monthlyGoal > 0 ? Math.round((Math.max(0, monthlyProfit) / monthlyGoal) * 100) : 0;
                const monthlyOrders =
                  (selectedOpp.input.economics?.scenarios[scenarioPreview].visits ?? 0) *
                  (selectedOpp.input.economics?.scenarios[scenarioPreview].conversion ?? 0);
                const paybackMonths =
                  activeSc.break_even_orders && monthlyOrders > 0
                    ? `${(activeSc.break_even_orders / monthlyOrders).toFixed(1)} mo`
                    : 'Not reached';
                const zeroSalesLoss = econ.stress?.zero_sales?.horizon_profit ?? -activeSc.build_cost;

                return (
                  <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-5">
                    {selectedOpp.economicsProvenance && (
                      <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div>
                          <span className="font-semibold text-[#1C1917]">
                            Shop Economics Basis: {selectedOpp.economicsProvenance.sellerJurisdiction}
                          </span>
                          {selectedOpp.economicsProvenance.hypotheticalFields.length > 0 && (
                            <span className="ml-2 text-[#B45309]">
                              · {selectedOpp.economicsProvenance.hypotheticalFields.length} estimated
                              assumption(s)
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={onOpenStudioEconomics}
                          className="text-[#B8421B] font-medium hover:underline cursor-pointer"
                        >
                          Edit Shop Economics →
                        </button>
                      </div>
                    )}

                    {/* Scenario Switcher: Conservative / Expected / Optimistic */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                          Profitability Snapshot
                        </h3>
                        <p className="text-xs text-[#78716C]">
                          Switch scenarios to see how profit, payback, and target contribution hold
                          up.
                        </p>
                      </div>
                      <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg">
                        {(
                          [
                            ['low', 'Conservative'],
                            ['base', 'Expected'],
                            ['high', 'Optimistic'],
                          ] as const
                        ).map(([scKey, scLabel]) => (
                          <button
                            key={scKey}
                            type="button"
                            onClick={() => setScenarioPreview(scKey)}
                            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                              scenarioPreview === scKey
                                ? 'bg-white text-[#1C1917] shadow-xs'
                                : 'text-[#57534E] hover:text-[#1C1917]'
                            }`}
                          >
                            {scLabel}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Executive Shop-Owner Profitability Metrics */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 text-xs">
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                        <p className="text-[#78716C]">Profit per sale</p>
                        <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1917] mt-0.5">
                          ${activeSc.unit_contribution.toFixed(2)}
                        </p>
                      </div>
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                        <p className="text-[#78716C]">Break-even sales</p>
                        <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1917] mt-0.5">
                          {activeSc.break_even_orders ?? '∞'} orders
                        </p>
                      </div>
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                        <p className="text-[#78716C]">Development cost</p>
                        <p className="font-mono tabular-nums text-lg font-semibold text-[#1C1917] mt-0.5">
                          ${activeSc.build_cost.toFixed(2)}
                        </p>
                        <p className="text-[11px] text-[#78716C] mt-0.5">
                          ${econ.cash_setup.toFixed(0)} cash + {econ.build_hours}h time
                        </p>
                      </div>
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                        <p className="text-[#78716C]">Est. monthly profit</p>
                        <p
                          className={`font-mono tabular-nums text-lg font-semibold mt-0.5 ${
                            monthlyProfit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          ${monthlyProfit.toFixed(2)}
                        </p>
                        <p className="text-[11px] text-[#78716C] mt-0.5">
                          {goalPct}% of ${monthlyGoal} target
                        </p>
                      </div>
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                        <p className="text-[#78716C]">Payback period</p>
                        <p className="font-mono tabular-nums text-base font-semibold text-[#1C1917] mt-0.5">
                          {paybackMonths}
                        </p>
                      </div>
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                        <p className="text-[#78716C]">6-month net profit</p>
                        <p
                          className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                            activeSc.horizon_profit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                          }`}
                        >
                          ${activeSc.horizon_profit.toFixed(2)}
                        </p>
                      </div>
                      <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg sm:col-span-2">
                        <p className="text-[#78716C]">Worst-case loss if zero sales</p>
                        <p className="font-mono tabular-nums text-base font-semibold text-[#B91C1C] mt-0.5">
                          ${zeroSalesLoss.toFixed(2)}
                        </p>
                        <p className="text-[11px] text-[#78716C] mt-0.5">
                          Total cash setup + founder time at risk if the listing never sells
                        </p>
                      </div>
                    </div>

                    {/* Editable Scenario Assumptions Table */}
                    <div className="overflow-x-auto pt-2 border-t border-[#E7E5E4]">
                      <p className="text-xs font-semibold text-[#1C1917] mb-2">
                        Adjust Price, Monthly Visits, or Conversion Rate
                      </p>
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                            <th className="py-2 pr-3 font-medium">Scenario</th>
                            <th className="py-2 px-2 font-medium">Price ($)</th>
                            <th className="py-2 px-2 font-medium">Visits/mo</th>
                            <th className="py-2 px-2 font-medium">Conv. Rate</th>
                            <th className="py-2 px-2 font-medium text-right">Profit/sale</th>
                            <th className="py-2 px-2 font-medium text-right">Break-Even</th>
                            <th className="py-2 pl-2 font-medium text-right">6-Mo Profit</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E5E4] font-mono tabular-nums">
                          {(
                            [
                              ['low', 'Conservative'],
                              ['base', 'Expected'],
                              ['high', 'Optimistic'],
                            ] as const
                          ).map(([sc, scLabel]) => {
                            const res = econ.scenarios[sc];
                            const inp = selectedOpp.input.economics!.scenarios[sc];
                            return (
                              <tr key={sc}>
                                <td className="py-2.5 pr-3 font-sans font-semibold text-[#1C1917]">
                                  {scLabel}
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="0.25"
                                    value={inp.price}
                                    onChange={(e) => handleEconomicsEdit('price', sc, e.target.value)}
                                    className="w-20 px-2 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded text-[#1C1917]"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="5"
                                    value={inp.visits}
                                    onChange={(e) => handleEconomicsEdit('visits', sc, e.target.value)}
                                    className="w-20 px-2 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded text-[#1C1917]"
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <input
                                    type="number"
                                    step="0.005"
                                    value={inp.conversion}
                                    onChange={(e) =>
                                      handleEconomicsEdit('conversion', sc, e.target.value)
                                    }
                                    className="w-20 px-2 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded text-[#1C1917]"
                                  />
                                </td>
                                <td className="py-2.5 px-2 text-right text-[#1C1917]">
                                  ${res.unit_contribution.toFixed(2)}
                                </td>
                                <td className="py-2.5 px-2 text-right text-[#1C1917]">
                                  {res.break_even_orders ?? '∞'} orders
                                </td>
                                <td
                                  className={`py-2.5 pl-2 text-right font-semibold ${
                                    res.horizon_profit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                                  }`}
                                >
                                  ${res.horizon_profit.toFixed(2)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Collapsible Advanced 7 Stress Shocks */}
                    {econ.stress && (
                      <div className="pt-3 border-t border-[#E7E5E4]">
                        <button
                          type="button"
                          onClick={() => setShowStressShocks((v) => !v)}
                          className="w-full flex items-center justify-between text-xs font-semibold text-[#1C1917] cursor-pointer"
                        >
                          <span>Advanced downside stress tests (7 shocks)</span>
                          {showStressShocks ? (
                            <ChevronUp className="w-4 h-4 text-[#78716C]" />
                          ) : (
                            <ChevronDown className="w-4 h-4 text-[#78716C]" />
                          )}
                        </button>
                        {showStressShocks && (
                          <div className="overflow-x-auto mt-3">
                            <table className="w-full text-left text-xs border-collapse">
                              <thead>
                                <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                                  <th className="py-1.5 pr-3 font-medium">Stress Test</th>
                                  <th className="py-1.5 px-2 font-medium text-right">Profit/sale</th>
                                  <th className="py-1.5 px-2 font-medium text-right">Recovers 6 Mo</th>
                                  <th className="py-1.5 pl-2 font-medium text-right">6-Mo Profit</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-[#E7E5E4]">
                                {Object.entries(econ.stress).map(([k, st]) => (
                                  <tr key={k}>
                                    <td className="py-2 pr-3 text-[#1C1917]">
                                      {STRESS_LABELS[k] ?? k}
                                    </td>
                                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                                      ${st.unit_contribution.toFixed(2)}
                                    </td>
                                    <td className="py-2 px-2 text-right font-mono tabular-nums">
                                      {st.recovers_within_horizon ? 'YES' : 'NO'}
                                    </td>
                                    <td
                                      className={`py-2 pl-2 text-right font-mono tabular-nums font-semibold ${
                                        st.horizon_profit >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                                      }`}
                                    >
                                      ${st.horizon_profit.toFixed(2)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* TAB 3: EVIDENCE LEDGER & COMPETITOR MATRIX */}
              {detailTab === 'evidence' && (
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-5">
                  <div>
                    <h4 className="text-xs font-semibold uppercase tracking-wide text-[#57534E] mb-2.5">
                      Competitor Feature Matrix ({selectedOpp.competitorMatrix.length} rows)
                    </h4>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead>
                          <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                            <th className="py-2 pr-3 font-medium">Seller / Offer</th>
                            <th className="py-2 px-2 font-medium">Price</th>
                            {selectedOpp.competitorFeatureColumns.map((col) => (
                              <th key={col} className="py-2 px-2 font-medium text-center">
                                {col}
                              </th>
                            ))}
                            <th className="py-2 pl-2 font-medium">Missing / Weak</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E5E4]">
                          {selectedOpp.competitorMatrix.map((row, idx) => (
                            <tr key={idx}>
                              <td className="py-2 pr-3 font-medium text-[#1C1917]">
                                {row.sellerOrProduct}{' '}
                                <span className="text-[#78716C] font-mono">({row.platform})</span>
                              </td>
                              <td className="py-2 px-2 font-mono">{row.price}</td>
                              {selectedOpp.competitorFeatureColumns.map((col) => {
                                const val = row.features[col] ?? '?';
                                return (
                                  <td
                                    key={col}
                                    className={`py-2 px-2 text-center font-mono font-semibold ${
                                      val === 'Y'
                                        ? 'text-[#15803D]'
                                        : val === 'N'
                                          ? 'text-[#B91C1C]'
                                          : 'text-[#78716C]'
                                    }`}
                                  >
                                    {val}
                                  </td>
                                );
                              })}
                              <td className="py-2 pl-2 text-[#57534E]">{row.missingOrWeak}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#E7E5E4] space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-[#57534E]">
                        Source Evidence Verification Ledger (
                        {selectedOpp.scoreResult.evidence.accepted_records} accepted ·{' '}
                        {selectedOpp.scoreResult.evidence.rejected_records} rejected)
                      </h4>
                      <span className="text-[11px] text-[#78716C]">
                        Disputing an unverified source immediately excludes it and re-scores v2
                      </span>
                    </div>

                    <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
                      {(selectedOpp.input.evidence ?? []).map((ev, i) => {
                        const vStatus = ev.verificationStatus ?? 'unverified';
                        const hasUrl =
                          typeof ev.url === 'string' && /^https?:\/\//i.test(ev.url.trim());
                        return (
                          <div
                            key={i}
                            className={`p-3 rounded-lg border text-xs flex flex-col gap-2 ${
                              vStatus === 'disputed'
                                ? 'bg-[#FEF2F2] border-[#FECACA]'
                                : vStatus === 'verified'
                                  ? 'bg-[#F0FDF4] border-[#BBF7D0]'
                                  : 'bg-[#FAF8F5] border-[#E7E5E4]'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-mono font-semibold text-[#1C1917]">
                                    [{ev.platform}/{ev.role}] {ev.dedupe_key}
                                  </span>
                                  <span
                                    className={`font-mono ${
                                      ev.signal === 'contradicts'
                                        ? 'text-[#B91C1C]'
                                        : ev.signal === 'supports'
                                          ? 'text-[#15803D]'
                                          : 'text-[#78716C]'
                                    }`}
                                  >
                                    {ev.signal}
                                  </span>
                                  <span className="font-mono text-[11px] text-[#78716C]">
                                    · {ev.observed_at} · R{ev.relevance}/Rel{ev.reliability}/F
                                    {ev.freshness}
                                  </span>
                                </div>
                                <p className="text-[#57534E] mt-1">
                                  {ev.fact || 'Observed listing/discussion'}
                                </p>
                                {hasUrl ? (
                                  <a
                                    href={ev.url}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#B8421B] hover:underline mt-1 break-all"
                                  >
                                    <ExternalLink className="w-3 h-3 shrink-0" />
                                    {ev.url}
                                  </a>
                                ) : (
                                  <p className="text-[11px] text-[#B45309] mt-1">
                                    No direct URL attached (fixture or unlinked record)
                                  </p>
                                )}
                              </div>

                              {!selectedOpp.isTrainingFixture && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleEvidenceVerification(
                                        i,
                                        vStatus === 'verified' ? 'unverified' : 'verified'
                                      )
                                    }
                                    className={`px-2 py-1 rounded border font-medium cursor-pointer ${
                                      vStatus === 'verified'
                                        ? 'bg-[#15803D] text-white border-[#15803D]'
                                        : 'bg-white text-[#1C1917] border-[#E7E5E4] hover:border-[#15803D]'
                                    }`}
                                  >
                                    {vStatus === 'verified' ? 'Verified' : 'Verify'}
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleEvidenceVerification(
                                        i,
                                        vStatus === 'disputed' ? 'unverified' : 'disputed'
                                      )
                                    }
                                    className={`px-2 py-1 rounded border font-medium cursor-pointer ${
                                      vStatus === 'disputed'
                                        ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                        : 'bg-white text-[#57534E] border-[#E7E5E4] hover:border-[#B91C1C]'
                                    }`}
                                  >
                                    {vStatus === 'disputed' ? 'Disputed' : 'Dispute'}
                                  </button>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Expandable Rejected Evidence Audit Log */}
                    {selectedOpp.rejectedEvidenceLog &&
                      selectedOpp.rejectedEvidenceLog.length > 0 && (
                        <div className="pt-2 border-t border-[#E7E5E4]">
                          <button
                            type="button"
                            onClick={() => setRejectedLogOpen((v) => !v)}
                            className="w-full flex items-center justify-between text-xs font-semibold text-[#B91C1C] cursor-pointer py-1"
                          >
                            <span>
                              Rejected Evidence Audit Log ({selectedOpp.rejectedEvidenceLog.length}{' '}
                              row{selectedOpp.rejectedEvidenceLog.length === 1 ? '' : 's'} filtered
                              before scoring)
                            </span>
                            {rejectedLogOpen ? (
                              <ChevronUp className="w-4 h-4" />
                            ) : (
                              <ChevronDown className="w-4 h-4" />
                            )}
                          </button>
                          {rejectedLogOpen && (
                            <div className="mt-2 space-y-1.5">
                              {selectedOpp.rejectedEvidenceLog.map((rej, idx) => (
                                <div
                                  key={idx}
                                  className="p-2.5 bg-[#FEF2F2] border border-[#FECACA] rounded-md text-xs text-[#7F1D1D]"
                                >
                                  <p className="font-mono font-semibold">
                                    Row #{rej.index + 1} · {rej.dedupe_key || 'missing key'}
                                  </p>
                                  <p className="mt-0.5">{rej.reasons.join(' · ')}</p>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                    {citedSources.length > 0 && (
                      <div className="mt-3 pt-2 border-t border-[#E7E5E4] text-xs text-[#57534E]">
                        <p className="font-semibold text-[#1C1917] mb-1">Grounded Web Sources</p>
                        <ul className="space-y-0.5">
                          {citedSources.slice(0, 8).map((s, idx) => (
                            <li key={idx} className="truncate">
                              <a
                                href={s.uri}
                                target="_blank"
                                rel="noreferrer"
                                className="text-[#B8421B] hover:underline"
                              >
                                {s.title}
                              </a>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 4: 12+ IDEATION FUNNEL */}
              {detailTab === 'funnel' && (
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
                  {selectedOpp.funnelCompliance && (
                    <div
                      className={`p-3 rounded-lg border text-xs ${
                        selectedOpp.funnelCompliance.warnings.length === 0
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      <p className="font-semibold">
                        Funnel Breadth Check: {selectedOpp.funnelCompliance.mechanismCount}{' '}
                        mechanisms · Repair:{' '}
                        {selectedOpp.funnelCompliance.hasExistingRepair ? 'Yes' : 'Missing'} ·
                        No-Build:{' '}
                        {selectedOpp.funnelCompliance.hasNoBuildBaseline ? 'Yes' : 'Missing'} ·
                        Finalists: {selectedOpp.funnelCompliance.finalistCount}
                      </p>
                      {selectedOpp.funnelCompliance.warnings.length > 0 && (
                        <ul className="list-disc list-inside mt-1 space-y-0.5">
                          {selectedOpp.funnelCompliance.warnings.map((w, idx) => (
                            <li key={idx}>{w}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                  <p className="text-xs text-[#57534E]">
                    Includes existing-product repair, reuse candidate, original activities, and the
                    explicit no-build baseline across distinct learner stages/obstacles.
                  </p>
                  <div className="divide-y divide-[#E7E5E4]">
                    {selectedOpp.ideationFunnel.map((item) => (
                      <div key={item.id} className="py-3 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <p className="font-semibold text-[#1C1917]">
                            <span className="font-mono text-[#B8421B] mr-1.5">{item.id}</span>
                            {item.title}
                          </p>
                          <span className="font-mono text-[11px] text-[#57534E] shrink-0">
                            {item.category} · {item.disposition}
                          </span>
                        </div>
                        <p className="text-[#57534E] mt-1">
                          <strong>Stage / Obstacle:</strong> {item.learnerStage} — {item.obstacle}
                        </p>
                        <p className="text-[#57534E] mt-0.5">
                          <strong>Mechanism:</strong> {item.mechanism} · <strong>Disposition:</strong>{' '}
                          {item.dispositionReason}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB 5: SEPARATE RIGHTS-GATED REUSE EFFICIENCY CALCULATOR */}
              {detailTab === 'reuse' && (
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-4">
                  <div className="flex items-start gap-2.5">
                    <Calculator className="w-4 h-4 text-[#B8421B] mt-0.5 shrink-0" />
                    <div>
                      <h4 className="text-sm font-semibold text-[#1C1917]">
                        Separate Reuse Efficiency Calculator (Never Mixed into Commercial Score)
                      </h4>
                      <p className="text-xs text-[#57534E] mt-0.5">
                        Rights-gated: if asset rights are unverified or denied, reuse score is
                        strictly withheld. Signed hours saved shows negative values when adaptation
                        is slower than building fresh.
                      </p>
                    </div>
                  </div>

                  <form onSubmit={handleSaveReuse} className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                    <div>
                      <label className="block text-[#57534E] mb-1">Source Asset Name</label>
                      <input
                        type="text"
                        value={reuseSourceName}
                        onChange={(e) => setReuseSourceName(e.target.value)}
                        placeholder="e.g., PP-CVC-01 Short-A Word Cards"
                        className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#57534E] mb-1">Proposed Format</label>
                      <input
                        type="text"
                        value={reuseFormat}
                        onChange={(e) => setReuseFormat(e.target.value)}
                        className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#57534E] mb-1">Rights Clearance Status</label>
                      <select
                        value={reuseRights}
                        onChange={(e) =>
                          setReuseRights(e.target.value as 'CLEARED' | 'UNKNOWN' | 'DENIED')
                        }
                        className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      >
                        <option value="UNKNOWN">UNKNOWN (Withhold Reuse Score)</option>
                        <option value="CLEARED">CLEARED (Owned / Commercial License)</option>
                        <option value="DENIED">DENIED (Third-Party Restricted)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[#57534E] mb-1">Source Revision</label>
                      <input
                        type="text"
                        value={reuseRevision}
                        onChange={(e) => setReuseRevision(e.target.value)}
                        className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#57534E] mb-1">Fresh Build Hours</label>
                      <input
                        type="number"
                        step="0.5"
                        value={reuseFreshHrs}
                        onChange={(e) => setReuseFreshHrs(e.target.value)}
                        className="w-full px-2.5 py-2 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      />
                    </div>
                    <div>
                      <label className="block text-[#57534E] mb-1">
                        Adapted Build Hours (Incl. Audit + QA)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        value={reuseAdaptHrs}
                        onChange={(e) => setReuseAdaptHrs(e.target.value)}
                        className="w-full px-2.5 py-2 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      />
                    </div>
                    <div className="sm:col-span-2 flex items-center gap-2">
                      <input
                        id="reuse-qa-check"
                        type="checkbox"
                        checked={reuseIncludesQa}
                        onChange={(e) => setReuseIncludesQa(e.target.checked)}
                      />
                      <label htmlFor="reuse-qa-check" className="text-[#57534E]">
                        Adapted hours include source inspection, re-alignment, and independent QA
                      </label>
                    </div>
                    <div className="sm:col-span-2">
                      <input
                        type="text"
                        value={reuseNotes}
                        onChange={(e) => setReuseNotes(e.target.value)}
                        placeholder="Rights proof or adaptation notes..."
                        className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
                      >
                        Calculate &amp; Save Reuse Assessment
                      </button>
                    </div>
                  </form>

                  {reuseAssessments.length > 0 && (
                    <div className="pt-3 border-t border-[#E7E5E4] space-y-2">
                      {reuseAssessments.slice(0, 5).map((r) => (
                        <div
                          key={r.id}
                          className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] text-xs flex items-center justify-between gap-3"
                        >
                          <div>
                            <p className="font-semibold text-[#1C1917]">
                              {r.sourceProductName} ({r.sourceRevision}) → {r.proposedFormat}
                            </p>
                            <p className="text-[#57534E] mt-0.5">
                              {r.withheldReason
                                ? `WITHHELD: ${r.withheldReason}`
                                : `Signed hours saved: ${r.hoursSaved}h (Fresh ${r.freshBuildHours}h vs Adapted ${r.adaptedBuildHours}h)`}
                            </p>
                          </div>
                          <span className="font-mono font-semibold text-[#1C1917] shrink-0">
                            {r.reuseEfficiencyPct !== null ? `${r.reuseEfficiencyPct}%` : 'WITHHELD'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: SCOPE AUTHORIZATION & IDEMPOTENT PROMOTION */}
              {detailTab === 'authorize' && (
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-4">
                  {selectedOpp.isTrainingFixture ? (
                    <div className="p-4 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] text-xs text-[#57534E] space-y-2">
                      <p className="font-semibold text-[#1C1917] flex items-center gap-1.5">
                        <ShieldAlert className="w-4 h-4 text-[#B8421B]" />
                        Isolated Training Fixture — Promotion Disabled
                      </p>
                      <p>
                        Benny&apos;s Last-Letter Mail (P01) is an internal training and regression
                        fixture. It cannot be promoted into Product Master so your live catalog
                        stays clean. Switch to the Phase 2 Spec Factory tab to inspect its complete
                        non-visual specification and exports.
                      </p>
                      <button
                        type="button"
                        onClick={() => onOpenSpecForOpportunity(selectedOpp)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
                      >
                        Open Benny P01 in Spec Factory
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    (() => {
                      const allowedScopes = getAllowedPromotionScopesForVerdict(
                        selectedOpp.scoreResult.indicative_verdict,
                        false
                      );
                      const authCheck = validatePromotionAuthorization(selectedOpp, authScope);
                      return (
                        <form onSubmit={handleAuthorizePromote} className="space-y-4 text-xs">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <h4 className="text-sm font-semibold text-[#1C1917]">
                                Commercial Verdict Authorization Matrix &amp; Promotion
                              </h4>
                              <p className="text-[#57534E] mt-0.5">
                                Verdict:{' '}
                                <strong className="text-[#B8421B]">
                                  {selectedOpp.scoreResult.indicative_verdict}
                                </strong>{' '}
                                · Promotion Key:{' '}
                                <code className="font-mono">{selectedOpp.promotionKey}</code>
                                {selectedOpp.linkedProductId && (
                                  <span className="ml-2 text-[#15803D] font-semibold">
                                    · Linked to Product Master
                                  </span>
                                )}
                              </p>
                            </div>
                            {selectedOpp.linkedProductId && (
                              <button
                                type="button"
                                onClick={() => onOpenSpecForOpportunity(selectedOpp)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-[#B8421B] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
                              >
                                Open in Phase 2 Factory
                                <ArrowRight className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Explicit Policy Matrix Notice */}
                          <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] text-[#57534E] space-y-1">
                            <p className="font-semibold text-[#1C1917]">
                              Hard-Blocked Production Policy (No Override Bypass)
                            </p>
                            <p>
                              <strong>BUILD NOW</strong> → Paper Trial, Paid Pilot, Full Build ·{' '}
                              <strong>VALIDATE WITH MVP</strong> → Paper Trial, Paid Pilot ·{' '}
                              <strong>REPOSITION</strong> → Paper Trial only ·{' '}
                              <strong>RESEARCH INCOMPLETE</strong> → Provisional Limited Spec only ·{' '}
                              <strong>SKIP</strong> → Blocked (archive only).
                            </p>
                          </div>

                          {allowedScopes.length === 0 ? (
                            <div className="p-4 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] space-y-1">
                              <p className="font-semibold flex items-center gap-1.5">
                                <ShieldAlert className="w-4 h-4 shrink-0" />
                                Promotion Blocked — Verdict is {selectedOpp.scoreResult.indicative_verdict}
                              </p>
                              <p>{authCheck.reason}</p>
                            </div>
                          ) : (
                            <>
                              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                <div>
                                  <label className="block text-[#57534E] mb-1">Authorized Scope</label>
                                  <select
                                    value={authScope}
                                    onChange={(e) =>
                                      setAuthScope(e.target.value as V2AuthorizationScope)
                                    }
                                    className="w-full px-2.5 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                                  >
                                    <option
                                      value="PAPER_TRIAL"
                                      disabled={!allowedScopes.includes('PAPER_TRIAL')}
                                    >
                                      Paper Trial (MVP Test)
                                      {!allowedScopes.includes('PAPER_TRIAL') ? ' — Blocked' : ''}
                                    </option>
                                    <option
                                      value="PROVISIONAL_LIMITED_SPEC"
                                      disabled={!allowedScopes.includes('PROVISIONAL_LIMITED_SPEC')}
                                    >
                                      Provisional Limited Spec
                                      {!allowedScopes.includes('PROVISIONAL_LIMITED_SPEC')
                                        ? ' — Blocked'
                                        : ''}
                                    </option>
                                    <option
                                      value="PAID_PILOT"
                                      disabled={!allowedScopes.includes('PAID_PILOT')}
                                    >
                                      Paid Pilot (Capped)
                                      {!allowedScopes.includes('PAID_PILOT') ? ' — Blocked' : ''}
                                    </option>
                                    <option
                                      value="FULL_BUILD"
                                      disabled={!allowedScopes.includes('FULL_BUILD')}
                                    >
                                      Full Build
                                      {!allowedScopes.includes('FULL_BUILD')
                                        ? ' — Hard-Blocked (Requires BUILD NOW)'
                                        : ''}
                                    </option>
                                  </select>
                                </div>
                                <div>
                                  <label className="block text-[#57534E] mb-1">Max Approved Cash ($)</label>
                                  <input
                                    type="number"
                                    value={authMaxCash}
                                    onChange={(e) => setAuthMaxCash(e.target.value)}
                                    className="w-full px-2.5 py-2 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[#57534E] mb-1">Max Approved Hours</label>
                                  <input
                                    type="number"
                                    step="0.5"
                                    value={authMaxHours}
                                    onChange={(e) => setAuthMaxHours(e.target.value)}
                                    className="w-full px-2.5 py-2 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                                  />
                                </div>
                              </div>

                              {!authCheck.allowed && (
                                <div className="p-3 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C]">
                                  {authCheck.reason}
                                </div>
                              )}

                              <label className="flex items-center gap-2 text-[#57534E]">
                                <input
                                  type="checkbox"
                                  checked={authProvisional}
                                  onChange={(e) => setAuthProvisional(e.target.checked)}
                                />
                                Mark as PROVISIONAL (preserves real score/verdict without forging BUILD NOW)
                              </label>

                              <div>
                                <label className="block text-[#57534E] mb-1">Owner Authorization Note</label>
                                <textarea
                                  rows={2}
                                  value={authNotes}
                                  onChange={(e) => setAuthNotes(e.target.value)}
                                  placeholder="Why this scope is authorized and what stop-conditions apply..."
                                  className="w-full px-3 py-2 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-[#1C1917]"
                                />
                              </div>

                              <button
                                type="submit"
                                disabled={!authCheck.allowed}
                                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-40 rounded-lg cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                {selectedOpp.linkedProductId
                                  ? 'Update Scope & Open Spec Factory'
                                  : 'Authorize Scope & Promote to Product Master'}
                              </button>
                            </>
                          )}
                        </form>
                      );
                    })()
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

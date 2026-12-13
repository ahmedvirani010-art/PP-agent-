import {
  type ApprovalGateType,
  type ApprovalItem,
  type ApprovalStatus,
  type AssetsData,
  type ConfidenceLevel,
  createEmptyAssets,
  createEmptyEducation,
  createEmptyListing,
  type EducationProfile,
  type EtsyReviewReport,
  type EvidenceType,
  type ExperimentProposal,
  type ExperimentRecord,
  type ExperimentStatus,
  type ListingData,
  type MetricSnapshot,
  type OpportunityDecisionRecord,
  type PerfectScoreStep,
  type PolicyWatchCheckRecord,
  type PolicyWatchState,
  type ProductMaster,
  type ProductStatus,
  type ProposedPatch,
  type QaReviewRun,
  type RefreshCadence,
  type ResearchEntry,
  type ResearchEntryType,
  type ReuseAssessmentResult,
  type ReviewFinding,
  type ReviewRecommendation,
  type ReviewVerdict,
  type RewrittenEtsyListing,
  type SpecRevision,
  type StandardAlignment,
  type StudioEconomicsProfile,
  type V2EvidenceVerificationStatus,
  type V4AuditPayload,
  type VaBlockerItem,
  type VaChecklistState,
  type VaEffortLogEntry,
  type VersionHistoryEntry,
} from '../types/phonics';
import {
  computeNextMonthlyDueDate,
  ETSY_POLICY_BASELINE_DATE,
} from './etsyV4Engine';
import {
  checkV2Packet,
  computeSpecVersionHash,
  createDefaultStudioEconomicsProfile,
  evaluatePhase6CandidateDeterministic,
  mechanicallyRebuildAdultKeyItems,
  validatePromotionAuthorization,
} from './v2AnalyzerEngine';
import {
  createBennyP01OpportunityFixture,
  createBennyP01SpecFixture,
} from './bennyP01Fixture';

const STORAGE_KEY = 'phonics_planet_os_studio_v1';
const ETSY_SHOP_STORAGE_KEY = 'phonics_planet_etsy_shop_v1';
const SINGLE_USER_ID = 'studio-owner';

export function getSavedEtsyShop(): string {
  try {
    return typeof window !== 'undefined' ? window.localStorage.getItem(ETSY_SHOP_STORAGE_KEY) || '' : '';
  } catch {
    return '';
  }
}

export function setSavedEtsyShop(shopName: string): void {
  try {
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(ETSY_SHOP_STORAGE_KEY, shopName.trim());
    }
  } catch {
    // Ignore storage quota errors
  }
}

export interface StudioState {
  products: ProductMaster[];
  reviewsByProduct: Record<string, EtsyReviewReport[]>;
  metricsByProduct: Record<string, MetricSnapshot[]>;
  historyByProduct: Record<string, VersionHistoryEntry[]>;
  approvals: ApprovalItem[];
  research: ResearchEntry[];
  experiments: ExperimentRecord[];
  policyWatch: PolicyWatchState;
  studioEconomics: StudioEconomicsProfile;
  opportunityDecisions: OpportunityDecisionRecord[];
  reuseAssessments: ReuseAssessmentResult[];
  specRevisions: SpecRevision[];
  qaRuns: QaReviewRun[];
  vaChecklistsBySpecId: Record<string, VaChecklistState>;
}

function createDefaultPolicyWatch(): PolicyWatchState {
  return {
    baselineVerifiedDate: ETSY_POLICY_BASELINE_DATE,
    intervalDays: 30,
    lastCheckedAt: null,
    nextCheckDueAt: computeNextMonthlyDueDate(ETSY_POLICY_BASELINE_DATE, 30),
    baselineNotes:
      'Verified against 8 official Etsy policy & Seller Handbook pages (AI disclosure, prohibited functional instructions, Creativity Standards, Listing Images, Title/Tag/Media limits, Digital Delivery, Alt Text, and 2026 Listing Titles).',
    pendingCheckId: null,
    history: [],
  };
}

function createEmptyState(): StudioState {
  return {
    products: [],
    reviewsByProduct: {},
    metricsByProduct: {},
    historyByProduct: {},
    approvals: [],
    research: [],
    experiments: [],
    policyWatch: createDefaultPolicyWatch(),
    studioEconomics: createDefaultStudioEconomicsProfile(),
    opportunityDecisions: [],
    reuseAssessments: [],
    specRevisions: [],
    qaRuns: [],
    vaChecklistsBySpecId: {},
  };
}

function mergeStudioEconomics(raw: unknown): StudioEconomicsProfile {
  const defaults = createDefaultStudioEconomicsProfile();
  if (!raw || typeof raw !== 'object') return defaults;
  const candidate = raw as Partial<StudioEconomicsProfile>;
  return {
    ...defaults,
    ...candidate,
    provenance: {
      ...defaults.provenance,
      ...(candidate.provenance && typeof candidate.provenance === 'object'
        ? candidate.provenance
        : {}),
    },
  };
}

function loadStateFromStorage(): StudioState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<StudioState>;
    const defaultPw = createDefaultPolicyWatch();
    const pw =
      parsed.policyWatch && typeof parsed.policyWatch === 'object'
        ? {
            ...defaultPw,
            ...parsed.policyWatch,
            history: Array.isArray(parsed.policyWatch.history) ? parsed.policyWatch.history : [],
          }
        : defaultPw;
    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      reviewsByProduct:
        parsed.reviewsByProduct && typeof parsed.reviewsByProduct === 'object'
          ? parsed.reviewsByProduct
          : {},
      metricsByProduct:
        parsed.metricsByProduct && typeof parsed.metricsByProduct === 'object'
          ? parsed.metricsByProduct
          : {},
      historyByProduct:
        parsed.historyByProduct && typeof parsed.historyByProduct === 'object'
          ? parsed.historyByProduct
          : {},
      approvals: Array.isArray(parsed.approvals) ? parsed.approvals : [],
      research: Array.isArray(parsed.research) ? parsed.research : [],
      experiments: Array.isArray(parsed.experiments) ? parsed.experiments : [],
      policyWatch: pw,
      studioEconomics: mergeStudioEconomics(parsed.studioEconomics),
      opportunityDecisions: Array.isArray(parsed.opportunityDecisions)
        ? parsed.opportunityDecisions
        : [],
      reuseAssessments: Array.isArray(parsed.reuseAssessments) ? parsed.reuseAssessments : [],
      specRevisions: Array.isArray(parsed.specRevisions) ? parsed.specRevisions : [],
      qaRuns: Array.isArray(parsed.qaRuns) ? parsed.qaRuns : [],
      vaChecklistsBySpecId:
        parsed.vaChecklistsBySpecId && typeof parsed.vaChecklistsBySpecId === 'object'
          ? parsed.vaChecklistsBySpecId
          : {},
    };
  } catch {
    return createEmptyState();
  }
}

let state: StudioState = typeof window !== 'undefined' ? loadStateFromStorage() : createEmptyState();
const listeners = new Set<(next: StudioState) => void>();

function persistAndNotify(next: StudioState) {
  state = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist Phonics Planet OS workspace:', err);
  }
  listeners.forEach((fn) => fn(state));
}

export function getStudioState(): StudioState {
  return state;
}

export function subscribeStudioState(listener: (next: StudioState) => void): () => void {
  listeners.add(listener);
  listener(state);
  return () => {
    listeners.delete(listener);
  };
}

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function sanitizeProductCode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned.length >= 3 ? cleaned : `PP-${cleaned || 'PROD-001'}`;
}

export function sanitizeEducation(ed?: Partial<EducationProfile>): EducationProfile {
  const base = createEmptyEducation();
  return {
    learningObjective: clampString(ed?.learningObjective ?? base.learningObjective, 800),
    phonicsSkill: clampString(ed?.phonicsSkill ?? base.phonicsSkill, 200),
    prerequisites: clampString(ed?.prerequisites ?? base.prerequisites, 500),
    scope: clampString(ed?.scope ?? base.scope, 500),
    sequencePosition: clampString(ed?.sequencePosition ?? base.sequencePosition, 120),
    decodingSkills: clampString(ed?.decodingSkills ?? base.decodingSkills, 400),
    encodingSkills: clampString(ed?.encodingSkills ?? base.encodingSkills, 400),
    vocabularyConstraints: clampString(ed?.vocabularyConstraints ?? base.vocabularyConstraints, 500),
    heartWords: clampString(ed?.heartWords ?? base.heartWords, 400),
    difficultyLevel: clampString(ed?.difficultyLevel ?? base.difficultyLevel, 60),
  };
}

export function sanitizeListing(l?: Partial<ListingData>): ListingData {
  const base = createEmptyListing();
  const tags = Array.isArray(l?.etsyTags)
    ? l.etsyTags.map((t) => clampString(t, 20)).filter(Boolean).slice(0, 13)
    : [];
  const altTexts = Array.isArray(l?.etsyImageAltTexts)
    ? l.etsyImageAltTexts.map((t) => clampString(t, 250)).filter(Boolean).slice(0, 10)
    : [];
  const imgSeq = Array.isArray(l?.etsyImageSequence)
    ? l.etsyImageSequence.map((t) => clampString(t, 250)).filter(Boolean).slice(0, 10)
    : [];
  const keywords = Array.isArray(l?.keywords)
    ? l.keywords.map((t) => clampString(t, 80)).filter(Boolean).slice(0, 30)
    : [];

  return {
    etsyTitle: clampString(l?.etsyTitle ?? base.etsyTitle, 200),
    etsyDescription: clampString(l?.etsyDescription ?? base.etsyDescription, 12000),
    etsyTags: tags,
    etsyPrice: clampString(l?.etsyPrice ?? base.etsyPrice, 32),
    etsyAttributes: clampString(l?.etsyAttributes ?? base.etsyAttributes, 1000),
    etsyFaq: clampString(l?.etsyFaq ?? base.etsyFaq, 4000),
    etsyImageAltTexts: altTexts,
    etsyImageSequence: imgSeq,
    etsyUrl: clampString(l?.etsyUrl ?? base.etsyUrl, 500),
    tptTitle: clampString(l?.tptTitle ?? base.tptTitle, 200),
    websiteTitle: clampString(l?.websiteTitle ?? base.websiteTitle, 200),
    keywords,
    positioning: clampString(l?.positioning ?? base.positioning, 1500),
  };
}

export function sanitizeAssets(a?: Partial<AssetsData>): AssetsData {
  const base = createEmptyAssets();
  return {
    canvaUrl: clampString(a?.canvaUrl ?? base.canvaUrl, 500),
    pdfUrl: clampString(a?.pdfUrl ?? base.pdfUrl, 500),
    answerKeyUrl: clampString(a?.answerKeyUrl ?? base.answerKeyUrl, 500),
    previewPdfUrl: clampString(a?.previewPdfUrl ?? base.previewPdfUrl, 500),
    pinterestUrl: clampString(a?.pinterestUrl ?? base.pinterestUrl, 500),
    videoUrl: clampString(a?.videoUrl ?? base.videoUrl, 500),
    zipUrl: clampString(a?.zipUrl ?? base.zipUrl, 500),
    teacherGuideUrl: clampString(a?.teacherGuideUrl ?? base.teacherGuideUrl, 500),
    uploadedFileName: clampString(a?.uploadedFileName ?? base.uploadedFileName ?? '', 240),
    uploadedFileSummary: clampString(a?.uploadedFileSummary ?? base.uploadedFileSummary ?? '', 1200),
    uploadedAt: clampString(a?.uploadedAt ?? base.uploadedAt ?? '', 64),
  };
}

export function sanitizeStandards(items?: StandardAlignment[]): StandardAlignment[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 25).map((s) => ({
    jurisdiction: clampString(s.jurisdiction, 80),
    framework: clampString(s.framework, 100),
    grade: clampString(s.grade, 40),
    standardCode: clampString(s.standardCode, 80),
    standardText: clampString(s.standardText, 500),
    alignmentStrength:
      s.alignmentStrength === 'Direct' ||
      s.alignmentStrength === 'Supporting' ||
      s.alignmentStrength === 'Prerequisite'
        ? s.alignmentStrength
        : 'Direct',
    evidence: clampString(s.evidence, 500),
    verificationDate: clampString(s.verificationDate, 40),
  }));
}

function createHistoryRecord(
  productId: string,
  entry: {
    action: string;
    summary: string;
    fromStatus: string;
    toStatus: string;
    version: string;
    actorNote: string;
  }
): VersionHistoryEntry {
  return {
    id: makeSafeId('ver'),
    ownerId: SINGLE_USER_ID,
    productId,
    action: clampString(entry.action, 120),
    summary: clampString(entry.summary, 1000),
    fromStatus: clampString(entry.fromStatus, 40),
    toStatus: clampString(entry.toStatus, 40),
    version: clampString(entry.version, 32),
    actorNote: clampString(entry.actorNote, 1000),
    createdAt: new Date().toISOString(),
  };
}

export async function createProductMaster(input: {
  productCode: string;
  name: string;
  family: string;
  series?: string;
  productType: string;
  version?: string;
  status?: ProductStatus;
  targetAge?: string;
  grade?: string;
  audience?: string;
  education?: Partial<EducationProfile>;
  standards?: StandardAlignment[];
  listing?: Partial<ListingData>;
  assets?: Partial<AssetsData>;
}): Promise<ProductMaster> {
  const productId = makeSafeId('prod');
  const now = new Date().toISOString();
  const status: ProductStatus = input.status ?? 'LISTING_ASSETS_READY';
  const version = clampString(input.version || '1.0', 32) || '1.0';

  const product: ProductMaster = {
    id: productId,
    ownerId: SINGLE_USER_ID,
    productCode: sanitizeProductCode(input.productCode),
    name: clampString(input.name, 200) || 'Untitled Phonics Resource',
    family: clampString(input.family, 80) || 'CVC Short Vowels',
    series: clampString(input.series, 120),
    productType: clampString(input.productType, 80) || 'Worksheets',
    version,
    status,
    targetAge: clampString(input.targetAge, 40),
    grade: clampString(input.grade, 40),
    audience: clampString(input.audience || 'Teachers & Parents', 80),
    education: sanitizeEducation(input.education),
    standards: sanitizeStandards(input.standards),
    listing: sanitizeListing(input.listing),
    assets: sanitizeAssets(input.assets),
    latestReviewScore: null,
    latestReviewStatus: 'UNREVIEWED',
    latestReviewEarned: null,
    latestReviewAssessable: null,
    latestReviewCoveragePct: null,
    latestReviewPublishReady: null,
    createdAt: now,
    updatedAt: now,
  };

  const initialHistory = createHistoryRecord(productId, {
    action: 'PRODUCT_CREATED',
    summary: `Created canonical Product Master record ${product.productCode} (${product.name}).`,
    fromStatus: '',
    toStatus: status,
    version,
    actorNote: 'Initialized in Phonics Planet OS.',
  });

  persistAndNotify({
    ...state,
    products: [product, ...state.products],
    historyByProduct: {
      ...state.historyByProduct,
      [productId]: [initialHistory],
    },
  });

  return product;
}

export async function updateProductMaster(
  productId: string,
  updates: {
    productCode: string;
    name: string;
    family: string;
    series: string;
    productType: string;
    version: string;
    targetAge: string;
    grade: string;
    audience: string;
    education: EducationProfile;
    standards: StandardAlignment[];
    listing: ListingData;
    assets: AssetsData;
  }
): Promise<void> {
  const now = new Date().toISOString();
  const nextProducts = state.products.map((p) =>
    p.id === productId
      ? {
          ...p,
          productCode: sanitizeProductCode(updates.productCode),
          name: clampString(updates.name, 200),
          family: clampString(updates.family, 80),
          series: clampString(updates.series, 120),
          productType: clampString(updates.productType, 80),
          version: clampString(updates.version, 32) || '1.0',
          targetAge: clampString(updates.targetAge, 40),
          grade: clampString(updates.grade, 40),
          audience: clampString(updates.audience, 80),
          education: sanitizeEducation(updates.education),
          standards: sanitizeStandards(updates.standards),
          listing: sanitizeListing(updates.listing),
          assets: sanitizeAssets(updates.assets),
          updatedAt: now,
        }
      : p
  );
  persistAndNotify({ ...state, products: nextProducts });
}

export async function transitionProductStatus(
  product: ProductMaster,
  nextStatus: ProductStatus,
  note: string,
  nextVersion?: string
): Promise<void> {
  const now = new Date().toISOString();
  const version = clampString(nextVersion || product.version, 32) || product.version;

  const entry = createHistoryRecord(product.id, {
    action: 'STATUS_TRANSITION',
    summary: `State changed from ${product.status} to ${nextStatus}.`,
    fromStatus: product.status,
    toStatus: nextStatus,
    version,
    actorNote: clampString(note, 1000),
  });

  persistAndNotify({
    ...state,
    products: state.products.map((p) =>
      p.id === product.id ? { ...p, status: nextStatus, version, updatedAt: now } : p
    ),
    historyByProduct: {
      ...state.historyByProduct,
      [product.id]: [entry, ...(state.historyByProduct[product.id] ?? [])],
    },
  });
}

export async function deleteProductMaster(productId: string): Promise<void> {
  const { [productId]: _r, ...restReviews } = state.reviewsByProduct;
  const { [productId]: _m, ...restMetrics } = state.metricsByProduct;
  const { [productId]: _h, ...restHistory } = state.historyByProduct;
  persistAndNotify({
    ...state,
    products: state.products.filter((p) => p.id !== productId),
    reviewsByProduct: restReviews,
    metricsByProduct: restMetrics,
    historyByProduct: restHistory,
    approvals: state.approvals.filter((a) => a.productId !== productId),
    experiments: state.experiments.filter((e) => e.productId !== productId),
  });
}

export async function saveEtsyReviewReport(
  product: ProductMaster,
  syncedListing: ListingData,
  report: {
    overallScore: number | null;
    verdict: Exclude<ReviewVerdict, 'UNREVIEWED'>;
    criticalCount: number;
    majorCount: number;
    minorCount: number;
    pillarScores: { seo: number; educational: number; conversion: number; visual: number };
    summary: string;
    findings: ReviewFinding[];
    perfectScoreRoadmap?: PerfectScoreStep[];
    rewrittenListing: RewrittenEtsyListing;
    recommendations: ReviewRecommendation[];
    experimentProposal?: ExperimentProposal | null;
    v4?: V4AuditPayload;
    hadScreenshots: boolean;
    hadProductFile?: boolean;
    productFileName?: string;
    extractedFromEtsy?: boolean;
  }
): Promise<EtsyReviewReport> {
  const reviewId = makeSafeId('rev');
  const now = new Date().toISOString();
  const cleanListing = sanitizeListing(syncedListing);
  const v4Current = report.v4?.rubricScores?.current ?? null;
  const overallScore: number | null = v4Current
    ? v4Current.total_100 !== null
      ? Math.round(v4Current.total_100)
      : null
    : typeof report.overallScore === 'number' && Number.isFinite(report.overallScore)
      ? Math.max(0, Math.min(100, Math.round(report.overallScore)))
      : null;

  const savedReport: EtsyReviewReport = {
    id: reviewId,
    ownerId: SINGLE_USER_ID,
    productId: product.id,
    overallScore,
    verdict: report.verdict,
    criticalCount: Math.max(0, Math.min(100, report.criticalCount)),
    majorCount: Math.max(0, Math.min(100, report.majorCount)),
    minorCount: Math.max(0, Math.min(100, report.minorCount)),
    pillarScores: report.pillarScores,
    summary: clampString(report.summary, 2500) || 'AI Etsy Listing Review completed.',
    findings: report.findings.slice(0, 40),
    perfectScoreRoadmap: Array.isArray(report.perfectScoreRoadmap)
      ? report.perfectScoreRoadmap.slice(0, 20)
      : undefined,
    rewrittenListing: report.rewrittenListing,
    recommendations: report.recommendations.slice(0, 15),
    experimentProposal: report.experimentProposal ?? null,
    v4: report.v4,
    inputSnapshot: {
      etsyTitle: cleanListing.etsyTitle,
      etsyPrice: cleanListing.etsyPrice,
      tagCount: cleanListing.etsyTags.length,
      hadScreenshots: report.hadScreenshots,
      hadProductFile: Boolean(report.hadProductFile),
      productFileName: report.productFileName ? clampString(report.productFileName, 200) : undefined,
      extractedFromEtsy: Boolean(report.extractedFromEtsy),
    },
    createdAt: now,
  };

  const nextStatus: ProductStatus =
    report.verdict === 'CRITICAL_FAIL' && product.status === 'PUBLISHED'
      ? 'OPTIMIZATION_REQUIRED'
      : product.status;

  const scoreText =
    v4Current && v4Current.total_100 === null
      ? `Pending (${v4Current.earned}/${v4Current.assessable} assessable · ${v4Current.coveragePct}% coverage)`
      : overallScore !== null
        ? `${overallScore}/100`
        : 'Pending';

  const historyEntry = createHistoryRecord(product.id, {
    action: report.v4 ? 'AI_ETSY_REVIEW_V4' : 'AI_ETSY_REVIEW',
    summary: report.v4
      ? `Etsy v4.0 Audit: ${scoreText} · Publication: ${report.v4.statusLedger?.publicationReadiness ?? (report.v4.policyReadiness.publishReady ? 'Ready' : 'Blocked')} · Policy: ${report.v4.policyReadiness.status}.`
      : `AI Etsy Listing Review (${scoreText}, ${report.verdict}: ${report.criticalCount} critical, ${report.majorCount} major, ${report.minorCount} minor).`,
    fromStatus: product.status,
    toStatus: nextStatus,
    version: product.version,
    actorNote: report.hadProductFile
      ? `Included product-file policy audit (${report.productFileName || 'attached file'}).`
      : report.hadScreenshots
        ? 'Included listing screenshot visual audit.'
        : 'Copy, tags & v4.0 rubric audit.',
  });

  persistAndNotify({
    ...state,
    products: state.products.map((p) =>
      p.id === product.id
        ? {
            ...p,
            latestReviewScore: overallScore,
            latestReviewStatus: report.verdict,
            latestReviewEarned: v4Current ? v4Current.earned : overallScore,
            latestReviewAssessable: v4Current ? v4Current.assessable : overallScore !== null ? 100 : null,
            latestReviewCoveragePct: v4Current ? v4Current.coveragePct : overallScore !== null ? 100 : null,
            latestReviewPublishReady: report.v4
              ? Boolean(report.v4.policyReadiness.publishReady)
              : null,
            listing: cleanListing,
            status: nextStatus,
            updatedAt: now,
          }
        : p
    ),
    reviewsByProduct: {
      ...state.reviewsByProduct,
      [product.id]: [savedReport, ...(state.reviewsByProduct[product.id] ?? [])],
    },
    historyByProduct: {
      ...state.historyByProduct,
      [product.id]: [historyEntry, ...(state.historyByProduct[product.id] ?? [])],
    },
  });

  return savedReport;
}

export async function listProductSubcollections(productId: string): Promise<{
  reviews: EtsyReviewReport[];
  metrics: MetricSnapshot[];
  history: VersionHistoryEntry[];
}> {
  return {
    reviews: state.reviewsByProduct[productId] ?? [],
    metrics: state.metricsByProduct[productId] ?? [],
    history: state.historyByProduct[productId] ?? [],
  };
}

export async function addMetricSnapshot(
  productId: string,
  data: Omit<MetricSnapshot, 'id' | 'ownerId' | 'productId' | 'createdAt'>
): Promise<MetricSnapshot> {
  const snapshot: MetricSnapshot = {
    id: makeSafeId('met'),
    ownerId: SINGLE_USER_ID,
    productId,
    channel: data.channel,
    periodLabel: clampString(data.periodLabel, 80) || 'Last 30 Days',
    views: Math.max(0, Number(data.views) || 0),
    clicks: Math.max(0, Number(data.clicks) || 0),
    ctr: Math.max(0, Math.min(100, Number(data.ctr) || 0)),
    favorites: Math.max(0, Number(data.favorites) || 0),
    orders: Math.max(0, Number(data.orders) || 0),
    conversionRate: Math.max(0, Math.min(100, Number(data.conversionRate) || 0)),
    revenue: Math.max(0, Number(data.revenue) || 0),
    reviewsCount: Math.max(0, Number(data.reviewsCount) || 0),
    avgRating: Math.max(0, Math.min(5, Number(data.avgRating) || 0)),
    notes: clampString(data.notes, 1000),
    createdAt: new Date().toISOString(),
  };

  persistAndNotify({
    ...state,
    metricsByProduct: {
      ...state.metricsByProduct,
      [productId]: [snapshot, ...(state.metricsByProduct[productId] ?? [])],
    },
  });

  return snapshot;
}

export async function createApprovalItem(input: {
  productId: string;
  productCode: string;
  productName: string;
  gateType: ApprovalGateType;
  recommendation: string;
  why: string;
  evidence: string;
  evidenceType: EvidenceType;
  confidence: ConfidenceLevel;
  expectedImpact: string;
  action: string;
  proposedPatch?: ProposedPatch;
}): Promise<string> {
  const now = new Date().toISOString();
  const item: ApprovalItem = {
    id: makeSafeId('app'),
    ownerId: SINGLE_USER_ID,
    productId: input.productId,
    productCode: clampString(input.productCode, 64),
    productName: clampString(input.productName, 200),
    gateType: input.gateType,
    recommendation: clampString(input.recommendation, 500),
    why: clampString(input.why, 1200),
    evidence: clampString(input.evidence, 1500),
    evidenceType: input.evidenceType,
    confidence: input.confidence,
    expectedImpact: clampString(input.expectedImpact, 200),
    action: clampString(input.action, 500),
    proposedPatch: input.proposedPatch,
    status: 'PENDING',
    operatorNotes: '',
    createdAt: now,
    updatedAt: now,
  };

  persistAndNotify({
    ...state,
    approvals: [item, ...state.approvals],
  });
  return item.id;
}

export async function resolveApprovalItem(
  item: ApprovalItem,
  targetProduct: ProductMaster | undefined,
  decision: Exclude<ApprovalStatus, 'PENDING'>,
  operatorNotes: string,
  overridePatch?: ProposedPatch
): Promise<void> {
  const now = new Date().toISOString();
  const cleanNotes = clampString(operatorNotes, 1500);

  let nextProducts = state.products;
  let nextHistoryByProduct = state.historyByProduct;

  if (decision === 'APPROVED' && targetProduct) {
    const patch = overridePatch ?? item.proposedPatch;
    const hasListingChanges =
      patch &&
      (patch.etsyTitle !== undefined ||
        patch.etsyDescription !== undefined ||
        patch.etsyTags !== undefined ||
        patch.etsyAttributes !== undefined ||
        patch.etsyFaq !== undefined ||
        patch.etsyImageAltTexts !== undefined ||
        patch.etsyImageSequence !== undefined ||
        patch.etsyPrice !== undefined);

    let nextStatus: ProductStatus = targetProduct.status;
    if (patch?.targetStatus) {
      nextStatus = patch.targetStatus;
    } else if (item.gateType === 'GATE_1_PRODUCT') {
      nextStatus = 'APPROVED';
    } else if (item.gateType === 'GATE_2_PUBLISH') {
      nextStatus = 'PUBLISHED';
    }

    const nextListing = hasListingChanges
      ? sanitizeListing({
          ...targetProduct.listing,
          ...(patch?.etsyTitle !== undefined ? { etsyTitle: patch.etsyTitle } : {}),
          ...(patch?.etsyDescription !== undefined
            ? { etsyDescription: patch.etsyDescription }
            : {}),
          ...(patch?.etsyTags !== undefined ? { etsyTags: patch.etsyTags } : {}),
          ...(patch?.etsyAttributes !== undefined ? { etsyAttributes: patch.etsyAttributes } : {}),
          ...(patch?.etsyFaq !== undefined ? { etsyFaq: patch.etsyFaq } : {}),
          ...(patch?.etsyImageAltTexts !== undefined
            ? { etsyImageAltTexts: patch.etsyImageAltTexts }
            : {}),
          ...(patch?.etsyImageSequence !== undefined
            ? { etsyImageSequence: patch.etsyImageSequence }
            : {}),
          ...(patch?.etsyPrice !== undefined ? { etsyPrice: patch.etsyPrice } : {}),
        })
      : targetProduct.listing;

    nextProducts = state.products.map((p) =>
      p.id === targetProduct.id
        ? { ...p, listing: nextListing, status: nextStatus, updatedAt: now }
        : p
    );

    const entry = createHistoryRecord(targetProduct.id, {
      action: `HUMAN_APPROVED_${item.gateType}`,
      summary: `Approved: ${item.recommendation}`,
      fromStatus: targetProduct.status,
      toStatus: nextStatus,
      version: targetProduct.version,
      actorNote: cleanNotes || 'Approved in Human Approval Queue.',
    });
    nextHistoryByProduct = {
      ...state.historyByProduct,
      [targetProduct.id]: [entry, ...(state.historyByProduct[targetProduct.id] ?? [])],
    };
  } else if (targetProduct) {
    const entry = createHistoryRecord(targetProduct.id, {
      action: `HUMAN_${decision}`,
      summary: `${decision === 'REJECTED' ? 'Rejected' : 'Revision requested'}: ${item.recommendation}`,
      fromStatus: targetProduct.status,
      toStatus: targetProduct.status,
      version: targetProduct.version,
      actorNote: cleanNotes || `Marked ${decision} by operator.`,
    });
    nextHistoryByProduct = {
      ...state.historyByProduct,
      [targetProduct.id]: [entry, ...(state.historyByProduct[targetProduct.id] ?? [])],
    };
  }

  let nextSpecRevisions = state.specRevisions;
  let nextVaChecklists = state.vaChecklistsBySpecId;

  const targetSpecId = item.proposedPatch?.specRevisionId;
  if (targetSpecId) {
    const targetSpec = state.specRevisions.find((s) => s.id === targetSpecId);
    if (targetSpec) {
      if (decision === 'APPROVED') {
        const qaRun = state.qaRuns.find((q) => q.id === item.proposedPatch?.qaRunId);
        const packetCheck = checkV2Packet(targetSpec);
        const qaValid =
          Boolean(qaRun) &&
          qaRun!.specVersionHash === targetSpec.versionHash &&
          qaRun!.reviewerStatus === 'COMPLETED' &&
          !qaRun!.blocksGate1 &&
          packetCheck.passed;

        if (!qaValid) {
          throw new Error(
            'Cannot approve Gate 1: the linked Spec Revision has no valid passing QA run matching its current version hash.'
          );
        }

        const signedSpec: SpecRevision = {
          ...targetSpec,
          status: 'GATE_1_SIGNED',
          gate1SignOff: {
            approvalId: item.id,
            signedBy: SINGLE_USER_ID,
            signedAt: now,
            qaRunId: qaRun!.id,
            note: cleanNotes || 'Approved at Gate 1.',
          },
          updatedAt: now,
        };
        nextSpecRevisions = state.specRevisions.map((s) =>
          s.id === targetSpec.id ? signedSpec : s
        );
        if (!nextVaChecklists[signedSpec.id]) {
          nextVaChecklists = {
            ...nextVaChecklists,
            [signedSpec.id]: createInitialVaChecklist(signedSpec),
          };
        }
      } else {
        const nextSpecStatus: SpecRevision['status'] = decision === 'REJECTED' ? 'HOLD' : 'DRAFT';
        nextSpecRevisions = state.specRevisions.map((s) =>
          s.id === targetSpec.id
            ? {
                ...s,
                status: nextSpecStatus,
                gate1SignOff: null,
                updatedAt: now,
              }
            : s
        );
      }
    }
  }

  const reviewDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);

  persistAndNotify({
    ...state,
    products: nextProducts,
    historyByProduct: nextHistoryByProduct,
    specRevisions: nextSpecRevisions,
    vaChecklistsBySpecId: nextVaChecklists,
    approvals: state.approvals.map((a) =>
      a.id === item.id
        ? {
            ...a,
            proposedPatch: overridePatch ?? a.proposedPatch,
            status: decision,
            operatorNotes: cleanNotes,
            appliedInternallyAt: decision === 'APPROVED' ? now : a.appliedInternallyAt,
            performanceReviewDueAt:
              decision === 'APPROVED' ? reviewDueDate : a.performanceReviewDueAt,
            updatedAt: now,
          }
        : a
    ),
  });
}

export function markApprovalUpdatedOnEtsy(approvalId: string): void {
  const now = new Date().toISOString();
  const reviewDueDate = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  persistAndNotify({
    ...state,
    approvals: state.approvals.map((a) =>
      a.id === approvalId
        ? {
            ...a,
            etsyLiveSyncedAt: now,
            performanceReviewDueAt: reviewDueDate,
            updatedAt: now,
          }
        : a
    ),
  });
}

export async function createResearchEntry(input: {
  entryType: ResearchEntryType;
  family: string;
  title: string;
  source: string;
  evidenceType: EvidenceType;
  summary: string;
  structuredData?: Record<string, string | number | string[]>;
  refreshCadence: RefreshCadence;
  lastVerifiedDate: string;
}): Promise<string> {
  const now = new Date().toISOString();
  const entry: ResearchEntry = {
    id: makeSafeId('res'),
    ownerId: SINGLE_USER_ID,
    entryType: input.entryType,
    family: clampString(input.family, 80) || 'CVC Short Vowels',
    title: clampString(input.title, 200),
    source: clampString(input.source, 120),
    evidenceType: input.evidenceType,
    summary: clampString(input.summary, 3000),
    structuredData: input.structuredData ?? {},
    refreshCadence: input.refreshCadence,
    lastVerifiedDate: clampString(input.lastVerifiedDate, 40),
    createdAt: now,
    updatedAt: now,
  };

  persistAndNotify({
    ...state,
    research: [entry, ...state.research],
  });
  return entry.id;
}

export async function deleteResearchEntry(researchId: string): Promise<void> {
  persistAndNotify({
    ...state,
    research: state.research.filter((r) => r.id !== researchId),
  });
}

export async function createExperimentRecord(input: {
  experimentCode: string;
  productId: string;
  productName: string;
  hypothesis: string;
  variable: string;
  baselineMetric: string;
  targetMetric: string;
  successThreshold?: string;
  stopRule?: string;
  singleVariableConfirmed?: boolean;
  status?: 'PROPOSED' | 'RUNNING';
}): Promise<string> {
  const now = new Date().toISOString();
  const exp: ExperimentRecord = {
    id: makeSafeId('exp'),
    ownerId: SINGLE_USER_ID,
    experimentCode: sanitizeProductCode(input.experimentCode),
    productId: input.productId,
    productName: clampString(input.productName, 200),
    hypothesis: clampString(input.hypothesis, 600),
    variable: clampString(input.variable, 120),
    baselineMetric: clampString(input.baselineMetric, 120),
    targetMetric: clampString(input.targetMetric, 120),
    successThreshold: input.successThreshold ? clampString(input.successThreshold, 220) : undefined,
    stopRule: input.stopRule ? clampString(input.stopRule, 220) : undefined,
    singleVariableConfirmed: Boolean(input.singleVariableConfirmed ?? true),
    outcomeVerdict: 'PENDING',
    resultSummary: '',
    status: input.status ?? 'PROPOSED',
    createdAt: now,
    updatedAt: now,
  };

  persistAndNotify({
    ...state,
    experiments: [exp, ...state.experiments],
  });
  return exp.id;
}

export async function updateExperimentRecord(
  experimentId: string,
  status: ExperimentStatus,
  resultSummary: string,
  outcomeVerdict?: 'PENDING' | 'WIN' | 'LOSS' | 'INCONCLUSIVE'
): Promise<void> {
  const now = new Date().toISOString();
  persistAndNotify({
    ...state,
    experiments: state.experiments.map((e) =>
      e.id === experimentId
        ? {
            ...e,
            status,
            resultSummary: clampString(resultSummary, 1000),
            outcomeVerdict: outcomeVerdict ?? e.outcomeVerdict ?? 'PENDING',
            updatedAt: now,
          }
        : e
    ),
  });
}

export function saveStudioEconomicsProfile(
  nextProfile: StudioEconomicsProfile
): StudioEconomicsProfile {
  const stamped: StudioEconomicsProfile = {
    ...mergeStudioEconomics(nextProfile),
    updatedAt: new Date().toISOString(),
  };
  persistAndNotify({
    ...state,
    studioEconomics: stamped,
  });
  return stamped;
}

export function resetStudioEconomicsProfile(): StudioEconomicsProfile {
  const reset = createDefaultStudioEconomicsProfile();
  persistAndNotify({
    ...state,
    studioEconomics: reset,
  });
  return reset;
}

export function importWorkspaceBackup(jsonText: string): { productsCount: number } {
  const parsed = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Invalid JSON backup file.');
  }
  const next: StudioState = {
    products: Array.isArray(parsed.products) ? parsed.products : state.products,
    reviewsByProduct:
      parsed.reviewsByProduct && typeof parsed.reviewsByProduct === 'object'
        ? parsed.reviewsByProduct
        : state.reviewsByProduct,
    metricsByProduct:
      parsed.metricsByProduct && typeof parsed.metricsByProduct === 'object'
        ? parsed.metricsByProduct
        : state.metricsByProduct,
    historyByProduct:
      parsed.historyByProduct && typeof parsed.historyByProduct === 'object'
        ? parsed.historyByProduct
        : state.historyByProduct,
    approvals: Array.isArray(parsed.approvals) ? parsed.approvals : state.approvals,
    research: Array.isArray(parsed.research) ? parsed.research : state.research,
    experiments: Array.isArray(parsed.experiments) ? parsed.experiments : state.experiments,
    policyWatch:
      parsed.policyWatch && typeof parsed.policyWatch === 'object'
        ? { ...createDefaultPolicyWatch(), ...parsed.policyWatch }
        : state.policyWatch,
    studioEconomics: parsed.studioEconomics
      ? mergeStudioEconomics(parsed.studioEconomics)
      : state.studioEconomics,
    opportunityDecisions: Array.isArray(parsed.opportunityDecisions)
      ? parsed.opportunityDecisions
      : state.opportunityDecisions,
    reuseAssessments: Array.isArray(parsed.reuseAssessments)
      ? parsed.reuseAssessments
      : state.reuseAssessments,
    specRevisions: Array.isArray(parsed.specRevisions)
      ? parsed.specRevisions
      : state.specRevisions,
    qaRuns: Array.isArray(parsed.qaRuns) ? parsed.qaRuns : state.qaRuns,
    vaChecklistsBySpecId:
      parsed.vaChecklistsBySpecId && typeof parsed.vaChecklistsBySpecId === 'object'
        ? parsed.vaChecklistsBySpecId
        : state.vaChecklistsBySpecId,
  };
  persistAndNotify(next);
  return { productsCount: next.products.length };
}

export function recordPolicyWatchCheck(
  check: Omit<PolicyWatchCheckRecord, 'id'>
): PolicyWatchCheckRecord {
  const id = makeSafeId('pol');
  const record: PolicyWatchCheckRecord = {
    id,
    checkedAt: check.checkedAt,
    baselineComparedAgainst: check.baselineComparedAgainst,
    status: check.status,
    summary: clampString(check.summary, 2500),
    changes: Array.isArray(check.changes) ? check.changes.slice(0, 20) : [],
    citedSources: Array.isArray(check.citedSources) ? check.citedSources.slice(0, 16) : [],
    acknowledgedAt: check.status === 'UP_TO_DATE' ? check.checkedAt : null,
  };

  const checkedDateOnly = record.checkedAt.slice(0, 10);
  const nextPw: PolicyWatchState = {
    ...state.policyWatch,
    lastCheckedAt: record.checkedAt,
    nextCheckDueAt: computeNextMonthlyDueDate(record.checkedAt, state.policyWatch.intervalDays || 30),
    baselineVerifiedDate:
      record.status === 'UP_TO_DATE' ? checkedDateOnly : state.policyWatch.baselineVerifiedDate,
    pendingCheckId: record.status === 'CHANGES_DETECTED' ? record.id : null,
    history: [record, ...state.policyWatch.history].slice(0, 24),
  };

  // Also log the monthly check into Shared Research & Intel (STANDARDS_NOTE)
  const researchNote: ResearchEntry = {
    id: makeSafeId('res'),
    ownerId: SINGLE_USER_ID,
    entryType: 'STANDARDS_NOTE',
    family: 'Other',
    title:
      record.status === 'CHANGES_DETECTED'
        ? `Monthly Etsy Policy Watch (${checkedDateOnly}): ${record.changes.length} update(s) detected`
        : `Monthly Etsy Policy Watch (${checkedDateOnly}): Baseline up to date`,
    source: 'Official Etsy Policy & Seller Handbook (Monthly Watch)',
    evidenceType: 'OBSERVED',
    summary: record.summary,
    structuredData: {
      status: record.status,
      baselineComparedAgainst: record.baselineComparedAgainst,
      citedUrls: record.citedSources.map((s) => s.uri).slice(0, 8),
    },
    refreshCadence: 'MONTHLY',
    lastVerifiedDate: checkedDateOnly,
    createdAt: record.checkedAt,
    updatedAt: record.checkedAt,
  };

  persistAndNotify({
    ...state,
    policyWatch: nextPw,
    research: [researchNote, ...state.research],
  });

  return record;
}

export function acknowledgePolicyWatchCheck(checkId: string, customNotes?: string): void {
  const now = new Date().toISOString();
  const target = state.policyWatch.history.find((h) => h.id === checkId);
  if (!target) return;

  const updatedHistory = state.policyWatch.history.map((h) =>
    h.id === checkId ? { ...h, acknowledgedAt: now } : h
  );

  persistAndNotify({
    ...state,
    policyWatch: {
      ...state.policyWatch,
      baselineVerifiedDate: now.slice(0, 10),
      baselineNotes:
        customNotes?.trim() ||
        `Acknowledged monthly policy review from ${target.checkedAt.slice(0, 10)}: ${target.summary.slice(0, 320)}`,
      pendingCheckId: state.policyWatch.pendingCheckId === checkId ? null : state.policyWatch.pendingCheckId,
      history: updatedHistory,
    },
  });
}

function extractEtsyId(url: string): string | null {
  const m = url.match(/\/listing\/(\d{4,20})/);
  return m ? m[1] : null;
}

export interface EtsyUpsertItem {
  source: 'ETSY_API' | 'ETSY_CSV' | 'ETSY_URL' | 'RAW_TEXT';
  productCode: string;
  name: string;
  family: string;
  productType: string;
  grade: string;
  targetAge: string;
  phonicsSkill: string;
  etsyTitle: string;
  etsyDescription: string;
  etsyTags: string[];
  etsyPrice: string;
  etsyAttributes: string;
  etsyFaq: string;
  etsyImageSequence: string[];
  etsyImageAltTexts: string[];
  etsyUrl: string;
  observedMetrics?: {
    views?: number;
    favorites?: number;
  };
}

export function upsertProductMastersFromEtsy(items: EtsyUpsertItem[]): {
  createdCount: number;
  updatedCount: number;
  firstProductId?: string;
} {
  if (items.length === 0) {
    return { createdCount: 0, updatedCount: 0 };
  }

  const now = new Date().toISOString();
  const nextProducts = [...state.products];
  const nextHistoryByProduct = { ...state.historyByProduct };
  const nextMetricsByProduct = { ...state.metricsByProduct };

  let createdCount = 0;
  let updatedCount = 0;
  let firstProductId: string | undefined;

  for (const item of items) {
    const cleanCode = sanitizeProductCode(item.productCode);
    const incomingUrl = clampString(item.etsyUrl, 500);
    const incomingEtsyId = extractEtsyId(incomingUrl);

    const existingIndex = nextProducts.findIndex((p) => {
      if (incomingEtsyId && extractEtsyId(p.listing.etsyUrl) === incomingEtsyId) return true;
      if (incomingUrl && p.listing.etsyUrl && p.listing.etsyUrl === incomingUrl) return true;
      if (p.productCode === cleanCode) return true;
      return false;
    });

    const syncedListingFields = sanitizeListing({
      ...(existingIndex >= 0 ? nextProducts[existingIndex].listing : {}),
      etsyTitle: item.etsyTitle,
      etsyDescription: item.etsyDescription,
      etsyTags: item.etsyTags.length > 0 ? item.etsyTags : existingIndex >= 0 ? nextProducts[existingIndex].listing.etsyTags : [],
      etsyPrice: item.etsyPrice || (existingIndex >= 0 ? nextProducts[existingIndex].listing.etsyPrice : ''),
      etsyAttributes: item.etsyAttributes || (existingIndex >= 0 ? nextProducts[existingIndex].listing.etsyAttributes : ''),
      etsyFaq: item.etsyFaq || (existingIndex >= 0 ? nextProducts[existingIndex].listing.etsyFaq : ''),
      etsyImageSequence:
        item.etsyImageSequence.length > 0
          ? item.etsyImageSequence
          : existingIndex >= 0
            ? nextProducts[existingIndex].listing.etsyImageSequence
            : [],
      etsyImageAltTexts:
        item.etsyImageAltTexts.length > 0
          ? item.etsyImageAltTexts
          : existingIndex >= 0
            ? nextProducts[existingIndex].listing.etsyImageAltTexts
            : [],
      etsyUrl: incomingUrl || (existingIndex >= 0 ? nextProducts[existingIndex].listing.etsyUrl : ''),
    });

    let targetProductId: string;

    if (existingIndex >= 0) {
      const existing = nextProducts[existingIndex];
      targetProductId = existing.id;
      nextProducts[existingIndex] = {
        ...existing,
        listing: syncedListingFields,
        updatedAt: now,
      };
      const entry = createHistoryRecord(existing.id, {
        action: `ETSY_SYNC_UPDATED_${item.source}`,
        summary: `Synced live Etsy listing data (${syncedListingFields.etsyTags.length} tags, price ${syncedListingFields.etsyPrice || '—'}) while preserving educational scope and standards.`,
        fromStatus: existing.status,
        toStatus: existing.status,
        version: existing.version,
        actorNote: 'Whole-store sync update.',
      });
      nextHistoryByProduct[existing.id] = [entry, ...(nextHistoryByProduct[existing.id] ?? [])];
      updatedCount += 1;
    } else {
      const productId = makeSafeId('prod');
      targetProductId = productId;
      const product: ProductMaster = {
        id: productId,
        ownerId: SINGLE_USER_ID,
        productCode: cleanCode,
        name: clampString(item.name || item.etsyTitle, 200) || 'Imported Etsy Listing',
        family: clampString(item.family, 80) || 'CVC Short Vowels',
        series: '',
        productType: clampString(item.productType, 80) || 'Worksheets',
        version: '1.0',
        status: 'PUBLISHED',
        targetAge: clampString(item.targetAge || '4–7 years', 40),
        grade: clampString(item.grade || 'Kindergarten – 1st Grade', 40),
        audience: 'Teachers & Parents',
        education: sanitizeEducation({ phonicsSkill: item.phonicsSkill }),
        standards: [],
        listing: syncedListingFields,
        assets: createEmptyAssets(),
        latestReviewScore: null,
        latestReviewStatus: 'UNREVIEWED',
        latestReviewEarned: null,
        latestReviewAssessable: null,
        latestReviewCoveragePct: null,
        latestReviewPublishReady: null,
        createdAt: now,
        updatedAt: now,
      };
      nextProducts.unshift(product);
      const entry = createHistoryRecord(productId, {
        action: `ETSY_SYNC_CREATED_${item.source}`,
        summary: `Imported published listing ${product.productCode} from ${item.source}.`,
        fromStatus: '',
        toStatus: 'PUBLISHED',
        version: '1.0',
        actorNote: 'Imported via Etsy Store Sync.',
      });
      nextHistoryByProduct[productId] = [entry];
      createdCount += 1;
    }

    if (!firstProductId) firstProductId = targetProductId;

    if (
      typeof item.observedMetrics?.views === 'number' ||
      typeof item.observedMetrics?.favorites === 'number'
    ) {
      const snapshot: MetricSnapshot = {
        id: makeSafeId('met'),
        ownerId: SINGLE_USER_ID,
        productId: targetProductId,
        channel: 'Etsy',
        periodLabel: `Etsy API Sync (${now.slice(0, 10)})`,
        views: Math.max(0, Number(item.observedMetrics?.views) || 0),
        clicks: 0,
        ctr: 0,
        favorites: Math.max(0, Number(item.observedMetrics?.favorites) || 0),
        orders: 0,
        conversionRate: 0,
        revenue: 0,
        reviewsCount: 0,
        avgRating: 0,
        notes: 'Observed cumulative views & favorites captured during Etsy API v3 store sync.',
        createdAt: now,
      };
      nextMetricsByProduct[targetProductId] = [
        snapshot,
        ...(nextMetricsByProduct[targetProductId] ?? []),
      ];
    }
  }

  persistAndNotify({
    ...state,
    products: nextProducts,
    historyByProduct: nextHistoryByProduct,
    metricsByProduct: nextMetricsByProduct,
  });

  return { createdCount, updatedCount, firstProductId };
}

// ============================================================================
// PHASE 6 & PHASE 2 — VERSIONED OPPORTUNITIES, SPECS, QA, GATE 1 & VA CHECKLIST
// ============================================================================

export function createInitialVaChecklist(spec: SpecRevision): VaChecklistState {
  const proofSequenceBySize: Partial<Record<'A4' | 'Letter', boolean>> = {};
  for (const size of spec.declared_sizes) {
    proofSequenceBySize[size] = false;
  }
  const pageCompleted: Record<string, boolean> = {};
  const pageNotes: Record<string, string> = {};
  for (const p of spec.pages) {
    pageCompleted[p.id] = false;
    pageNotes[p.id] = '';
  }
  return {
    specRevisionId: spec.id,
    specVersionHash: spec.versionHash,
    setupAcknowledged: false,
    noRewriteRuleAcknowledged: false,
    proofSequenceBySize,
    pageCompleted,
    pageNotes,
    keyReconciled: false,
    countsReconciled: false,
    reviewerName: '',
    vaSignOffName: '',
    vaSignOffAt: null,
    blockers: [],
    effortLog: [],
    lastExportedVersionHash: null,
    lastExportedAt: null,
    updatedAt: new Date().toISOString(),
  };
}

export function loadBennyP01TrainingFixture(): {
  opportunityId: string;
  specRevisionId: string;
} {
  const opp = createBennyP01OpportunityFixture();
  const spec = createBennyP01SpecFixture();

  const existingOppIdx = state.opportunityDecisions.findIndex(
    (o) => o.isTrainingFixture && o.promotionKey === opp.promotionKey
  );
  const nextOpps =
    existingOppIdx >= 0
      ? state.opportunityDecisions.map((o, idx) => (idx === existingOppIdx ? opp : o))
      : [opp, ...state.opportunityDecisions];

  const existingSpecIdx = state.specRevisions.findIndex(
    (s) => s.isTrainingFixture && s.project === spec.project && s.version === spec.version
  );
  const nextSpecs =
    existingSpecIdx >= 0
      ? state.specRevisions.map((s, idx) => (idx === existingSpecIdx ? spec : s))
      : [spec, ...state.specRevisions];

  const existingChecklist = state.vaChecklistsBySpecId[spec.id];
  const nextChecklists = {
    ...state.vaChecklistsBySpecId,
    [spec.id]: existingChecklist ?? createInitialVaChecklist(spec),
  };

  persistAndNotify({
    ...state,
    opportunityDecisions: nextOpps,
    specRevisions: nextSpecs,
    vaChecklistsBySpecId: nextChecklists,
  });

  return { opportunityId: opp.id, specRevisionId: spec.id };
}

export function saveOpportunityDecision(record: OpportunityDecisionRecord): OpportunityDecisionRecord {
  const now = new Date().toISOString();
  const stamped: OpportunityDecisionRecord = {
    ...record,
    id: record.id || makeSafeId('opp'),
    updatedAt: now,
    createdAt: record.createdAt || now,
  };
  const exists = state.opportunityDecisions.some((o) => o.id === stamped.id);
  const nextOpps = exists
    ? state.opportunityDecisions.map((o) => (o.id === stamped.id ? stamped : o))
    : [stamped, ...state.opportunityDecisions];

  persistAndNotify({
    ...state,
    opportunityDecisions: nextOpps,
  });
  return stamped;
}

export function saveReuseAssessment(result: ReuseAssessmentResult): ReuseAssessmentResult {
  const exists = state.reuseAssessments.some((r) => r.id === result.id);
  const nextReuse = exists
    ? state.reuseAssessments.map((r) => (r.id === result.id ? result : r))
    : [result, ...state.reuseAssessments];

  persistAndNotify({
    ...state,
    reuseAssessments: nextReuse,
  });
  return result;
}

export function authorizeAndPromoteOpportunity(
  opportunityId: string,
  options: {
    scope: 'PAPER_TRIAL' | 'PROVISIONAL_LIMITED_SPEC' | 'PAID_PILOT' | 'FULL_BUILD';
    provisional: boolean;
    maxApprovedCash: number;
    maxApprovedHours: number;
    approver: string;
    notes: string;
  }
): { product: ProductMaster; opportunity: OpportunityDecisionRecord; createdNewProduct: boolean } {
  const opp = state.opportunityDecisions.find((o) => o.id === opportunityId);
  if (!opp) {
    throw new Error('Opportunity record not found.');
  }
  const gateCheck = validatePromotionAuthorization(opp, options.scope);
  if (!gateCheck.allowed) {
    throw new Error(gateCheck.reason);
  }

  const now = new Date().toISOString();
  const authBlock = {
    scope: options.scope,
    provisional: options.provisional,
    maxApprovedCash: Math.max(0, Number(options.maxApprovedCash) || 0),
    maxApprovedHours: Math.max(0, Number(options.maxApprovedHours) || 0),
    approver: clampString(options.approver || 'Studio Owner', 80),
    authorizedAt: now,
    notes: clampString(options.notes, 1000),
  };

  // Idempotency check by linkedProductId OR matching promotionKey on any prior opportunity
  const priorLinked =
    (opp.linkedProductId && state.products.find((p) => p.id === opp.linkedProductId)) ||
    state.products.find((p) =>
      state.opportunityDecisions.some(
        (other) => other.promotionKey === opp.promotionKey && other.linkedProductId === p.id
      )
    );

  if (priorLinked) {
    const updatedOpp: OpportunityDecisionRecord = {
      ...opp,
      status: options.provisional ? 'AUTHORIZED_PROVISIONAL' : 'AUTHORIZED_BUILD',
      authorization: authBlock,
      linkedProductId: priorLinked.id,
      updatedAt: now,
    };
    persistAndNotify({
      ...state,
      opportunityDecisions: state.opportunityDecisions.map((o) =>
        o.id === opp.id ? updatedOpp : o
      ),
    });
    return { product: priorLinked, opportunity: updatedOpp, createdNewProduct: false };
  }

  // Create new canonical Product Master in IDEA status (never mutates existing approved facts)
  const productId = makeSafeId('prod');
  const codeBase = sanitizeProductCode(
    `PP-${opp.family.slice(0, 6)}-${opp.title.slice(0, 12)}`
  );
  const product: ProductMaster = {
    id: productId,
    ownerId: SINGLE_USER_ID,
    productCode: codeBase,
    name: clampString(opp.title, 200) || 'Untitled Opportunity',
    family: clampString(opp.family, 80) || 'CVC Short Vowels',
    series: options.provisional ? 'Provisional Spec' : '',
    productType: clampString(opp.productType, 80) || 'Worksheets',
    version: '0.1',
    status: 'IDEA',
    targetAge: '4–7 years',
    grade: 'Kindergarten – 1st Grade',
    audience: clampString(opp.buyerJob, 80) || 'Teachers & Parents',
    education: sanitizeEducation({
      learningObjective: opp.headlinePromise,
      phonicsSkill: opp.family,
      prerequisites: opp.learnerPrerequisite,
      scope: opp.strongestReasonToBuy,
    }),
    standards: [],
    listing: sanitizeListing({
      etsyPrice: opp.priceHypothesis,
      positioning: opp.headlinePromise,
      keywords: opp.discoveryPhrase ? [opp.discoveryPhrase] : [],
    }),
    assets: createEmptyAssets(),
    latestReviewScore: null,
    latestReviewStatus: 'UNREVIEWED',
    latestReviewEarned: null,
    latestReviewAssessable: null,
    latestReviewCoveragePct: null,
    latestReviewPublishReady: null,
    createdAt: now,
    updatedAt: now,
  };

  const historyEntry = createHistoryRecord(productId, {
    action: 'PROMOTED_FROM_PHASE_6',
    summary: `Promoted from Phase 6 Opportunity (${opp.scoreResult.score_100}/100, Grade ${opp.scoreResult.evidence.confidence_grade}, ${opp.scoreResult.indicative_verdict}) with scope ${options.scope}${options.provisional ? ' (PROVISIONAL)' : ''}.`,
    fromStatus: '',
    toStatus: 'IDEA',
    version: '0.1',
    actorNote: authBlock.notes || `Promotion key: ${opp.promotionKey}`,
  });

  const updatedOpp: OpportunityDecisionRecord = {
    ...opp,
    status: options.provisional ? 'AUTHORIZED_PROVISIONAL' : 'AUTHORIZED_BUILD',
    authorization: authBlock,
    linkedProductId: productId,
    updatedAt: now,
  };

  persistAndNotify({
    ...state,
    products: [product, ...state.products],
    historyByProduct: {
      ...state.historyByProduct,
      [productId]: [historyEntry],
    },
    opportunityDecisions: state.opportunityDecisions.map((o) =>
      o.id === opp.id ? updatedOpp : o
    ),
  });

  return { product, opportunity: updatedOpp, createdNewProduct: true };
}

export function saveSpecRevision(
  specInput: SpecRevision
): { spec: SpecRevision; createdNewRevision: boolean } {
  const now = new Date().toISOString();
  const existing = state.specRevisions.find((s) => s.id === specInput.id);

  // Immutable revisioning: editing a GATE_1_SIGNED revision ALWAYS spawns revisionNumber + 1
  if (existing && existing.status === 'GATE_1_SIGNED') {
    const nextRevNum = existing.revisionNumber + 1;
    const newId = makeSafeId('spec');
    const draftBase: SpecRevision = {
      ...specInput,
      id: newId,
      revisionNumber: nextRevNum,
      version: `v${nextRevNum}.0`,
      status: 'DRAFT',
      gate1SignOff: null,
      createdAt: now,
      updatedAt: now,
    };
    const nextHash = computeSpecVersionHash(draftBase);
    const created: SpecRevision = { ...draftBase, versionHash: nextHash };

    const superseded: SpecRevision = {
      ...existing,
      status: 'SUPERSEDED',
      updatedAt: now,
    };

    const nextSpecs = [
      created,
      ...state.specRevisions.map((s) => (s.id === existing.id ? superseded : s)),
    ];
    const nextChecklists = {
      ...state.vaChecklistsBySpecId,
      [created.id]: createInitialVaChecklist(created),
    };

    persistAndNotify({
      ...state,
      specRevisions: nextSpecs,
      vaChecklistsBySpecId: nextChecklists,
    });
    return { spec: created, createdNewRevision: true };
  }

  const nextHash = computeSpecVersionHash(specInput);
  const hashChanged = existing ? existing.versionHash !== nextHash : true;
  const nextStatus: SpecRevision['status'] =
    existing && hashChanged && existing.status === 'QA_PASSED' ? 'DRAFT' : specInput.status;

  const updated: SpecRevision = {
    ...specInput,
    id: specInput.id || makeSafeId('spec'),
    versionHash: nextHash,
    status: nextStatus,
    updatedAt: now,
    createdAt: specInput.createdAt || now,
  };

  const nextSpecs = existing
    ? state.specRevisions.map((s) => (s.id === updated.id ? updated : s))
    : [updated, ...state.specRevisions];

  const existingChecklist = state.vaChecklistsBySpecId[updated.id];
  const nextChecklist: VaChecklistState = existingChecklist
    ? {
        ...existingChecklist,
        specVersionHash: updated.versionHash,
        updatedAt: now,
      }
    : createInitialVaChecklist(updated);

  persistAndNotify({
    ...state,
    specRevisions: nextSpecs,
    vaChecklistsBySpecId: {
      ...state.vaChecklistsBySpecId,
      [updated.id]: nextChecklist,
    },
  });

  return { spec: updated, createdNewRevision: false };
}

export function recordQaReviewRun(qaRun: QaReviewRun): QaReviewRun {
  const now = new Date().toISOString();
  const target = state.specRevisions.find((s) => s.id === qaRun.specRevisionId);
  let nextSpecs = state.specRevisions;

  if (target && target.status !== 'GATE_1_SIGNED' && target.status !== 'SUPERSEDED') {
    const nextStatus: SpecRevision['status'] =
      qaRun.reviewerStatus === 'COMPLETED' && !qaRun.blocksGate1 && qaRun.structuralResult.passed
        ? 'QA_PASSED'
        : qaRun.repairPassCount >= 2
          ? 'HOLD'
          : 'DRAFT';
    nextSpecs = state.specRevisions.map((s) =>
      s.id === target.id ? { ...s, status: nextStatus, updatedAt: now } : s
    );
  }

  persistAndNotify({
    ...state,
    qaRuns: [qaRun, ...state.qaRuns],
    specRevisions: nextSpecs,
  });
  return qaRun;
}

export function applyMechanicalKeyRepair(specRevisionId: string): {
  spec: SpecRevision;
  changed: boolean;
  summary: string;
} {
  const target = state.specRevisions.find((s) => s.id === specRevisionId);
  if (!target) {
    throw new Error('Spec revision not found.');
  }
  const rebuilt = mechanicallyRebuildAdultKeyItems(target);
  if (!rebuilt.changed) {
    return { spec: target, changed: false, summary: rebuilt.afterSummary };
  }
  const saved = saveSpecRevision({ ...target, pages: rebuilt.updatedPages });
  return { spec: saved.spec, changed: true, summary: `${rebuilt.beforeSummary} -> ${rebuilt.afterSummary}` };
}

export async function submitSpecRevisionToGate1(specRevisionId: string): Promise<string> {
  const spec = state.specRevisions.find((s) => s.id === specRevisionId);
  if (!spec) {
    throw new Error('Spec revision not found.');
  }
  if (spec.isTrainingFixture || !spec.productId) {
    throw new Error(
      'Training fixtures are isolated from the production Approval Queue so they never pollute Product Master.'
    );
  }
  const product = state.products.find((p) => p.id === spec.productId);
  if (!product) {
    throw new Error('Linked Product Master record was not found.');
  }
  const packetCheck = checkV2Packet(spec);
  if (!packetCheck.passed) {
    throw new Error(
      `Cannot submit to Gate 1: deterministic packet validation failed (${packetCheck.errors.length + packetCheck.educationalRegressionErrors.length + packetCheck.vagueInstructionErrors.length} error(s)).`
    );
  }

  const matchingQa = state.qaRuns.find(
    (q) =>
      q.specRevisionId === spec.id &&
      q.specVersionHash === spec.versionHash &&
      q.reviewerStatus === 'COMPLETED' &&
      !q.blocksGate1
  );
  if (!matchingQa) {
    throw new Error(
      'Cannot submit to Gate 1: run Independent 5-Gate QA on the current spec version hash and resolve all blocking findings first.'
    );
  }

  const approvalId = await createApprovalItem({
    productId: product.id,
    productCode: product.productCode,
    productName: product.name,
    gateType: 'GATE_1_PRODUCT',
    recommendation: `Sign Gate 1 for Phase 2 VA Specification ${spec.project} ${spec.version} (Rev #${spec.revisionNumber})`,
    why: `Deterministic packet check passed (${packetCheck.itemsCount} items, ${packetCheck.instancesCount} instances, ${packetCheck.pagesPerSize} pages/size across ${packetCheck.filesCount} files) and Independent 5-Gate QA passed at ${matchingQa.overallQaScore}/100 with zero blocking defects.`,
    evidence: `Spec hash ${spec.versionHash} · QA Run ${matchingQa.id} · Hidden-key audit: ${matchingQa.hiddenKeyAudit.status} (${matchingQa.hiddenKeyAudit.checkedCount} checked).`,
    evidenceType: 'OBSERVED',
    confidence: 'HIGH',
    expectedImpact: 'Unlocks version-stamped VA Production Handbook PDF, Placement CSV, and JSON Manifest.',
    action: 'Approve to sign Gate 1 and unlock VA handoff for this exact spec revision.',
    proposedPatch: {
      targetStatus: 'APPROVED',
      specRevisionId: spec.id,
      qaRunId: matchingQa.id,
      opportunityId: spec.opportunityDecisionId ?? undefined,
    },
  });

  return approvalId;
}

export function updateVaChecklist(
  specRevisionId: string,
  updater: (current: VaChecklistState) => VaChecklistState
): VaChecklistState {
  const spec = state.specRevisions.find((s) => s.id === specRevisionId);
  const base =
    state.vaChecklistsBySpecId[specRevisionId] ??
    (spec ? createInitialVaChecklist(spec) : null);
  if (!base) {
    throw new Error('Cannot update VA checklist: spec revision not found.');
  }
  const updated: VaChecklistState = {
    ...updater(base),
    updatedAt: new Date().toISOString(),
  };
  persistAndNotify({
    ...state,
    vaChecklistsBySpecId: {
      ...state.vaChecklistsBySpecId,
      [specRevisionId]: updated,
    },
  });
  return updated;
}

export function addVaBlocker(
  specRevisionId: string,
  targetId: string,
  description: string
): VaChecklistState {
  const now = new Date().toISOString();
  const blocker: VaBlockerItem = {
    id: makeSafeId('blk'),
    targetId: clampString(targetId, 60) || 'GENERAL',
    description: clampString(description, 600),
    status: 'OPEN',
    createdAt: now,
    updatedAt: now,
  };
  return updateVaChecklist(specRevisionId, (cur) => ({
    ...cur,
    blockers: [blocker, ...cur.blockers],
  }));
}

export function transitionVaBlocker(
  specRevisionId: string,
  blockerId: string,
  status: 'OPEN' | 'RESOLVED' | 'REOPENED',
  resolutionNote?: string
): VaChecklistState {
  const now = new Date().toISOString();
  return updateVaChecklist(specRevisionId, (cur) => ({
    ...cur,
    blockers: cur.blockers.map((b) =>
      b.id === blockerId
        ? {
            ...b,
            status,
            resolutionNote:
              resolutionNote !== undefined ? clampString(resolutionNote, 600) : b.resolutionNote,
            updatedAt: now,
          }
        : b
    ),
  }));
}

export function recordVaEffortEntry(
  specRevisionId: string,
  entry: Omit<VaEffortLogEntry, 'id' | 'loggedAt'>
): VaChecklistState {
  const now = new Date().toISOString();
  const record: VaEffortLogEntry = {
    id: makeSafeId('eff'),
    role: entry.role,
    task: clampString(entry.task, 160),
    estimatedHours: Math.max(0, Number(entry.estimatedHours) || 0),
    actualHours: Math.max(0, Number(entry.actualHours) || 0),
    note: entry.note ? clampString(entry.note, 400) : undefined,
    loggedAt: now,
  };
  return updateVaChecklist(specRevisionId, (cur) => ({
    ...cur,
    effortLog: [record, ...cur.effortLog],
  }));
}

export function markVaExportIssued(specRevisionId: string, versionHash: string): VaChecklistState {
  const now = new Date().toISOString();
  return updateVaChecklist(specRevisionId, (cur) => ({
    ...cur,
    lastExportedVersionHash: versionHash,
    lastExportedAt: now,
  }));
}

/**
 * Updates source-level verification status (verified / disputed / unverified)
 * on a Phase 6 opportunity's evidence ledger and deterministically re-scores it.
 */
export function updateOpportunityEvidenceVerification(
  opportunityId: string,
  evidenceIndex: number,
  verificationStatus: V2EvidenceVerificationStatus
): OpportunityDecisionRecord | null {
  const opp = state.opportunityDecisions.find((o) => o.id === opportunityId);
  if (!opp || opp.isTrainingFixture) return null;
  const currentEvidence = opp.input.evidence ?? [];
  if (evidenceIndex < 0 || evidenceIndex >= currentEvidence.length) return null;

  const updatedEvidence = currentEvidence.map((ev, idx) =>
    idx === evidenceIndex ? { ...ev, verificationStatus } : ev
  );

  const tasks = opp.input.economics?.tasks ?? [];
  const ownerH = tasks[0]?.hours ?? 2.5;
  const vaH = tasks[1]?.hours ?? 2.5;
  const qaH = tasks[2]?.hours ?? 1.0;
  const baseSc = opp.input.economics?.scenarios.base;

  const reEval = evaluatePhase6CandidateDeterministic({
    title: opp.title,
    asOfIso: opp.input.as_of,
    dimensions: opp.input.dimensions,
    rawEvidence: updatedEvidence,
    constraints: {
      fatal_issue: opp.input.constraints?.fatal_issue,
      unresolved_contradictions: opp.input.constraints?.unresolved_contradictions,
      gap_reviewed: opp.input.constraints?.gap_reviewed,
      costs_reviewed: opp.input.constraints?.costs_reviewed,
      instruction_reviewed: opp.input.constraints?.instruction_reviewed,
      rights_reviewed: opp.input.constraints?.rights_reviewed,
      scope_reviewed: opp.input.constraints?.scope_reviewed,
      volume_supported: opp.input.constraints?.volume_supported,
      exact_demand: opp.input.constraints?.exact_demand,
      residual_need_supported: opp.input.constraints?.residual_need_supported,
    },
    studioProfile: state.studioEconomics,
    basePrice: baseSc?.price ?? state.studioEconomics.defaultPrice,
    baseVisits: baseSc?.visits ?? 90,
    baseConversion: baseSc?.conversion ?? 0.03,
    ownerHours: ownerH,
    vaHours: vaH,
    qaHours: qaH,
    maxCashBudget: opp.budgetCompliance?.maxCashBudget ?? state.studioEconomics.defaultMaxCashBudget,
    maxHoursBudget: opp.budgetCompliance?.maxHoursBudget ?? state.studioEconomics.defaultMaxHoursBudget,
    allowFutureFixtureDate: true,
  });

  const updatedOpp: OpportunityDecisionRecord = {
    ...opp,
    input: {
      ...reEval.oppInput,
      evidence: updatedEvidence,
    },
    scoreResult: reEval.scoreResult,
    twoProxySensitivity: reEval.twoProxySensitivity,
    budgetCompliance: reEval.budgetCompliance,
    updatedAt: new Date().toISOString(),
  };

  persistAndNotify({
    ...state,
    opportunityDecisions: state.opportunityDecisions.map((o) =>
      o.id === opp.id ? updatedOpp : o
    ),
  });

  return updatedOpp;
}



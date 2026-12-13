export type ProductStatus =
  | 'IDEA'
  | 'RESEARCHING'
  | 'SCORED'
  | 'APPROVED_FOR_DEVELOPMENT'
  | 'SPECIFICATION_READY'
  | 'CONTENT_GENERATED'
  | 'QA_FAILED'
  | 'QA_PASSED'
  | 'DESIGN_READY'
  | 'FINAL_QA'
  | 'APPROVED'
  | 'LISTING_ASSETS_READY'
  | 'READY_TO_PUBLISH'
  | 'PUBLISHED'
  | 'MONITORING'
  | 'OPTIMIZATION_REQUIRED';

export type ReviewVerdict = 'UNREVIEWED' | 'PASS' | 'NEEDS_REVISION' | 'CRITICAL_FAIL';
export type EvidenceType = 'OBSERVED' | 'INFERENCE' | 'UNKNOWN';
export type ConfidenceLevel = 'HIGH' | 'MEDIUM' | 'LOW';
export type ApprovalGateType =
  | 'GATE_1_PRODUCT'
  | 'GATE_2_PUBLISH'
  | 'LISTING_OPTIMIZATION'
  | 'PRICING_CHANGE'
  | 'EXPERIMENT_APPROVAL';
export type ApprovalStatus = 'PENDING' | 'APPROVED' | 'REVISION_REQUESTED' | 'REJECTED';
export type ResearchEntryType = 'COMPETITOR' | 'FEEDBACK' | 'KEYWORD_NOTE' | 'STANDARDS_NOTE';
export type RefreshCadence = 'WEEKLY' | 'MONTHLY' | 'PERIODIC' | 'VERSION_CHANGE';
export type ExperimentStatus = 'PROPOSED' | 'RUNNING' | 'COMPLETED' | 'CANCELLED';

export interface EducationProfile {
  learningObjective: string;
  phonicsSkill: string;
  prerequisites: string;
  scope: string;
  sequencePosition: string;
  decodingSkills: string;
  encodingSkills: string;
  vocabularyConstraints: string;
  heartWords: string;
  difficultyLevel: string;
}

export interface StandardAlignment {
  jurisdiction: string;
  framework: string;
  grade: string;
  standardCode: string;
  standardText: string;
  alignmentStrength: 'Direct' | 'Supporting' | 'Prerequisite';
  evidence: string;
  verificationDate: string;
}

export interface ListingData {
  etsyTitle: string;
  etsyDescription: string;
  etsyTags: string[];
  etsyPrice: string;
  etsyAttributes: string;
  etsyFaq: string;
  etsyImageAltTexts: string[];
  etsyImageSequence: string[];
  etsyUrl: string;
  tptTitle: string;
  websiteTitle: string;
  keywords: string[];
  positioning: string;
}

export interface AssetsData {
  canvaUrl: string;
  pdfUrl: string;
  answerKeyUrl: string;
  previewPdfUrl: string;
  pinterestUrl: string;
  videoUrl: string;
  zipUrl: string;
  teacherGuideUrl: string;
  uploadedFileName?: string;
  uploadedFileSummary?: string;
  uploadedAt?: string;
}

export interface ProductSyncDiscrepancy {
  severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
  issue: string;
  fixApplied: string;
}

export interface ProductSyncResult {
  fileSummary: string;
  observedPageCount: string;
  hasAnswerKey: 'YES' | 'NO' | 'UNKNOWN';
  observedActivities: string[];
  observedPhonicsPatterns: string[];
  discrepancies: ProductSyncDiscrepancy[];
  syncedListing: {
    etsyDescription: string;
    etsyAttributes: string;
    etsyFaq: string;
    suggestedTitleTweaks: string;
  };
  syncedEducation: {
    learningObjective: string;
    phonicsSkill: string;
    scope: string;
    decodingSkills: string;
    encodingSkills: string;
    vocabularyConstraints: string;
    heartWords: string;
    targetGrade: string;
    targetAge: string;
  };
}

export interface ProductMaster {
  id: string;
  ownerId: string;
  productCode: string;
  name: string;
  family: string;
  series: string;
  productType: string;
  version: string;
  status: ProductStatus;
  targetAge: string;
  grade: string;
  audience: string;
  education: EducationProfile;
  standards: StandardAlignment[];
  listing: ListingData;
  assets: AssetsData;
  latestReviewScore: number | null;
  latestReviewStatus: ReviewVerdict;
  latestReviewEarned?: number | null;
  latestReviewAssessable?: number | null;
  latestReviewCoveragePct?: number | null;
  latestReviewPublishReady?: boolean | null;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ReviewFinding {
  severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
  pillar: 'SEO' | 'EDUCATIONAL' | 'CONVERSION' | 'VISUAL';
  title: string;
  detail: string;
  evidenceType: EvidenceType;
  fixAction: string;
  pointImpact?: number;
  howToReachPerfect?: string;
}

export interface PerfectScoreStep {
  stepOrder: number;
  pillar: 'SEO' | 'EDUCATIONAL' | 'CONVERSION' | 'VISUAL';
  actionTitle: string;
  pointsRecovered: number;
  exactSteps: string;
}

export interface RewrittenEtsyListing {
  etsyTitle: string;
  etsyDescription: string;
  etsyTags: string[];
  etsyAttributes: string;
  etsyFaq: string;
  etsyImageAltTexts: string[];
  etsyImageSequence: string[];
}

export interface ReviewRecommendation {
  gateType: 'LISTING_OPTIMIZATION' | 'PRICING_CHANGE' | 'EXPERIMENT_APPROVAL';
  recommendation: string;
  why: string;
  evidence: string;
  evidenceType: EvidenceType;
  confidence: ConfidenceLevel;
  expectedImpact: string;
  action: string;
  appliesListingFields: Array<keyof RewrittenEtsyListing>;
}

export interface ExperimentProposal {
  hypothesis: string;
  variable: string;
  baselineMetric: string;
  targetMetric: string;
}

export type V4DimensionKey = 'S' | 'A' | 'C' | 'D' | 'T';
export type V4CriterionId =
  | 'S1' | 'S2' | 'S3' | 'S4' | 'S5'
  | 'A1' | 'A2' | 'A3' | 'A4' | 'A5'
  | 'C1' | 'C2' | 'C3' | 'C4' | 'C5'
  | 'D1' | 'D2' | 'D3' | 'D4' | 'D5'
  | 'T1' | 'T2' | 'T3' | 'T4' | 'T5';

export type V4Grade = 0 | 0.5 | 1 | null;
export type V4EditorialVerdict = 'Keep' | 'Minor edit' | 'Rewrite' | 'Reposition';
export type V4PolicyReadinessStatus = 'Ready' | 'Needs confirmation' | 'Policy issue identified';
export type V4EditorialCheckDecision = 'pass' | 'revise' | 'unknown';

export interface V4PolicyChecksInput {
  seller_original: boolean | null;
  item_uses_ai: boolean | null;
  functional_instructions: boolean | null;
  instructions_generated_by_ai: boolean | null;
  individual_human_input: boolean | null;
  ai_prompt_bundle: boolean | null;
  actual_content_preview: boolean | null;
  ai_disclosure_text?: string | null;
  policy_scope_uncertain: boolean | null;
  listing_photo_ai_edited?: boolean | null;
  photo_edit_note?: string | null;
}

export interface V4DeliveryFileInput {
  name: string;
  size_mb: number | null;
  mimeType?: string;
}

export interface V4DeliveryInput {
  mode: 'instant' | 'made_to_order' | null;
  digital_variations: boolean | null;
  files: V4DeliveryFileInput[] | null;
}

export interface V4MediaInput {
  photo_count?: number | null;
  video_durations_seconds?: number[];
  alt_texts?: string[];
}

export interface V4CriterionEntry {
  id: V4CriterionId;
  dimension: V4DimensionKey;
  label: string;
  maxPoints: number;
  observation: string;
  source: string;
  currentGrade: V4Grade;
  proposedGrade: V4Grade;
  explanation: string;
  nextAction: string;
}

export interface V4DimensionSummary {
  earned: number;
  assessable: number;
  maxPoints: number;
}

export interface V4ScoreSummary {
  earned: number;
  assessable: number;
  coveragePct: number;
  total_100: number | null;
  unknown: V4CriterionId[];
  dimensions: Record<V4DimensionKey, V4DimensionSummary>;
}

export interface V4ScoreComparison {
  ids: V4CriterionId[];
  assessable: number;
  current: number;
  proposed: number;
  delta: number | null;
}

export interface V4ProductFileComponentAudit {
  component: string;
  category:
    | 'student_practice'
    | 'functional_instructions'
    | 'illustrations'
    | 'assessment'
    | 'marketing_preview'
    | 'other';
  purpose: string;
  hasFunctionalInstructions: boolean;
  aiProvenanceStatus: 'confirmed_human' | 'confirmed_ai' | 'unknown';
  policyRisk: 'ok' | 'needs_confirmation' | 'prohibited';
  note: string;
}

export interface V4FileGateAudit {
  fileAttached: boolean;
  fileName: string;
  fileSizeMb: number | null;
  extension: string;
  deterministicChecks: {
    filenameValid: boolean;
    filenameIssue?: string;
    sizeValid: boolean;
    sizeIssue?: string;
    extensionValid: boolean;
    extensionIssue?: string;
    fileCountValid: boolean;
    fileCountIssue?: string;
  };
  components: V4ProductFileComponentAudit[];
  insideFileRiskyClaims: string[];
  previewAlignment: 'aligned' | 'mismatch' | 'unknown';
  previewAlignmentNote: string;
  groupedSellerQuestion: string | null;
}

export interface V4BuyerQuestionRow {
  audience: 'Parent' | 'Teacher';
  question: string;
  answer: string;
  evidence: string;
  placement: string;
  readabilityStatus: V4EditorialCheckDecision;
}

export interface V4AbHypothesis {
  slot: 'A' | 'B' | 'C';
  angle: string;
  title: string;
  firstImageHook: string;
  validatingMetric: string;
}

export interface V4PeriodMetricsInput {
  label: string;
  visits: number;
  orders: number;
  revenue: number;
  impressions?: number | null;
  clicks?: number | null;
}

export interface V4RevenueBridge {
  period0Label: string;
  period1Label: string;
  v0: number;
  v1: number;
  o0: number;
  o1: number;
  r0: number;
  r1: number;
  c0: number;
  c1: number;
  b0: number;
  b1: number;
  trafficContribution: number;
  conversionContribution: number;
  orderValueContribution: number;
  totalRevenueDelta: number;
  conversionRatePp: number;
  ctr0: number | null;
  ctr1: number | null;
  ctrIsProxy: boolean;
  primaryDriver: 'Traffic' | 'Conversion' | 'Order Value' | 'Mixed' | 'Flat';
  diagnosis: string;
}

export interface V4PolicyReadinessSummary {
  status: V4PolicyReadinessStatus;
  publishReady: boolean;
  basis: string;
  issues: string[];
  unresolved: string[];
  errors: string[];
  warnings: string[];
  editorialChecks: {
    parent: V4EditorialCheckDecision;
    teacher: V4EditorialCheckDecision;
    accuracy: V4EditorialCheckDecision;
    seo: V4EditorialCheckDecision;
    aeo: V4EditorialCheckDecision;
  };
  titleChars: number;
  titleWords: number;
  tagCount: number;
  fileGateAudit: V4FileGateAudit;
}

export interface V4StatusLedger {
  listingQuality: 'Strong' | 'Needs Revision' | 'Critical Issues' | 'Pending Evidence';
  evidenceCompleteness: 'Complete' | 'Incomplete';
  policyCompliance: V4PolicyReadinessStatus;
  editorialApproval: 'Approved' | 'Revisions Needed' | 'Pending';
  publicationReadiness: 'Ready' | 'Blocked';
  sellerAuthorization: 'Approved' | 'Pending Seller Review';
}

export interface V4RawValidationViolation {
  field: 'etsyTitle' | 'etsyTags' | 'etsyImageAltTexts';
  message: string;
  actualValue: string;
  limit: string;
}

export interface V4ImprovementStep {
  stepOrder: number;
  category: 'VERIFIED_FIX' | 'MISSING_EVIDENCE' | 'POLICY_GATE' | 'EXPERIMENT';
  pillar: 'SEO' | 'EDUCATIONAL' | 'CONVERSION' | 'VISUAL';
  actionTitle: string;
  exactSteps: string;
  evidenceBasis: string;
  criterionIds?: V4CriterionId[];
}

export interface V4CannibalizationOverlap {
  productId: string;
  productCode: string;
  productName: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  sharedSkill: boolean;
  overlappingKeywords: string[];
  sharedBuyerSegment: boolean;
  recommendation: string;
}

export interface V4AuditPayload {
  version: '4.0';
  policyBaselineDate: string;
  editorialVerdict: V4EditorialVerdict;
  provisional: boolean;
  preserveList: string[];
  rubricScores: {
    current: V4ScoreSummary;
    proposed: V4ScoreSummary;
    comparison: V4ScoreComparison;
    criteria: V4CriterionEntry[];
  };
  policyReadiness: V4PolicyReadinessSummary;
  statusLedger?: V4StatusLedger;
  rawValidationViolations?: V4RawValidationViolation[];
  improvementPlan?: V4ImprovementStep[];
  cannibalizationOverlaps?: V4CannibalizationOverlap[];
  buyerQuestions: V4BuyerQuestionRow[];
  abHypotheses: V4AbHypothesis[];
  revenueBridge?: V4RevenueBridge | null;
}

export interface PolicyWatchSource {
  id: string;
  topic: string;
  url: string;
  baselinePageDate: string;
  baselineCheckedDate: string;
}

export interface PolicyWatchChangeItem {
  topic: string;
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  summary: string;
  affectedGate: string;
  sourceUrl: string;
  detectedPageDate?: string;
}

export interface PolicyWatchCheckRecord {
  id: string;
  checkedAt: string;
  baselineComparedAgainst: string;
  status: 'UP_TO_DATE' | 'CHANGES_DETECTED';
  summary: string;
  changes: PolicyWatchChangeItem[];
  citedSources: Array<{ title: string; uri: string }>;
  acknowledgedAt?: string | null;
}

export interface PolicyWatchState {
  baselineVerifiedDate: string;
  intervalDays: number;
  lastCheckedAt: string | null;
  nextCheckDueAt: string;
  baselineNotes: string;
  pendingCheckId: string | null;
  history: PolicyWatchCheckRecord[];
}

export interface EtsyReviewReport {
  id: string;
  ownerId: string;
  productId: string;
  overallScore: number | null;
  verdict: Exclude<ReviewVerdict, 'UNREVIEWED'>;
  criticalCount: number;
  majorCount: number;
  minorCount: number;
  pillarScores: {
    seo: number;
    educational: number;
    conversion: number;
    visual: number;
  };
  summary: string;
  findings: ReviewFinding[];
  perfectScoreRoadmap?: PerfectScoreStep[];
  rewrittenListing: RewrittenEtsyListing;
  recommendations: ReviewRecommendation[];
  experimentProposal?: ExperimentProposal | null;
  v4?: V4AuditPayload;
  inputSnapshot: {
    etsyTitle: string;
    etsyPrice: string;
    tagCount: number;
    hadScreenshots: boolean;
    hadProductFile?: boolean;
    productFileName?: string;
    extractedFromEtsy?: boolean;
  };
  createdAt?: unknown;
}

export interface MetricSnapshot {
  id: string;
  ownerId: string;
  productId: string;
  channel: 'Etsy' | 'TPT' | 'Website' | 'Pinterest';
  periodLabel: string;
  views: number;
  clicks: number;
  ctr: number;
  favorites: number;
  orders: number;
  conversionRate: number;
  revenue: number;
  reviewsCount: number;
  avgRating: number;
  notes: string;
  createdAt?: unknown;
}

export interface VersionHistoryEntry {
  id: string;
  ownerId: string;
  productId: string;
  action: string;
  summary: string;
  fromStatus: string;
  toStatus: string;
  version: string;
  actorNote: string;
  createdAt?: unknown;
}

export interface ProposedPatch {
  etsyTitle?: string;
  etsyDescription?: string;
  etsyTags?: string[];
  etsyAttributes?: string;
  etsyFaq?: string;
  etsyImageAltTexts?: string[];
  etsyImageSequence?: string[];
  etsyPrice?: string;
  targetStatus?: ProductStatus;
  specRevisionId?: string;
  qaRunId?: string;
  opportunityId?: string;
}

export interface ApprovalItem {
  id: string;
  ownerId: string;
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
  status: ApprovalStatus;
  operatorNotes: string;
  appliedInternallyAt?: string;
  etsyLiveSyncedAt?: string;
  performanceReviewDueAt?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ResearchEntry {
  id: string;
  ownerId: string;
  entryType: ResearchEntryType;
  family: string;
  title: string;
  source: string;
  evidenceType: EvidenceType;
  summary: string;
  structuredData: Record<string, string | number | string[]>;
  refreshCadence: RefreshCadence;
  lastVerifiedDate: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ExperimentRecord {
  id: string;
  ownerId: string;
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
  outcomeVerdict?: 'PENDING' | 'WIN' | 'LOSS' | 'INCONCLUSIVE';
  resultSummary: string;
  status: ExperimentStatus;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const PHONICS_FAMILIES = [
  'CVC Short Vowels',
  'Digraphs',
  'Consonant Blends',
  'CVCe / Silent E',
  'Vowel Teams',
  'R-Controlled Vowels',
  'Alphabet & Letter Sounds',
  'Heart / Sight Words',
  'Decodable Readers',
  'Bundles & Starter Kits',
  'Other',
] as const;

export const PRODUCT_TYPES = [
  'Worksheets',
  'Flashcards',
  'Word Mats',
  'Assessment Pack',
  'Intervention Pack',
  'Homework Pack',
  'Literacy Centers',
  'Mini Book',
  'Phonics Game',
  'Free Sample / Lead Magnet',
  'Bundle',
] as const;

export const PRODUCT_STATES: Array<{
  status: ProductStatus;
  label: string;
  phase: string;
  nextAllowed: ProductStatus[];
  requiresGate?: 'GATE_1_PRODUCT' | 'GATE_2_PUBLISH';
  orchestratorGuidance: string;
}> = [
  {
    status: 'IDEA',
    label: 'Idea',
    phase: 'Discovery',
    nextAllowed: ['RESEARCHING', 'LISTING_ASSETS_READY', 'PUBLISHED'],
    orchestratorGuidance: 'Capture product concept or fast-track an existing live Etsy listing for audit.',
  },
  {
    status: 'RESEARCHING',
    label: 'Researching',
    phase: 'Layer 1',
    nextAllowed: ['SCORED', 'IDEA'],
    orchestratorGuidance: 'Gather commercial signals, competitor context, and buyer language in Research.',
  },
  {
    status: 'SCORED',
    label: 'Scored',
    phase: 'Layer 1',
    nextAllowed: ['APPROVED_FOR_DEVELOPMENT', 'RESEARCHING'],
    orchestratorGuidance: 'Human Decision #1: Approve opportunity before development begins.',
  },
  {
    status: 'APPROVED_FOR_DEVELOPMENT',
    label: 'Approved for Dev',
    phase: 'Layer 2',
    nextAllowed: ['SPECIFICATION_READY'],
    orchestratorGuidance: 'Verify phonics progression & grounded curriculum standards.',
  },
  {
    status: 'SPECIFICATION_READY',
    label: 'Spec Ready',
    phase: 'Layer 3',
    nextAllowed: ['CONTENT_GENERATED'],
    orchestratorGuidance: 'Lock word pool, decodability rules, and activity contract before creation.',
  },
  {
    status: 'CONTENT_GENERATED',
    label: 'Content Generated',
    phase: 'Layer 4',
    nextAllowed: ['QA_PASSED', 'QA_FAILED'],
    orchestratorGuidance: 'Submit educational content to independent QA verification.',
  },
  {
    status: 'QA_FAILED',
    label: 'QA Failed',
    phase: 'Layer 5',
    nextAllowed: ['CONTENT_GENERATED', 'QA_PASSED'],
    orchestratorGuidance: 'Resolve critical QA issues before design or commercialization.',
  },
  {
    status: 'QA_PASSED',
    label: 'QA Passed',
    phase: 'Layer 5',
    nextAllowed: ['DESIGN_READY'],
    orchestratorGuidance: 'Proceed to Canva template layout and printability review.',
  },
  {
    status: 'DESIGN_READY',
    label: 'Design Ready',
    phase: 'Layer 6',
    nextAllowed: ['FINAL_QA'],
    orchestratorGuidance: 'Run visual, printability, and grayscale QA before Approval Gate #1.',
  },
  {
    status: 'FINAL_QA',
    label: 'Final QA',
    phase: 'Gate #1',
    nextAllowed: ['APPROVED', 'QA_FAILED'],
    orchestratorGuidance: 'Submit to Human Approval Gate #1 before starting marketing & listing factory.',
  },
  {
    status: 'APPROVED',
    label: 'Approved',
    phase: 'Gate #1 Passed',
    nextAllowed: ['LISTING_ASSETS_READY'],
    requiresGate: 'GATE_1_PRODUCT',
    orchestratorGuidance: 'Educational product approved. Prepare Etsy listing copy, images, and preview PDF.',
  },
  {
    status: 'LISTING_ASSETS_READY',
    label: 'Listing Assets Ready',
    phase: 'Layer 7',
    nextAllowed: ['READY_TO_PUBLISH', 'OPTIMIZATION_REQUIRED'],
    orchestratorGuidance: 'Run AI Etsy Listing Review to verify SEO, tags, standards honesty, and visual sequence.',
  },
  {
    status: 'READY_TO_PUBLISH',
    label: 'Ready to Publish',
    phase: 'Gate #2',
    nextAllowed: ['PUBLISHED', 'LISTING_ASSETS_READY'],
    orchestratorGuidance: 'Human Approval Gate #2: Confirm final Etsy commercial package before publishing.',
  },
  {
    status: 'PUBLISHED',
    label: 'Published',
    phase: 'Live',
    nextAllowed: ['MONITORING', 'OPTIMIZATION_REQUIRED'],
    requiresGate: 'GATE_2_PUBLISH',
    orchestratorGuidance: 'Live on Etsy. Log MetricSnapshots and monitor CTR, conversion, and buyer reviews.',
  },
  {
    status: 'MONITORING',
    label: 'Monitoring',
    phase: 'Layer 12',
    nextAllowed: ['OPTIMIZATION_REQUIRED', 'PUBLISHED'],
    orchestratorGuidance: 'Track performance snapshots and customer feedback without unnecessary listing churn.',
  },
  {
    status: 'OPTIMIZATION_REQUIRED',
    label: 'Optimization Required',
    phase: 'Layer 12',
    nextAllowed: ['READY_TO_PUBLISH', 'PUBLISHED', 'MONITORING'],
    orchestratorGuidance: 'Run AI Etsy Listing Review, queue approved rewrites or a single-variable experiment.',
  },
];

export function createEmptyEducation(): EducationProfile {
  return {
    learningObjective: '',
    phonicsSkill: '',
    prerequisites: '',
    scope: '',
    sequencePosition: '',
    decodingSkills: '',
    encodingSkills: '',
    vocabularyConstraints: '',
    heartWords: '',
    difficultyLevel: 'Developing',
  };
}

export function createEmptyListing(): ListingData {
  return {
    etsyTitle: '',
    etsyDescription: '',
    etsyTags: [],
    etsyPrice: '',
    etsyAttributes: '',
    etsyFaq: '',
    etsyImageAltTexts: [],
    etsyImageSequence: [],
    etsyUrl: '',
    tptTitle: '',
    websiteTitle: '',
    keywords: [],
    positioning: '',
  };
}

export function createEmptyAssets(): AssetsData {
  return {
    canvaUrl: '',
    pdfUrl: '',
    answerKeyUrl: '',
    previewPdfUrl: '',
    pinterestUrl: '',
    videoUrl: '',
    zipUrl: '',
    teacherGuideUrl: '',
    uploadedFileName: '',
    uploadedFileSummary: '',
    uploadedAt: '',
  };
}

export function getStateMeta(status: ProductStatus) {
  return PRODUCT_STATES.find((s) => s.status === status) ?? PRODUCT_STATES[0];
}

export function formatFirestoreDate(ts: unknown): string {
  if (!ts) return '—';
  if (typeof ts === 'string') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? ts : d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts && typeof (ts as { toDate: () => Date }).toDate === 'function') {
    const d = (ts as { toDate: () => Date }).toDate();
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }
  return 'Just now';
}

// ============================================================================
// PHASE 6 (ANALYZER v2) & PHASE 2 (NON-VISUAL VA SPECIFICATION FACTORY) TYPES
// ============================================================================

export type V2DimensionKey =
  | 'buyer_problem'
  | 'etsy_demand'
  | 'market_whitespace'
  | 'discovery_fit'
  | 'unit_economics'
  | 'differentiation'
  | 'portfolio_fit';

export type V2EvidencePlatform = 'etsy' | 'tpt' | 'pinterest' | 'reddit' | 'quora' | 'free' | 'other';
export type V2EvidenceRole = 'offer' | 'buyer' | 'pain' | 'alternative' | 'context' | 'measure';
export type V2EvidenceSignal = 'supports' | 'contradicts' | 'neutral';
export type V2ConfidenceGrade = 'A' | 'B' | 'C' | 'D' | 'E';
export type V2OpportunityVerdict =
  | 'SKIP'
  | 'RESEARCH INCOMPLETE'
  | 'REPOSITION'
  | 'VALIDATE WITH MVP'
  | 'BUILD NOW';

export type V2AuthorizationScope =
  | 'PAPER_TRIAL'
  | 'PROVISIONAL_LIMITED_SPEC'
  | 'PAID_PILOT'
  | 'FULL_BUILD';

export type V2OpportunityStatus =
  | 'DRAFT'
  | 'SHORTLISTED'
  | 'AUTHORIZED_PROVISIONAL'
  | 'AUTHORIZED_BUILD'
  | 'PARKED'
  | 'DISMISSED';

export interface V2OpportunityDimensions {
  buyer_problem: number;
  etsy_demand: number;
  market_whitespace: number;
  discovery_fit: number;
  unit_economics: number;
  differentiation: number;
  portfolio_fit: number;
}

export interface V2OpportunityConstraints {
  fatal_issue?: boolean;
  unresolved_contradictions?: boolean;
  gap_reviewed?: boolean;
  costs_reviewed?: boolean;
  instruction_reviewed?: boolean;
  rights_reviewed?: boolean;
  scope_reviewed?: boolean;
  volume_supported?: boolean;
  sensitivity_passed?: boolean;
  exact_demand?: boolean;
  residual_need_supported?: boolean;
}

export type V2EvidenceVerificationStatus = 'unverified' | 'verified' | 'disputed';

export interface V2EvidenceRecord {
  platform: V2EvidencePlatform;
  url: string;
  observed_at: string; // YYYY-MM-DD
  fact: string;
  relevance: number; // 1-5
  reliability: number; // 1-5
  freshness: number; // 1-5
  role: V2EvidenceRole;
  signal: V2EvidenceSignal;
  dedupe_key: string;
  query?: string;
  source_type?: string;
  limitation?: string;
  content_date?: string;
  verificationStatus?: V2EvidenceVerificationStatus;
}

export type AssumptionProvenance = 'verified' | 'owner-supplied' | 'calculated' | 'hypothetical';

export interface StudioEconomicsProfile {
  sellerJurisdiction: string;
  currency: string;
  decisionHorizonMonths: number;
  monthlyContributionTarget: number;
  defaultMaxCashBudget: number;
  defaultMaxHoursBudget: number;
  defaultPrice: number;
  defaultDiscountRate: number;
  etsyListingFee: number;
  etsyTransactionRate: number;
  etsyPaymentRate: number;
  etsyPaymentFixed: number;
  etsyRegulatoryRate: number;
  etsyFxRate: number;
  offsiteAdsShare: number;
  offsiteAdsRate: number;
  refundLossRate: number;
  taxReserveRate: number;
  paidCac: number;
  supportMinutesPerOrder: number;
  supportHourlyRate: number;
  cannibalizationShare: number;
  displacedLostMargin: number;
  monthlyFixedCost: number;
  setupCashFixed: number;
  ownerHourlyRate: number;
  vaHourlyRate: number;
  qaHourlyRate: number;
  provenance: Record<string, AssumptionProvenance>;
  updatedAt: string;
}

export interface V2RejectedEvidenceLog {
  index: number;
  rawSummary: string;
  url?: string;
  observed_at?: string;
  dedupe_key?: string;
  reasons: string[];
}

export interface V2BudgetCompliance {
  maxCashBudget: number;
  maxHoursBudget: number;
  ownerHours: number;
  vaHours: number;
  qaHours: number;
  combinedHours: number;
  totalCashSetup: number;
  hoursExceeded: boolean;
  cashExceeded: boolean;
  withinBudget: boolean;
  breachReasons: string[];
}

export interface V2FunnelCompliance {
  mechanismCount: number;
  meetsMinimum12: boolean;
  hasExistingRepair: boolean;
  hasNoBuildBaseline: boolean;
  finalistCount: number;
  meetsFinalistRange3To5: boolean;
  warnings: string[];
}

export interface V2EconomicsTask {
  task: string;
  kind: 'owner' | 'paid';
  hours: number;
  hourly: number;
}

export interface V2EconomicsScenarioInput {
  price: number;
  discount: number;
  transaction: number;
  processing: number;
  processing_fixed: number;
  renewal: number;
  fx: number;
  other_rate: number;
  other_variable: number;
  offsite_share: number;
  offsite_rate: number;
  refund_loss: number;
  paid_cac: number;
  support_minutes: number;
  support_hourly: number;
  displaced_share: number;
  lost_margin: number;
  monthly_fixed: number;
  visits: number;
  conversion: number;
  effort_factor: number;
}

export interface V2EconomicsInput {
  currency: string;
  months: number;
  monthly_target: number;
  fee_basis: string;
  volume_basis: string;
  cost_basis: string;
  setup_cash: number;
  tasks: V2EconomicsTask[];
  scenarios: {
    low: V2EconomicsScenarioInput;
    base: V2EconomicsScenarioInput;
    high: V2EconomicsScenarioInput;
  };
}

export interface V2EconomicsScenarioResult {
  realized_price: number;
  orders_month: number;
  monthly_sales: number;
  percentage_drag: number;
  fixed_per_order: number;
  unit_contribution: number;
  margin_pct: number | null;
  build_cost: number;
  monthly_contribution: number;
  horizon_profit: number;
  roi_pct: number | null;
  break_even_orders: number | null;
  monthly_visits_to_break_even: number | null;
  conversion_to_break_even: number | null;
  monthly_orders_for_target: number | null;
  minimum_list_price: number | null;
  payback_months: number | null;
  profit_per_build_hour: number | null;
  viable_unit: boolean;
  recovers_within_horizon: boolean;
}

export type V2StressShockKey =
  | 'zero_sales'
  | 'price_minus_20'
  | 'conversion_half'
  | 'double_setup'
  | 'extra_15pct_cost'
  | 'quarter_displaced'
  | 'combined';

export interface V2StressOutcome {
  horizon_profit: number;
  unit_contribution: number;
  recovers_within_horizon: boolean;
}

export interface V2EconomicsResult {
  currency: string;
  months: number;
  build_hours: number;
  cash_setup: number;
  owner_time_cost: number;
  scenarios: {
    low: V2EconomicsScenarioResult;
    base: V2EconomicsScenarioResult;
    high: V2EconomicsScenarioResult;
  };
  stress?: Record<V2StressShockKey, V2StressOutcome>;
}

export interface V2OpportunityInput {
  idea: string;
  as_of: string;
  dimensions: V2OpportunityDimensions;
  constraints?: V2OpportunityConstraints;
  economics?: V2EconomicsInput | null;
  evidence?: V2EvidenceRecord[];
}

export interface V2OpportunityScoreResult {
  idea: string;
  as_of: string;
  opportunity_score: number; // 0-10
  score_100: number; // 0-100
  weighted_contributions: Record<V2DimensionKey, number>;
  raw_dimensions: V2OpportunityDimensions;
  dimension_scores: V2OpportunityDimensions;
  evidence: {
    accepted_records: number;
    rejected_records: number;
    rejections: Array<{ index: number; reasons: string[] }>;
    paid_clusters: number;
    buyer_clusters: number;
    pain_clusters: number;
    channels: string[];
    confidence_points_out_of_100: number;
    confidence_grade: V2ConfidenceGrade;
    confidence_caps: string[];
  };
  economics: V2EconomicsResult | null;
  missing_reviews: string[];
  indicative_verdict: V2OpportunityVerdict;
  verdict_reasons: string[];
}

export interface ReuseAssessmentInput {
  sourceProductId?: string;
  sourceProductName: string;
  sourceRevision: string;
  proposedFormat: string;
  rightsCleared: boolean | null;
  freshBuildHours: number | null;
  adaptedBuildHours: number | null;
  includesInspectionAndQa: boolean;
  notes?: string;
}

export interface ReuseAssessmentResult extends ReuseAssessmentInput {
  id: string;
  hoursSaved: number | null; // signed; negative if adaptation is slower
  reuseEfficiencyPct: number | null; // 0-100 clipped display only; null when withheld
  withheldReason: string | null;
  evaluatedAt: string;
}

export interface SignalStreamSnapshot {
  capturedAt: string;
  catalogAdjacency: { status: 'AVAILABLE' | 'UNKNOWN'; summary: string; previousSkill?: string; missingPractice?: string; nextSkill?: string };
  publicResearch: { status: 'AVAILABLE' | 'PARTIAL' | 'UNAVAILABLE'; summary: string; failedSearches: string[] };
  customerFeedback: { status: 'AVAILABLE' | 'UNKNOWN'; summary: string; count: number };
  sellerMetrics: { status: 'AVAILABLE' | 'UNAUTHORIZED' | 'UNKNOWN'; summary: string; dateRange?: string; denominator?: string };
  assetReuse: { status: 'AVAILABLE' | 'UNKNOWN'; summary: string; sourceRevision?: string; rightsStatus?: string };
}

export interface IdeationMechanismItem {
  id: string;
  title: string;
  category: 'EXISTING_REPAIR' | 'REUSE_EXTENSION' | 'ORIGINAL_ACTIVITY' | 'PARENT_ROUTINE' | 'CLASSROOM_TOOL' | 'SEQUENCE_SYSTEM' | 'NO_BUILD_BASELINE';
  learnerStage: string;
  obstacle: string;
  buyerTask: string;
  mechanism: string;
  disposition: 'FINALIST' | 'COMBINED' | 'PARKED' | 'REJECTED' | 'BASELINE';
  dispositionReason: string;
}

export type CompetitorFeatureCell = 'Y' | 'N' | 'partial' | '?';

export interface CompetitorMatrixRow {
  platform: V2EvidencePlatform;
  sellerOrProduct: string;
  url: string;
  dedupeKey: string;
  price: string;
  scope: string;
  buyer: string;
  proofProxy: string;
  features: Record<string, CompetitorFeatureCell>;
  missingOrWeak: string;
}

export interface OpportunityDecisionRecord {
  id: string;
  version: number;
  promotionKey: string; // idempotent key linking retries to same product
  isTrainingFixture?: boolean;
  title: string;
  family: string;
  productType: string;
  buyerJob: string;
  learnerPrerequisite: string;
  headlinePromise: string;
  strongestReasonToBuy: string;
  strongestContraryOffer: string;
  discoveryPhrase: string;
  priceHypothesis: string;
  reversalCondition: string;
  buyerMarket: string;
  sellerFeeJurisdiction: string;
  deliveryFormat: string;
  decisionHorizonMonths: number;
  status: V2OpportunityStatus;
  input: V2OpportunityInput;
  scoreResult: V2OpportunityScoreResult;
  dimensionRationales: Record<V2DimensionKey, { reason: string; counterpoint: string }>;
  twoProxySensitivity?: {
    removedClusters: string[];
    rankedClusters?: Array<{ cluster: string; strengthScore: number }>;
    revisedDemandScore: number;
    result: V2OpportunityScoreResult;
    verdictFlipped: boolean;
    sensitivityPassed?: boolean;
    appliedConservativeVerdict?: V2OpportunityVerdict;
  } | null;
  rejectedEvidenceLog?: V2RejectedEvidenceLog[];
  budgetCompliance?: V2BudgetCompliance;
  funnelCompliance?: V2FunnelCompliance;
  economicsProvenance?: {
    source: 'studio-economics' | 'manual' | 'training-fixture';
    sellerJurisdiction: string;
    hypotheticalFields: string[];
  };
  reuseAssessment?: ReuseAssessmentResult | null;
  signalSnapshot: SignalStreamSnapshot;
  ideationFunnel: IdeationMechanismItem[];
  competitorFeatureColumns: string[];
  competitorMatrix: CompetitorMatrixRow[];
  authorization?: {
    scope: V2AuthorizationScope;
    provisional: boolean;
    maxApprovedCash: number;
    maxApprovedHours: number;
    approver: string;
    authorizedAt: string;
    notes: string;
  } | null;
  linkedProductId?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================================================
// PHASE 2 — IMMUTABLE NON-VISUAL VA SPECIFICATION, PACKET VALIDATOR & QA TYPES
// ============================================================================

export type SpecPaperSize = 'A4' | 'Letter';
export type SpecItemRole = 'demo' | 'practice' | 'transfer' | 'review';
export type SpecPageAudience = 'adult' | 'child';

export interface SpecScopeContract {
  buyer: string;
  learnerPrerequisite: string;
  targetPatterns: string;
  instructionalOrder: string;
  allowedExceptions: string;
  forbiddenSubstitutions: string[];
  supportedDialect: string;
  oralVocabularyGuidance: string;
  completionBehavior: string;
  cannotClaim: string[];
  standardsApplicable: boolean;
  standardsNotApplicableReason?: string;
  verifiedStandards: StandardAlignment[];
  restrictedSingleLetterCvc?: boolean;
}

export interface SpecJobTicket {
  projectId: string;
  versionLabel: string;
  stage: 'TRAINING_FIXTURE' | 'PAPER_TRIAL' | 'PROVISIONAL_SPEC' | 'PAID_PILOT' | 'APPROVED_SPEC';
  ownerRole: string;
  vaRole: string;
  reviewerRole: string;
  allowedWork: string;
  sequenceNote: string;
  deadlines: string;
  taskHourBudget: Array<{ task: string; role: 'owner' | 'va' | 'reviewer'; hours: number }>;
  stopRules: string[];
  sourceFolders: string[];
  expectedOutputNames: string[];
  forbiddenChanges: string[];
}

export interface SpecNoviceBriefing {
  plainEnglishJob: string;
  glossary: Array<{ term: string; plainDefinition: string }>;
  workedExample: string;
  plausibleMistake: string;
  exactAdultResponse: string;
  prohibitedChanges: string[];
  escalationTriggers: string[];
}

export interface SpecPrintRules {
  declaredSizes: SpecPaperSize[];
  orientation: 'Portrait' | 'Landscape';
  coordinateOrigin: string;
  workingFrameMm: { width: number; height: number };
  frameOriginsBySizeMm: Partial<Record<SpecPaperSize, { x: number; y: number }>>;
  safeMarginsNote: string;
  typography: Array<{ role: string; fontName: string; sizePt: number; weight: string; leadingPt?: number; licenseNote: string }>;
  colorAndContrast: string;
  rulerCheckRule: string;
  overflowRule: string;
}

export interface SpecWordItem {
  id: string;
  text: string;
  caseRule?: 'lowercase' | 'uppercase' | 'sentence' | 'exact';
  punctuationRule?: string;
  groups: string[]; // grapheme groups; join('') === text
  pronunciationGuide?: string;
  targetPattern?: string;
  exceptionsNote?: string;
  vocabularySupport?: string;
  answer: string;
  acceptedVariants?: string;
  role: SpecItemRole;
  check: string;
}

export interface SpecPlacement {
  occurrenceId: string; // e.g., P06.01.L
  itemId: string; // references SpecWordItem.id
  row: number;
  column: number;
  xMm: number;
  yMm: number;
  widthMm: number;
  heightMm: number;
  styling: string;
  literalCopy: string;
  expectedResponse: string;
  keyRowRef?: number;
  correctionBranch: string;
  nextStep: string;
  optionalAsset?: {
    assetId: string; // 'none' or approved ID
    literalSubject: string;
    acceptableMeaning: string;
    forbiddenAlternatives: string;
    placementNote: string;
    rightsStatus: string;
    ambiguityWarning: string;
  } | null;
}

export interface SpecActivityLogic {
  setup: string;
  adultRole: string;
  childRole: string;
  exactTurnScript: string;
  correctPath: string;
  incorrectPath: string;
  noResponsePath: string;
  resetRule: string;
  finishRule: string;
  supportAndIndependentCheck: string;
}

export interface SpecPage {
  id: string;
  pageNumber: number;
  template: string;
  audience: SpecPageAudience;
  purpose: string;
  prerequisite: string;
  visibleTitle: string; // or "None — do not print title"
  adultCopy: string;
  childCopy: string; // or "None — adult gives the direction"
  footerText: string;
  readingOrder: string;
  items: string[]; // ordered SpecWordItem IDs
  key_for?: string[]; // only for adult key pages
  placements: SpecPlacement[];
  copy: string; // internal label matching check_packet.py
  check: string; // acceptance test for this page
}

export interface SpecFileEntry {
  name: string;
  size: SpecPaperSize;
  pages: string[];
}

export interface PacketValidationResult {
  passed: boolean;
  structure: 'PASS' | 'FAIL';
  releaseStatus: 'PENDING HUMAN CHECKS' | 'BLOCKED';
  itemsCount: number;
  instancesCount: number;
  pagesPerSize: number;
  filesCount: number;
  errors: string[];
  educationalRegressionErrors: string[];
  vagueInstructionErrors: string[];
}

export type QaGateCategory =
  | 'PHONICS'
  | 'CONTENT'
  | 'INSTRUCTION'
  | 'PRINT_ACCESSIBILITY'
  | 'STANDARDS_CLAIMS';

export interface QaFinding {
  id: string;
  gate: QaGateCategory;
  severity: 'CRITICAL' | 'MAJOR' | 'MINOR';
  targetId: string; // exact item ID, placement ID, or page ID
  issue: string;
  evidence: string;
  repairKind: 'MECHANICAL_RECONSTRUCTIBLE' | 'HUMAN_REVIEW_REQUIRED';
  suggestedFix: string;
}

export interface QaRepairRecord {
  passNumber: number;
  timestamp: string;
  kind: 'MECHANICAL_AUTO_APPLIED' | 'PROPOSED_FOR_HUMAN_REVIEW';
  author: string;
  reason: string;
  affectedIds: string[];
  beforeSummary: string;
  afterSummary: string;
  status: 'APPLIED' | 'PENDING_HUMAN_APPROVAL' | 'APPROVED_BY_HUMAN' | 'REJECTED_BY_HUMAN';
}

export interface QaReviewRun {
  id: string;
  specRevisionId: string;
  specVersionHash: string;
  ranAt: string;
  reviewerStatus: 'COMPLETED' | 'UNAVAILABLE' | 'FAILED';
  structuralResult: PacketValidationResult;
  hiddenKeyAudit: {
    status: 'MATCH' | 'MISMATCH' | 'UNAVAILABLE';
    checkedCount: number;
    mismatches: Array<{ itemId: string; expectedAnswer: string; independentAnswer: string; note: string }>;
  };
  gateScores: Record<QaGateCategory, number>;
  overallQaScore: number;
  criticalCount: number;
  majorCount: number;
  minorCount: number;
  findings: QaFinding[];
  repairPassCount: number;
  repairs: QaRepairRecord[];
  blocksGate1: boolean;
  blockReasons: string[];
}

export interface SpecRevision {
  id: string;
  productId: string | null; // null for isolated Benny P01 training fixture
  opportunityDecisionId?: string | null;
  isTrainingFixture: boolean;
  project: string;
  version: string; // e.g., P01, v1.0, v1.1
  revisionNumber: number;
  versionHash: string;
  status: 'DRAFT' | 'HOLD' | 'QA_PASSED' | 'GATE_1_SIGNED' | 'SUPERSEDED';
  key_required: boolean;
  literal_reading: boolean;
  declared_sizes: SpecPaperSize[];
  jobTicket: SpecJobTicket;
  scopeContract: SpecScopeContract;
  noviceBriefing: SpecNoviceBriefing;
  printRules: SpecPrintRules;
  activityLogic: SpecActivityLogic;
  items: SpecWordItem[];
  pages: SpecPage[];
  files: SpecFileEntry[];
  batchProgress?: {
    totalBatches: number;
    completedBatches: number;
    lastValidBatch: number;
    interruptedReason?: string | null;
  };
  gate1SignOff?: {
    approvalId: string;
    signedBy: string;
    signedAt: string;
    qaRunId: string;
    note: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface VaBlockerItem {
  id: string;
  targetId: string; // page ID or placement ID
  description: string;
  status: 'OPEN' | 'RESOLVED' | 'REOPENED';
  createdAt: string;
  updatedAt: string;
  resolutionNote?: string;
}

export interface VaEffortLogEntry {
  id: string;
  role: 'owner' | 'va' | 'reviewer';
  task: string;
  estimatedHours: number;
  actualHours: number;
  loggedAt: string;
  note?: string;
}

export interface VaChecklistState {
  specRevisionId: string;
  specVersionHash: string;
  setupAcknowledged: boolean;
  noRewriteRuleAcknowledged: boolean;
  proofSequenceBySize: Partial<Record<SpecPaperSize, boolean>>;
  pageCompleted: Record<string, boolean>; // pageId -> checked
  pageNotes: Record<string, string>;
  keyReconciled: boolean;
  countsReconciled: boolean;
  reviewerName: string;
  vaSignOffName: string;
  vaSignOffAt: string | null;
  blockers: VaBlockerItem[];
  effortLog: VaEffortLogEntry[];
  lastExportedVersionHash?: string | null;
  lastExportedAt?: string | null;
  updatedAt: string;
}

export interface WorkspaceCapabilities {
  geminiConfigured: boolean;
  etsyApiConfigured: boolean;
  googleDriveSupported: boolean;
  checkedAt: string;
}


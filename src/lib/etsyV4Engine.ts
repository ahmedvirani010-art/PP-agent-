import type {
  EtsyReviewReport,
  PolicyWatchSource,
  ProductMaster,
  ReviewFinding,
  ReviewVerdict,
  V4CannibalizationOverlap,
  V4CriterionEntry,
  V4CriterionId,
  V4DeliveryFileInput,
  V4DeliveryInput,
  V4DimensionKey,
  V4DimensionSummary,
  V4EditorialCheckDecision,
  V4Grade,
  V4ImprovementStep,
  V4MediaInput,
  V4PeriodMetricsInput,
  V4PolicyChecksInput,
  V4PolicyReadinessStatus,
  V4RawValidationViolation,
  V4RevenueBridge,
  V4ScoreComparison,
  V4ScoreSummary,
  V4StatusLedger,
} from '../types/phonics';

export const ETSY_POLICY_BASELINE_DATE = '2026-11-08';

export const ETSY_POLICY_SOURCES: PolicyWatchSource[] = [
  {
    id: 'ai-disclosure',
    topic: 'AI disclosure and prohibited content',
    url: 'https://www.etsy.com/seller-handbook/article/1275449912004',
    baselinePageDate: '2026-10-22',
    baselineCheckedDate: '2026-11-08',
  },
  {
    id: 'ai-photo-editing',
    topic: 'AI photo-editing disclosure guidance',
    url: 'https://www.etsy.com/seller-handbook/article/1522733284810',
    baselinePageDate: '2026',
    baselineCheckedDate: '2026-11-18',
  },
  {
    id: 'creativity-standards',
    topic: 'Creativity Standards & seller-prompted AI',
    url: 'https://www.etsy.com/legal/creativity/',
    baselinePageDate: '2025-06-10',
    baselineCheckedDate: '2026-11-08',
  },
  {
    id: 'listing-images',
    topic: 'Listing Image Requirements & digital previews',
    url: 'https://www.etsy.com/legal/policy/listing-image-requirements/253962679005',
    baselinePageDate: 'Not recorded',
    baselineCheckedDate: '2026-11-08',
  },
  {
    id: 'listing-limits',
    topic: 'Title, tag, photo and video platform limits',
    url: 'https://help.etsy.com/hc/en-us/articles/115015628707-How-to-Create-a-Listing',
    baselinePageDate: 'Not recorded',
    baselineCheckedDate: '2026-11-08',
  },
  {
    id: 'digital-delivery',
    topic: 'Digital files, sizes, filenames and delivery rules',
    url: 'https://help.etsy.com/hc/en-us/articles/115015628347-How-to-Manage-Your-Digital-Listings',
    baselinePageDate: 'Not recorded',
    baselineCheckedDate: '2026-11-08',
  },
  {
    id: 'alt-text',
    topic: 'Image alt text guidance (250-char limit)',
    url: 'https://help.etsy.com/hc/en-us/articles/4406604492823-How-to-Add-a-Text-Alternative-to-Your-Listing-Images',
    baselinePageDate: 'Not recorded',
    baselineCheckedDate: '2026-11-08',
  },
  {
    id: 'titles-2026',
    topic: '2026 concise scannable listing titles guidance',
    url: 'https://www.etsy.com/seller-handbook/article/1399426136697',
    baselinePageDate: '2026-04-27',
    baselineCheckedDate: '2026-11-08',
  },
];

export const V4_DIMENSION_WEIGHTS: Record<V4DimensionKey, number> = {
  S: 30,
  A: 25,
  C: 25,
  D: 15,
  T: 5,
};

export const V4_DIMENSION_LABELS: Record<V4DimensionKey, string> = {
  S: 'Etsy SEO',
  A: 'Answer Readiness',
  C: 'Conversion',
  D: 'Differentiation',
  T: 'Technical',
};

export interface V4CriterionDefinition {
  id: V4CriterionId;
  dimension: V4DimensionKey;
  maxPoints: number;
  shortLabel: string;
  description: string;
}

export const V4_CRITERIA: V4CriterionDefinition[] = [
  // S — Etsy SEO (30 pts, 6 each)
  {
    id: 'S1',
    dimension: 'S',
    maxPoints: 6,
    shortLabel: 'Primary query & intent fit',
    description: 'Matches product form, learning stage, and primary shopping intent without conflating inferred relevance with verified demand.',
  },
  {
    id: 'S2',
    dimension: 'S',
    maxPoints: 6,
    shortLabel: 'Scannable 2026 title clarity',
    description: 'Easy-to-scan front-loaded title naming the exact item and differentiator accurately (<= 140 chars, concise word count).',
  },
  {
    id: 'S3',
    dimension: 'S',
    maxPoints: 6,
    shortLabel: 'Distinct, valid 13-tag coverage',
    description: 'Covers distinct relevant buyer phrases without wasteful plural, reordered, or category duplicates; hidden tags remain unknown.',
  },
  {
    id: 'S4',
    dimension: 'S',
    maxPoints: 6,
    shortLabel: 'Specific category & attributes',
    description: 'Verifies the most specific relevant Etsy category and available attributes for the item.',
  },
  {
    id: 'S5',
    dimension: 'S',
    maxPoints: 6,
    shortLabel: 'Natural opening terms & retention',
    description: 'Uses important terms naturally near the opening, preserves proven queries, and avoids raw keyword lists.',
  },
  // A — Answer Readiness / AEO (25 pts, 5 each)
  {
    id: 'A1',
    dimension: 'A',
    maxPoints: 5,
    shortLabel: 'Self-contained item & format spec',
    description: 'Clearly states exact item, activity, quantity, and digital format in self-contained copy, distinguishing unique items from file variants.',
  },
  {
    id: 'A2',
    dimension: 'A',
    maxPoints: 5,
    shortLabel: 'Parent readiness cue & first step',
    description: 'Gives a parent a specific, supported readiness cue and first action in plain everyday language.',
  },
  {
    id: 'A3',
    dimension: 'A',
    maxPoints: 5,
    shortLabel: 'Teacher scope, lesson fit & prep',
    description: 'Gives a teacher verified phonics scope, lesson fit, preparation requirements, and decoding-pattern exceptions when material.',
  },
  {
    id: 'A4',
    dimension: 'A',
    maxPoints: 5,
    shortLabel: 'Clear comparison & limitation',
    description: 'Addresses the most consequential buyer comparison or boundary without unsupported superiority claims.',
  },
  {
    id: 'A5',
    dimension: 'A',
    maxPoints: 5,
    shortLabel: 'Evidence trace to actual product',
    description: 'Traces listing claims to observed product evidence with consistent names, counts, boundaries, and terminology.',
  },
  // C — Conversion (25 pts, 5 each)
  {
    id: 'C1',
    dimension: 'C',
    maxPoints: 5,
    shortLabel: 'First image at small search crop',
    description: 'Buyer can recognize the item and read the main message on the cover image at small Etsy grid size.',
  },
  {
    id: 'C2',
    dimension: 'C',
    maxPoints: 5,
    shortLabel: 'Legible actual-content previews',
    description: 'Shows legible delivered material and clear usage steps without misleading props or invented preview pages.',
  },
  {
    id: 'C3',
    dimension: 'C',
    maxPoints: 5,
    shortLabel: 'Delivery, printing & assembly clarity',
    description: 'Clearly states download contents, print formats/options, assembly, extra supplies, and digital vs. physical delivery.',
  },
  {
    id: 'C4',
    dimension: 'C',
    maxPoints: 5,
    shortLabel: 'Value-first hook & objection answers',
    description: 'Leads with core buyer value before audience lists and answers likely objections on suitability, workload, and licensing.',
  },
  {
    id: 'C5',
    dimension: 'C',
    maxPoints: 5,
    shortLabel: 'Concrete reason to buy',
    description: 'Demonstrates value through an actual sequence, sample, saved prep step, or bundle comparison without fake urgency.',
  },
  // D — Differentiation (15 pts, 3 each)
  {
    id: 'D1',
    dimension: 'D',
    maxPoints: 3,
    shortLabel: 'Material difference vs. alternatives',
    description: 'Shows a verified material difference against an observed close alternative (marks unknown if competitors are not observed).',
  },
  {
    id: 'D2',
    dimension: 'D',
    maxPoints: 3,
    shortLabel: 'Real design or instructional benefit',
    description: 'Demonstrates buyer benefit beyond a generic word list via real sequence, design choice, illustration, or teaching aid.',
  },
  {
    id: 'D3',
    dimension: 'D',
    maxPoints: 3,
    shortLabel: 'Cohesive session workflow',
    description: 'Shows how included materials work together in a concrete practice session or complete standalone activity.',
  },
  {
    id: 'D4',
    dimension: 'D',
    maxPoints: 3,
    shortLabel: 'Distinct from adjacent shop listings',
    description: 'Distinguishes the listing from adjacent shop items by skill, format, or learning stage.',
  },
  {
    id: 'D5',
    dimension: 'D',
    maxPoints: 3,
    shortLabel: 'Supported distinctive claims',
    description: 'Backs distinctive pedagogy claims with contrasting examples or inspected excerpts instead of bare buzzword badges.',
  },
  // T — Technical Quality (5 pts, 1 each)
  {
    id: 'T1',
    dimension: 'T',
    maxPoints: 1,
    shortLabel: 'Title & description limits',
    description: 'Verifies title and description presence, types, and <= 140-character title compliance.',
  },
  {
    id: 'T2',
    dimension: 'T',
    maxPoints: 1,
    shortLabel: 'Tag punctuation, length & uniqueness',
    description: 'Validates tag count (<= 13), length (<= 20 chars), permitted characters, leading alphanumeric rule, and uniqueness.',
  },
  {
    id: 'T3',
    dimension: 'T',
    maxPoints: 1,
    shortLabel: 'Digital file & delivery limits',
    description: 'Verifies attachment count (<= 5), buyer-visible filename (<= 70 safe chars), supported extension, size (<= 20 MB), and delivery mode.',
  },
  {
    id: 'T4',
    dimension: 'T',
    maxPoints: 1,
    shortLabel: 'Media & alt text limits',
    description: 'Verifies photo count (0-20), optional videos (<= 2, 5-15s each), and image alt texts (<= 250 chars each).',
  },
  {
    id: 'T5',
    dimension: 'T',
    maxPoints: 1,
    shortLabel: 'Reconciled versions & file contents',
    description: 'Reconciles listed versions, actual attached files, and buyer-facing download instructions with no missing or duplicate pages.',
  },
];

export const V4_CRITERION_POINTS: Record<V4CriterionId, number> = Object.fromEntries(
  V4_CRITERIA.map((c) => [c.id, c.maxPoints])
) as Record<V4CriterionId, number>;

export const V4_CRITERION_IDS: V4CriterionId[] = V4_CRITERIA.map((c) => c.id);
const V4_CRITERION_SET = new Set<string>(V4_CRITERION_IDS);

export const TITLE_MAX = 140;
export const TAG_COUNT = 13;
export const TAG_MAX = 20;
export const MAX_DIGITAL_FILES = 5;
export const MAX_DIGITAL_FILE_MB = 20;
export const MAX_FILENAME_CHARS = 70;
export const MAX_PHOTO_COUNT = 20;
export const MAX_VIDEO_COUNT = 2;
export const MAX_ALT_TEXT_CHARS = 250;

export const SUPPORTED_DIGITAL_EXTENSIONS = new Set<string>([
  '.bmp',
  '.doc',
  '.gif',
  '.jpeg',
  '.jpg',
  '.mobi',
  '.mov',
  '.mp3',
  '.mpeg',
  '.pdf',
  '.png',
  '.psp',
  '.rtf',
  '.stl',
  '.txt',
  '.zip',
  '.epub',
  '.ibook',
]);

export const RISKY_CLAIM_PATTERNS: Array<{ label: string; regex: RegExp }> = [
  { label: 'science of reading aligned', regex: /\bscience of reading aligned\b/i },
  { label: 'orton-gillingham', regex: /\borton[- ]gillingham\b/i },
  { label: 'dyslexia-friendly', regex: /\bdyslexia[- ]friendly\b/i },
  { label: 'guaranteed', regex: /\bguaranteed\b/i },
  { label: 'mastery/mastered', regex: /\bmaster(?:y|ed|s)?\b/i },
];

export function sanitizeV4Grade(raw: unknown): V4Grade {
  if (raw === null || raw === undefined || raw === 'null' || raw === 'unknown') return null;
  if (typeof raw === 'boolean') return null;
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (num === 0 || num === 0.5 || num === 1) return num;
  return null;
}

/**
 * Exact deterministic TypeScript port of scripts/score_audit.py.
 * Computes earned & assessable points ONLY on non-null grades, sets total_100 only at 100% coverage.
 */
export function summarizeV4Grades(
  row: Partial<Record<V4CriterionId, V4Grade>>,
  strict = false
): V4ScoreSummary {
  if (!row || typeof row !== 'object' || Array.isArray(row)) {
    throw new Error('Expected an object with criterion IDs S1 through T5 per scorecard');
  }
  for (const key of Object.keys(row)) {
    if (!V4_CRITERION_SET.has(key)) {
      throw new Error(`Unexpected criterion ID: ${key}`);
    }
  }

  const known: Partial<Record<V4CriterionId, 0 | 0.5 | 1>> = {};
  for (const id of V4_CRITERION_IDS) {
    const val = row[id];
    if (val === undefined || val === null) continue;
    if (typeof val !== 'number' || (val !== 0 && val !== 0.5 && val !== 1)) {
      if (strict) {
        throw new Error('Use 0, 0.5, 1 or null');
      }
      continue;
    }
    known[id] = val;
  }

  const countKeys = (keys: V4CriterionId[], maxPts?: number): V4DimensionSummary => {
    let earned = 0;
    let assessable = 0;
    for (const k of keys) {
      const g = known[k];
      if (g !== undefined) {
        earned += V4_CRITERION_POINTS[k] * g;
        assessable += V4_CRITERION_POINTS[k];
      }
    }
    return {
      earned: Math.round(earned * 100) / 100,
      assessable: Math.round(assessable * 100) / 100,
      maxPoints: maxPts ?? assessable,
    };
  };

  const knownIds = Object.keys(known) as V4CriterionId[];
  const overall = countKeys(knownIds, 100);
  const unknown = V4_CRITERION_IDS.filter((id) => known[id] === undefined).sort();

  const dimensions = {} as Record<V4DimensionKey, V4DimensionSummary>;
  for (const dim of Object.keys(V4_DIMENSION_WEIGHTS) as V4DimensionKey[]) {
    const dimKnown = knownIds.filter((id) => id.startsWith(dim));
    dimensions[dim] = countKeys(dimKnown, V4_DIMENSION_WEIGHTS[dim]);
  }

  return {
    earned: overall.earned,
    assessable: overall.assessable,
    coveragePct: Math.round((overall.assessable / 100) * 100),
    total_100: overall.assessable === 100 ? overall.earned : null,
    unknown,
    dimensions,
  };
}

/**
 * Exact deterministic TypeScript port of score_audit.py score().
 * Compares current and proposed ONLY across shared non-null criterion IDs.
 */
export function scoreV4Audit(
  data: {
    current?: Partial<Record<V4CriterionId, V4Grade>>;
    proposed?: Partial<Record<V4CriterionId, V4Grade>>;
  },
  strict = false
): {
  current?: V4ScoreSummary;
  proposed?: V4ScoreSummary;
  comparison?: V4ScoreComparison;
} {
  if (!data || typeof data !== 'object' || (!data.current && !data.proposed)) {
    throw new Error('Supply current and/or proposed');
  }
  const result: {
    current?: V4ScoreSummary;
    proposed?: V4ScoreSummary;
    comparison?: V4ScoreComparison;
  } = {};

  if (data.current) {
    result.current = summarizeV4Grades(data.current, strict);
  }
  if (data.proposed) {
    result.proposed = summarizeV4Grades(data.proposed, strict);
  }

  if (data.current && data.proposed) {
    const shared = V4_CRITERION_IDS.filter(
      (id) =>
        data.current![id] !== undefined &&
        data.current![id] !== null &&
        data.proposed![id] !== undefined &&
        data.proposed![id] !== null
    );
    const beforeMap: Partial<Record<V4CriterionId, V4Grade>> = {};
    const afterMap: Partial<Record<V4CriterionId, V4Grade>> = {};
    for (const id of shared) {
      beforeMap[id] = data.current[id] ?? null;
      afterMap[id] = data.proposed[id] ?? null;
    }
    const before = summarizeV4Grades(beforeMap, strict);
    const after = summarizeV4Grades(afterMap, strict);
    result.comparison = {
      ids: shared,
      assessable: before.assessable,
      current: before.earned,
      proposed: after.earned,
      delta: shared.length > 0 ? Math.round((after.earned - before.earned) * 100) / 100 : null,
    };
  }

  return result;
}

function normalizeTag(text: string): string {
  return text.trim().toLowerCase().replace(/\s+/g, ' ');
}

function isUnicodeAlphaNum(ch: string): boolean {
  return /^[\p{L}\p{N}]$/u.test(ch);
}

function isAllowedTagChar(ch: string): boolean {
  return isUnicodeAlphaNum(ch) || ch === ' ' || ch === "'" || ch === '-' || ch === '’' || ch === '‘';
}

export function getFileExtension(name: string): string {
  const trimmed = name.trim();
  const lastDot = trimmed.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === trimmed.length - 1) return '';
  return trimmed.slice(lastDot).toLowerCase();
}

export function validateSingleFileDeterministic(
  fileName: string,
  sizeMb: number | null,
  totalFileCount = 1
): {
  filenameValid: boolean;
  filenameIssue?: string;
  sizeValid: boolean;
  sizeIssue?: string;
  extensionValid: boolean;
  extensionIssue?: string;
  fileCountValid: boolean;
  fileCountIssue?: string;
  extension: string;
} {
  const trimmed = (fileName || '').trim();
  const extension = getFileExtension(trimmed);

  let filenameValid = true;
  let filenameIssue: string | undefined;
  if (!trimmed || !/^[A-Za-z0-9_.-]{1,70}$/.test(trimmed)) {
    filenameValid = false;
    if (!trimmed) {
      filenameIssue = 'Attached file is missing a buyer-visible filename.';
    } else if (trimmed.length > MAX_FILENAME_CHARS) {
      filenameIssue = `Filename is ${trimmed.length} characters (Etsy max is ${MAX_FILENAME_CHARS}). Rename before uploading to Etsy.`;
    } else {
      filenameIssue =
        'Filename contains spaces or unsupported symbols. Etsy buyer-visible filenames allow only letters, numbers, periods, underscores, and hyphens (no spaces).';
    }
  }

  let extensionValid = true;
  let extensionIssue: string | undefined;
  if (!extension || !SUPPORTED_DIGITAL_EXTENSIONS.has(extension)) {
    extensionValid = false;
    extensionIssue = `Extension "${extension || 'none'}" is not in Etsy's supported digital attachment list (.pdf, .zip, .png, .jpg, .txt, .doc, etc.).`;
  }

  let sizeValid = true;
  let sizeIssue: string | undefined;
  if (sizeMb !== null) {
    if (typeof sizeMb !== 'number' || !Number.isFinite(sizeMb) || sizeMb <= 0 || sizeMb > MAX_DIGITAL_FILE_MB) {
      sizeValid = false;
      sizeIssue = `File size (${sizeMb} MB) exceeds Etsy's ${MAX_DIGITAL_FILE_MB} MB per-file digital upload limit.`;
    }
  }

  const fileCountValid = totalFileCount <= MAX_DIGITAL_FILES;
  const fileCountIssue = fileCountValid
    ? undefined
    : `Digital delivery permits at most ${MAX_DIGITAL_FILES} attached files (found ${totalFileCount}).`;

  return {
    filenameValid,
    filenameIssue,
    sizeValid,
    sizeIssue,
    extensionValid,
    extensionIssue,
    fileCountValid,
    fileCountIssue,
    extension,
  };
}

export interface V4ValidationInput {
  title?: unknown;
  description?: unknown;
  tags?: unknown;
  policy_checks?: Partial<V4PolicyChecksInput> | unknown;
  delivery?: Partial<V4DeliveryInput> | unknown;
  media?: Partial<V4MediaInput> | unknown;
  audit_v4?: {
    parent?: V4EditorialCheckDecision | string;
    teacher?: V4EditorialCheckDecision | string;
    accuracy?: V4EditorialCheckDecision | string;
    seo?: V4EditorialCheckDecision | string;
    aeo?: V4EditorialCheckDecision | string;
    readiness?: V4PolicyReadinessStatus | string;
  };
  audit_v3?: {
    parent?: V4EditorialCheckDecision | string;
    teacher?: V4EditorialCheckDecision | string;
    readiness?: V4PolicyReadinessStatus | string;
  };
}

export interface V4ValidationResult {
  valid: boolean;
  publish_ready: boolean;
  errors: string[];
  warnings: string[];
  metrics: {
    readiness: {
      status: V4PolicyReadinessStatus;
      issues: string[];
      unresolved: string[];
      basis: string;
    };
    review: {
      parent: V4EditorialCheckDecision;
      teacher: V4EditorialCheckDecision;
      accuracy: V4EditorialCheckDecision;
      seo: V4EditorialCheckDecision;
      aeo: V4EditorialCheckDecision;
    };
    publish_ready: boolean;
    title_chars: number;
    title_words: number;
    description_chars: number;
    tag_count: number;
    tag_lengths: number[];
    risky_claims_found: string[];
  };
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Exact deterministic TypeScript port of scripts/validate_listing.py.
 */
export function validateEtsyListingV4(data: unknown): V4ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!isPlainObject(data)) {
    return {
      valid: false,
      publish_ready: false,
      errors: ['Listing must be a JSON object.'],
      warnings: [],
      metrics: {
        readiness: {
          status: 'Needs confirmation',
          issues: [],
          unresolved: [],
          basis: 'Supplied assertions only; not independent verification or Etsy approval.',
        },
        review: {
          parent: 'unknown',
          teacher: 'unknown',
          accuracy: 'unknown',
          seo: 'unknown',
          aeo: 'unknown',
        },
        publish_ready: false,
        title_chars: 0,
        title_words: 0,
        description_chars: 0,
        tag_count: 0,
        tag_lengths: [],
        risky_claims_found: [],
      },
    };
  }

  const title = typeof data.title === 'string' ? data.title : '';
  const description = typeof data.description === 'string' ? data.description : '';
  let tags: unknown[] = [];

  if (!title.trim()) errors.push('Title is missing.');
  if (!description.trim()) errors.push('Description is missing.');
  if (title.length > TITLE_MAX) {
    errors.push(`Title is ${title.length} characters; max is ${TITLE_MAX}.`);
  }

  const wordMatches = title.match(/\b[\p{L}\p{N}_]+(?:[’'\-][\p{L}\p{N}_]+)?\b/gu) || [];
  const wordCount = wordMatches.length;
  if (wordCount > 15) {
    warnings.push(
      `Title is ${wordCount} words. Etsy's 2026 guidance favors concise, scannable titles; consider fewer than 15 words when clarity allows.`
    );
  }

  if (data.tags === undefined) {
    tags = [];
  } else if (!Array.isArray(data.tags)) {
    errors.push('Tags must be a JSON list.');
    tags = [];
  } else {
    tags = data.tags;
  }

  if (tags.length > TAG_COUNT) {
    errors.push(`Found ${tags.length} tags; Etsy permits at most ${TAG_COUNT}.`);
  } else if (tags.length < TAG_COUNT) {
    warnings.push(
      `Found ${tags.length} tags; using all 13 is the optimization target, not a platform requirement.`
    );
  }

  const normalizedTags: string[] = [];
  tags.forEach((rawTag, index) => {
    const i = index + 1;
    if (typeof rawTag !== 'string') {
      errors.push(`Tag ${i} must be a string.`);
      normalizedTags.push('');
      return;
    }
    if (rawTag !== rawTag.trim()) {
      errors.push(`Tag ${i} has surrounding whitespace.`);
    }
    if (
      rawTag.length > 0 &&
      (!isUnicodeAlphaNum(rawTag[0]) || [...rawTag].some((ch) => !isAllowedTagChar(ch)))
    ) {
      errors.push(`Tag ${i} contains unsupported characters or leading punctuation.`);
    }
    const trimmed = rawTag.trim();
    if (!trimmed) {
      errors.push(`Tag ${i} is blank.`);
    }
    if (trimmed.length > TAG_MAX) {
      errors.push(`Tag ${i} '${trimmed}' is ${trimmed.length} characters; max is ${TAG_MAX}.`);
    }
    normalizedTags.push(normalizeTag(trimmed));
  });

  if (new Set(normalizedTags).size !== normalizedTags.length) {
    errors.push('Duplicate tags detected.');
  }

  // Near-duplicate tag warning via Jaccard token-set overlap >= 0.8
  const tokenSets = normalizedTags.map((t) => new Set(t.match(/[a-z0-9]+/g) || []));
  for (let i = 0; i < tokenSets.length; i++) {
    for (let j = i + 1; j < tokenSets.length; j++) {
      const a = tokenSets[i];
      const b = tokenSets[j];
      if (a.size === 0 || b.size === 0) continue;
      let intersect = 0;
      for (const tok of a) {
        if (b.has(tok)) intersect += 1;
      }
      const union = new Set([...a, ...b]).size;
      const overlap = intersect / Math.max(1, union);
      if (overlap >= 0.8) {
        warnings.push(
          `Tags ${i + 1} and ${j + 1} are very similar ('${String(tags[i])}' / '${String(
            tags[j]
          )}'); consider broader coverage.`
        );
      }
    }
  }

  const combined = `${title}\n${description}`;
  const riskyClaimsFound: string[] = [];
  for (const { label, regex } of RISKY_CLAIM_PATTERNS) {
    if (regex.test(combined)) {
      riskyClaimsFound.push(label);
      warnings.push(
        `Potentially unsupported educational/efficacy claim detected: "${label}". Verify evidence before publishing.`
      );
    }
  }

  // Policy & delivery readiness checks
  const policyErrors: string[] = [];
  const unresolved: string[] = [];
  const issues: string[] = [];

  const rawChecks = data.policy_checks === undefined ? {} : data.policy_checks;
  let checks: Record<string, unknown> = {};
  if (!isPlainObject(rawChecks)) {
    policyErrors.push('policy_checks must be an object.');
  } else {
    checks = rawChecks;
  }

  const boolFields = [
    'seller_original',
    'item_uses_ai',
    'functional_instructions',
    'instructions_generated_by_ai',
    'individual_human_input',
    'ai_prompt_bundle',
    'actual_content_preview',
  ] as const;

  for (const field of boolFields) {
    const val = checks[field];
    if (val !== true && val !== false && val !== null && val !== undefined) {
      policyErrors.push(`policy_checks.${field} must be true, false or null.`);
    }
  }

  const requiredBoolFields = [
    'seller_original',
    'item_uses_ai',
    'functional_instructions',
    'individual_human_input',
    'ai_prompt_bundle',
    'actual_content_preview',
  ] as const;

  for (const field of requiredBoolFields) {
    if (checks[field] !== true && checks[field] !== false) {
      unresolved.push(field);
    }
  }

  if (checks.seller_original === false) {
    issues.push('Seller authorship/original design not established.');
  }
  if (checks.individual_human_input === false) {
    issues.push('Entirely bot-generated content lacks individual human input.');
  }
  if (checks.actual_content_preview === false) {
    issues.push('Visual digital download lacks an actual-content preview.');
  }
  if (checks.ai_prompt_bundle === true) {
    issues.push('AI prompt bundles are prohibited.');
  }
  if (checks.functional_instructions === true) {
    if (checks.instructions_generated_by_ai === true) {
      issues.push('AI-generated functional instructions are prohibited; disclosure is insufficient.');
    } else if (checks.instructions_generated_by_ai !== false) {
      unresolved.push('instructions_generated_by_ai');
    }
  }
  if (checks.item_uses_ai === true) {
    const disclosure = checks.ai_disclosure_text;
    if (typeof disclosure !== 'string' || !disclosure.trim()) {
      issues.push('AI-created item requires an accurate description disclosure.');
    } else if (!description.includes(disclosure)) {
      issues.push('Supplied AI disclosure text is absent from description.');
    }
  }
  if (checks.policy_scope_uncertain !== false) {
    unresolved.push('policy_scope_uncertain');
  }

  const photoEdit = checks.listing_photo_ai_edited;
  if (photoEdit !== undefined && photoEdit !== null && typeof photoEdit !== 'boolean') {
    policyErrors.push('policy_checks.listing_photo_ai_edited must be true, false or null.');
  }
  if (photoEdit === true) {
    const note = checks.photo_edit_note;
    if (typeof note !== 'string' || !note.trim() || !description.includes(note)) {
      warnings.push('Best practice: consider a truthful note about AI edits to listing photos.');
    }
  }

  // Delivery checks
  const rawDelivery = data.delivery === undefined ? {} : data.delivery;
  let delivery: Record<string, unknown> = {};
  if (!isPlainObject(rawDelivery)) {
    policyErrors.push('delivery must be an object.');
  } else {
    delivery = rawDelivery;
  }

  if (delivery.mode !== 'instant' && delivery.mode !== 'made_to_order') {
    unresolved.push('delivery.mode');
  }
  if (delivery.digital_variations === true) {
    issues.push('Digital listing variations are unavailable.');
  } else if (delivery.digital_variations !== false) {
    unresolved.push('delivery.digital_variations');
  }

  const files = delivery.files;
  if (files === undefined || files === null) {
    unresolved.push('delivery.files');
  } else if (!Array.isArray(files)) {
    policyErrors.push('delivery.files must be a list.');
  } else {
    if (files.length > MAX_DIGITAL_FILES) {
      policyErrors.push('Digital delivery permits at most five files.');
    }
    if (delivery.mode === 'instant' && files.length === 0) {
      policyErrors.push('Instant downloads require an attached file.');
    }
    files.forEach((rawFile, idx) => {
      const i = idx + 1;
      if (!isPlainObject(rawFile)) {
        policyErrors.push(`File ${i} must be an object.`);
        return;
      }
      const name = rawFile.name;
      const size = rawFile.size_mb;
      if (typeof name !== 'string' || !/^[A-Za-z0-9_.-]{1,70}$/.test(name)) {
        policyErrors.push(`File ${i} has an invalid buyer-visible filename.`);
      } else {
        const ext = getFileExtension(name);
        if (!SUPPORTED_DIGITAL_EXTENSIONS.has(ext)) {
          policyErrors.push(`File ${i} has an unsupported attachment type.`);
        }
      }
      if (size === undefined || size === null) {
        unresolved.push(`file_${i}_size`);
      } else if (typeof size !== 'number' || !Number.isFinite(size) || size <= 0 || size > MAX_DIGITAL_FILE_MB) {
        policyErrors.push(`File ${i} must have a positive size no greater than 20MB.`);
      }
    });
  }

  // Media checks
  const rawMedia = data.media === undefined ? {} : data.media;
  let media: Record<string, unknown> = {};
  if (!isPlainObject(rawMedia)) {
    policyErrors.push('media must be an object.');
  } else {
    media = rawMedia;
  }

  const photos = media.photo_count;
  if (photos !== undefined && photos !== null) {
    if (typeof photos !== 'number' || !Number.isInteger(photos) || photos < 0 || photos > MAX_PHOTO_COUNT) {
      policyErrors.push('Photo count must be an integer between zero and 20.');
    }
  }
  const videos = media.video_durations_seconds === undefined ? [] : media.video_durations_seconds;
  if (!Array.isArray(videos)) {
    policyErrors.push('Video durations must be a list.');
  } else {
    if (videos.length > MAX_VIDEO_COUNT) {
      policyErrors.push('At most two listing videos are permitted.');
    }
    if (
      videos.some(
        (v) => typeof v !== 'number' || !Number.isFinite(v) || v < 5 || v > 15
      )
    ) {
      policyErrors.push('Each listing video must be 5–15 seconds.');
    }
  }
  const alt = media.alt_texts === undefined ? [] : media.alt_texts;
  if (
    !Array.isArray(alt) ||
    alt.some((t) => typeof t !== 'string' || t.length > MAX_ALT_TEXT_CHARS)
  ) {
    policyErrors.push('Alt text must be a list of strings up to 250 characters each.');
  }

  for (const issue of issues) warnings.push(`Policy issue: ${issue}`);
  for (const field of unresolved) warnings.push(`Needs confirmation: ${field}`);

  const policyStatus: V4PolicyReadinessStatus =
    issues.length > 0
      ? 'Policy issue identified'
      : unresolved.length > 0 || policyErrors.length > 0
        ? 'Needs confirmation'
        : 'Ready';

  errors.push(...policyErrors);

  // Editorial review checks (audit_v4 / audit_v3)
  if ('audit_v3' in data && 'audit_v4' in data) {
    errors.push('Supply a single audit version.');
  }
  const hasV4 = 'audit_v4' in data;
  const hasV3 = 'audit_v3' in data;
  const version = hasV4 ? 'audit_v4' : 'audit_v3';
  const rawAudit = hasV4 ? data.audit_v4 : hasV3 ? data.audit_v3 : {};
  let audit: Record<string, unknown> = {};
  if (!isPlainObject(rawAudit)) {
    errors.push(`${version} must be an object.`);
  } else {
    audit = rawAudit;
  }

  const editorialFields = ['parent', 'teacher', 'accuracy', 'seo', 'aeo'] as const;
  const review: Record<(typeof editorialFields)[number], V4EditorialCheckDecision> = {
    parent: 'unknown',
    teacher: 'unknown',
    accuracy: 'unknown',
    seo: 'unknown',
    aeo: 'unknown',
  };

  for (const field of editorialFields) {
    const rawVal =
      version === 'audit_v4' || field === 'parent' || field === 'teacher'
        ? audit[field] ?? 'unknown'
        : 'unknown';
    let value: V4EditorialCheckDecision = 'unknown';
    if (rawVal === 'pass' || rawVal === 'revise' || rawVal === 'unknown') {
      value = rawVal;
    } else {
      errors.push(`Invalid editorial decision for ${field}.`);
    }
    if (value !== 'pass' && (hasV4 || hasV3)) {
      warnings.push(`Editorial review: ${field} is ${value}.`);
    }
    review[field] = value;
  }

  const reported = audit.readiness;
  const validReadiness =
    reported === 'Ready' ||
    reported === 'Needs confirmation' ||
    reported === 'Policy issue identified';

  if (!validReadiness) {
    if (hasV4 || hasV3) {
      warnings.push('Editorial review: record a policy readiness decision.');
    }
  } else if (reported !== policyStatus) {
    errors.push(`Reported readiness '${reported}' conflicts with policy checks (${policyStatus}).`);
  }

  const publishReady =
    errors.length === 0 &&
    policyStatus === 'Ready' &&
    reported === 'Ready' &&
    Object.values(review).every((v) => v === 'pass');

  return {
    valid: errors.length === 0,
    publish_ready: publishReady,
    errors,
    warnings,
    metrics: {
      readiness: {
        status: policyStatus,
        issues,
        unresolved,
        basis: 'Supplied assertions only; not independent verification or Etsy approval.',
      },
      review,
      publish_ready: publishReady,
      title_chars: title.length,
      title_words: wordCount,
      description_chars: description.length,
      tag_count: tags.length,
      tag_lengths: tags.map((t) => String(t ?? '').trim().length),
      risky_claims_found: riskyClaimsFound,
    },
  };
}

/**
 * Exact fixed-order Sales-Decline Revenue Bridge from references/performance.md.
 * Traffic = (V1 - V0) * C0 * B0
 * Conversion = V1 * (C1 - C0) * B0
 * OrderValue = V1 * C1 * (B1 - B0)
 * Sum reconciles identically to R1 - R0.
 */
export function computeRevenueBridge(
  p0: V4PeriodMetricsInput | null | undefined,
  p1: V4PeriodMetricsInput | null | undefined
): V4RevenueBridge | null {
  if (!p0 || !p1) return null;
  const v0 = Number(p0.visits);
  const v1 = Number(p1.visits);
  const o0 = Number(p0.orders);
  const o1 = Number(p1.orders);
  const r0 = Number(p0.revenue);
  const r1 = Number(p1.revenue);

  if (
    !Number.isFinite(v0) ||
    !Number.isFinite(v1) ||
    !Number.isFinite(o0) ||
    !Number.isFinite(o1) ||
    !Number.isFinite(r0) ||
    !Number.isFinite(r1) ||
    v0 <= 0 ||
    v1 <= 0
  ) {
    return null;
  }

  const c0 = o0 / v0;
  const c1 = o1 / v1;
  const b0 = o0 > 0 ? r0 / o0 : 0;
  const b1 = o1 > 0 ? r1 / o1 : 0;

  const trafficContribution = (v1 - v0) * c0 * b0;
  const conversionContribution = v1 * (c1 - c0) * b0;
  const orderValueContribution = v1 * c1 * (b1 - b0);
  const totalRevenueDelta = r1 - r0;
  const conversionRatePp = (c1 - c0) * 100;

  // Click metric discipline: CTR = clicks / impressions when clicks supplied; else visits / impressions as proxy
  let ctr0: number | null = null;
  let ctr1: number | null = null;
  let ctrIsProxy = false;
  const imp0 = typeof p0.impressions === 'number' && p0.impressions > 0 ? p0.impressions : null;
  const imp1 = typeof p1.impressions === 'number' && p1.impressions > 0 ? p1.impressions : null;
  const clk0 = typeof p0.clicks === 'number' && p0.clicks >= 0 ? p0.clicks : null;
  const clk1 = typeof p1.clicks === 'number' && p1.clicks >= 0 ? p1.clicks : null;

  if (imp0 && imp1) {
    if (clk0 !== null && clk1 !== null) {
      ctr0 = (clk0 / imp0) * 100;
      ctr1 = (clk1 / imp1) * 100;
      ctrIsProxy = false;
    } else {
      ctr0 = (v0 / imp0) * 100;
      ctr1 = (v1 / imp1) * 100;
      ctrIsProxy = true;
    }
  }

  const round2 = (n: number) => Math.round(n * 100) / 100;
  const absT = Math.abs(trafficContribution);
  const absC = Math.abs(conversionContribution);
  const absB = Math.abs(orderValueContribution);
  const totalMag = absT + absC + absB;

  let primaryDriver: V4RevenueBridge['primaryDriver'] = 'Flat';
  if (totalMag >= 0.01) {
    if (absT >= absC * 1.25 && absT >= absB * 1.25) primaryDriver = 'Traffic';
    else if (absC >= absT * 1.25 && absC >= absB * 1.25) primaryDriver = 'Conversion';
    else if (absB >= absT * 1.25 && absB >= absC * 1.25) primaryDriver = 'Order Value';
    else primaryDriver = 'Mixed';
  }

  const direction = totalRevenueDelta < 0 ? 'declined' : totalRevenueDelta > 0 ? 'grew' : 'stayed flat';
  const signFmt = (val: number) => `${val >= 0 ? '+' : '-'}$${Math.abs(val).toFixed(2)}`;
  const diagnosis =
    primaryDriver === 'Flat'
      ? `Revenue stayed flat (${signFmt(totalRevenueDelta)}) between ${p0.label} and ${p1.label}.`
      : `Revenue ${direction} by ${signFmt(totalRevenueDelta)} (${p0.label} → ${p1.label}). Primary driver: ${primaryDriver} (Traffic ${signFmt(
          trafficContribution
        )}, Conversion ${signFmt(conversionContribution)}, Order Value ${signFmt(
          orderValueContribution
        )}).${
          primaryDriver === 'Traffic'
            ? ' Prioritize search visibility, title/tag query match, and cover thumbnail CTR before rewriting body copy.'
            : primaryDriver === 'Conversion'
              ? ' Traffic arrived, but buyers hesitated—prioritize preview proof, first-fold clarity, buyer-question answers, and trust cues.'
              : primaryDriver === 'Order Value'
                ? ' Check pricing, discounts, or bundle mix changes between the two periods.'
                : ' Both traffic and on-page conversion shifted; isolate one variable at a time.'
        }`;

  return {
    period0Label: p0.label || 'Period 0',
    period1Label: p1.label || 'Period 1',
    v0,
    v1,
    o0,
    o1,
    r0: round2(r0),
    r1: round2(r1),
    c0: Math.round(c0 * 10000) / 100, // percentage e.g. 3.25%
    c1: Math.round(c1 * 10000) / 100,
    b0: round2(b0),
    b1: round2(b1),
    trafficContribution: round2(trafficContribution),
    conversionContribution: round2(conversionContribution),
    orderValueContribution: round2(orderValueContribution),
    totalRevenueDelta: round2(totalRevenueDelta),
    conversionRatePp: round2(conversionRatePp),
    ctr0: ctr0 !== null ? round2(ctr0) : null,
    ctr1: ctr1 !== null ? round2(ctr1) : null,
    ctrIsProxy,
    primaryDriver,
    diagnosis,
  };
}

export function buildEmptyPolicyChecks(): V4PolicyChecksInput {
  return {
    seller_original: null,
    item_uses_ai: null,
    functional_instructions: null,
    instructions_generated_by_ai: null,
    individual_human_input: null,
    ai_prompt_bundle: null,
    actual_content_preview: null,
    ai_disclosure_text: '',
    policy_scope_uncertain: null,
    listing_photo_ai_edited: null,
    photo_edit_note: '',
  };
}

export function computeNextMonthlyDueDate(fromIsoOrDate: string, intervalDays = 30): string {
  const base = new Date(fromIsoOrDate);
  const start = Number.isNaN(base.getTime()) ? new Date() : base;
  const due = new Date(start.getTime() + intervalDays * 24 * 60 * 60 * 1000);
  return due.toISOString().slice(0, 10);
}

/**
 * Validates raw generated or drafted Etsy copy BEFORE any truncation.
 * Returns explicit limit violations rather than silently slicing strings/arrays.
 */
export function validateRawGeneratedEtsyCopy(raw: {
  etsyTitle?: unknown;
  etsyTags?: unknown;
  etsyImageAltTexts?: unknown;
}): {
  title: string;
  tags: string[];
  altTexts: string[];
  violations: V4RawValidationViolation[];
} {
  const violations: V4RawValidationViolation[] = [];
  const title = typeof raw.etsyTitle === 'string' ? raw.etsyTitle.trim() : '';
  if (title.length > 140) {
    violations.push({
      field: 'etsyTitle',
      message: `Generated title is ${title.length} characters (exceeds Etsy 140-character limit).`,
      actualValue: `${title.length} chars`,
      limit: '<= 140 chars',
    });
  }

  const rawTags = Array.isArray(raw.etsyTags)
    ? raw.etsyTags.map((t) => String(t ?? '').trim()).filter(Boolean)
    : [];
  if (rawTags.length > 13) {
    violations.push({
      field: 'etsyTags',
      message: `Generated ${rawTags.length} tags (exceeds Etsy 13-tag maximum).`,
      actualValue: `${rawTags.length} tags`,
      limit: '<= 13 tags',
    });
  }
  rawTags.forEach((tag, idx) => {
    if (tag.length > 20) {
      violations.push({
        field: 'etsyTags',
        message: `Tag #${idx + 1} ("${tag}") is ${tag.length} characters (exceeds Etsy 20-character limit).`,
        actualValue: `${tag.length} chars`,
        limit: '<= 20 chars',
      });
    }
  });

  const rawAlts = Array.isArray(raw.etsyImageAltTexts)
    ? raw.etsyImageAltTexts.map((a) => String(a ?? '').trim()).filter(Boolean)
    : [];
  if (rawAlts.length > 10) {
    violations.push({
      field: 'etsyImageAltTexts',
      message: `Generated ${rawAlts.length} image alt texts (exceeds 10-slot sequence limit).`,
      actualValue: `${rawAlts.length} alt texts`,
      limit: '<= 10 alt texts',
    });
  }
  rawAlts.forEach((alt, idx) => {
    if (alt.length > 250) {
      violations.push({
        field: 'etsyImageAltTexts',
        message: `Image alt text #${idx + 1} is ${alt.length} characters (exceeds Etsy 250-character limit).`,
        actualValue: `${alt.length} chars`,
        limit: '<= 250 chars',
      });
    }
  });

  return {
    title,
    tags: rawTags,
    altTexts: rawAlts,
    violations,
  };
}

/**
 * Derives six independent v4 statuses so listing quality, evidence coverage,
 * policy readiness, editorial approval, publication readiness, and seller
 * authorization never collapse into a misleading single PASS badge.
 */
export function deriveV4StatusLedger(params: {
  currentSummary: V4ScoreSummary;
  policyStatus: V4PolicyReadinessStatus;
  publishReady: boolean;
  validationErrors: string[];
  rawViolations: V4RawValidationViolation[];
  editorialChecks: Record<'parent' | 'teacher' | 'accuracy' | 'seo' | 'aeo', V4EditorialCheckDecision>;
  criticalCount: number;
  majorCount: number;
  sellerApproved?: boolean;
}): V4StatusLedger {
  const {
    currentSummary,
    policyStatus,
    publishReady,
    validationErrors,
    rawViolations,
    editorialChecks,
    criticalCount,
    majorCount,
    sellerApproved = false,
  } = params;

  const isComplete = currentSummary.total_100 !== null && currentSummary.unknown.length === 0;
  const evidenceCompleteness: V4StatusLedger['evidenceCompleteness'] = isComplete
    ? 'Complete'
    : 'Incomplete';

  let listingQuality: V4StatusLedger['listingQuality'];
  if (!isComplete) {
    listingQuality = criticalCount > 0 ? 'Critical Issues' : 'Pending Evidence';
  } else if (criticalCount > 0) {
    listingQuality = 'Critical Issues';
  } else if (majorCount > 0 || (currentSummary.total_100 ?? 0) < 80) {
    listingQuality = 'Needs Revision';
  } else {
    listingQuality = 'Strong';
  }

  const edValues = Object.values(editorialChecks);
  const editorialApproval: V4StatusLedger['editorialApproval'] = edValues.every((v) => v === 'pass')
    ? 'Approved'
    : edValues.some((v) => v === 'revise')
      ? 'Revisions Needed'
      : 'Pending';

  const publicationReadiness: V4StatusLedger['publicationReadiness'] =
    isComplete &&
    publishReady &&
    policyStatus === 'Ready' &&
    editorialApproval === 'Approved' &&
    validationErrors.length === 0 &&
    rawViolations.length === 0 &&
    criticalCount === 0
      ? 'Ready'
      : 'Blocked';

  return {
    listingQuality,
    evidenceCompleteness,
    policyCompliance: policyStatus,
    editorialApproval,
    publicationReadiness,
    sellerAuthorization: sellerApproved ? 'Approved' : 'Pending Seller Review',
  };
}

/**
 * Computes the top-level audit verdict strictly aligned with the 6-status ledger.
 * Never returns PASS when evidence is incomplete, policy is unconfirmed/failed,
 * editorial checks are pending/revise, or publication readiness is blocked.
 */
export function deriveV4OverallVerdict(params: {
  statusLedger: V4StatusLedger;
  criticalCount: number;
  majorCount: number;
  currentSummary: V4ScoreSummary;
}): Exclude<ReviewVerdict, 'UNREVIEWED'> {
  const { statusLedger, criticalCount, majorCount, currentSummary } = params;
  if (criticalCount > 0 || statusLedger.policyCompliance === 'Policy issue identified') {
    return 'CRITICAL_FAIL';
  }
  if (
    statusLedger.evidenceCompleteness === 'Complete' &&
    statusLedger.policyCompliance === 'Ready' &&
    statusLedger.editorialApproval === 'Approved' &&
    statusLedger.publicationReadiness === 'Ready' &&
    majorCount === 0 &&
    currentSummary.total_100 !== null &&
    currentSummary.total_100 >= 80
  ) {
    return 'PASS';
  }
  return 'NEEDS_REVISION';
}

/**
 * Generates an evidence-based improvement plan organized by verified findings,
 * policy/limit blockers, and missing criteria — never fabricating points to 100/100.
 */
export function buildEvidenceBasedImprovementPlan(params: {
  findings: ReviewFinding[];
  criteria: V4CriterionEntry[];
  policyIssues: string[];
  policyUnresolved: string[];
  rawViolations: V4RawValidationViolation[];
}): V4ImprovementStep[] {
  const steps: V4ImprovementStep[] = [];
  let order = 1;

  // 1. Policy & raw limit blockers first
  for (const issue of params.policyIssues) {
    steps.push({
      stepOrder: order++,
      category: 'POLICY_GATE',
      pillar: 'SEO',
      actionTitle: 'Resolve Etsy policy blocker',
      exactSteps: issue,
      evidenceBasis: 'Deterministic Etsy policy readiness check',
    });
  }
  for (const v of params.rawViolations) {
    steps.push({
      stepOrder: order++,
      category: 'POLICY_GATE',
      pillar: 'SEO',
      actionTitle: `Fix Etsy field limit (${v.field})`,
      exactSteps: `${v.message} Revise to satisfy ${v.limit} without blind truncation.`,
      evidenceBasis: 'Deterministic raw copy length/count validation',
    });
  }

  // 2. Verified CRITICAL and MAJOR findings
  const sevRank: Record<'CRITICAL' | 'MAJOR' | 'MINOR', number> = { CRITICAL: 0, MAJOR: 1, MINOR: 2 };
  const sortedFindings = [...params.findings].sort(
    (a, b) => sevRank[a.severity] - sevRank[b.severity]
  );
  for (const f of sortedFindings) {
    steps.push({
      stepOrder: order++,
      category: 'VERIFIED_FIX',
      pillar: f.pillar,
      actionTitle: `[${f.severity}] ${f.title}`,
      exactSteps: f.fixAction || f.detail,
      evidenceBasis: `${f.evidenceType} finding`,
    });
  }

  // 3. Missing evidence criteria (unknown grades)
  const unknownCriteria = params.criteria.filter((c) => c.currentGrade === null);
  if (unknownCriteria.length > 0) {
    const dimToPillar = (dim: V4DimensionKey): V4ImprovementStep['pillar'] =>
      dim === 'S' || dim === 'T' ? 'SEO' : dim === 'A' ? 'EDUCATIONAL' : dim === 'C' ? 'CONVERSION' : 'VISUAL';
    const byDim = new Map<V4DimensionKey, V4CriterionEntry[]>();
    for (const c of unknownCriteria) {
      const list = byDim.get(c.dimension) ?? [];
      list.push(c);
      byDim.set(c.dimension, list);
    }
    for (const [dim, list] of byDim.entries()) {
      const ids = list.map((c) => c.id);
      const nextHint = list
        .map((c) => c.nextAction)
        .filter(Boolean)
        .slice(0, 2)
        .join(' ');
      steps.push({
        stepOrder: order++,
        category: 'MISSING_EVIDENCE',
        pillar: dimToPillar(dim),
        actionTitle: `Gather missing evidence for ${V4_DIMENSION_LABELS[dim]} (${ids.join(', ')})`,
        exactSteps:
          nextHint ||
          `Attach the missing listing screenshots, product PDF, or seller confirmation needed to evaluate ${ids.join(', ')}.`,
        evidenceBasis: `${list.length} criterion/criteria currently unassessed (Unknown)`,
        criterionIds: ids,
      });
    }
  }

  // 4. Unresolved policy confirmations
  if (params.policyUnresolved.length > 0) {
    steps.push({
      stepOrder: order++,
      category: 'POLICY_GATE',
      pillar: 'CONVERSION',
      actionTitle: `Confirm ${params.policyUnresolved.length} pending Etsy policy & delivery fields`,
      exactSteps: `Explicitly confirm: ${params.policyUnresolved.join(', ')} in the Etsy Policy & Delivery Gate before publishing.`,
      evidenceBasis: 'Unconfirmed policy assertion',
    });
  }

  return steps;
}

/**
 * Single authoritative score formatter used by Overview, Product Master,
 * Etsy Review Studio, Exporters, and PDF reports to prevent score drift.
 */
export function formatV4ScoreDisplay(input: {
  overallScore: number | null | undefined;
  v4Current?: V4ScoreSummary | null;
  earned?: number | null;
  assessable?: number | null;
  coveragePct?: number | null;
}): {
  isComplete: boolean;
  primaryLabel: string;
  secondaryLabel: string;
  compactLabel: string;
  numericScore100: number | null;
  earned: number | null;
  assessable: number | null;
  coveragePct: number | null;
  outstandingCount: number | null;
} {
  if (input.v4Current) {
    const { earned, assessable, coveragePct, total_100, unknown } = input.v4Current;
    const isComplete = total_100 !== null && unknown.length === 0;
    return {
      isComplete,
      primaryLabel: isComplete ? `${Math.round(total_100!)}/100` : 'Pending',
      secondaryLabel: isComplete
        ? `${earned}/${assessable} pts · 100% coverage`
        : `${earned}/${assessable} assessable · ${coveragePct}% coverage · ${unknown.length} pending`,
      compactLabel: isComplete
        ? `${Math.round(total_100!)}/100`
        : `${earned}/${assessable} pts (${coveragePct}% assessed)`,
      numericScore100: isComplete ? Math.round(total_100!) : null,
      earned,
      assessable,
      coveragePct,
      outstandingCount: unknown.length,
    };
  }

  if (
    typeof input.earned === 'number' &&
    typeof input.assessable === 'number' &&
    input.assessable < 100
  ) {
    const cov = typeof input.coveragePct === 'number' ? input.coveragePct : input.assessable;
    return {
      isComplete: false,
      primaryLabel: 'Pending',
      secondaryLabel: `${input.earned}/${input.assessable} assessable · ${cov}% coverage`,
      compactLabel: `${input.earned}/${input.assessable} pts (${cov}% assessed)`,
      numericScore100: null,
      earned: input.earned,
      assessable: input.assessable,
      coveragePct: cov,
      outstandingCount: null,
    };
  }

  if (typeof input.overallScore === 'number' && Number.isFinite(input.overallScore)) {
    const rounded = Math.max(0, Math.min(100, Math.round(input.overallScore)));
    return {
      isComplete: true,
      primaryLabel: `${rounded}/100`,
      secondaryLabel: 'Complete audit',
      compactLabel: `${rounded}/100`,
      numericScore100: rounded,
      earned: rounded,
      assessable: 100,
      coveragePct: 100,
      outstandingCount: 0,
    };
  }

  return {
    isComplete: false,
    primaryLabel: 'Pending',
    secondaryLabel: 'Incomplete evidence',
    compactLabel: 'Pending evidence',
    numericScore100: null,
    earned: null,
    assessable: null,
    coveragePct: null,
    outstandingCount: null,
  };
}

/**
 * Deterministic portfolio cannibalization overlap detector comparing a target
 * listing against existing Product Master entries (skill, tags/keywords, audience).
 */
export function analyzePortfolioCannibalization(
  target: {
    productId?: string | null;
    family?: string;
    phonicsSkill?: string;
    audience?: string;
    etsyTitle?: string;
    etsyTags?: string[];
  },
  catalog: ProductMaster[]
): V4CannibalizationOverlap[] {
  const stopWords = new Set([
    'for', 'and', 'the', 'with', 'kids', 'pdf', 'printable', 'worksheets',
    'worksheet', 'phonics', 'reading', 'practice', 'pack', 'activities', 'activity',
  ]);
  const tokenize = (text: string) =>
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3 && !stopWords.has(w));

  const targetTerms = new Set<string>([
    ...(target.etsyTags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
    ...tokenize(target.etsyTitle || ''),
  ]);
  const targetSkill = `${target.family || ''} ${target.phonicsSkill || ''}`.trim().toLowerCase();
  const targetAudience = (target.audience || '').trim().toLowerCase();

  const overlaps: V4CannibalizationOverlap[] = [];

  for (const prod of catalog) {
    if (target.productId && prod.id === target.productId) continue;

    const prodTerms = new Set<string>([
      ...(prod.listing.etsyTags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean),
      ...tokenize(prod.listing.etsyTitle || prod.name || ''),
    ]);

    const sharedKeywords: string[] = [];
    for (const term of targetTerms) {
      if (prodTerms.has(term)) sharedKeywords.push(term);
    }

    const prodSkill = `${prod.family || ''} ${prod.education?.phonicsSkill || ''}`.trim().toLowerCase();
    const sharedSkill =
      Boolean(targetSkill && prodSkill) &&
      (target.family?.toLowerCase() === prod.family?.toLowerCase() ||
        (Boolean(target.phonicsSkill) &&
          Boolean(prod.education?.phonicsSkill) &&
          target.phonicsSkill!.toLowerCase().includes(prod.education.phonicsSkill.toLowerCase())));

    const prodAudience = (prod.audience || '').trim().toLowerCase();
    const sharedBuyerSegment =
      Boolean(targetAudience && prodAudience) &&
      (targetAudience === prodAudience ||
        (targetAudience.includes('parent') && prodAudience.includes('parent')) ||
        (targetAudience.includes('teacher') && prodAudience.includes('teacher')));

    if (sharedKeywords.length >= 3 || (sharedSkill && sharedKeywords.length >= 2)) {
      const severity: V4CannibalizationOverlap['severity'] =
        sharedSkill && sharedKeywords.length >= 4 && sharedBuyerSegment
          ? 'HIGH'
          : sharedSkill && sharedKeywords.length >= 2
            ? 'MEDIUM'
            : 'LOW';

      overlaps.push({
        productId: prod.id,
        productCode: prod.productCode,
        productName: prod.name,
        severity,
        sharedSkill,
        overlappingKeywords: sharedKeywords.slice(0, 8),
        sharedBuyerSegment,
        recommendation:
          severity === 'HIGH'
            ? `Differentiate primary title intent, tags, and activity format from ${prod.productCode} or consolidate into a single tiered bundle.`
            : severity === 'MEDIUM'
              ? `Keep distinct primary search phrases and explicitly clarify stage/format differences versus ${prod.productCode}.`
              : `Minor shared vocabulary with ${prod.productCode}; verify tags target distinct buyer intents.`,
      });
    }
  }

  const order = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return overlaps.sort((a, b) => order[a.severity] - order[b.severity]).slice(0, 6);
}

export function getReportScoreDisplay(report: EtsyReviewReport) {
  return formatV4ScoreDisplay({
    overallScore: report.overallScore,
    v4Current: report.v4?.rubricScores?.current ?? null,
  });
}


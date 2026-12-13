import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import {
  ETSY_POLICY_BASELINE_DATE,
  ETSY_POLICY_SOURCES,
  V4_CRITERIA,
  V4_CRITERION_IDS,
  buildEvidenceBasedImprovementPlan,
  computeRevenueBridge,
  deriveV4OverallVerdict,
  deriveV4StatusLedger,
  sanitizeV4Grade,
  scoreV4Audit,
  validateEtsyListingV4,
  validateRawGeneratedEtsyCopy,
  validateSingleFileDeterministic,
} from './src/lib/etsyV4Engine';
import type {
  V4AbHypothesis,
  V4BuyerQuestionRow,
  V4CriterionEntry,
  V4CriterionId,
  V4DeliveryFileInput,
  V4EditorialCheckDecision,
  V4EditorialVerdict,
  V4FileGateAudit,
  V4Grade,
  V4PeriodMetricsInput,
  V4ProductFileComponentAudit,
  OpportunityDecisionRecord,
  QaFinding,
  QaGateCategory,
  QaRepairRecord,
  QaReviewRun,
  SpecRevision,
  StudioEconomicsProfile,
  V2DimensionKey,
  V2EvidenceRecord,
} from './src/types/phonics';
import {
  checkV2Packet,
  computeSpecVersionHash,
  createDefaultStudioEconomicsProfile,
  evaluateFunnelCompliance,
  evaluatePhase6CandidateDeterministic,
  mechanicallyRebuildAdultKeyItems,
} from './src/lib/v2AnalyzerEngine';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const LITE_FALLBACK_MODEL = 'gemini-3.5-flash-lite';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isQuotaError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota');
}

function formatGeminiError(err: unknown, fallbackMessage: string): { status: number; error: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (isQuotaError(err)) {
    return {
      status: 429,
      error:
        'Gemini API quota or rate limit was reached. Please wait a moment and try again, or select a billing-enabled API key in Settings > Secrets. For Etsy imports, you can use the Etsy Website CSV Export tab right away without AI quota.',
    };
  }
  if (
    msg.includes('API_KEY') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID') ||
    msg.includes('403')
  ) {
    return {
      status: 403,
      error:
        'Gemini API key is missing or invalid. Please check your key in the Settings > Secrets panel.',
    };
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 502,
      error: 'The configured AI model is temporarily unavailable. Please try again shortly.',
    };
  }
  return {
    status: 500,
    error: fallbackMessage,
  };
}

async function generateWithRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        msg.includes('503') ||
        msg.includes('500') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('DEADLINE_EXCEEDED');
      if (!isRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function generateWithModelFallback<T>(
  run: (model: string, isLite: boolean) => Promise<T>
): Promise<T> {
  try {
    return await generateWithRetry(() => run(MODEL_NAME, false));
  } catch (err) {
    if (!isQuotaError(err)) {
      throw err;
    }
    return await generateWithRetry(() => run(LITE_FALLBACK_MODEL, true), 1);
  }
}

const etsyReviewSchema = {
  type: Type.OBJECT,
  properties: {
    overallScore: {
      type: Type.NUMBER,
      description: 'Overall Etsy listing readiness score from 0 to 100.',
    },
    verdict: {
      type: Type.STRING,
      enum: ['PASS', 'NEEDS_REVISION', 'CRITICAL_FAIL'],
      description:
        'CRITICAL_FAIL if any critical issues exist; NEEDS_REVISION if major issues exist or score < 80; PASS if 0 critical issues and score >= 80.',
    },
    pillarScores: {
      type: Type.OBJECT,
      properties: {
        seo: { type: Type.NUMBER, description: 'Etsy SEO, title, tags & attribute score (0-100).' },
        educational: {
          type: Type.NUMBER,
          description: 'Phonics progression clarity & honest standards integrity score (0-100).',
        },
        conversion: {
          type: Type.NUMBER,
          description: 'Buyer clarity, hook, parent/teacher fit, FAQ & offer clarity score (0-100).',
        },
        visual: {
          type: Type.NUMBER,
          description:
            'Thumbnail/listing image sequence clarity & printability positioning score (0-100).',
        },
      },
      required: ['seo', 'educational', 'conversion', 'visual'],
    },
    summary: {
      type: Type.STRING,
      description: 'Concise 2-4 sentence executive audit summary.',
    },
    findings: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING, enum: ['CRITICAL', 'MAJOR', 'MINOR'] },
          pillar: { type: Type.STRING, enum: ['SEO', 'EDUCATIONAL', 'CONVERSION', 'VISUAL'] },
          title: { type: Type.STRING },
          detail: { type: Type.STRING },
          evidenceType: { type: Type.STRING, enum: ['OBSERVED', 'INFERENCE', 'UNKNOWN'] },
          fixAction: { type: Type.STRING },
          pointImpact: {
            type: Type.NUMBER,
            description:
              'Exact whole-number points deducted from 100 by this deficiency (and recoverable when fixed). The sum of pointImpact across all findings MUST equal (100 - overallScore).',
          },
          howToReachPerfect: {
            type: Type.STRING,
            description:
              'Specific, concrete benchmark describing exactly what the listing needs for this item to earn full 100/100 marks.',
          },
        },
        required: [
          'severity',
          'pillar',
          'title',
          'detail',
          'evidenceType',
          'fixAction',
          'pointImpact',
          'howToReachPerfect',
        ],
      },
    },
    perfectScoreRoadmap: {
      type: Type.ARRAY,
      description:
        'Ordered, prioritized step-by-step roadmap showing exactly how to raise this listing from overallScore to a perfect 100/100. The sum of pointsRecovered MUST equal (100 - overallScore).',
      items: {
        type: Type.OBJECT,
        properties: {
          stepOrder: { type: Type.NUMBER },
          pillar: { type: Type.STRING, enum: ['SEO', 'EDUCATIONAL', 'CONVERSION', 'VISUAL'] },
          actionTitle: { type: Type.STRING },
          pointsRecovered: { type: Type.NUMBER },
          exactSteps: { type: Type.STRING },
        },
        required: ['stepOrder', 'pillar', 'actionTitle', 'pointsRecovered', 'exactSteps'],
      },
    },
    rewrittenListing: {
      type: Type.OBJECT,
      properties: {
        etsyTitle: {
          type: Type.STRING,
          description: 'Optimized Etsy SEO title strictly <= 140 characters, front-loaded with buyer search intent.',
        },
        etsyDescription: {
          type: Type.STRING,
          description:
            'Complete, scannable Etsy product description tailored for teachers and parents with Whats Included, Phonics Skills Covered, Standards Alignment (only verified/provided), How to Use, and Digital Download notes.',
        },
        etsyTags: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Exactly 13 Etsy tags, each strictly <= 20 characters, maximizing unique multi-word buyer phrases.',
        },
        etsyAttributes: {
          type: Type.STRING,
          description: 'Recommended Etsy category, attributes, grade/age metadata, and file format notes.',
        },
        etsyFaq: {
          type: Type.STRING,
          description: '3-5 concise buyer FAQs addressing printing, grade fit, answer keys, and classroom/home licensing.',
        },
        etsyImageAltTexts: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Up to 10 accessible, SEO-friendly alt texts corresponding to the 10 listing image slots.',
        },
        etsyImageSequence: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description: 'Recommended 10-slot Etsy listing image sequence (e.g., Slot 1 Cover Hero -> Slot 10 Bonus/Bundle CTA).',
        },
      },
      required: [
        'etsyTitle',
        'etsyDescription',
        'etsyTags',
        'etsyAttributes',
        'etsyFaq',
        'etsyImageAltTexts',
        'etsyImageSequence',
      ],
    },
    recommendations: {
      type: Type.ARRAY,
      description: '3-5 structured Decision Engine recommendations requiring explicit human approval.',
      items: {
        type: Type.OBJECT,
        properties: {
          gateType: {
            type: Type.STRING,
            enum: ['LISTING_OPTIMIZATION', 'PRICING_CHANGE', 'EXPERIMENT_APPROVAL'],
          },
          recommendation: { type: Type.STRING },
          why: { type: Type.STRING },
          evidence: { type: Type.STRING },
          evidenceType: { type: Type.STRING, enum: ['OBSERVED', 'INFERENCE', 'UNKNOWN'] },
          confidence: { type: Type.STRING, enum: ['HIGH', 'MEDIUM', 'LOW'] },
          expectedImpact: { type: Type.STRING },
          action: { type: Type.STRING },
          appliesListingFields: {
            type: Type.ARRAY,
            items: {
              type: Type.STRING,
              enum: [
                'etsyTitle',
                'etsyDescription',
                'etsyTags',
                'etsyAttributes',
                'etsyFaq',
                'etsyImageAltTexts',
                'etsyImageSequence',
              ],
            },
            description: 'Which rewrittenListing fields should be applied if the human approves this recommendation.',
          },
        },
        required: [
          'gateType',
          'recommendation',
          'why',
          'evidence',
          'evidenceType',
          'confidence',
          'expectedImpact',
          'action',
          'appliesListingFields',
        ],
      },
    },
    experimentProposal: {
      type: Type.OBJECT,
      description: 'One focused single-variable Etsy A/B experiment proposal.',
      properties: {
        hypothesis: { type: Type.STRING },
        variable: { type: Type.STRING },
        baselineMetric: { type: Type.STRING },
        targetMetric: { type: Type.STRING },
      },
      required: ['hypothesis', 'variable', 'baselineMetric', 'targetMetric'],
    },
    v4EditorialVerdict: {
      type: Type.STRING,
      enum: ['Keep', 'Minor edit', 'Rewrite', 'Reposition'],
      description:
        'Keep if no evidenced material defect; Minor edit for localized issue; Rewrite for multiple unclear/inconsistent answers; Reposition if primary shopping intent conflicts with the product.',
    },
    v4Provisional: {
      type: Type.BOOLEAN,
      description: 'True when critical inputs (like hidden tags, unseen previews, or product file) are missing.',
    },
    v4PreserveList: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Specific working phrases, titles, tags, or features in the current listing that should NOT be changed.',
    },
    v4Criteria: {
      type: Type.ARRAY,
      description: 'All 25 v4.0 rubric checks (S1-S5, A1-A5, C1-C5, D1-D5, T1-T5). Use grade "unknown" when evidence is missing.',
      items: {
        type: Type.OBJECT,
        properties: {
          id: {
            type: Type.STRING,
            enum: [
              'S1', 'S2', 'S3', 'S4', 'S5',
              'A1', 'A2', 'A3', 'A4', 'A5',
              'C1', 'C2', 'C3', 'C4', 'C5',
              'D1', 'D2', 'D3', 'D4', 'D5',
              'T1', 'T2', 'T3', 'T4', 'T5',
            ],
          },
          observation: { type: Type.STRING },
          source: { type: Type.STRING },
          currentGrade: { type: Type.STRING, enum: ['0', '0.5', '1', 'unknown'] },
          proposedGrade: { type: Type.STRING, enum: ['0', '0.5', '1', 'unknown'] },
          explanation: { type: Type.STRING },
          nextAction: { type: Type.STRING },
        },
        required: [
          'id',
          'observation',
          'source',
          'currentGrade',
          'proposedGrade',
          'explanation',
          'nextAction',
        ],
      },
    },
    v4EditorialChecks: {
      type: Type.OBJECT,
      properties: {
        parent: { type: Type.STRING, enum: ['pass', 'revise', 'unknown'] },
        teacher: { type: Type.STRING, enum: ['pass', 'revise', 'unknown'] },
        accuracy: { type: Type.STRING, enum: ['pass', 'revise', 'unknown'] },
        seo: { type: Type.STRING, enum: ['pass', 'revise', 'unknown'] },
        aeo: { type: Type.STRING, enum: ['pass', 'revise', 'unknown'] },
      },
      required: ['parent', 'teacher', 'accuracy', 'seo', 'aeo'],
    },
    v4BuyerQuestions: {
      type: Type.ARRAY,
      description: 'Real Parent and Teacher buying questions mapped to observed product evidence and copy placement.',
      items: {
        type: Type.OBJECT,
        properties: {
          audience: { type: Type.STRING, enum: ['Parent', 'Teacher'] },
          question: { type: Type.STRING },
          answer: { type: Type.STRING },
          evidence: { type: Type.STRING },
          placement: { type: Type.STRING },
          readabilityStatus: { type: Type.STRING, enum: ['pass', 'revise', 'unknown'] },
        },
        required: ['audience', 'question', 'answer', 'evidence', 'placement', 'readabilityStatus'],
      },
    },
    v4AbHypotheses: {
      type: Type.ARRAY,
      description: 'Up to 3 distinct A/B test hypotheses (A: Search clarity, B: Buyer/use-case, C: Differentiation).',
      items: {
        type: Type.OBJECT,
        properties: {
          slot: { type: Type.STRING, enum: ['A', 'B', 'C'] },
          angle: { type: Type.STRING },
          title: { type: Type.STRING },
          firstImageHook: { type: Type.STRING },
          validatingMetric: { type: Type.STRING },
        },
        required: ['slot', 'angle', 'title', 'firstImageHook', 'validatingMetric'],
      },
    },
    v4FilePolicyAudit: {
      type: Type.OBJECT,
      description:
        'Audit of the actual attached product file against Etsy policy gates. Never infer AI provenance from appearance; mark unknown authorship as unknown and ask one grouped seller question.',
      properties: {
        components: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              component: { type: Type.STRING },
              category: {
                type: Type.STRING,
                enum: [
                  'student_practice',
                  'functional_instructions',
                  'illustrations',
                  'assessment',
                  'marketing_preview',
                  'other',
                ],
              },
              purpose: { type: Type.STRING },
              hasFunctionalInstructions: { type: Type.BOOLEAN },
              aiProvenanceStatus: {
                type: Type.STRING,
                enum: ['confirmed_human', 'confirmed_ai', 'unknown'],
              },
              policyRisk: {
                type: Type.STRING,
                enum: ['ok', 'needs_confirmation', 'prohibited'],
              },
              note: { type: Type.STRING },
            },
            required: [
              'component',
              'category',
              'purpose',
              'hasFunctionalInstructions',
              'aiProvenanceStatus',
              'policyRisk',
              'note',
            ],
          },
        },
        insideFileRiskyClaims: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
          description:
            'Any unsupported educational, diagnostic, or efficacy claims observed inside the uploaded product file itself.',
        },
        previewAlignment: {
          type: Type.STRING,
          enum: ['aligned', 'mismatch', 'unknown'],
        },
        previewAlignmentNote: { type: Type.STRING },
        groupedSellerQuestion: {
          type: Type.STRING,
          description:
            'One concise grouped component-specific confirmation question for the seller if authorship, AI use, or policy scope is unresolved; empty string if all confirmed.',
        },
      },
      required: [
        'components',
        'insideFileRiskyClaims',
        'previewAlignment',
        'previewAlignmentNote',
        'groupedSellerQuestion',
      ],
    },
  },
  required: [
    'overallScore',
    'verdict',
    'pillarScores',
    'summary',
    'findings',
    'perfectScoreRoadmap',
    'rewrittenListing',
    'recommendations',
    'experimentProposal',
    'v4EditorialVerdict',
    'v4Provisional',
    'v4PreserveList',
    'v4Criteria',
    'v4EditorialChecks',
    'v4BuyerQuestions',
    'v4AbHypotheses',
    'v4FilePolicyAudit',
  ],
};

const feedbackAnalyzeSchema = {
  type: Type.OBJECT,
  properties: {
    title: { type: Type.STRING, description: 'Short descriptive label for the feedback insight.' },
    feedbackType: {
      type: Type.STRING,
      enum: ['PRODUCT GAP', 'PRAISE', 'CONFUSION', 'PRINTABILITY', 'DIFFICULTY', 'OTHER'],
    },
    skill: {
      type: Type.STRING,
      description: 'Primary phonics skill affected (e.g., ENCODING, DECODING, BLENDING, CVC, DIGRAPHS).',
    },
    request: { type: Type.STRING, description: 'Concise action/request extracted from customer words.' },
    summary: { type: Type.STRING, description: 'Structured summary distinguishing observed buyer language.' },
    recommendedOpportunity: {
      type: Type.STRING,
      description: 'Potential product improvement or repurposing idea for the opportunity queue.',
    },
  },
  required: ['title', 'feedbackType', 'skill', 'request', 'summary', 'recommendedOpportunity'],
};

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const ALLOWED_PRODUCT_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
]);
const MAX_PRODUCT_BASE64_LEN = 21_000_000; // ~15 MB binary payload

const productSyncSchema = {
  type: Type.OBJECT,
  properties: {
    fileSummary: {
      type: Type.STRING,
      description:
        'Concise factual summary of what is actually observed inside the uploaded product file (format, structure, themes, activities, and exact instructional focus).',
    },
    observedPageCount: {
      type: Type.STRING,
      description:
        'Observed page count or scope from the file (e.g., "18 pages (14 student pages + 4 answer key pages)" or "Single-page worksheet" or "Not determinable from uploaded file").',
    },
    hasAnswerKey: {
      type: Type.STRING,
      enum: ['YES', 'NO', 'UNKNOWN'],
      description: 'Whether an answer key or teacher key is actually visible inside the uploaded product file.',
    },
    observedActivities: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Specific student activities directly observed in the uploaded file (up to 12 items).',
    },
    observedPhonicsPatterns: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: 'Specific phonics patterns, word families, grapheme-phoneme targets, or decodable rules directly observed (up to 12 items).',
    },
    discrepancies: {
      type: Type.ARRAY,
      description:
        'Mismatches between the existing Etsy listing description/metadata and what is actually inside the uploaded product file (e.g., wrong page count, missing activity, claimed answer key not present, unmentioned skills).',
      items: {
        type: Type.OBJECT,
        properties: {
          severity: { type: Type.STRING, enum: ['CRITICAL', 'MAJOR', 'MINOR'] },
          issue: { type: Type.STRING },
          fixApplied: { type: Type.STRING },
        },
        required: ['severity', 'issue', 'fixApplied'],
      },
    },
    syncedListing: {
      type: Type.OBJECT,
      properties: {
        etsyDescription: {
          type: Type.STRING,
          description:
            'Complete, buyer-ready Etsy listing description synced 100% with the uploaded product file. Must start with a clear above-the-fold hook, then Whats Included (exact observed pages/activities/answer key status), Phonics Skills Covered, Target Grade/Age, How to Use, and Digital Download details. Never fabricate unverified standards or unincluded pages.',
        },
        etsyAttributes: {
          type: Type.STRING,
          description: 'Concise Etsy attributes summary synced with the uploaded file (format, observed page count, skill, grade, answer key status).',
        },
        etsyFaq: {
          type: Type.STRING,
          description: 'Accurate buyer FAQ (3-5 Q&As) aligned strictly with the uploaded file contents and print/digital format.',
        },
        suggestedTitleTweaks: {
          type: Type.STRING,
          description: 'Brief note on any title adjustment recommended if the current Etsy title contradicts the uploaded product (or "Current title aligns with uploaded product").',
        },
      },
      required: ['etsyDescription', 'etsyAttributes', 'etsyFaq', 'suggestedTitleTweaks'],
    },
    syncedEducation: {
      type: Type.OBJECT,
      properties: {
        learningObjective: { type: Type.STRING },
        phonicsSkill: { type: Type.STRING },
        scope: { type: Type.STRING },
        decodingSkills: { type: Type.STRING },
        encodingSkills: { type: Type.STRING },
        vocabularyConstraints: { type: Type.STRING },
        heartWords: { type: Type.STRING },
        targetGrade: { type: Type.STRING },
        targetAge: { type: Type.STRING },
      },
      required: [
        'learningObjective',
        'phonicsSkill',
        'scope',
        'decodingSkills',
        'encodingSkills',
        'vocabularyConstraints',
        'heartWords',
        'targetGrade',
        'targetAge',
      ],
    },
  },
  required: [
    'fileSummary',
    'observedPageCount',
    'hasAnswerKey',
    'observedActivities',
    'observedPhonicsPatterns',
    'discrepancies',
    'syncedListing',
    'syncedEducation',
  ],
};

type GeminiContentPart =
  | { inlineData: { mimeType: string; data: string } }
  | { text: string };

function buildProductFilePart(
  rawFile: unknown
):
  | { ok: true; part: GeminiContentPart; name: string; mimeType: string; sizeMb: number }
  | { ok: false; error: string } {
  if (!rawFile || typeof rawFile !== 'object') {
    return { ok: false, error: 'Please upload a valid product file (PDF, PNG/JPEG/WebP, or TXT/MD).' };
  }
  const f = rawFile as { name?: unknown; mimeType?: unknown; data?: unknown; sizeBytes?: unknown };
  const name = typeof f.name === 'string' && f.name.trim() ? f.name.trim().slice(0, 240) : 'uploaded-product';
  const mimeType = typeof f.mimeType === 'string' ? f.mimeType.trim().toLowerCase() : '';
  const data = typeof f.data === 'string' ? f.data.trim() : '';

  if (!ALLOWED_PRODUCT_MIMES.has(mimeType)) {
    return {
      ok: false,
      error: 'Unsupported file type. Upload a PDF, PNG/JPEG/WebP image, or TXT/MD document.',
    };
  }
  if (!data) {
    return { ok: false, error: 'Uploaded product file payload is empty.' };
  }
  if (data.length > MAX_PRODUCT_BASE64_LEN) {
    return { ok: false, error: 'Uploaded product file exceeds the 15 MB limit.' };
  }

  const approxBytes =
    typeof f.sizeBytes === 'number' && Number.isFinite(f.sizeBytes) && f.sizeBytes > 0
      ? f.sizeBytes
      : Math.floor((data.length * 3) / 4);
  const sizeMb = Math.max(0.01, Math.round((approxBytes / (1024 * 1024)) * 100) / 100);

  // In-memory handling only: never write uploaded files to disk
  if (mimeType === 'text/plain' || mimeType === 'text/markdown') {
    try {
      const decodedText = Buffer.from(data, 'base64').toString('utf8').slice(0, 40000);
      if (!decodedText.trim()) {
        return { ok: false, error: 'Uploaded text file appears to be empty.' };
      }
      return {
        ok: true,
        name,
        mimeType,
        sizeMb,
        part: {
          text: `ATTACHED DIGITAL PRODUCT FILE (${name}, ${mimeType}, ${sizeMb} MB):\n---\n${decodedText}\n---`,
        },
      };
    } catch {
      return { ok: false, error: 'Could not decode uploaded text file.' };
    }
  }

  return {
    ok: true,
    name,
    mimeType,
    sizeMb,
    part: {
      inlineData: {
        mimeType,
        data,
      },
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '24mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/product-sync-description', async (req, res) => {
    try {
      const body = req.body ?? {};
      const product = body.product ?? {};
      const listing = body.listing ?? {};
      const fileCheck = buildProductFilePart(body.file);

      if (!fileCheck.ok) {
        return res.status(400).json({ error: fileCheck.error });
      }

      const systemInstruction = `You are the Phonics Planet Product-to-Listing Sync Engine.
Your job is to inspect the ACTUAL uploaded digital product file (PDF worksheet pack, printable pages, teacher guide, or text draft) and synchronize the Etsy listing description, attributes, FAQ, and educational scope so the storefront promises match the actual product 100% accurately.

STRICT EVIDENCE RULES:
1. Ground every single claim in what is directly visible inside the uploaded product file.
2. NEVER invent page counts, activities, answer keys, bonus packs, or curriculum standards that are not directly visible in the file or explicitly provided in verifiedStandards.
3. Compare the uploaded product carefully against the existing Etsy listing description/title/attributes (if provided). Flag every discrepancy (e.g., listing says 40 pages but PDF has 24 pages; listing claims an answer key is included but none appears in the PDF; PDF has great word-building mats or heart-word practice that the current description forgets to mention).
4. Write a crisp, scannable, conversion-ready Etsy listing description tailored to parents, homeschoolers, and K-2 teachers:
   - Compelling above-the-fold buyer hook (first ~160 chars)
   - WHAT'S INCLUDED (exact observed page count, specific observed activities, exact answer key status)
   - PHONICS SKILLS & PATTERNS COVERED (exact observed patterns, decoding/encoding focus, heart words if present)
   - IDEAL FOR (grade/age range observed from complexity, classroom centers, intervention, homeschool)
   - DIGITAL DOWNLOAD & PRINTING NOTES (clear expectations, no physical item shipped)
5. Populate syncedEducation fields accurately from what is observed in the uploaded product; leave fields concise or "Not specified in uploaded file" if genuinely absent.`;

      const contextPayload = {
        uploadedFile: {
          name: fileCheck.name,
          mimeType: fileCheck.mimeType,
        },
        existingProductMaster: {
          productCode: product.productCode || '',
          name: product.name || '',
          family: product.family || '',
          series: product.series || '',
          productType: product.productType || '',
          grade: product.grade || '',
          targetAge: product.targetAge || '',
          audience: product.audience || '',
          education: product.education || {},
          verifiedStandards: Array.isArray(product.standards) ? product.standards : [],
        },
        existingEtsyListing: {
          etsyTitle: typeof listing.etsyTitle === 'string' ? listing.etsyTitle.slice(0, 200) : '',
          etsyPrice: typeof listing.etsyPrice === 'string' ? listing.etsyPrice.slice(0, 32) : '',
          etsyDescription:
            typeof listing.etsyDescription === 'string' ? listing.etsyDescription.slice(0, 10000) : '',
          etsyAttributes:
            typeof listing.etsyAttributes === 'string' ? listing.etsyAttributes.slice(0, 1000) : '',
          etsyFaq: typeof listing.etsyFaq === 'string' ? listing.etsyFaq.slice(0, 3500) : '',
          etsyTags: Array.isArray(listing.etsyTags) ? listing.etsyTags.slice(0, 13) : [],
        },
      };

      const textPart: GeminiContentPart = {
        text: `Inspect the attached digital product file and synchronize the Etsy listing description, attributes, FAQ, and educational metadata with what is actually inside the product.\n\nCurrent Product & Listing Context:\n${JSON.stringify(
          contextPayload,
          null,
          2
        )}`,
      };

      const ai = getAiClient();
      const response = await generateWithModelFallback((model, isLite) =>
        ai.models.generateContent({
          model,
          contents: { parts: [fileCheck.part, textPart] },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: productSyncSchema,
            ...(isLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'The AI model returned an empty sync response.' });
      }

      const parsed = JSON.parse(rawText);
      const hasAnswerKey =
        parsed.hasAnswerKey === 'YES' || parsed.hasAnswerKey === 'NO'
          ? parsed.hasAnswerKey
          : 'UNKNOWN';

      const discrepancies = Array.isArray(parsed.discrepancies)
        ? parsed.discrepancies
            .slice(0, 20)
            .map((d: { severity?: unknown; issue?: unknown; fixApplied?: unknown }) => ({
              severity:
                d?.severity === 'CRITICAL' || d?.severity === 'MAJOR' || d?.severity === 'MINOR'
                  ? d.severity
                  : 'MINOR',
              issue: String(d?.issue ?? '').slice(0, 500),
              fixApplied: String(d?.fixApplied ?? '').slice(0, 500),
            }))
            .filter((d: { issue: string }) => Boolean(d.issue))
        : [];

      return res.json({
        fileSummary: String(parsed.fileSummary ?? '').slice(0, 1200),
        observedPageCount: String(parsed.observedPageCount ?? 'Not determinable').slice(0, 160),
        hasAnswerKey,
        observedActivities: Array.isArray(parsed.observedActivities)
          ? parsed.observedActivities.map((s: unknown) => String(s).trim().slice(0, 160)).filter(Boolean).slice(0, 12)
          : [],
        observedPhonicsPatterns: Array.isArray(parsed.observedPhonicsPatterns)
          ? parsed.observedPhonicsPatterns.map((s: unknown) => String(s).trim().slice(0, 120)).filter(Boolean).slice(0, 12)
          : [],
        discrepancies,
        syncedListing: {
          etsyDescription: String(parsed.syncedListing?.etsyDescription ?? '').slice(0, 11500),
          etsyAttributes: String(parsed.syncedListing?.etsyAttributes ?? '').slice(0, 950),
          etsyFaq: String(parsed.syncedListing?.etsyFaq ?? '').slice(0, 3800),
          suggestedTitleTweaks: String(parsed.syncedListing?.suggestedTitleTweaks ?? '').slice(0, 400),
        },
        syncedEducation: {
          learningObjective: String(parsed.syncedEducation?.learningObjective ?? '').slice(0, 800),
          phonicsSkill: String(parsed.syncedEducation?.phonicsSkill ?? '').slice(0, 200),
          scope: String(parsed.syncedEducation?.scope ?? '').slice(0, 500),
          decodingSkills: String(parsed.syncedEducation?.decodingSkills ?? '').slice(0, 400),
          encodingSkills: String(parsed.syncedEducation?.encodingSkills ?? '').slice(0, 400),
          vocabularyConstraints: String(parsed.syncedEducation?.vocabularyConstraints ?? '').slice(0, 500),
          heartWords: String(parsed.syncedEducation?.heartWords ?? '').slice(0, 400),
          targetGrade: String(parsed.syncedEducation?.targetGrade ?? '').slice(0, 80),
          targetAge: String(parsed.syncedEducation?.targetAge ?? '').slice(0, 80),
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to analyze uploaded product file.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/product-sync-description (429)');
      } else {
        console.error('Error in /api/product-sync-description:', err);
      }
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/etsy-review', async (req, res) => {
    try {
      const body = req.body ?? {};
      const product = body.product ?? {};
      const listing = body.listing ?? {};
      const metrics = body.metrics ?? null;
      const twoPeriodMetrics = body.twoPeriodMetrics ?? null;
      const rawPolicyChecks = body.policyChecks && typeof body.policyChecks === 'object' ? body.policyChecks : {};
      const rawDelivery = body.delivery && typeof body.delivery === 'object' ? body.delivery : {};
      const rawMedia = body.media && typeof body.media === 'object' ? body.media : {};
      const activeBaselineDate =
        typeof body.policyBaselineDate === 'string' && body.policyBaselineDate.trim()
          ? body.policyBaselineDate.trim().slice(0, 32)
          : ETSY_POLICY_BASELINE_DATE;
      const researchContext = Array.isArray(body.researchContext) ? body.researchContext.slice(0, 12) : [];
      const screenshots = Array.isArray(body.screenshots) ? body.screenshots.slice(0, 3) : [];
      const rawProductFile = body.productFile ?? null;

      let productFilePart: GeminiContentPart | null = null;
      let productFileName = '';
      let productFileSizeMb: number | null = null;
      let productFileMime = '';
      if (rawProductFile) {
        const checked = buildProductFilePart(rawProductFile);
        if (!checked.ok) {
          return res.status(400).json({ error: checked.error });
        }
        productFilePart = checked.part;
        productFileName = checked.name;
        productFileSizeMb = checked.sizeMb;
        productFileMime = checked.mimeType;
      }

      const etsyTitle = typeof listing.etsyTitle === 'string' ? listing.etsyTitle.trim() : '';
      const etsyDescription =
        typeof listing.etsyDescription === 'string' ? listing.etsyDescription.trim() : '';
      const etsyTags = Array.isArray(listing.etsyTags)
        ? listing.etsyTags.filter((t: unknown): t is string => typeof t === 'string').slice(0, 20)
        : [];

      if (
        !etsyTitle &&
        !etsyDescription &&
        etsyTags.length === 0 &&
        screenshots.length === 0 &&
        !productFilePart
      ) {
        return res.status(400).json({
          error:
            'Please provide at least an Etsy title, description, tags, listing screenshot, or product file to review.',
        });
      }

      const imageParts: GeminiContentPart[] = [];
      for (const shot of screenshots) {
        if (
          shot &&
          typeof shot.mimeType === 'string' &&
          ALLOWED_IMAGE_MIMES.has(shot.mimeType) &&
          typeof shot.data === 'string' &&
          shot.data.length > 0 &&
          shot.data.length <= 5_000_000
        ) {
          imageParts.push({
            inlineData: {
              mimeType: shot.mimeType,
              data: shot.data,
            },
          });
        }
      }

      // Build deterministic delivery file list automatically from attached product file + any user-supplied files
      const suppliedFiles: V4DeliveryFileInput[] = Array.isArray(rawDelivery.files)
        ? rawDelivery.files
            .filter((f: unknown) => f && typeof f === 'object')
            .map((f: { name?: unknown; size_mb?: unknown; mimeType?: unknown }) => ({
              name: String(f.name ?? '').trim(),
              size_mb:
                typeof f.size_mb === 'number' && Number.isFinite(f.size_mb) ? f.size_mb : null,
              mimeType: typeof f.mimeType === 'string' ? f.mimeType : undefined,
            }))
            .filter((f: V4DeliveryFileInput) => Boolean(f.name))
        : [];

      const mergedFiles: V4DeliveryFileInput[] | null = productFileName
        ? [
            { name: productFileName, size_mb: productFileSizeMb, mimeType: productFileMime },
            ...suppliedFiles.filter((f) => f.name !== productFileName),
          ]
        : suppliedFiles.length > 0
          ? suppliedFiles
          : null;

      const deterministicFileCheck = productFileName
        ? validateSingleFileDeterministic(
            productFileName,
            productFileSizeMb,
            mergedFiles ? mergedFiles.length : 1
          )
        : {
            filenameValid: true,
            sizeValid: true,
            extensionValid: true,
            fileCountValid: true,
            extension: '',
          };

      const revenueBridge =
        twoPeriodMetrics &&
        typeof twoPeriodMetrics === 'object' &&
        twoPeriodMetrics.period0 &&
        twoPeriodMetrics.period1
          ? computeRevenueBridge(
              twoPeriodMetrics.period0 as V4PeriodMetricsInput,
              twoPeriodMetrics.period1 as V4PeriodMetricsInput
            )
          : null;

      const systemInstruction = `You are the Phonics Planet Etsy Phonics Listing Optimizer v4.0 — combining Educational QA, 2026 Etsy SEO, Parent & Teacher Answer Engine Optimization (AEO), Policy & Digital-Delivery Readiness, and Human-Approved Decision Support.

ETSY POLICY BASELINE VERIFIED: ${activeBaselineDate}

NON-NEGOTIABLE V4.0 RULES:
1. Evidence Integrity: Tag every finding and recommendation OBSERVED, INFERENCE, or UNKNOWN. Never fabricate search volumes, competition counts, CTR, or unseen product pages.
2. Deterministic 25-Check Rubric (S1-T5):
   - S (Etsy SEO, 6 pts each = 30): S1 primary query/intent fit; S2 scannable 2026 title clarity (<= 140 chars, concise <= 15 words preferred); S3 distinct valid 13-tag coverage (if tags are hidden/absent on a scraped URL, mark currentGrade "unknown"); S4 specific category & attributes; S5 natural opening terms & preserving working queries.
   - A (Answer Readiness / AEO, 5 pts each = 25): A1 exact item/activity/quantity/digital format in self-contained copy; A2 parent readiness cue & first action in plain language; A3 teacher verified scope, lesson fit, prep & decoding exceptions; A4 most consequential comparison or boundary without hype; A5 evidence trace to actual product (mark "unknown" if product file was not provided and cannot be verified).
   - C (Conversion, 5 pts each = 25): C1 cover image readability at small Etsy search crop (mark "unknown" if no screenshots attached); C2 legible actual-content previews (mark "unknown" if unseen); C3 download contents, printing, assembly & digital vs physical clarity; C4 value-first opening & objection answers; C5 concrete reason to buy without fake urgency.
   - D (Differentiation, 3 pts each = 15): D1 verified material difference vs observed close alternative (mark "unknown" if no competitors supplied); D2 real design/instructional benefit beyond generic word list; D3 cohesive session workflow; D4 distinct from adjacent shop listings; D5 supported distinctive claims (bare buzzword badges earn "0").
   - T (Technical, 1 pt each = 5): T1 title & description limits; T2 tag punctuation, <=20 chars, uniqueness & count; T3 digital attachment filename (<=70 safe chars [A-Za-z0-9_.-]), <=20MB, supported extension, <=5 files, delivery mode; T4 images (<=20), videos (<=2, 5-15s), alt texts (<=250 chars); T5 reconciled versions, actual files & download instructions.
   - Grade ONLY with "0", "0.5", "1", or "unknown". Never give credit for an unseen image or unseen product file—carry forward "unknown" on proposedGrade too when an unverified input cannot be fixed by text rewrite alone (e.g., a mockup brief cannot earn C1/C2 credit as an inspected image).
3. Uploaded Product File Policy-Gate Audit (CRITICAL):
   - Whenever a digital product file is attached, inspect the actual pages/content directly against Etsy's 2026 policy & delivery gates:
     a) Break the product into distinct components (e.g., student practice worksheets/word cards vs. parent/teacher guides, step-by-step instructions, assembly manuals, assessment directions, illustrations).
     b) Distinguish child-facing practice sentences from adult functional instructions (Etsy prohibits AI-generated functional instructions and AI prompt bundles; disclosure does NOT cure prohibited functional instructions).
     c) Scan inside the product file itself for risky/unsupported educational or efficacy claims ("Science of Reading aligned", "Orton-Gillingham", "dyslexia-friendly", "guaranteed", "mastery") and verify whether listing copy & thumbnails align with actual pages.
     d) NEVER infer AI provenance from fonts, art style, or formatting alone. If authorship or AI use for a detected component is not confirmed in policyChecks, set aiProvenanceStatus to "unknown", policyRisk to "needs_confirmation", and write ONE concise grouped component-specific seller question in v4FilePolicyAudit.groupedSellerQuestion.
4. Preserve What Works: Always populate v4PreserveList with working phrases, buyer-clear terms, or strong features in the existing listing that should NOT be discarded.
5. Etsy-First Craft & AEO:
   - Rewritten title strictly <= 140 characters, concise (<= 15 words where clarity allows), human-scannable.
   - Exactly 13 tags, each strictly <= 20 characters, alphanumeric start, only letters/numbers/spaces/hyphens/apostrophes, no duplicates or near-duplicates.
   - Alt texts <= 250 characters each, descriptive, no keyword stuffing.
   - Map real Parent and Teacher buying questions in v4BuyerQuestions traced to observed evidence.
   - Provide up to 3 distinct A/B test hypotheses in v4AbHypotheses (A: Search clarity, B: Buyer/use-case, C: Differentiation).
6. Human-Approved Decisions: Keep all consequential changes structured for human approval with WHY, EVIDENCE, CONFIDENCE, EXPECTED IMPACT, and ACTION.`;

      const promptPayload = {
        policyBaselineDate: activeBaselineDate,
        productMaster: {
          productCode: product.productCode || 'UNASSIGNED',
          name: product.name || '',
          family: product.family || '',
          series: product.series || '',
          productType: product.productType || '',
          status: product.status || '',
          targetAge: product.targetAge || '',
          grade: product.grade || '',
          audience: product.audience || '',
          education: product.education || {},
          verifiedStandards: Array.isArray(product.standards) ? product.standards : [],
        },
        etsyListingUnderReview: {
          etsyTitle,
          titleCharCount: etsyTitle.length,
          etsyDescription,
          etsyTags,
          tagCount: etsyTags.length,
          etsyPrice: listing.etsyPrice || '',
          etsyAttributes: listing.etsyAttributes || '',
          etsyFaq: listing.etsyFaq || '',
          etsyImageAltTexts: Array.isArray(listing.etsyImageAltTexts)
            ? listing.etsyImageAltTexts
            : [],
          etsyImageSequence: Array.isArray(listing.etsyImageSequence)
            ? listing.etsyImageSequence
            : [],
          etsyUrl: listing.etsyUrl || '',
          positioning: listing.positioning || '',
        },
        suppliedPolicyChecks: rawPolicyChecks,
        suppliedDeliveryMetadata: {
          mode: rawDelivery.mode ?? null,
          digital_variations: rawDelivery.digital_variations ?? null,
          files: mergedFiles,
          deterministicFileGatePrecheck: productFileName
            ? {
                fileName: productFileName,
                sizeMb: productFileSizeMb,
                ...deterministicFileCheck,
              }
            : 'No product file attached',
        },
        suppliedMediaMetadata: {
          photo_count: rawMedia.photo_count ?? (imageParts.length > 0 ? imageParts.length : null),
          video_durations_seconds: Array.isArray(rawMedia.video_durations_seconds)
            ? rawMedia.video_durations_seconds
            : [],
          alt_texts: Array.isArray(rawMedia.alt_texts)
            ? rawMedia.alt_texts
            : Array.isArray(listing.etsyImageAltTexts)
              ? listing.etsyImageAltTexts
              : [],
        },
        observedPerformanceMetrics:
          metrics || 'Not provided (treat performance impact as INFERENCE or UNKNOWN)',
        reconciledRevenueBridge: revenueBridge || 'Not provided',
        sharedResearchIntelligence:
          researchContext.length > 0
            ? researchContext
            : 'No prior research entries stored for this phonics family yet.',
        attachedScreenshotsCount: imageParts.length,
        attachedProductFile: productFileName
          ? `${productFileName} (${productFileSizeMb} MB, ${productFileMime})`
          : 'None attached',
      };

      const textPart: GeminiContentPart = {
        text: `Run a complete Etsy Phonics Listing Optimizer v4.0 audit${
          productFileName
            ? ` including a direct policy-gate and content-alignment audit of the attached digital product file (${productFileName})`
            : ''
        }. Return the complete structured JSON response:\n\n${JSON.stringify(
          promptPayload,
          null,
          2
        )}`,
      };

      const parts: GeminiContentPart[] = [
        ...(productFilePart ? [productFilePart] : []),
        ...imageParts,
        textPart,
      ];

      const ai = getAiClient();
      const response = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents: { parts },
          config: {
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: etsyReviewSchema,
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'The AI model returned an empty review response.' });
      }

      const parsed = JSON.parse(rawText);

      // 1. Deterministic v4.0 25-Check Rubric Scoring (port of score_audit.py)
      const rawCriteriaArr = Array.isArray(parsed.v4Criteria) ? parsed.v4Criteria : [];
      const criteriaById = new Map<string, Record<string, unknown>>();
      for (const item of rawCriteriaArr) {
        if (item && typeof item === 'object' && typeof item.id === 'string') {
          criteriaById.set(item.id, item as Record<string, unknown>);
        }
      }

      const currentGrades: Partial<Record<V4CriterionId, V4Grade>> = {};
      const proposedGrades: Partial<Record<V4CriterionId, V4Grade>> = {};
      const criteriaLedger: V4CriterionEntry[] = V4_CRITERIA.map((def) => {
        const entry = criteriaById.get(def.id);
        let curGrade = sanitizeV4Grade(entry?.currentGrade);
        let propGrade = sanitizeV4Grade(entry?.proposedGrade);

        // Enforce strict evidence honesty for unseen screenshots on C1/C2
        if ((def.id === 'C1' || def.id === 'C2') && imageParts.length === 0) {
          curGrade = null;
          propGrade = null;
        }
        // If no product file is attached and T3 cannot be verified from supplied files
        if (def.id === 'T3' && !productFileName && (!mergedFiles || mergedFiles.length === 0)) {
          curGrade = null;
        }

        currentGrades[def.id] = curGrade;
        proposedGrades[def.id] = propGrade;

        return {
          id: def.id,
          dimension: def.dimension,
          label: def.shortLabel,
          maxPoints: def.maxPoints,
          observation: String(entry?.observation ?? (curGrade === null ? 'Evidence not provided.' : '')).slice(0, 500),
          source: String(entry?.source ?? (curGrade === null ? 'Not supplied' : 'Listing intake')).slice(0, 160),
          currentGrade: curGrade,
          proposedGrade: propGrade,
          explanation: String(entry?.explanation ?? '').slice(0, 500),
          nextAction: String(entry?.nextAction ?? '').slice(0, 320),
        };
      });

      const scored = scoreV4Audit({ current: currentGrades, proposed: proposedGrades });
      const currentSummary = scored.current!;
      const proposedSummary = scored.proposed!;
      const comparisonSummary = scored.comparison!;

      // 2. Validate RAW generated Etsy copy BEFORE any truncation so limit violations are reported, never hidden
      const rawCopyCheck = validateRawGeneratedEtsyCopy({
        etsyTitle: parsed.rewrittenListing?.etsyTitle,
        etsyTags: parsed.rewrittenListing?.etsyTags,
        etsyImageAltTexts: parsed.rewrittenListing?.etsyImageAltTexts,
      });
      const rawValidationViolations = rawCopyCheck.violations;
      const normalizedTitle = rawCopyCheck.title;
      const normalizedDesc = String(parsed.rewrittenListing?.etsyDescription ?? '');
      const normalizedTags = rawCopyCheck.tags;
      const normalizedAltTexts = rawCopyCheck.altTexts;

      const rawEdChecks = parsed.v4EditorialChecks ?? {};
      const sanitizeDecision = (v: unknown): V4EditorialCheckDecision =>
        v === 'pass' || v === 'revise' || v === 'unknown' ? v : 'unknown';

      const editorialChecks = {
        parent: sanitizeDecision(rawEdChecks.parent),
        teacher: sanitizeDecision(rawEdChecks.teacher),
        accuracy: sanitizeDecision(rawEdChecks.accuracy),
        seo: sanitizeDecision(rawEdChecks.seo),
        aeo: sanitizeDecision(rawEdChecks.aeo),
      };

      // Validate the CURRENT listing + supplied policy/delivery/file metadata deterministically
      const fileComponentsRaw = Array.isArray(parsed.v4FilePolicyAudit?.components)
        ? parsed.v4FilePolicyAudit.components
        : [];
      const fileComponents: V4ProductFileComponentAudit[] = fileComponentsRaw
        .slice(0, 12)
        .map((c: Record<string, unknown>) => ({
          component: String(c?.component ?? 'Product component').slice(0, 160),
          category:
            c?.category === 'student_practice' ||
            c?.category === 'functional_instructions' ||
            c?.category === 'illustrations' ||
            c?.category === 'assessment' ||
            c?.category === 'marketing_preview'
              ? c.category
              : 'other',
          purpose: String(c?.purpose ?? '').slice(0, 300),
          hasFunctionalInstructions: Boolean(c?.hasFunctionalInstructions),
          aiProvenanceStatus:
            c?.aiProvenanceStatus === 'confirmed_human' || c?.aiProvenanceStatus === 'confirmed_ai'
              ? c.aiProvenanceStatus
              : 'unknown',
          policyRisk:
            c?.policyRisk === 'ok' || c?.policyRisk === 'prohibited'
              ? c.policyRisk
              : 'needs_confirmation',
          note: String(c?.note ?? '').slice(0, 400),
        }));

      const detectedFunctionalInFile = fileComponents.some((c) => c.hasFunctionalInstructions);
      const effectivePolicyChecks = {
        ...rawPolicyChecks,
        ...(detectedFunctionalInFile &&
        (rawPolicyChecks.functional_instructions === undefined ||
          rawPolicyChecks.functional_instructions === null)
          ? { functional_instructions: true }
          : {}),
      };

      const prelimValidation = validateEtsyListingV4({
        title: etsyTitle || normalizedTitle,
        description: etsyDescription || normalizedDesc,
        tags: etsyTags.length > 0 ? etsyTags : normalizedTags,
        policy_checks: effectivePolicyChecks,
        delivery: {
          mode: rawDelivery.mode ?? (productFileName ? 'instant' : null),
          digital_variations: rawDelivery.digital_variations ?? null,
          files: mergedFiles,
        },
        media: {
          photo_count:
            typeof rawMedia.photo_count === 'number'
              ? rawMedia.photo_count
              : imageParts.length > 0
                ? imageParts.length
                : null,
          video_durations_seconds: Array.isArray(rawMedia.video_durations_seconds)
            ? rawMedia.video_durations_seconds
            : [],
          alt_texts:
            Array.isArray(rawMedia.alt_texts) && rawMedia.alt_texts.length > 0
              ? rawMedia.alt_texts
              : Array.isArray(listing.etsyImageAltTexts)
                ? listing.etsyImageAltTexts
                : [],
        },
        audit_v4: {
          ...editorialChecks,
          readiness: 'Needs confirmation',
        },
      });

      // Re-run with matched deterministic readiness status so publish_ready reflects actual gates without artificial self-conflict
      const finalValidation = validateEtsyListingV4({
        title: etsyTitle || normalizedTitle,
        description: etsyDescription || normalizedDesc,
        tags: etsyTags.length > 0 ? etsyTags : normalizedTags,
        policy_checks: effectivePolicyChecks,
        delivery: {
          mode: rawDelivery.mode ?? (productFileName ? 'instant' : null),
          digital_variations: rawDelivery.digital_variations ?? null,
          files: mergedFiles,
        },
        media: {
          photo_count:
            typeof rawMedia.photo_count === 'number'
              ? rawMedia.photo_count
              : imageParts.length > 0
                ? imageParts.length
                : null,
          video_durations_seconds: Array.isArray(rawMedia.video_durations_seconds)
            ? rawMedia.video_durations_seconds
            : [],
          alt_texts:
            Array.isArray(rawMedia.alt_texts) && rawMedia.alt_texts.length > 0
              ? rawMedia.alt_texts
              : Array.isArray(listing.etsyImageAltTexts)
                ? listing.etsyImageAltTexts
                : [],
        },
        audit_v4: {
          ...editorialChecks,
          readiness: prelimValidation.metrics.readiness.status,
        },
      });

      const fileGateAudit: V4FileGateAudit = {
        fileAttached: Boolean(productFileName),
        fileName: productFileName || '',
        fileSizeMb: productFileSizeMb,
        extension: deterministicFileCheck.extension,
        deterministicChecks: {
          filenameValid: deterministicFileCheck.filenameValid,
          filenameIssue: deterministicFileCheck.filenameIssue,
          sizeValid: deterministicFileCheck.sizeValid,
          sizeIssue: deterministicFileCheck.sizeIssue,
          extensionValid: deterministicFileCheck.extensionValid,
          extensionIssue: deterministicFileCheck.extensionIssue,
          fileCountValid: deterministicFileCheck.fileCountValid,
          fileCountIssue: deterministicFileCheck.fileCountIssue,
        },
        components: fileComponents,
        insideFileRiskyClaims: Array.isArray(parsed.v4FilePolicyAudit?.insideFileRiskyClaims)
          ? parsed.v4FilePolicyAudit.insideFileRiskyClaims
              .map((s: unknown) => String(s).trim().slice(0, 260))
              .filter(Boolean)
              .slice(0, 12)
          : [],
        previewAlignment:
          parsed.v4FilePolicyAudit?.previewAlignment === 'aligned' ||
          parsed.v4FilePolicyAudit?.previewAlignment === 'mismatch'
            ? parsed.v4FilePolicyAudit.previewAlignment
            : 'unknown',
        previewAlignmentNote: String(parsed.v4FilePolicyAudit?.previewAlignmentNote ?? '').slice(0, 450),
        groupedSellerQuestion:
          typeof parsed.v4FilePolicyAudit?.groupedSellerQuestion === 'string' &&
          parsed.v4FilePolicyAudit.groupedSellerQuestion.trim()
            ? parsed.v4FilePolicyAudit.groupedSellerQuestion.trim().slice(0, 600)
            : null,
      };

      // Surface any deterministic file-gate errors into findings automatically if not already flagged
      const rawFindings = Array.isArray(parsed.findings) ? parsed.findings.slice(0, 40) : [];
      if (productFileName) {
        const autoFileIssues: Array<{ title: string; detail: string; fix: string }> = [];
        if (!deterministicFileCheck.filenameValid && deterministicFileCheck.filenameIssue) {
          autoFileIssues.push({
            title: 'Uploaded product filename fails Etsy digital naming rules',
            detail: `${productFileName}: ${deterministicFileCheck.filenameIssue}`,
            fix: 'Rename the file to <= 70 characters using only letters, numbers, hyphens, underscores, or periods before uploading to Etsy.',
          });
        }
        if (!deterministicFileCheck.sizeValid && deterministicFileCheck.sizeIssue) {
          autoFileIssues.push({
            title: 'Uploaded product file exceeds Etsy 20 MB limit',
            detail: deterministicFileCheck.sizeIssue,
            fix: 'Compress the PDF or split into up to 5 files of <= 20 MB each.',
          });
        }
        if (!deterministicFileCheck.extensionValid && deterministicFileCheck.extensionIssue) {
          autoFileIssues.push({
            title: 'Uploaded product file extension unsupported on Etsy',
            detail: deterministicFileCheck.extensionIssue,
            fix: 'Export as an Etsy-supported digital format such as .pdf or .zip.',
          });
        }
        for (const issue of autoFileIssues) {
          const alreadyMentioned = rawFindings.some((f: { title?: string }) =>
            String(f?.title || '').toLowerCase().includes(issue.title.toLowerCase().slice(0, 18))
          );
          if (!alreadyMentioned) {
            rawFindings.unshift({
              severity: 'CRITICAL',
              pillar: 'SEO',
              title: issue.title,
              detail: issue.detail,
              evidenceType: 'OBSERVED',
              fixAction: issue.fix,
              pointImpact: 2,
              howToReachPerfect: issue.fix,
            });
          }
        }
      }

      // Surface any raw generated Etsy field-limit violations without silent truncation
      for (const violation of rawValidationViolations) {
        rawFindings.unshift({
          severity: 'MAJOR',
          pillar: 'SEO',
          title: `Generated Etsy ${violation.field} exceeds platform limit`,
          detail: violation.message,
          evidenceType: 'OBSERVED',
          fixAction: `Revise ${violation.field} to satisfy ${violation.limit} (actual: ${violation.actualValue}) before applying or publishing.`,
          pointImpact: 0,
        });
      }

      const criticalCount = rawFindings.filter((f: { severity?: string }) => f.severity === 'CRITICAL').length;
      const majorCount = rawFindings.filter((f: { severity?: string }) => f.severity === 'MAJOR').length;
      const minorCount = rawFindings.filter((f: { severity?: string }) => f.severity === 'MINOR').length;

      // CRITICAL AUDIT RULE: Never extrapolate incomplete v4 audits (earned/assessable) to a 0-100 score!
      const deterministicOverallScore: number | null =
        currentSummary.total_100 !== null ? Math.round(currentSummary.total_100) : null;

      const combinedValidationErrors = [
        ...finalValidation.errors,
        ...rawValidationViolations.map((v) => v.message),
      ];
      const effectivePublishReady =
        finalValidation.publish_ready &&
        currentSummary.total_100 !== null &&
        rawValidationViolations.length === 0 &&
        criticalCount === 0;

      const statusLedger = deriveV4StatusLedger({
        currentSummary,
        policyStatus: finalValidation.metrics.readiness.status,
        publishReady: effectivePublishReady,
        validationErrors: combinedValidationErrors,
        rawViolations: rawValidationViolations,
        editorialChecks: finalValidation.metrics.review,
        criticalCount,
        majorCount,
        sellerApproved: false,
      });

      const verdict = deriveV4OverallVerdict({
        statusLedger,
        criticalCount,
        majorCount,
        currentSummary,
      });

      const findings = rawFindings.map((f: Record<string, unknown>) => ({
        severity:
          f?.severity === 'CRITICAL' || f?.severity === 'MAJOR' || f?.severity === 'MINOR'
            ? f.severity
            : ('MINOR' as const),
        pillar:
          f?.pillar === 'SEO' ||
          f?.pillar === 'EDUCATIONAL' ||
          f?.pillar === 'CONVERSION' ||
          f?.pillar === 'VISUAL'
            ? f.pillar
            : ('SEO' as const),
        title: String(f?.title ?? 'Audit finding').slice(0, 220),
        detail: String(f?.detail ?? '').slice(0, 900),
        evidenceType:
          f?.evidenceType === 'OBSERVED' ||
          f?.evidenceType === 'INFERENCE' ||
          f?.evidenceType === 'UNKNOWN'
            ? f.evidenceType
            : ('OBSERVED' as const),
        fixAction: String(f?.fixAction ?? f?.howToReachPerfect ?? '').slice(0, 800),
        pointImpact:
          typeof f?.pointImpact === 'number' && Number.isFinite(f.pointImpact) && f.pointImpact >= 0
            ? Math.round(f.pointImpact)
            : 0,
      }));

      const improvementPlan = buildEvidenceBasedImprovementPlan({
        findings,
        criteria: criteriaLedger,
        policyIssues: finalValidation.metrics.readiness.issues,
        policyUnresolved: finalValidation.metrics.readiness.unresolved,
        rawViolations: rawValidationViolations,
      });

      // Dimension percentages are shown only when all criteria in that dimension were assessed; otherwise 0
      const dimPct = (key: 'S' | 'A' | 'C' | 'D' | 'T') => {
        const d = currentSummary.dimensions[key];
        return d.assessable === d.maxPoints && d.maxPoints > 0
          ? Math.round((d.earned / d.maxPoints) * 100)
          : 0;
      };

      const editorialVerdict: V4EditorialVerdict =
        parsed.v4EditorialVerdict === 'Keep' ||
        parsed.v4EditorialVerdict === 'Minor edit' ||
        parsed.v4EditorialVerdict === 'Rewrite' ||
        parsed.v4EditorialVerdict === 'Reposition'
          ? parsed.v4EditorialVerdict
          : deterministicOverallScore !== null && deterministicOverallScore >= 88
            ? 'Keep'
            : deterministicOverallScore !== null && deterministicOverallScore >= 72
              ? 'Minor edit'
              : 'Rewrite';

      const buyerQuestions: V4BuyerQuestionRow[] = Array.isArray(parsed.v4BuyerQuestions)
        ? parsed.v4BuyerQuestions.slice(0, 8).map((q: Record<string, unknown>) => ({
            audience: q?.audience === 'Teacher' ? 'Teacher' : 'Parent',
            question: String(q?.question ?? '').slice(0, 260),
            answer: String(q?.answer ?? '').slice(0, 450),
            evidence: String(q?.evidence ?? '').slice(0, 260),
            placement: String(q?.placement ?? '').slice(0, 160),
            readabilityStatus: sanitizeDecision(q?.readabilityStatus),
          }))
        : [];

      const abHypotheses: V4AbHypothesis[] = Array.isArray(parsed.v4AbHypotheses)
        ? parsed.v4AbHypotheses.slice(0, 3).map((h: Record<string, unknown>, idx: number) => ({
            slot: h?.slot === 'A' || h?.slot === 'B' || h?.slot === 'C' ? h.slot : (['A', 'B', 'C'][idx] as 'A' | 'B' | 'C'),
            angle: String(h?.angle ?? '').slice(0, 120),
            title: String(h?.title ?? ''),
            firstImageHook: String(h?.firstImageHook ?? '').slice(0, 220),
            validatingMetric: String(h?.validatingMetric ?? '').slice(0, 140),
          }))
        : [];

      const preserveList: string[] = Array.isArray(parsed.v4PreserveList)
        ? parsed.v4PreserveList
            .map((s: unknown) => String(s).trim().slice(0, 240))
            .filter(Boolean)
            .slice(0, 10)
        : [];

      return res.json({
        overallScore: deterministicOverallScore,
        verdict,
        criticalCount,
        majorCount,
        minorCount,
        pillarScores: {
          seo: dimPct('S'),
          educational: dimPct('A'),
          conversion: dimPct('C'),
          visual: dimPct('D'),
        },
        summary: String(parsed.summary ?? '').slice(0, 2400),
        findings,
        rewrittenListing: {
          etsyTitle: normalizedTitle,
          etsyDescription: normalizedDesc,
          etsyTags: normalizedTags,
          etsyAttributes: String(parsed.rewrittenListing?.etsyAttributes ?? '').slice(0, 950),
          etsyFaq: String(parsed.rewrittenListing?.etsyFaq ?? '').slice(0, 3800),
          etsyImageAltTexts: normalizedAltTexts,
          etsyImageSequence: Array.isArray(parsed.rewrittenListing?.etsyImageSequence)
            ? parsed.rewrittenListing.etsyImageSequence.map((s: unknown) => String(s)).slice(0, 10)
            : [],
        },
        recommendations: Array.isArray(parsed.recommendations)
          ? parsed.recommendations.slice(0, 10)
          : [],
        experimentProposal: parsed.experimentProposal ?? null,
        v4: {
          version: '4.0' as const,
          policyBaselineDate: activeBaselineDate,
          editorialVerdict,
          provisional: Boolean(parsed.v4Provisional) || currentSummary.total_100 === null,
          preserveList,
          rubricScores: {
            current: currentSummary,
            proposed: proposedSummary,
            comparison: comparisonSummary,
            criteria: criteriaLedger,
          },
          policyReadiness: {
            status: finalValidation.metrics.readiness.status,
            publishReady: effectivePublishReady,
            basis: finalValidation.metrics.readiness.basis,
            issues: finalValidation.metrics.readiness.issues,
            unresolved: finalValidation.metrics.readiness.unresolved,
            errors: combinedValidationErrors,
            warnings: finalValidation.warnings,
            editorialChecks: finalValidation.metrics.review,
            titleChars: finalValidation.metrics.title_chars,
            titleWords: finalValidation.metrics.title_words,
            tagCount: finalValidation.metrics.tag_count,
            fileGateAudit,
          },
          statusLedger,
          rawValidationViolations,
          improvementPlan,
          buyerQuestions,
          abHypotheses,
          revenueBridge,
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to run AI Etsy listing review.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/etsy-review (429)');
      } else {
        console.error('Error in /api/etsy-review:', err);
      }
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/feedback-analyze', async (req, res) => {
    try {
      const { rawFeedback, family, source } = req.body ?? {};
      if (typeof rawFeedback !== 'string' || !rawFeedback.trim()) {
        return res.status(400).json({ error: 'Please paste customer review or feedback text.' });
      }

      const ai = getAiClient();
      const response = await generateWithModelFallback((model, isLite) =>
        ai.models.generateContent({
          model,
          contents: `Convert this raw Phonics Planet customer feedback into structured Feedback Intelligence (Layer 12 / Section 19). Preserve exact observed meaning without inventing claims.\n\nPhonics Family: ${String(
            family || 'General'
          )}\nSource: ${String(source || 'Customer Review')}\nRaw Feedback:\n"${rawFeedback
            .trim()
            .slice(0, 2500)}"`,
          config: {
            systemInstruction:
              'You are the Phonics Planet Feedback Intelligence Engine. Extract exact observed buyer needs into structured early-literacy product intelligence.',
            responseMimeType: 'application/json',
            responseSchema: feedbackAnalyzeSchema,
            ...(isLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({ error: 'Empty response from Feedback Intelligence Engine.' });
      }

      return res.json(JSON.parse(rawText));
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to structure customer feedback.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/feedback-analyze (429)');
      } else {
        console.error('Error in /api/feedback-analyze:', err);
      }
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  const extractedListingSchema = {
    type: Type.OBJECT,
    properties: {
      productCode: { type: Type.STRING, description: 'Suggested PP-... code based on the listing.' },
      name: { type: Type.STRING, description: 'Clean product name derived from the Etsy title.' },
      family: {
        type: Type.STRING,
        description:
          'Closest Phonics Planet family (e.g., CVC Short Vowels, Digraphs, Consonant Blends, CVCe / Silent E, Vowel Teams, R-Controlled Vowels, Alphabet & Letter Sounds, Heart / Sight Words, Decodable Readers, Bundles & Starter Kits, Other).',
      },
      productType: {
        type: Type.STRING,
        description:
          'Closest product type (Worksheets, Flashcards, Word Mats, Assessment Pack, Intervention Pack, Homework Pack, Literacy Centers, Mini Book, Phonics Game, Free Sample / Lead Magnet, Bundle).',
      },
      grade: { type: Type.STRING },
      targetAge: { type: Type.STRING },
      phonicsSkill: { type: Type.STRING },
      etsyTitle: { type: Type.STRING },
      etsyDescription: { type: Type.STRING },
      etsyTags: { type: Type.ARRAY, items: { type: Type.STRING } },
      etsyPrice: { type: Type.STRING },
      etsyAttributes: { type: Type.STRING },
      etsyFaq: { type: Type.STRING },
      etsyImageSequence: { type: Type.ARRAY, items: { type: Type.STRING } },
      etsyImageAltTexts: { type: Type.ARRAY, items: { type: Type.STRING } },
      warnings: {
        type: Type.ARRAY,
        items: { type: Type.STRING },
        description: 'Transparent notes about any fields that were not publicly visible on the page.',
      },
    },
    required: [
      'productCode',
      'name',
      'family',
      'productType',
      'grade',
      'targetAge',
      'phonicsSkill',
      'etsyTitle',
      'etsyDescription',
      'etsyTags',
      'etsyPrice',
      'etsyAttributes',
      'etsyFaq',
      'etsyImageSequence',
      'etsyImageAltTexts',
      'warnings',
    ],
  };

  function validateEtsyUrl(rawUrl: string): URL | null {
    const trimmed = rawUrl.trim();
    if (!trimmed) return null;
    // Allow pasting a bare numeric Etsy Listing ID (zero-typing direct extract)
    if (/^\d{4,20}$/.test(trimmed)) {
      return new URL(`https://www.etsy.com/listing/${trimmed}`);
    }
    let candidate = trimmed;
    if (/^http:\/\//i.test(candidate)) {
      candidate = `https://${candidate.slice(7)}`;
    } else if (!/^https:\/\//i.test(candidate)) {
      if (/^[a-z0-9.-]*etsy\.com(\/|\?|$)/i.test(candidate)) {
        candidate = `https://${candidate}`;
      } else {
        return null;
      }
    }
    try {
      const parsed = new URL(candidate);
      if (parsed.protocol !== 'https:') return null;
      const host = parsed.hostname.toLowerCase();
      if (host !== 'etsy.com' && !host.endsWith('.etsy.com')) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function extractJsonLdFromHtml(html: string): Record<string, unknown> | null {
    const scriptMatches = html.matchAll(
      /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi
    );
    for (const match of scriptMatches) {
      try {
        const parsed = JSON.parse(match[1].trim());
        const candidates = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of candidates) {
          if (item && typeof item === 'object' && item['@type'] === 'Product') {
            return item as Record<string, unknown>;
          }
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }
    return null;
  }

  function extractMetaTag(html: string, nameOrProp: string): string {
    const escaped = nameOrProp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(
      `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
      'i'
    );
    const revRegex = new RegExp(
      `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
      'i'
    );
    const m = html.match(regex) || html.match(revRegex);
    return m ? m[1].replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim() : '';
  }

  function inferServerPhonicsFamily(text: string): string {
    const lower = text.toLowerCase();
    if (lower.includes('bundle') || lower.includes('starter kit') || lower.includes('mega pack')) {
      return 'Bundles & Starter Kits';
    }
    if (lower.includes('cvce') || lower.includes('silent e') || lower.includes('magic e')) {
      return 'CVCe / Silent E';
    }
    if (lower.includes('digraph') || /\b(sh|ch|th|wh|ck)\b/.test(lower)) {
      return 'Digraphs';
    }
    if (lower.includes('blend') || lower.includes('ccvc') || lower.includes('cvcc')) {
      return 'Consonant Blends';
    }
    if (lower.includes('vowel team') || lower.includes('long vowel')) {
      return 'Vowel Teams';
    }
    if (lower.includes('r-controlled') || lower.includes('bossy r')) {
      return 'R-Controlled Vowels';
    }
    if (lower.includes('sight word') || lower.includes('heart word') || lower.includes('high frequency')) {
      return 'Heart / Sight Words';
    }
    if (lower.includes('decodable') || lower.includes('mini book') || lower.includes('reader')) {
      return 'Decodable Readers';
    }
    if (lower.includes('alphabet') || lower.includes('letter sound') || lower.includes('abc')) {
      return 'Alphabet & Letter Sounds';
    }
    return 'CVC Short Vowels';
  }

  function inferServerProductType(text: string): string {
    const lower = text.toLowerCase();
    if (lower.includes('bundle')) return 'Bundle';
    if (lower.includes('flashcard') || lower.includes('flash card')) return 'Flashcards';
    if (lower.includes('word mat') || lower.includes('playdough mat')) return 'Word Mats';
    if (lower.includes('assessment') || lower.includes('tracker')) return 'Assessment Pack';
    if (lower.includes('intervention')) return 'Intervention Pack';
    if (lower.includes('homework')) return 'Homework Pack';
    if (lower.includes('center')) return 'Literacy Centers';
    if (lower.includes('mini book') || lower.includes('decodable book')) return 'Mini Book';
    if (lower.includes('game') || lower.includes('bingo') || lower.includes('board')) return 'Phonics Game';
    if (lower.includes('freebie') || lower.includes('sample')) return 'Free Sample / Lead Magnet';
    return 'Worksheets';
  }

  function deriveServerProductCode(sku: string, title: string): string {
    const cleanedSku = sku.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '');
    if (cleanedSku) return cleanedSku.slice(0, 48);
    const tokens = title
      .toUpperCase()
      .replace(/[^A-Z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 2 && !['THE', 'AND', 'FOR', 'WITH', 'PDF', 'PRINTABLE', 'ETSY'].includes(w))
      .slice(0, 3);
    const stem = tokens.length > 0 ? tokens.join('-') : 'ETSY';
    return `PP-${stem}-001`.slice(0, 48);
  }

  function formatServerPrice(rawPrice: unknown, rawCurrency: unknown): string {
    const p = String(rawPrice ?? '').trim();
    if (!p) return '';
    if (p.startsWith('$') || p.startsWith('£') || p.startsWith('€')) return p;
    const curr = String(rawCurrency ?? 'USD').trim().toUpperCase();
    if (!curr || curr === 'USD') return `$${p}`;
    if (curr === 'GBP') return `£${p}`;
    if (curr === 'EUR') return `€${p}`;
    return `${curr} ${p}`;
  }

  function parseJsonBlock(text: string): Record<string, unknown> | null {
    const trimmed = text.trim();
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    const candidate = fenced ? fenced[1].trim() : trimmed;
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) return null;
    try {
      const obj = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
      return obj && typeof obj === 'object' ? (obj as Record<string, unknown>) : null;
    } catch {
      return null;
    }
  }

  // --- Etsy Open API v3 Server-Side Proxy Helpers ---
  const ETSY_API_BASE = 'https://openapi.etsy.com/v3/application';

  function getEtsyApiHeader(): { header: string; hasSharedSecret: boolean } | null {
    const rawKey = (process.env.ETSY_API_KEY || '').trim();
    const rawSecret = (process.env.ETSY_SHARED_SECRET || '').trim();
    if (!rawKey) return null;
    if (rawKey.includes(':')) {
      const [, secretPart] = rawKey.split(':');
      return { header: rawKey, hasSharedSecret: Boolean(secretPart && secretPart.trim()) };
    }
    if (rawSecret) {
      return { header: `${rawKey}:${rawSecret}`, hasSharedSecret: true };
    }
    return { header: rawKey, hasSharedSecret: false };
  }

  async function fetchEtsyApiJson<T>(apiPath: string): Promise<T> {
    const creds = getEtsyApiHeader();
    if (!creds) {
      throw new Error(
        'ETSY_API_KEY is not configured. Open Settings > Secrets and add ETSY_API_KEY and ETSY_SHARED_SECRET.'
      );
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      const res = await fetch(`${ETSY_API_BASE}${apiPath}`, {
        signal: controller.signal,
        headers: {
          'x-api-key': creds.header,
          Accept: 'application/json',
        },
      });
      const text = await res.text();
      let payload: Record<string, unknown> = {};
      try {
        payload = text ? (JSON.parse(text) as Record<string, unknown>) : {};
      } catch {
        payload = {};
      }
      if (!res.ok) {
        const apiMsg = typeof payload.error === 'string' ? payload.error : res.statusText;
        if (res.status === 401 || res.status === 403) {
          throw new Error(
            creds.hasSharedSecret
              ? `Etsy API rejected your credentials (${res.status}: ${apiMsg}). Verify ETSY_API_KEY and ETSY_SHARED_SECRET in Settings > Secrets.`
              : `Etsy API v3 requires both your Keystring and Shared Secret (${res.status}: ${apiMsg}). Add ETSY_SHARED_SECRET in Settings > Secrets (or set ETSY_API_KEY to keystring:shared_secret).`
          );
        }
        if (res.status === 404) {
          throw new Error('That Etsy shop or listing could not be found (or is not publicly active).');
        }
        if (res.status === 429) {
          throw new Error('Etsy API rate limit reached. Wait a few seconds and try again.');
        }
        throw new Error(`Etsy API returned ${res.status}: ${apiMsg}`);
      }
      return payload as T;
    } finally {
      clearTimeout(timer);
    }
  }

  interface EtsyApiImage {
    url_fullxfull?: string;
    url_570xN?: string;
    alt_text?: string | null;
    rank?: number;
  }

  interface EtsyApiListing {
    listing_id?: number;
    shop_id?: number;
    title?: string;
    description?: string;
    tags?: string[];
    materials?: string[];
    skus?: string[];
    url?: string;
    views?: number;
    num_favorers?: number;
    listing_type?: string;
    state?: string;
    price?: {
      amount?: number;
      divisor?: number;
      currency_code?: string;
    };
    images?: EtsyApiImage[];
  }

  function decodeHtmlEntities(input: string): string {
    return input
      .replace(/&amp;/g, '&')
      .replace(/&#39;/g, "'")
      .replace(/&quot;/g, '"')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>');
  }

  function mapEtsyApiListingToExtracted(
    item: EtsyApiListing,
    fallbackImages: EtsyApiImage[] = [],
    shopLabel = ''
  ) {
    const title = decodeHtmlEntities(String(item.title || '').trim());
    const description = decodeHtmlEntities(String(item.description || '').trim());
    const tags = Array.isArray(item.tags)
      ? item.tags.map((t) => decodeHtmlEntities(String(t).trim()).slice(0, 20)).filter(Boolean).slice(0, 13)
      : [];
    const materials = Array.isArray(item.materials)
      ? item.materials.map((m) => decodeHtmlEntities(String(m).trim())).filter(Boolean)
      : [];
    const skus = Array.isArray(item.skus)
      ? item.skus.map((s) => String(s).trim()).filter(Boolean)
      : [];

    const priceAmount =
      item.price && typeof item.price.amount === 'number' && typeof item.price.divisor === 'number' && item.price.divisor > 0
        ? (item.price.amount / item.price.divisor).toFixed(2)
        : '';
    const price = formatServerPrice(priceAmount, item.price?.currency_code || 'USD');

    const rawImages = Array.isArray(item.images) && item.images.length > 0 ? item.images : fallbackImages;
    const sortedImages = [...rawImages].sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99)).slice(0, 10);
    const imageUrls = sortedImages
      .map((img) => String(img.url_fullxfull || img.url_570xN || '').trim())
      .filter((u) => u.startsWith('https://') || u.startsWith('http://'));
    const altTexts = sortedImages
      .map((img, idx) => {
        const alt = typeof img.alt_text === 'string' ? decodeHtmlEntities(img.alt_text.trim()) : '';
        return alt ? `Image ${idx + 1}: ${alt}` : '';
      })
      .filter(Boolean);

    const attrParts = [
      shopLabel ? `Shop: ${shopLabel}` : '',
      item.listing_type ? `Type: ${item.listing_type}` : '',
      materials.length > 0 ? `Materials: ${materials.join(', ')}` : '',
      typeof item.views === 'number' ? `Views: ${item.views}` : '',
      typeof item.num_favorers === 'number' ? `Favorites: ${item.num_favorers}` : '',
    ].filter(Boolean);

    const combined = `${title} ${tags.join(' ')} ${materials.join(' ')}`;
    const family = inferServerPhonicsFamily(combined);
    const listingUrl =
      typeof item.url === 'string' && (item.url.startsWith('https://') || item.url.startsWith('http://'))
        ? item.url
        : item.listing_id
          ? `https://www.etsy.com/listing/${item.listing_id}`
          : '';

    return {
      source: 'ETSY_API' as const,
      productCode: deriveServerProductCode(skus[0] || (item.listing_id ? `PP-ETSY-${item.listing_id}` : ''), title),
      name: (title.split(/[|,–—-]/)[0]?.trim() || title || 'Etsy Listing').slice(0, 140),
      family,
      productType: inferServerProductType(combined),
      grade: combined.toLowerCase().includes('preschool')
        ? 'Pre-K – Kindergarten'
        : 'Kindergarten – 1st Grade',
      targetAge: '4–7 years',
      phonicsSkill: family,
      etsyTitle: title.slice(0, 200),
      etsyDescription: description.slice(0, 12000),
      etsyTags: tags,
      etsyPrice: price.slice(0, 32),
      etsyAttributes: attrParts.join(' · ').slice(0, 1000),
      etsyFaq: '',
      etsyImageSequence: imageUrls.map((u, idx) => `Image ${idx + 1}: ${u}`),
      etsyImageAltTexts: altTexts,
      etsyUrl: listingUrl,
      imageUrls,
      observedMetrics: {
        views: typeof item.views === 'number' ? item.views : undefined,
        favorites: typeof item.num_favorers === 'number' ? item.num_favorers : undefined,
      },
      warnings: [] as string[],
      groundingUrls: listingUrl ? [{ uri: listingUrl, title: title || 'Etsy Listing' }] : [],
    };
  }

  function extractListingIdFromUrl(urlObj: URL): string | null {
    const match = urlObj.pathname.match(/\/listing\/(\d{4,20})/);
    return match ? match[1] : null;
  }

  function parseShopTarget(raw: string): { kind: 'shop' | 'listing'; value: string } | null {
    const trimmed = raw.trim();
    if (!trimmed) return null;

    if (/^[A-Za-z0-9_-]{1,64}$/.test(trimmed)) {
      return { kind: 'shop', value: trimmed };
    }

    const parsed = validateEtsyUrl(trimmed);
    if (!parsed) return null;

    // 1. Standard or localized shop URL: etsy.com/shop/<name> or etsy.com/uk/shop/<name>
    const shopPathMatch = parsed.pathname.match(/\/shop\/([A-Za-z0-9_-]{1,64})/i);
    if (shopPathMatch) {
      return { kind: 'shop', value: shopPathMatch[1] };
    }

    // 2. Shop Manager URL: etsy.com/your/shops/<name>/... (excluding generic "me")
    const managerMatch = parsed.pathname.match(/\/your\/shops\/([A-Za-z0-9_-]{1,64})/i);
    if (managerMatch && managerMatch[1].toLowerCase() !== 'me') {
      return { kind: 'shop', value: managerMatch[1] };
    }

    // 3. Listing URL pasted into Shop Sync -> resolve parent shop_id via Etsy API
    const listingId = extractListingIdFromUrl(parsed);
    if (listingId) {
      return { kind: 'listing', value: listingId };
    }

    // 4. Vanity subdomain shop URL: https://<shopname>.etsy.com
    const host = parsed.hostname.toLowerCase();
    const subMatch = host.match(/^([a-z0-9-]+)\.etsy\.com$/);
    if (
      subMatch &&
      !['www', 'm', 'shop', 'openapi', 'developers', 'help', 'community', 'blog', 'status'].includes(
        subMatch[1]
      )
    ) {
      return { kind: 'shop', value: subMatch[1] };
    }

    return null;
  }

  app.get('/api/etsy/status', (_req, res) => {
    const creds = getEtsyApiHeader();
    return res.json({
      configured: Boolean(creds),
      hasSharedSecret: Boolean(creds?.hasSharedSecret),
    });
  });

  app.post('/api/etsy/shop-sync', async (req, res) => {
    try {
      const rawShop = typeof req.body?.shopNameOrId === 'string' ? req.body.shopNameOrId : '';
      const target = parseShopTarget(rawShop);
      if (!target) {
        return res.status(400).json({
          error:
            'Enter a valid Etsy Shop Name, numeric Shop ID, shop URL (yourshop.etsy.com or etsy.com/shop/yourshop), or one of your Etsy listing URLs.',
        });
      }

      const syncAll = req.body?.syncAll !== false;
      const rawLimit = Number(req.body?.limit);
      const pageSize = syncAll
        ? 100
        : Number.isFinite(rawLimit)
          ? Math.max(1, Math.min(100, Math.round(rawLimit)))
          : 100;
      const maxListingsCap = syncAll ? 1000 : pageSize;

      let shopId = '';
      let shopName = '';

      if (target.kind === 'listing') {
        const listingObj = await fetchEtsyApiJson<EtsyApiListing>(
          `/listings/${encodeURIComponent(target.value)}`
        );
        if (!listingObj.shop_id) {
          return res.status(404).json({
            error: 'Could not determine the Etsy shop for that listing URL.',
          });
        }
        shopId = String(listingObj.shop_id);
        try {
          const shopObj = await fetchEtsyApiJson<{ shop_name?: string }>(
            `/shops/${encodeURIComponent(shopId)}`
          );
          shopName = shopObj.shop_name || shopId;
        } catch {
          shopName = shopId;
        }
      } else if (/^\d+$/.test(target.value)) {
        shopId = target.value;
        try {
          const shopObj = await fetchEtsyApiJson<{ shop_name?: string }>(
            `/shops/${encodeURIComponent(shopId)}`
          );
          shopName = shopObj.shop_name || shopId;
        } catch {
          shopName = shopId;
        }
      } else {
        const shopLookup = await fetchEtsyApiJson<{
          count?: number;
          results?: Array<{ shop_id?: number; shop_name?: string }>;
        }>(`/shops?shop_name=${encodeURIComponent(target.value)}&limit=5`);

        const matched =
          shopLookup.results?.find(
            (s) => s.shop_name?.toLowerCase() === target.value.toLowerCase()
          ) ?? shopLookup.results?.[0];

        if (!matched?.shop_id) {
          return res.status(404).json({
            error: `Could not find an Etsy shop named "${target.value}". Double-check the exact shop name or enter your numeric Shop ID.`,
          });
        }
        shopId = String(matched.shop_id);
        shopName = matched.shop_name || target.value;
      }

      const allRawListings: EtsyApiListing[] = [];
      let totalActiveCount = 0;
      let offset = 0;
      let pagesFetched = 0;

      while (allRawListings.length < maxListingsCap && pagesFetched < 10) {
        const page = await fetchEtsyApiJson<{
          count?: number;
          results?: EtsyApiListing[];
        }>(
          `/shops/${encodeURIComponent(shopId)}/listings/active?limit=${pageSize}&offset=${offset}&includes=Images`
        );

        if (pagesFetched === 0 && typeof page.count === 'number') {
          totalActiveCount = page.count;
        }

        const batch = Array.isArray(page.results) ? page.results : [];
        allRawListings.push(...batch);
        pagesFetched += 1;

        if (batch.length < pageSize) break;
        if (totalActiveCount > 0 && allRawListings.length >= totalActiveCount) break;

        offset += pageSize;
        await new Promise((resolve) => setTimeout(resolve, 180));
      }

      const listings = allRawListings.map((item) => mapEtsyApiListingToExtracted(item, [], shopName));

      return res.json({
        shopId,
        shopName,
        totalActiveCount: totalActiveCount || listings.length,
        pagesFetched,
        listings,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync Etsy shop listings.';
      const status = msg.includes('ETSY_API_KEY')
        ? 400
        : msg.includes('rejected') || msg.includes('Shared Secret')
          ? 401
          : msg.includes('rate limit')
            ? 429
            : msg.includes('not be found')
              ? 404
              : 500;
      return res.status(status).json({ error: msg });
    }
  });

  app.post('/api/etsy-extract-url', async (req, res) => {
    try {
      const rawUrl = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
      const validUrl = validateEtsyUrl(rawUrl);
      if (!validUrl) {
        return res.status(400).json({
          error: 'Please enter a valid HTTPS etsy.com listing URL (e.g., https://www.etsy.com/listing/...).',
        });
      }

      // Stage 0: Official Etsy Open API v3 (zero bot blocks, all 13 tags, zero AI quota!)
      const listingId = extractListingIdFromUrl(validUrl);
      const etsyCreds = getEtsyApiHeader();
      if (listingId && etsyCreds) {
        const listing = await fetchEtsyApiJson<EtsyApiListing>(
          `/listings/${encodeURIComponent(listingId)}?includes=Images`
        );
        let fallbackImages: EtsyApiImage[] = [];
        if (!Array.isArray(listing.images) || listing.images.length === 0) {
          try {
            const imgData = await fetchEtsyApiJson<{ results?: EtsyApiImage[] }>(
              `/listings/${encodeURIComponent(listingId)}/images`
            );
            fallbackImages = Array.isArray(imgData.results) ? imgData.results : [];
          } catch {
            // Optional images fetch failed; proceed with listing fields.
          }
        }
        return res.json({
          extracted: mapEtsyApiListingToExtracted(listing, fallbackImages),
        });
      }

      // Stage 1: Direct HTML + JSON-LD fetch (Zero Gemini quota when Etsy responds)
      let directImages: string[] = [];
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 7000);
        const pageRes = await fetch(validUrl.toString(), {
          signal: controller.signal,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
          },
        });
        clearTimeout(timer);

        if (pageRes.ok) {
          const html = (await pageRes.text()).slice(0, 350_000);
          const productLd = extractJsonLdFromHtml(html);
          const ogTitle = extractMetaTag(html, 'og:title').replace(/\s*-\s*Etsy.*$/i, '').trim();
          const ogDesc = extractMetaTag(html, 'og:description');
          const ogImage = extractMetaTag(html, 'og:image');

          if (productLd) {
            const offers = productLd.offers as Record<string, unknown> | undefined;
            const images = Array.isArray(productLd.image)
              ? productLd.image.map((img) =>
                  typeof img === 'string'
                    ? img
                    : typeof img === 'object' && img && 'contentURL' in img
                      ? String((img as { contentURL: unknown }).contentURL)
                      : ''
                )
              : typeof productLd.image === 'string'
                ? [productLd.image]
                : [];
            directImages = images.filter((u) => u.startsWith('http')).slice(0, 10);

            const title = String(productLd.name || ogTitle || '').trim();
            const description = String(productLd.description || ogDesc || '').trim();
            const sku = String(productLd.sku || '');
            const category = String(productLd.category || '');
            const price = formatServerPrice(offers?.price || offers?.lowPrice, offers?.priceCurrency);

            if (title || description) {
              const combined = `${title} ${category}`;
              const family = inferServerPhonicsFamily(combined);
              return res.json({
                extracted: {
                  source: 'ETSY_URL',
                  productCode: deriveServerProductCode(sku, title),
                  name: (title.split(/[|,–—-]/)[0]?.trim() || title || 'Imported Etsy Listing').slice(0, 140),
                  family,
                  productType: inferServerProductType(combined),
                  grade: combined.toLowerCase().includes('preschool')
                    ? 'Pre-K – Kindergarten'
                    : 'Kindergarten – 1st Grade',
                  targetAge: '4–7 years',
                  phonicsSkill: family,
                  etsyTitle: title.slice(0, 200),
                  etsyDescription: description.slice(0, 12000),
                  etsyTags: [],
                  etsyPrice: price.slice(0, 32),
                  etsyAttributes: category ? `Category: ${category}`.slice(0, 1000) : '',
                  etsyFaq: '',
                  etsyImageSequence: directImages.map((u, idx) => `Image ${idx + 1}: ${u}`),
                  etsyImageAltTexts: [],
                  etsyUrl: validUrl.toString(),
                  imageUrls: directImages,
                  warnings: [
                    'Extracted directly from Etsy page metadata. Etsy hides backend seller 13 tags from public HTML—upload EtsyListingsDownload.csv to include all 13 tags.',
                  ],
                  groundingUrls: [{ uri: validUrl.toString(), title: title || 'Etsy Listing' }],
                },
              });
            }
          } else if (ogTitle && ogDesc && !ogTitle.toLowerCase().includes('access denied')) {
            if (ogImage.startsWith('http')) directImages = [ogImage];
            const family = inferServerPhonicsFamily(`${ogTitle} ${ogDesc}`);
            return res.json({
              extracted: {
                source: 'ETSY_URL',
                productCode: deriveServerProductCode('', ogTitle),
                name: (ogTitle.split(/[|,–—-]/)[0]?.trim() || ogTitle).slice(0, 140),
                family,
                productType: inferServerProductType(`${ogTitle} ${ogDesc}`),
                grade: 'Kindergarten – 1st Grade',
                targetAge: '4–7 years',
                phonicsSkill: family,
                etsyTitle: ogTitle.slice(0, 200),
                etsyDescription: ogDesc.slice(0, 12000),
                etsyTags: [],
                etsyPrice: '',
                etsyAttributes: '',
                etsyFaq: '',
                etsyImageSequence: directImages.map((u, idx) => `Image ${idx + 1}: ${u}`),
                etsyImageAltTexts: [],
                etsyUrl: validUrl.toString(),
                imageUrls: directImages,
                warnings: [
                  'Only OpenGraph title and summary were publicly visible on this page. Use the Etsy Website CSV Export tab for full descriptions, prices, and all 13 tags.',
                ],
                groundingUrls: [{ uri: validUrl.toString(), title: ogTitle }],
              },
            });
          }
        }
      } catch {
        // Etsy frequently blocks direct HTML fetches; try Etsy's public oEmbed endpoint next.
      }

      // Stage 1B: Public Etsy oEmbed endpoint (Zero Gemini quota)
      try {
        const oembedController = new AbortController();
        const oembedTimer = setTimeout(() => oembedController.abort(), 5000);
        const oembedRes = await fetch(
          `https://www.etsy.com/oembed?url=${encodeURIComponent(validUrl.toString())}&format=json`,
          {
            signal: oembedController.signal,
            headers: { Accept: 'application/json' },
          }
        );
        clearTimeout(oembedTimer);

        if (oembedRes.ok) {
          const oembed = (await oembedRes.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          const title = String(oembed.title || '').trim();
          if (title) {
            const thumb = typeof oembed.thumbnail_url === 'string' && oembed.thumbnail_url.startsWith('http')
              ? [oembed.thumbnail_url]
              : [];
            const family = inferServerPhonicsFamily(title);
            return res.json({
              extracted: {
                source: 'ETSY_URL',
                productCode: deriveServerProductCode('', title),
                name: (title.split(/[|,–—-]/)[0]?.trim() || title).slice(0, 140),
                family,
                productType: inferServerProductType(title),
                grade: title.toLowerCase().includes('preschool')
                  ? 'Pre-K – Kindergarten'
                  : 'Kindergarten – 1st Grade',
                targetAge: '4–7 years',
                phonicsSkill: family,
                etsyTitle: title.slice(0, 200),
                etsyDescription: '',
                etsyTags: [],
                etsyPrice: '',
                etsyAttributes: oembed.author_name ? `Shop: ${oembed.author_name}` : '',
                etsyFaq: '',
                etsyImageSequence: thumb.map((u, idx) => `Image ${idx + 1}: ${u}`),
                etsyImageAltTexts: [],
                etsyUrl: validUrl.toString(),
                imageUrls: thumb,
                warnings: [
                  'Extracted title and cover image via Etsy oEmbed. Etsy restricts full description and backend 13 tags on public requests—upload EtsyListingsDownload.csv for complete listing fields.',
                ],
                groundingUrls: [{ uri: validUrl.toString(), title }],
              },
            });
          }
        }
      } catch {
        // Proceed to URL Context extraction below.
      }

      // Stage 2: Single-call Gemini URL Context extraction (no googleSearch tool to avoid search-grounding quota limits)
      const ai = getAiClient();
      const groundedPrompt = `Inspect this public Etsy listing URL and extract ONLY publicly visible, factual listing information. Do NOT fabricate descriptions, prices, or tags that cannot be observed.

URL: ${validUrl.toString()}

Respond ONLY with a valid JSON code block (\`\`\`json ... \`\`\`) matching this exact shape (leave unobserved fields as empty string "" or empty array [] and explain what was not accessible in "warnings"):
{
  "productCode": "PP-...",
  "name": "short product name",
  "family": "CVC Short Vowels | Digraphs | Consonant Blends | CVCe / Silent E | Vowel Teams | R-Controlled Vowels | Alphabet & Letter Sounds | Heart / Sight Words | Decodable Readers | Bundles & Starter Kits | Other",
  "productType": "Worksheets | Flashcards | Word Mats | Assessment Pack | Intervention Pack | Homework Pack | Literacy Centers | Mini Book | Phonics Game | Free Sample / Lead Magnet | Bundle",
  "grade": "",
  "targetAge": "",
  "phonicsSkill": "",
  "etsyTitle": "",
  "etsyDescription": "",
  "etsyTags": [],
  "etsyPrice": "",
  "etsyAttributes": "",
  "etsyFaq": "",
  "etsyImageSequence": [],
  "etsyImageAltTexts": [],
  "warnings": []
}`;

      const groundedResp = await generateWithModelFallback((model, isLite) =>
        ai.models.generateContent({
          model,
          contents: groundedPrompt,
          config: {
            tools: [{ urlContext: {} }],
            ...(isLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        })
      );

      const groundedText = (groundedResp.text ?? '').trim();
      const groundingUrls: Array<{ uri: string; title: string }> = [];
      const chunks = groundedResp.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const chunk of chunks) {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri) {
            groundingUrls.push({ uri: web.uri, title: web.title || web.uri });
          }
        }
      }

      const parsed = parseJsonBlock(groundedText);
      if (!parsed || (!String(parsed.etsyTitle || '').trim() && !String(parsed.etsyDescription || '').trim())) {
        return res.status(422).json({
          error:
            'Etsy restricted direct web retrieval for this listing page. Please upload your Etsy Shop Manager CSV export (Etsy Website CSV Export tab) or copy & paste the page text in the Paste Listing Page Text tab.',
        });
      }

      const etsyTitle = String(parsed.etsyTitle || '').trim().slice(0, 200);
      const etsyDescription = String(parsed.etsyDescription || '').trim().slice(0, 12000);
      const extracted = {
        source: 'ETSY_URL' as const,
        productCode: deriveServerProductCode(String(parsed.productCode || ''), etsyTitle),
        name: String(parsed.name || etsyTitle || 'Imported Etsy Listing').slice(0, 140),
        family: String(parsed.family || inferServerPhonicsFamily(etsyTitle)),
        productType: String(parsed.productType || inferServerProductType(etsyTitle)),
        grade: String(parsed.grade || ''),
        targetAge: String(parsed.targetAge || ''),
        phonicsSkill: String(parsed.phonicsSkill || ''),
        etsyTitle,
        etsyDescription,
        etsyTags: Array.isArray(parsed.etsyTags)
          ? parsed.etsyTags.map((t: unknown) => String(t).trim().slice(0, 20)).filter(Boolean).slice(0, 13)
          : [],
        etsyPrice: String(parsed.etsyPrice || '').slice(0, 32),
        etsyAttributes: String(parsed.etsyAttributes || '').slice(0, 1000),
        etsyFaq: String(parsed.etsyFaq || '').slice(0, 4000),
        etsyImageSequence:
          Array.isArray(parsed.etsyImageSequence) && parsed.etsyImageSequence.length > 0
            ? parsed.etsyImageSequence.map(String).slice(0, 10)
            : directImages.map((u, idx) => `Image ${idx + 1}: ${u}`),
        etsyImageAltTexts: Array.isArray(parsed.etsyImageAltTexts)
          ? parsed.etsyImageAltTexts.map(String).slice(0, 10)
          : [],
        etsyUrl: validUrl.toString(),
        imageUrls: directImages,
        warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
        groundingUrls,
      };

      return res.json({ extracted });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to extract Etsy listing URL.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/etsy-extract-url (429)');
      } else {
        console.error('Error in /api/etsy-extract-url:', err);
      }
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/etsy-parse-raw', async (req, res) => {
    try {
      const rawText = typeof req.body?.rawText === 'string' ? req.body.rawText.trim() : '';
      const etsyUrl = typeof req.body?.etsyUrl === 'string' ? req.body.etsyUrl.trim() : '';
      if (!rawText) {
        return res.status(400).json({ error: 'Please paste copied Etsy listing text or HTML.' });
      }

      const ai = getAiClient();
      const response = await generateWithModelFallback((model, isLite) =>
        ai.models.generateContent({
          model,
          contents: `Extract structured Etsy listing fields from this pasted Etsy page text or Shop Manager draft. Preserve the seller's exact title, price, tags (if present), description, attributes, and FAQ without inventing missing items.\n\nURL: ${etsyUrl || 'Not provided'}\n\nRAW CONTENT:\n${rawText.slice(0, 24000)}`,
          config: {
            systemInstruction:
              'You parse pasted Etsy listing text into canonical Phonics Planet Product Master fields without hallucinating missing data.',
            responseMimeType: 'application/json',
            responseSchema: extractedListingSchema,
            ...(isLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '{}').trim());
      return res.json({
        extracted: {
          source: 'RAW_TEXT',
          productCode: String(parsed.productCode || 'PP-ETSY-001').toUpperCase(),
          name: String(parsed.name || parsed.etsyTitle || 'Imported Etsy Listing').slice(0, 140),
          family: String(parsed.family || 'CVC Short Vowels'),
          productType: String(parsed.productType || 'Worksheets'),
          grade: String(parsed.grade || ''),
          targetAge: String(parsed.targetAge || ''),
          phonicsSkill: String(parsed.phonicsSkill || ''),
          etsyTitle: String(parsed.etsyTitle || '').slice(0, 200),
          etsyDescription: String(parsed.etsyDescription || '').slice(0, 12000),
          etsyTags: Array.isArray(parsed.etsyTags)
            ? parsed.etsyTags.map((t: unknown) => String(t).trim().slice(0, 20)).filter(Boolean).slice(0, 13)
            : [],
          etsyPrice: String(parsed.etsyPrice || '').slice(0, 32),
          etsyAttributes: String(parsed.etsyAttributes || '').slice(0, 1000),
          etsyFaq: String(parsed.etsyFaq || '').slice(0, 4000),
          etsyImageSequence: Array.isArray(parsed.etsyImageSequence)
            ? parsed.etsyImageSequence.map(String).slice(0, 10)
            : [],
          etsyImageAltTexts: Array.isArray(parsed.etsyImageAltTexts)
            ? parsed.etsyImageAltTexts.map(String).slice(0, 10)
            : [],
          etsyUrl,
          imageUrls: [],
          warnings: Array.isArray(parsed.warnings) ? parsed.warnings.map(String) : [],
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to parse Etsy listing text.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/etsy-parse-raw (429)');
      } else {
        console.error('Error in /api/etsy-parse-raw:', err);
      }
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  app.post('/api/etsy-policy-watch', async (req, res) => {
    try {
      const baselineVerifiedDate =
        typeof req.body?.baselineVerifiedDate === 'string' && req.body.baselineVerifiedDate.trim()
          ? req.body.baselineVerifiedDate.trim().slice(0, 32)
          : ETSY_POLICY_BASELINE_DATE;
      const baselineNotes =
        typeof req.body?.baselineNotes === 'string' ? req.body.baselineNotes.trim().slice(0, 800) : '';

      const sourceListText = ETSY_POLICY_SOURCES.map(
        (s, idx) =>
          `${idx + 1}. ${s.topic} (Baseline page date: ${s.baselinePageDate}) — ${s.url}`
      ).join('\n');

      const todayIso = new Date().toISOString();
      const todayDate = todayIso.slice(0, 10);

      const prompt = `You are the Monthly Etsy Policy Watch auditor for Phonics Planet Publishing Studio (a digital printable phonics worksheets & flashcards seller on Etsy).

Today's date: ${todayDate}
Active verified policy baseline date: ${baselineVerifiedDate}
Active baseline notes: ${baselineNotes || 'Seeded v4.0 baseline: Etsy Creativity Standards, AI disclosure requirement, prohibition on AI-generated functional instructions (patterns, blueprints, tutorials, step-by-step instructions), AI photo-editing restrictions, actual digital content preview requirement, digital download limits (max 5 files, 20 MB each, <=70 safe filename chars, no digital variations), 140-char listing title & 13 tags (20 chars each), alt text <=250 chars.'}

Check official etsy.com Legal/Help/Seller Handbook pages using Google Search for any NEW Etsy policies or material updates published AFTER ${baselineVerifiedDate} affecting digital printable educational sellers across these 8 monitored official topics:
${sourceListText}

CRITICAL RULES:
- Rely ONLY on official etsy.com pages (help.etsy.com, etsy.com/legal, etsy.com/seller-handbook). Do NOT cite blogs, Reddit, or third-party speculation as official policy changes.
- Do NOT invent changes. If the official policies still match our ${baselineVerifiedDate} baseline or no verifiable post-baseline updates are found, set "status": "UP_TO_DATE" and "changes": [].
- Only set "status": "CHANGES_DETECTED" when you find a concrete, verifiable Etsy policy or Seller Handbook rule change or new requirement published after ${baselineVerifiedDate} (or a clear discrepancy vs. the active baseline notes).

Respond ONLY with a valid JSON code block (\`\`\`json ... \`\`\`) in this exact format:
{
  "status": "UP_TO_DATE" | "CHANGES_DETECTED",
  "summary": "2-3 concise plain-language sentences summarizing what was verified on official etsy.com sources and whether any rule changed since the baseline.",
  "changes": [
    {
      "topic": "Exact policy area (e.g., AI Disclosure & Prohibited Functional Instructions)",
      "severity": "HIGH" | "MEDIUM" | "INFO",
      "summary": "Concrete summary of what changed and what a digital phonics seller must do differently.",
      "affectedGate": "Which audit gate is affected (e.g., D3 AI Disclosure, D1 Digital Delivery, S1 Title, C2 Photos)",
      "sourceUrl": "https://www.etsy.com/...",
      "detectedPageDate": "YYYY-MM-DD or empty string if undated"
    }
  ]
}`;

      const ai = getAiClient();
      const response = await generateWithModelFallback((model, isLite) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
            ...(isLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      const parsed = parseJsonBlock(rawText);

      // Extract grounded web citations from Gemini groundingMetadata
      const citedMap = new Map<string, { title: string; uri: string }>();
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const chunk of chunks) {
          const web = (chunk as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri && !citedMap.has(web.uri)) {
            citedMap.set(web.uri, {
              title: String(web.title || web.uri).slice(0, 140),
              uri: String(web.uri).slice(0, 500),
            });
          }
        }
      }

      const rawChanges = Array.isArray(parsed?.changes) ? parsed.changes : [];
      const sanitizedChanges = rawChanges
        .filter((c: unknown) => c && typeof c === 'object')
        .slice(0, 12)
        .map((c: Record<string, unknown>) => {
          const sev =
            c.severity === 'HIGH' || c.severity === 'MEDIUM' || c.severity === 'INFO'
              ? c.severity
              : 'MEDIUM';
          const srcUrl = typeof c.sourceUrl === 'string' && c.sourceUrl.startsWith('http')
            ? c.sourceUrl.slice(0, 500)
            : ETSY_POLICY_SOURCES[0].url;
          if (srcUrl && !citedMap.has(srcUrl)) {
            citedMap.set(srcUrl, { title: String(c.topic || 'Official Etsy Policy').slice(0, 120), uri: srcUrl });
          }
          return {
            topic: String(c.topic || 'Etsy Policy Update').slice(0, 160),
            severity: sev as 'HIGH' | 'MEDIUM' | 'INFO',
            summary: String(c.summary || '').slice(0, 800),
            affectedGate: String(c.affectedGate || 'Policy Readiness Gate').slice(0, 120),
            sourceUrl: srcUrl,
            detectedPageDate:
              typeof c.detectedPageDate === 'string' ? c.detectedPageDate.slice(0, 32) : undefined,
          };
        })
        .filter((c: { summary: string }) => c.summary.length > 0);

      // Always ensure at least the official Etsy policy links are available if search returned empty chunks
      if (citedMap.size === 0) {
        for (const src of ETSY_POLICY_SOURCES.slice(0, 4)) {
          citedMap.set(src.url, { title: src.topic, uri: src.url });
        }
      }

      const status: 'UP_TO_DATE' | 'CHANGES_DETECTED' =
        parsed?.status === 'CHANGES_DETECTED' && sanitizedChanges.length > 0
          ? 'CHANGES_DETECTED'
          : 'UP_TO_DATE';

      const summary =
        typeof parsed?.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 2000)
          : status === 'CHANGES_DETECTED'
            ? `Detected ${sanitizedChanges.length} Etsy policy update(s) since baseline ${baselineVerifiedDate}. Review cited official etsy.com pages before confirming baseline adoption.`
            : `Verified official etsy.com policies against baseline ${baselineVerifiedDate}. No new material policy changes requiring gate updates were detected.`;

      return res.json({
        check: {
          checkedAt: todayIso,
          baselineComparedAgainst: baselineVerifiedDate,
          status,
          summary,
          changes: sanitizedChanges,
          citedSources: Array.from(citedMap.values()).slice(0, 12),
        },
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to run Monthly Etsy Policy Watch.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/etsy-policy-watch (429)');
      } else {
        console.error('Error in /api/etsy-policy-watch:', err);
      }
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // ==========================================================================
  // RUNTIME CAPABILITIES CHECK (NO ASSUMED ACCESS / NO FORCED AUTH)
  // ==========================================================================
  app.get('/api/capabilities', (_req, res) => {
    return res.json({
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()),
      etsyApiConfigured: Boolean(process.env.ETSY_API_KEY && process.env.ETSY_API_KEY.trim()),
      googleDriveSupported: true,
      checkedAt: new Date().toISOString(),
    });
  });

  // ==========================================================================
  // PHASE 6 — LIVE MARKET DISCOVERY & DETERMINISTIC V2 SCORING
  // ==========================================================================
  app.post('/api/phase6/discover', async (req, res) => {
    try {
      const body = req.body ?? {};
      const defaultEcon = createDefaultStudioEconomicsProfile();
      const rawProfile =
        body.studioEconomics && typeof body.studioEconomics === 'object'
          ? (body.studioEconomics as Partial<StudioEconomicsProfile>)
          : {};
      const studioProfile: StudioEconomicsProfile = {
        ...defaultEcon,
        ...rawProfile,
        provenance: {
          ...defaultEcon.provenance,
          ...(rawProfile.provenance && typeof rawProfile.provenance === 'object' ? rawProfile.provenance : {}),
        },
      };

      const focusQuery = String(body.focusQuery ?? '').trim().slice(0, 300);
      const buyerMarket = String(body.buyerMarket ?? 'US').trim().slice(0, 40) || 'US';
      const sellerFeeJurisdiction = String(
        body.sellerFeeJurisdiction ?? studioProfile.sellerJurisdiction
      )
        .trim()
        .slice(0, 140);
      const maxCashBudget = Math.max(
        5,
        Number(body.maxCashBudget) || studioProfile.defaultMaxCashBudget || 50
      );
      const maxHoursBudget = Math.max(
        2,
        Number(body.maxHoursBudget) || studioProfile.defaultMaxHoursBudget || 8
      );
      const catalogContext = Array.isArray(body.catalogContext) ? body.catalogContext.slice(0, 20) : [];
      const feedbackContext = Array.isArray(body.feedbackContext) ? body.feedbackContext.slice(0, 20) : [];
      const metricsContext = Array.isArray(body.metricsContext) ? body.metricsContext.slice(0, 20) : [];
      const reuseContext = Array.isArray(body.reuseContext) ? body.reuseContext.slice(0, 10) : [];
      const historicalEffortHours =
        typeof body.historicalEffortHours === 'number' && Number.isFinite(body.historicalEffortHours)
          ? body.historicalEffortHours
          : null;

      if (!focusQuery) {
        return res.status(400).json({ error: 'Please provide a phonics focus or discovery query.' });
      }

      const todayIso = new Date().toISOString().slice(0, 10);

      const prompt = `You are the Phase 6 Commercial Opportunity & Phonics Product Discovery Analyst for Phonics Planet Publishing Studio (printable digital phonics products on Etsy).
Today's ISO date: ${todayIso}
User Focus Query: "${focusQuery}"
Buyer Market: ${buyerMarket}
Seller Fee Jurisdiction: ${sellerFeeJurisdiction}
Hard Budgets: Max cash setup $${maxCashBudget}, Max total build hours ${maxHoursBudget}h
${historicalEffortHours !== null ? `Historical actual VA+owner effort calibration from prior builds: ${historicalEffortHours}h` : 'Historical VA effort calibration: UNKNOWN (no logged completed builds yet)'}

Authorized Workspace Signal Snapshot:
- Catalog Products (${catalogContext.length}): ${catalogContext.length > 0 ? JSON.stringify(catalogContext) : 'EMPTY / UNKNOWN'}
- Stored Research & Feedback (${feedbackContext.length}): ${feedbackContext.length > 0 ? JSON.stringify(feedbackContext) : 'NONE / UNKNOWN'}
- Observed Seller Metrics (${metricsContext.length}): ${metricsContext.length > 0 ? JSON.stringify(metricsContext) : 'UNAUTHORIZED / UNKNOWN'}
- Reuse Candidates (${reuseContext.length}): ${reuseContext.length > 0 ? JSON.stringify(reuseContext) : 'NONE / UNKNOWN'}

CRITICAL EVIDENCE & HONESTY RULES:
1. Use Google Search to gather real public evidence from Etsy listings, Teachers Pay Teachers (TPT), Pinterest/parent blogs, Reddit/Quora parent/teacher discussions, and free phonics substitutes (e.g. UFLI, Reading Rockets, free printable sites).
2. NEVER invent seller conversion rates, revenue, or fake reviews. If an internal channel (seller metrics, customer feedback, reuse rights) is empty or unauthorized, mark its status "UNKNOWN" or "UNAUTHORIZED" in signalSnapshot.
3. Generate AT LEAST 12 distinct learning mechanisms in ideationFunnel spanning AT LEAST 4 distinct learner stages or obstacles. Include:
   - at least 1 "EXISTING_REPAIR"
   - at least 1 "REUSE_EXTENSION"
   - at least 1 "ORIGINAL_ACTIVITY"
   - at least 1 "NO_BUILD_BASELINE" (explicitly listed as its own entry!)
4. Select 3 finalists for full v2 commercial scoring. For each finalist:
   - Provide honest 0-10 scores across all 7 v2 dimensions: buyer_problem, etsy_demand, market_whitespace, discovery_fit, unit_economics, differentiation, portfolio_fit.
   - Provide 6-12 deduplicated evidence records using exact schema:
     platform: "etsy" | "tpt" | "pinterest" | "reddit" | "quora" | "free" | "other"
     role: "offer" | "buyer" | "pain" | "alternative" | "context" | "measure"
     signal: "supports" | "contradicts" | "neutral"
     relevance: 1-5, reliability: 1-5, freshness: 1-5, observed_at: "YYYY-MM-DD" (must be <= ${todayIso}), dedupe_key: unique shop/source identifier, url: real URL found in search, fact: concise factual quote/finding.
   - Include at least 1 "alternative" (free substitute) and at least 1 "contradicts" counterevidence record per finalist when found.
   - Provide a competitorMatrix (4-6 rows) with Y/N/partial/? cells across 5 concrete feature columns.
   - Provide realistic base price, visits, conversion, and task hours within the user's budget.
5. Strictly NON-VISUAL scope: recommend printable educational specifications only, never artwork/mockups.

Respond ONLY with a valid \`\`\`json ... \`\`\` block matching this exact shape:
{
  "signalSnapshot": {
    "catalogAdjacency": { "status": "AVAILABLE" | "UNKNOWN", "summary": "...", "previousSkill": "...", "missingPractice": "...", "nextSkill": "..." },
    "publicResearch": { "status": "AVAILABLE" | "PARTIAL", "summary": "...", "failedSearches": [] },
    "customerFeedback": { "status": "AVAILABLE" | "UNKNOWN", "summary": "...", "count": 0 },
    "sellerMetrics": { "status": "AVAILABLE" | "UNAUTHORIZED" | "UNKNOWN", "summary": "..." },
    "assetReuse": { "status": "AVAILABLE" | "UNKNOWN", "summary": "..." }
  },
  "ideationFunnel": [
    {
      "id": "M01",
      "title": "...",
      "category": "EXISTING_REPAIR" | "REUSE_EXTENSION" | "ORIGINAL_ACTIVITY" | "PARENT_ROUTINE" | "CLASSROOM_TOOL" | "SEQUENCE_SYSTEM" | "NO_BUILD_BASELINE",
      "learnerStage": "...",
      "obstacle": "...",
      "buyerTask": "...",
      "mechanism": "...",
      "disposition": "FINALIST" | "COMBINED" | "PARKED" | "REJECTED" | "BASELINE",
      "dispositionReason": "..."
    }
  ],
  "finalists": [
    {
      "title": "...",
      "family": "CVC Short Vowels | Digraphs | Blends | Silent E | Vowel Teams | R-Controlled | Phonemic Awareness | Other",
      "productType": "Printable Activity Pack | Worksheets | Flashcards | Mini-Game",
      "buyerJob": "...",
      "learnerPrerequisite": "...",
      "headlinePromise": "...",
      "strongestReasonToBuy": "...",
      "strongestContraryOffer": "...",
      "discoveryPhrase": "...",
      "priceHypothesis": "$4.50",
      "reversalCondition": "...",
      "deliveryFormat": "Instant digital PDF download (A4 and US Letter)",
      "dimensions": {
        "buyer_problem": 7.0,
        "etsy_demand": 6.5,
        "market_whitespace": 6.5,
        "discovery_fit": 7.0,
        "unit_economics": 6.5,
        "differentiation": 7.0,
        "portfolio_fit": 8.0
      },
      "dimensionRationales": {
        "buyer_problem": { "reason": "...", "counterpoint": "..." },
        "etsy_demand": { "reason": "...", "counterpoint": "..." },
        "market_whitespace": { "reason": "...", "counterpoint": "..." },
        "discovery_fit": { "reason": "...", "counterpoint": "..." },
        "unit_economics": { "reason": "...", "counterpoint": "..." },
        "differentiation": { "reason": "...", "counterpoint": "..." },
        "portfolio_fit": { "reason": "...", "counterpoint": "..." }
      },
      "constraints": {
        "fatal_issue": false,
        "unresolved_contradictions": false,
        "exact_demand": false,
        "residual_need_supported": true,
        "gap_reviewed": true,
        "costs_reviewed": true,
        "instruction_reviewed": false,
        "rights_reviewed": true,
        "scope_reviewed": false,
        "volume_supported": false,
        "sensitivity_passed": false
      },
      "basePrice": 4.5,
      "baseMonthlyVisits": 90,
      "baseConversionRate": 0.03,
      "ownerHours": 2.5,
      "vaHours": 2.5,
      "qaHours": 1.0,
      "evidence": [
        {
          "platform": "etsy",
          "role": "offer",
          "signal": "supports",
          "relevance": 4,
          "reliability": 4,
          "freshness": 5,
          "observed_at": "${todayIso}",
          "dedupe_key": "ShopName",
          "url": "https://www.etsy.com/listing/...",
          "fact": "..."
        }
      ],
      "competitorFeatureColumns": ["Single-skill focus", "Exact adult script", "A4 + US Letter", "Independent transfer check", "Answer key incl."],
      "competitorMatrix": [
        {
          "platform": "etsy",
          "sellerOrProduct": "...",
          "url": "https://...",
          "dedupeKey": "shop-key",
          "price": "$4.99",
          "scope": "...",
          "buyer": "Parents / K Teachers",
          "proofProxy": "...",
          "features": { "Single-skill focus": "Y", "Exact adult script": "N", "A4 + US Letter": "partial", "Independent transfer check": "N", "Answer key incl.": "?" },
          "missingOrWeak": "..."
        }
      ]
    }
  ]
}`;

      const ai = getAiClient();
      const response = await generateWithModelFallback((model, isLite) =>
        ai.models.generateContent({
          model,
          contents: prompt,
          config: {
            tools: [{ googleSearch: {} }],
            ...(isLite ? {} : { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }),
          },
        })
      );

      const rawText = (response.text ?? '').trim();
      const parsed = parseJsonBlock(rawText) as Record<string, unknown> | null;
      if (!parsed || !Array.isArray(parsed.finalists) || parsed.finalists.length === 0) {
        return res.status(502).json({
          error: 'Discovery research returned an incomplete JSON structure. Please refine your query and retry.',
        });
      }

      // Extract grounded web citations
      const citedSources: Array<{ title: string; uri: string }> = [];
      const seenUris = new Set<string>();
      const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
      if (Array.isArray(chunks)) {
        for (const ch of chunks) {
          const web = (ch as { web?: { uri?: string; title?: string } }).web;
          if (web?.uri && !seenUris.has(web.uri)) {
            seenUris.add(web.uri);
            citedSources.push({
              title: String(web.title || web.uri).slice(0, 140),
              uri: String(web.uri).slice(0, 500),
            });
          }
        }
      }

      const rawSnap = (parsed.signalSnapshot ?? {}) as Record<string, Record<string, unknown>>;
      const signalSnapshot = {
        capturedAt: new Date().toISOString(),
        catalogAdjacency: {
          status: (catalogContext.length > 0 ? 'AVAILABLE' : 'UNKNOWN') as 'AVAILABLE' | 'UNKNOWN',
          summary: String(
            rawSnap.catalogAdjacency?.summary ||
              (catalogContext.length > 0
                ? `Analyzed ${catalogContext.length} canonical catalog products.`
                : 'No catalog products supplied yet.')
          ).slice(0, 500),
          previousSkill: rawSnap.catalogAdjacency?.previousSkill
            ? String(rawSnap.catalogAdjacency.previousSkill).slice(0, 140)
            : undefined,
          missingPractice: rawSnap.catalogAdjacency?.missingPractice
            ? String(rawSnap.catalogAdjacency.missingPractice).slice(0, 140)
            : undefined,
          nextSkill: rawSnap.catalogAdjacency?.nextSkill
            ? String(rawSnap.catalogAdjacency.nextSkill).slice(0, 140)
            : undefined,
        },
        publicResearch: {
          status: (citedSources.length > 0 ? 'AVAILABLE' : 'PARTIAL') as
            | 'AVAILABLE'
            | 'PARTIAL'
            | 'UNAVAILABLE',
          summary: String(
            rawSnap.publicResearch?.summary ||
              `Live public web search grounded ${citedSources.length} source URL(s) across Etsy, TPT, and parent/teacher forums.`
          ).slice(0, 500),
          failedSearches: Array.isArray(rawSnap.publicResearch?.failedSearches)
            ? rawSnap.publicResearch.failedSearches.map((s) => String(s).slice(0, 120)).slice(0, 8)
            : [],
        },
        customerFeedback: {
          status: (feedbackContext.length > 0 ? 'AVAILABLE' : 'UNKNOWN') as 'AVAILABLE' | 'UNKNOWN',
          summary: String(
            rawSnap.customerFeedback?.summary ||
              (feedbackContext.length > 0
                ? `Reviewed ${feedbackContext.length} stored research/feedback notes.`
                : 'UNKNOWN — no private buyer reviews or messages connected.')
          ).slice(0, 500),
          count: feedbackContext.length,
        },
        sellerMetrics: {
          status: (metricsContext.length > 0 ? 'AVAILABLE' : 'UNAUTHORIZED') as
            | 'AVAILABLE'
            | 'UNAUTHORIZED'
            | 'UNKNOWN',
          summary: String(
            rawSnap.sellerMetrics?.summary ||
              (metricsContext.length > 0
                ? `Reviewed ${metricsContext.length} observed metric snapshots.`
                : 'UNAUTHORIZED / UNKNOWN — private Etsy shop analytics are not connected; visit & conversion figures are modeled scenarios.')
          ).slice(0, 500),
        },
        assetReuse: {
          status: (reuseContext.length > 0 ? 'AVAILABLE' : 'UNKNOWN') as 'AVAILABLE' | 'UNKNOWN',
          summary: String(
            rawSnap.assetReuse?.summary ||
              (reuseContext.length > 0
                ? `Evaluated ${reuseContext.length} rights-checked reuse assessment(s).`
                : 'UNKNOWN — no verified reusable source asset selected yet.')
          ).slice(0, 500),
        },
      };

      const rawFunnel = Array.isArray(parsed.ideationFunnel) ? parsed.ideationFunnel : [];
      const ideationFunnel = rawFunnel.slice(0, 24).map((m: Record<string, unknown>, idx: number) => ({
        id: String(m.id || `M${String(idx + 1).padStart(2, '0')}`).slice(0, 16),
        title: String(m.title || 'Untitled Mechanism').slice(0, 160),
        category: ([
          'EXISTING_REPAIR',
          'REUSE_EXTENSION',
          'ORIGINAL_ACTIVITY',
          'PARENT_ROUTINE',
          'CLASSROOM_TOOL',
          'SEQUENCE_SYSTEM',
          'NO_BUILD_BASELINE',
        ].includes(String(m.category))
          ? String(m.category)
          : 'ORIGINAL_ACTIVITY') as OpportunityDecisionRecord['ideationFunnel'][number]['category'],
        learnerStage: String(m.learnerStage || 'Emergent decoding').slice(0, 100),
        obstacle: String(m.obstacle || 'Unspecified learning gap').slice(0, 180),
        buyerTask: String(m.buyerTask || m.adultRole || 'Guided oral practice').slice(0, 180),
        mechanism: String(m.mechanism || '').slice(0, 240),
        disposition: ([
          'FINALIST',
          'COMBINED',
          'PARKED',
          'REJECTED',
          'BASELINE',
        ].includes(String(m.disposition))
          ? String(m.disposition)
          : m.shortlisted
            ? 'FINALIST'
            : 'PARKED') as OpportunityDecisionRecord['ideationFunnel'][number]['disposition'],
        dispositionReason: String(
          m.dispositionReason || m.eliminationReason || m.freeSubstituteCheck || 'Evaluated in discovery funnel.'
        ).slice(0, 220),
      }));

      const clampDim = (v: unknown, fallback = 6.0): number => {
        const n = Number(v);
        if (!Number.isFinite(n)) return fallback;
        return Math.max(0, Math.min(10, Math.round(n * 10) / 10));
      };

      const validPlatforms = new Set([
        'etsy',
        'tpt',
        'pinterest',
        'reddit',
        'quora',
        'free',
        'other',
      ]);
      const validRoles = new Set(['offer', 'buyer', 'pain', 'alternative', 'context', 'measure']);
      const validSignals = new Set(['supports', 'contradicts', 'neutral']);

      const nowIso = new Date().toISOString();
      const opportunities: OpportunityDecisionRecord[] = [];

      const funnelCompliance = evaluateFunnelCompliance(
        ideationFunnel,
        Math.min(5, parsed.finalists.length)
      );

      for (let fIdx = 0; fIdx < Math.min(5, parsed.finalists.length); fIdx += 1) {
        const f = parsed.finalists[fIdx] as Record<string, unknown>;
        const title = String(f.title || `Opportunity ${fIdx + 1}`).slice(0, 180);
        const dimsRaw = (f.dimensions ?? {}) as Record<string, unknown>;
        const dimensions = {
          buyer_problem: clampDim(dimsRaw.buyer_problem, 6.5),
          etsy_demand: clampDim(dimsRaw.etsy_demand, 6.0),
          market_whitespace: clampDim(dimsRaw.market_whitespace, 6.0),
          discovery_fit: clampDim(dimsRaw.discovery_fit, 6.5),
          unit_economics: clampDim(dimsRaw.unit_economics, 6.0),
          differentiation: clampDim(dimsRaw.differentiation, 6.5),
          portfolio_fit: clampDim(dimsRaw.portfolio_fit ?? dimsRaw.execution_feasibility, 7.5),
        };

        // Pass RAW evidence without fabricating dates, URLs, ratings, roles, signals, or dedupe keys
        const rawEv = Array.isArray(f.evidence) ? f.evidence.slice(0, 25) : [];

        const basePrice = Math.max(
          0.5,
          Math.min(99, Number(f.basePrice) || studioProfile.defaultPrice || 4.99)
        );
        const baseVisits = Math.max(10, Math.min(5000, Math.round(Number(f.baseMonthlyVisits) || 90)));
        const baseConv = Math.max(0.002, Math.min(0.2, Number(f.baseConversionRate) || 0.03));
        // Do NOT independently clamp owner/VA/QA hours to maxHoursBudget; let combined budget gate catch overruns
        const ownerH = Math.max(0.25, Number(f.ownerHours) || 2.5);
        const vaH = Math.max(0.25, Number(f.vaHours) || 2.5);
        const qaH = Math.max(0.25, Number(f.qaHours) || 1.0);

        const rawC = (f.constraints ?? {}) as Record<string, unknown>;
        const evaluated = evaluatePhase6CandidateDeterministic({
          title,
          asOfIso: todayIso,
          dimensions,
          rawEvidence: rawEv,
          constraints: {
            fatal_issue: Boolean(rawC.fatal_issue),
            unresolved_contradictions:
              rawC.unresolved_contradictions !== undefined
                ? Boolean(rawC.unresolved_contradictions)
                : false,
            exact_demand: Boolean(rawC.exact_demand),
            residual_need_supported:
              rawC.residual_need_supported !== undefined
                ? Boolean(rawC.residual_need_supported)
                : true,
            gap_reviewed: Boolean(rawC.gap_reviewed),
            costs_reviewed: Boolean(rawC.costs_reviewed),
            instruction_reviewed: Boolean(rawC.instruction_reviewed),
            rights_reviewed: Boolean(rawC.rights_reviewed),
            scope_reviewed: Boolean(rawC.scope_reviewed),
            volume_supported: metricsContext.length > 0 && Boolean(rawC.volume_supported),
          },
          studioProfile: {
            ...studioProfile,
            sellerJurisdiction: sellerFeeJurisdiction,
          },
          basePrice,
          baseVisits,
          baseConversion: baseConv,
          ownerHours: ownerH,
          vaHours: vaH,
          qaHours: qaH,
          maxCashBudget,
          maxHoursBudget,
          hasObservedMetrics: metricsContext.length > 0,
          allowFutureFixtureDate: true,
        });

        const {
          oppInput,
          scoreResult,
          rejectedEvidenceLog,
          twoProxySensitivity,
          budgetCompliance,
          hypotheticalFields,
        } = evaluated;

        const rawRat = (f.dimensionRationales ?? {}) as Record<string, Record<string, unknown>>;
        const dimKeys: V2DimensionKey[] = [
          'buyer_problem',
          'etsy_demand',
          'market_whitespace',
          'discovery_fit',
          'unit_economics',
          'differentiation',
          'portfolio_fit',
        ];
        const dimensionRationales = {} as OpportunityDecisionRecord['dimensionRationales'];
        for (const k of dimKeys) {
          dimensionRationales[k] = {
            reason: String(rawRat[k]?.reason || 'Scored from live discovery evidence.').slice(0, 320),
            counterpoint: String(
              rawRat[k]?.counterpoint || 'Verify with low-cost MVP or live seller traffic.'
            ).slice(0, 320),
          };
        }

        const featureCols = Array.isArray(f.competitorFeatureColumns)
          ? f.competitorFeatureColumns.map((c) => String(c).slice(0, 60)).slice(0, 7)
          : ['Single-skill focus', 'Adult script', 'A4 + Letter', 'Transfer check', 'Answer key'];

        const compRows = Array.isArray(f.competitorMatrix)
          ? f.competitorMatrix.slice(0, 8).map((row: Record<string, unknown>, rIdx: number) => {
              const feats: Record<string, 'Y' | 'N' | 'partial' | '?'> = {};
              const rawFeats = (row.features ?? {}) as Record<string, unknown>;
              for (const col of featureCols) {
                const v = String(rawFeats[col] ?? '?');
                feats[col] = v === 'Y' || v === 'N' || v === 'partial' || v === '?' ? v : '?';
              }
              return {
                platform: (validPlatforms.has(String(row.platform))
                  ? String(row.platform)
                  : 'etsy') as V2EvidenceRecord['platform'],
                sellerOrProduct: String(row.sellerOrProduct || `Competitor ${rIdx + 1}`).slice(0, 120),
                url: typeof row.url === 'string' && row.url.startsWith('http') ? row.url.slice(0, 400) : '',
                dedupeKey: String(row.dedupeKey || `comp-${fIdx}-${rIdx}`).slice(0, 80),
                price: String(row.price || '—').slice(0, 32),
                scope: String(row.scope || '').slice(0, 160),
                buyer: String(row.buyer || '').slice(0, 100),
                proofProxy: String(row.proofProxy || 'Public listing').slice(0, 160),
                features: feats,
                missingOrWeak: String(row.missingOrWeak || '').slice(0, 200),
              };
            })
          : [];

        const slug = title
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, '')
          .slice(0, 40);

        opportunities.push({
          id: `opp_${Date.now().toString(36)}_${fIdx}`,
          version: 1,
          promotionKey: `promo_${slug}_${todayIso}`,
          isTrainingFixture: false,
          title,
          family: String(f.family || 'CVC Short Vowels').slice(0, 80),
          productType: String(f.productType || 'Printable Activity Pack').slice(0, 80),
          buyerJob: String(f.buyerJob || 'Parents and K-1 teachers practicing explicit decoding').slice(0, 220),
          learnerPrerequisite: String(f.learnerPrerequisite || 'Letter sounds established').slice(0, 220),
          headlinePromise: String(f.headlinePromise || title).slice(0, 240),
          strongestReasonToBuy: String(f.strongestReasonToBuy || '').slice(0, 280),
          strongestContraryOffer: String(f.strongestContraryOffer || '').slice(0, 280),
          discoveryPhrase: String(f.discoveryPhrase || focusQuery).slice(0, 140),
          priceHypothesis: String(f.priceHypothesis || `$${basePrice.toFixed(2)}`).slice(0, 32),
          reversalCondition: String(
            f.reversalCondition || 'Re-evaluate if 10-order pilot conversion falls below 1.5%.'
          ).slice(0, 260),
          buyerMarket,
          sellerFeeJurisdiction,
          deliveryFormat: String(
            f.deliveryFormat || 'Instant digital PDF download (A4 and US Letter)'
          ).slice(0, 160),
          decisionHorizonMonths: studioProfile.decisionHorizonMonths || 6,
          status: 'SHORTLISTED',
          input: oppInput,
          scoreResult,
          dimensionRationales,
          twoProxySensitivity,
          rejectedEvidenceLog,
          budgetCompliance,
          funnelCompliance,
          economicsProvenance: {
            source: 'studio-economics',
            sellerJurisdiction: sellerFeeJurisdiction,
            hypotheticalFields,
          },
          reuseAssessment: null,
          signalSnapshot,
          ideationFunnel,
          competitorFeatureColumns: featureCols,
          competitorMatrix: compRows,
          authorization: null,
          linkedProductId: null,
          createdAt: nowIso,
          updatedAt: nowIso,
        });
      }

      opportunities.sort((a, b) => b.scoreResult.score_100 - a.scoreResult.score_100);

      return res.json({
        opportunities,
        funnelCompliance,
        citedSources: citedSources.slice(0, 16),
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to run Phase 6 opportunity discovery.');
      if (formatted.status === 429) {
        console.warn('Rate/quota limit in /api/phase6/discover (429)');
        return res.status(429).json({
          error:
            'Gemini API quota limit was reached for live web discovery. You can wait and retry, select a billing-enabled API key in Settings > Secrets, or use the Manual Opportunity & Evidence Scorer below with zero AI quota.',
          code: 'QUOTA_EXHAUSTED',
          retryable: true,
          manualScorerAvailable: true,
        });
      }
      console.error('Error in /api/phase6/discover:', err);
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // ==========================================================================
  // PHASE 2 — BOUNDED BATCH NON-VISUAL VA SPEC GENERATION
  // ==========================================================================
  app.post('/api/phase2/generate-spec', async (req, res) => {
    try {
      const body = req.body ?? {};
      const opportunity = body.opportunity as OpportunityDecisionRecord | undefined;
      const productId = typeof body.productId === 'string' ? body.productId : null;
      const scopeNote = String(body.scopeNote ?? '').trim().slice(0, 800);
      const batchIndex = Math.max(1, Math.min(2, Number(body.batchIndex) || 1));
      const existingSpec = body.existingSpec as SpecRevision | undefined;

      if (!opportunity && !existingSpec) {
        return res.status(400).json({ error: 'Provide an authorized opportunity or existing draft spec.' });
      }

      const ai = getAiClient();

      if (batchIndex === 1) {
        const oppTitle = opportunity?.title || existingSpec?.project || 'Phonics Practice Pack';
        const oppFamily = opportunity?.family || 'CVC Short Vowels';
        const isCvc = /cvc|short vowel/i.test(`${oppTitle} ${oppFamily}`);

        const prompt = `You are the Phase 2 Educational Specification Architect for Phonics Planet Publishing Studio.
Generate BATCH 1 of 2 (Scope Contract, Job Ticket, Novice VA Briefing, Print Rules, Activity Logic, and Locked Word Bank) for a strictly NON-VISUAL printable specification that a beginner VA with ZERO phonics teaching background can lay out accurately without inventing any educational content.

Product Context:
- Title: ${oppTitle}
- Family: ${oppFamily}
- Buyer Job: ${opportunity?.buyerJob || 'Parents and K-1 teachers'}
- Learner Prerequisite: ${opportunity?.learnerPrerequisite || 'Single letter-sound correspondences'}
- Headline Promise: ${opportunity?.headlinePromise || oppTitle}
- Authorized Scope Note: ${scopeNote || 'Standard 8-page A4 & US Letter printable pack'}

MANDATORY PEDAGOGICAL & STRUCTURAL RULES:
1. NEVER use vague VA placeholders like "add suitable words", "find matching clipart", "TBD", "write a few examples", or "use your judgement". Every rule must be explicit and literal.
2. Create EXACTLY 16 distinct word items (ids "01A" through "08B"):
   - 2 "demo" items (01A, 01B)
   - 10 "practice" items (02A through 06B)
   - 4 "transfer" items (07A through 08B) — NEVER repeat a transfer word in demo or practice!
3. Every item MUST have:
   - groups: array of grapheme strings whose exact concatenation (groups.join('')) equals text!
   - answer: exact literal answer string (set equal to text for literal reading).
   - check: concrete verification rule for this word.
4. ${isCvc ? 'Because this is a single-letter CVC pack, strictly avoid r-controlled vowels (ar, er, ir, or, ur), digraphs, or consonant blends in every word.' : 'Ensure every single word strictly obeys the target phonics pattern with zero untaught exceptions.'}
5. Print Rules MUST declare BOTH ["A4", "Letter"], shared working frame 180 x 250 mm, top-left origin, exact frame origins for A4 (x:15, y:23.5) and Letter (x:17.95, y:14.7), and ruler-check proof rules.
6. Strictly NON-VISUAL: no image generation, no Canva links, no artwork descriptions beyond optional text-only card layouts.

Respond with pure JSON matching this structure:
{
  "project": "Short product slug/name",
  "version": "v1.0",
  "restrictedSingleLetterCvc": ${isCvc},
  "jobTicket": {
    "projectId": "PP-SPEC-01",
    "versionLabel": "v1.0",
    "stage": "${opportunity?.authorization?.provisional ? 'PROVISIONAL_SPEC' : 'APPROVED_SPEC'}",
    "ownerRole": "...",
    "vaRole": "...",
    "reviewerRole": "...",
    "allowedWork": "...",
    "sequenceNote": "...",
    "deadlines": "...",
    "taskHourBudget": [{ "task": "VA Layout & Dual Export", "role": "va", "hours": 2.5 }],
    "stopRules": ["Stop immediately if any word overflows its mm frame — never abbreviate or swap words."],
    "sourceFolders": ["/01-Approved-Spec", "/02-VA-Working", "/03-Proof-Exports"],
    "expectedOutputNames": ["pack-a4.pdf", "pack-letter.pdf"],
    "forbiddenChanges": ["Never alter spelling, grapheme splits, item order, or answer key rows."]
  },
  "scopeContract": {
    "buyer": "...",
    "learnerPrerequisite": "...",
    "targetPatterns": "...",
    "instructionalOrder": "...",
    "allowedExceptions": "None",
    "forbiddenSubstitutions": ["Never substitute r-controlled vowels or untaught digraphs."],
    "supportedDialect": "General American & British rhotic/non-rhotic safe short vowels",
    "oralVocabularyGuidance": "...",
    "completionBehavior": "...",
    "cannotClaim": ["Not a standalone comprehensive reading curriculum or dyslexia therapy program."],
    "standardsApplicable": true,
    "verifiedStandards": []
  },
  "noviceBriefing": {
    "plainEnglishJob": "...",
    "glossary": [{ "term": "CVC Word", "plainDefinition": "A 3-letter consonant-vowel-consonant word like cat or hop." }],
    "workedExample": "...",
    "plausibleMistake": "...",
    "exactAdultResponse": "...",
    "prohibitedChanges": ["Do not replace any word with a 'cuter' word."],
    "escalationTriggers": ["Any word clipping a border or contradicting the answer key."]
  },
  "printRules": {
    "declaredSizes": ["A4", "Letter"],
    "orientation": "Portrait",
    "coordinateOrigin": "Top-left corner of shared 180 x 250 mm working frame",
    "workingFrameMm": { "width": 180, "height": 250 },
    "frameOriginsBySizeMm": { "A4": { "x": 15, "y": 23.5 }, "Letter": { "x": 17.95, "y": 14.7 } },
    "safeMarginsNote": "Minimum 14.7 mm outer margin on Letter and 15 mm on A4.",
    "typography": [
      { "role": "Child Target Word", "fontName": "Andika / Century Gothic (single-storey a, g)", "sizePt": 28, "weight": "Bold", "leadingPt": 34, "licenseNote": "SIL Open Font License" },
      { "role": "Adult Direction Copy", "fontName": "Open Sans / Inter", "sizePt": 11, "weight": "Regular", "leadingPt": 15, "licenseNote": "SIL Open Font License" }
    ],
    "colorAndContrast": "High-contrast black-and-white friendly (#111111 ink on white background, >=7:1 contrast).",
    "rulerCheckRule": "Print 1 test page at 100% actual size and confirm the outer frame measures 180 x 250 mm within +/-1 mm.",
    "overflowRule": "If any text wraps or clips, STOP and log a VA Blocker instead of shrinking below 22 pt or editing wording."
  },
  "activityLogic": {
    "setup": "...",
    "adultRole": "...",
    "childRole": "...",
    "exactTurnScript": "...",
    "correctPath": "...",
    "incorrectPath": "...",
    "noResponsePath": "...",
    "resetRule": "...",
    "finishRule": "...",
    "supportAndIndependentCheck": "..."
  },
  "items": [
    {
      "id": "01A",
      "text": "cat",
      "caseRule": "lowercase",
      "groups": ["c", "a", "t"],
      "pronunciationGuide": "/k/ /ae/ /t/",
      "targetPattern": "...",
      "answer": "cat",
      "role": "demo",
      "check": "Single-letter short-a CVC word; exact match to target scope."
    }
  ]
}`;

        const response = await generateWithModelFallback((model) =>
          ai.models.generateContent({
            model,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
            },
          })
        );

        const parsed = JSON.parse((response.text ?? '').trim());
        const now = new Date().toISOString();
        const items = (Array.isArray(parsed.items) ? parsed.items : []).map((it: Record<string, unknown>, idx: number) => {
          const text = String(it.text || `word${idx + 1}`).trim().toLowerCase();
          const groups =
            Array.isArray(it.groups) && it.groups.map(String).join('') === text
              ? it.groups.map(String)
              : text.split('');
          const roleRaw = String(it.role || 'practice');
          const role =
            roleRaw === 'demo' || roleRaw === 'practice' || roleRaw === 'transfer' || roleRaw === 'review'
              ? roleRaw
              : 'practice';
          return {
            id: String(it.id || `${String(Math.floor(idx / 2) + 1).padStart(2, '0')}${idx % 2 === 0 ? 'A' : 'B'}`),
            text,
            caseRule: 'lowercase' as const,
            groups,
            pronunciationGuide: String(it.pronunciationGuide || '').slice(0, 120),
            targetPattern: String(it.targetPattern || oppFamily).slice(0, 120),
            answer: text,
            role,
            check: String(it.check || 'Verified against locked phonics scope.').slice(0, 240),
          };
        });

        const partialSpec: SpecRevision = {
          id: existingSpec?.id || `spec_${Date.now().toString(36)}`,
          productId: productId ?? existingSpec?.productId ?? null,
          opportunityDecisionId: opportunity?.id ?? existingSpec?.opportunityDecisionId ?? null,
          isTrainingFixture: false,
          project: String(parsed.project || oppTitle).slice(0, 120),
          version: String(parsed.version || 'v1.0').slice(0, 32),
          revisionNumber: existingSpec?.revisionNumber ?? 1,
          versionHash: '',
          status: 'DRAFT',
          key_required: true,
          literal_reading: true,
          declared_sizes: ['A4', 'Letter'],
          jobTicket: parsed.jobTicket,
          scopeContract: {
            ...parsed.scopeContract,
            restrictedSingleLetterCvc: Boolean(parsed.restrictedSingleLetterCvc ?? isCvc),
            verifiedStandards: Array.isArray(parsed.scopeContract?.verifiedStandards)
              ? parsed.scopeContract.verifiedStandards
              : [],
          },
          noviceBriefing: parsed.noviceBriefing,
          printRules: parsed.printRules,
          activityLogic: parsed.activityLogic,
          items,
          pages: existingSpec?.pages ?? [],
          files: existingSpec?.files ?? [],
          batchProgress: {
            totalBatches: 2,
            completedBatches: 1,
            lastValidBatch: 1,
            interruptedReason: null,
          },
          gate1SignOff: null,
          createdAt: existingSpec?.createdAt || now,
          updatedAt: now,
        };
        partialSpec.versionHash = computeSpecVersionHash(partialSpec);

        return res.json({
          spec: partialSpec,
          batchCompleted: 1,
          totalBatches: 2,
          packetValidation: checkV2Packet(partialSpec),
        });
      }

      // BATCH 2: Pages, Exact mm Placements, Complete Ordered Adult Answer Key, and A4/Letter Files
      if (!existingSpec || existingSpec.items.length === 0) {
        return res.status(400).json({ error: 'Run Batch 1 first to lock the Scope Contract and Word Bank.' });
      }

      const itemSummary = existingSpec.items.map((i) => ({
        id: i.id,
        text: i.text,
        role: i.role,
        answer: i.answer,
      }));

      const prompt2 = `You are completing BATCH 2 of 2 for the non-visual Phase 2 VA Specification "${existingSpec.project}" (${existingSpec.version}).
Locked Word Bank (${itemSummary.length} items — YOU MUST USE EVERY ITEM ID EXACTLY ONCE OR MORE ON CHILD PAGES, NEVER INVENTING NEW IDs):
${JSON.stringify(itemSummary, null, 2)}

Scope Contract: ${existingSpec.scopeContract.targetPatterns}
Working Frame: ${existingSpec.printRules.workingFrameMm.width} x ${existingSpec.printRules.workingFrameMm.height} mm

MANDATORY STRUCTURAL RULES (CHECKED DETERMINISTICALLY BY checkV2Packet):
1. Produce 6 pages (P01 through P06):
   - P01 (adult): Cover & Adult Quick-Start Guide (items: [])
   - P02 (child): Demo & Warm-Up Practice (demo items ONLY — never mix transfer items with demo/practice!)
   - P03 (child): Core Guided Practice Set 1 (practice items ONLY)
   - P04 (child): Core Guided Practice Set 2 (remaining practice items ONLY)
   - P05 (child): Independent Transfer Check (ALL transfer items ONLY — zero demo/practice items!)
   - P06 (adult): Complete Adult Answer Key with "key_for": ["P02", "P03", "P04", "P05"] and "items" equal to the EXACT concatenation of items on P02, P03, P04, P05 in reading order!
2. Every child page MUST include exact "placements" array with occurrenceId (e.g. P02.01.L), itemId, row, column, xMm, yMm, widthMm, heightMm (all strictly inside 180 x 250 mm), styling, literalCopy, expectedResponse, keyRowRef, correctionBranch, nextStep.
3. Every page MUST have non-empty "id", "template", "copy", "check", "visibleTitle", "adultCopy", "childCopy", "footerText", "readingOrder".
4. ZERO vague placeholders ("TBD", "add suitable words", "find clipart", "insert examples").
5. Provide "files" array with EXACTLY 2 files: one "A4" and one "Letter", each listing ["P01","P02","P03","P04","P05","P06"] in order.

Respond with pure JSON:
{
  "pages": [ ... ],
  "files": [
    { "name": "spec-a4.pdf", "size": "A4", "pages": ["P01","P02","P03","P04","P05","P06"] },
    { "name": "spec-letter.pdf", "size": "Letter", "pages": ["P01","P02","P03","P04","P05","P06"] }
  ]
}`;

      const response2 = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents: prompt2,
          config: {
            responseMimeType: 'application/json',
          },
        })
      );

      const parsed2 = JSON.parse((response2.text ?? '').trim());
      const pages = Array.isArray(parsed2.pages) ? parsed2.pages : [];
      const slug = existingSpec.project
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32);
      const pageIds = pages.map((p: { id?: string }) => String(p.id || '')).filter(Boolean);
      const files =
        Array.isArray(parsed2.files) && parsed2.files.length === 2
          ? parsed2.files
          : [
              { name: `${slug}-a4.pdf`, size: 'A4' as const, pages: pageIds },
              { name: `${slug}-letter.pdf`, size: 'Letter' as const, pages: pageIds },
            ];

      let completedSpec: SpecRevision = {
        ...existingSpec,
        pages,
        files,
        batchProgress: {
          totalBatches: 2,
          completedBatches: 2,
          lastValidBatch: 2,
          interruptedReason: null,
        },
        updatedAt: new Date().toISOString(),
      };

      // Mechanically synchronize adult key page items array if the model missed a repeat
      const mechanicalSync = mechanicallyRebuildAdultKeyItems(completedSpec);
      if (mechanicalSync.changed) {
        completedSpec = { ...completedSpec, pages: mechanicalSync.updatedPages };
      }
      completedSpec.versionHash = computeSpecVersionHash(completedSpec);

      const packetValidation = checkV2Packet(completedSpec);

      return res.json({
        spec: completedSpec,
        batchCompleted: 2,
        totalBatches: 2,
        packetValidation,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to generate Phase 2 specification batch.');
      console.error('Error in /api/phase2/generate-spec:', err);
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  // ==========================================================================
  // PHASE 2 — ISOLATED 5-GATE INDEPENDENT QA + HIDDEN-KEY SOLVER
  // ==========================================================================
  app.post('/api/phase2/independent-qa', async (req, res) => {
    const spec = req.body?.spec as SpecRevision | undefined;
    const priorRepairPassCount = Math.max(0, Number(req.body?.repairPassCount) || 0);
    if (!spec || !spec.id) {
      return res.status(400).json({ error: 'Missing specification revision for QA.' });
    }

    const structuralResult = checkV2Packet(spec);
    const currentHash = computeSpecVersionHash(spec);
    const ranAt = new Date().toISOString();

    try {
      // STRICT ISOLATION: Strip answers from items so the reviewer solves them independently,
      // and omit all creator rationale, opportunity scores, and target numbers!
      const strippedItems = spec.items.map((it) => ({
        id: it.id,
        text: it.text,
        groups: it.groups,
        role: it.role,
        targetPattern: it.targetPattern,
        check: it.check,
      }));

      const isolatedPayload = {
        project: spec.project,
        version: spec.version,
        scopeContract: spec.scopeContract,
        noviceBriefing: spec.noviceBriefing,
        printRules: spec.printRules,
        activityLogic: spec.activityLogic,
        itemsWithoutAnswers: strippedItems,
        pages: spec.pages.map((p) => ({
          id: p.id,
          audience: p.audience,
          template: p.template,
          visibleTitle: p.visibleTitle,
          adultCopy: p.adultCopy,
          childCopy: p.childCopy,
          footerText: p.footerText,
          items: p.items,
          key_for: p.key_for,
          check: p.check,
          placementsCount: p.placements.length,
        })),
        files: spec.files,
      };

      const qaPrompt = `You are an INDEPENDENT Educational QA Reviewer for Phonics Planet Publishing Studio.
You did NOT create this specification and must inspect it cold for a beginner VA who has ZERO phonics teaching background.

Perform TWO independent audits:
1. HIDDEN-KEY SOLVER: For every item in "itemsWithoutAnswers", determine the expected literal answer solely from the word text, grapheme groups, and scopeContract (do NOT guess — compute exact literal answer).
2. 5-GATE INDEPENDENT EDUCATIONAL QA: Score each gate 0-100 and report concrete findings tied to exact item IDs, page IDs, or placement IDs:
   - PHONICS: Every word matches targetPatterns, zero untaught phonics exceptions (e.g. no r-controlled vowels like "car" in a restricted CVC pack), grapheme groups match phonemes, clean transfer isolation.
   - CONTENT: Exact literal copy on every page, zero vague placeholders, complete novice VA briefing & forbidden-change boundaries.
   - INSTRUCTION: Exact adult turn script, correct/incorrect/no-response branching, age-appropriate child copy, zero ambiguity for a novice VA.
   - PRINT_ACCESSIBILITY: Both A4 and US Letter declared, working frame fits safely inside Letter and A4 margins, high-contrast black-and-white readable typography, single-storey font choice, ruler-check & overflow stop rules.
   - STANDARDS_CLAIMS: Honest "cannotClaim" boundaries, no unverified standards claims, no exaggerated dyslexia/curriculum promises.

Classify each finding's repairKind accurately:
- "MECHANICAL_RECONSTRUCTIBLE" ONLY for deterministic count/key-list sync errors.
- "HUMAN_REVIEW_REQUIRED" for ANY word change, phonics scope edit, instructional script rewrite, claim edit, or rights question.

Respond with pure JSON:
{
  "solvedItems": [{ "itemId": "01A", "independentAnswer": "cat", "note": "" }],
  "gateScores": {
    "PHONICS": 95,
    "CONTENT": 95,
    "INSTRUCTION": 95,
    "PRINT_ACCESSIBILITY": 95,
    "STANDARDS_CLAIMS": 95
  },
  "findings": [
    {
      "id": "QA-01",
      "gate": "PHONICS" | "CONTENT" | "INSTRUCTION" | "PRINT_ACCESSIBILITY" | "STANDARDS_CLAIMS",
      "severity": "CRITICAL" | "MAJOR" | "MINOR",
      "targetId": "01A or P06 or PRINT_RULES",
      "issue": "...",
      "evidence": "...",
      "repairKind": "MECHANICAL_RECONSTRUCTIBLE" | "HUMAN_REVIEW_REQUIRED",
      "suggestedFix": "..."
    }
  ]
}

SPECIFICATION UNDER ISOLATED REVIEW:
${JSON.stringify(isolatedPayload, null, 2)}`;

      const ai = getAiClient();
      const response = await generateWithModelFallback((model) =>
        ai.models.generateContent({
          model,
          contents: qaPrompt,
          config: {
            responseMimeType: 'application/json',
          },
        })
      );

      const parsed = JSON.parse((response.text ?? '').trim());
      const solvedMap = new Map<string, { answer: string; note: string }>();
      if (Array.isArray(parsed.solvedItems)) {
        for (const s of parsed.solvedItems) {
          if (s && typeof s.itemId === 'string') {
            solvedMap.set(s.itemId, {
              answer: String(s.independentAnswer ?? '').trim(),
              note: String(s.note ?? '').slice(0, 200),
            });
          }
        }
      }

      const mismatches: QaReviewRun['hiddenKeyAudit']['mismatches'] = [];
      for (const item of spec.items) {
        const solved = solvedMap.get(item.id);
        if (!solved) {
          mismatches.push({
            itemId: item.id,
            expectedAnswer: item.answer,
            independentAnswer: '[NOT SOLVED]',
            note: 'Independent solver omitted this item.',
          });
        } else if (solved.answer.toLowerCase() !== item.answer.trim().toLowerCase()) {
          mismatches.push({
            itemId: item.id,
            expectedAnswer: item.answer,
            independentAnswer: solved.answer,
            note: solved.note || 'Independent solved answer differed from locked spec answer.',
          });
        }
      }

      const validGates: QaGateCategory[] = [
        'PHONICS',
        'CONTENT',
        'INSTRUCTION',
        'PRINT_ACCESSIBILITY',
        'STANDARDS_CLAIMS',
      ];
      const rawScores = (parsed.gateScores ?? {}) as Record<string, unknown>;
      const gateScores = {} as Record<QaGateCategory, number>;
      for (const g of validGates) {
        const n = Number(rawScores[g]);
        gateScores[g] = Number.isFinite(n) ? Math.max(0, Math.min(100, Math.round(n))) : 75;
      }

      const findings: QaFinding[] = (Array.isArray(parsed.findings) ? parsed.findings : [])
        .slice(0, 30)
        .map((f: Record<string, unknown>, idx: number) => ({
          id: String(f.id || `QA-${String(idx + 1).padStart(2, '0')}`).slice(0, 24),
          gate: (validGates.includes(String(f.gate) as QaGateCategory)
            ? String(f.gate)
            : 'CONTENT') as QaGateCategory,
          severity: (f.severity === 'CRITICAL' || f.severity === 'MAJOR' || f.severity === 'MINOR'
            ? f.severity
            : 'MAJOR') as QaFinding['severity'],
          targetId: String(f.targetId || 'SPEC').slice(0, 60),
          issue: String(f.issue || '').slice(0, 400),
          evidence: String(f.evidence || '').slice(0, 400),
          repairKind: (f.repairKind === 'MECHANICAL_RECONSTRUCTIBLE'
            ? 'MECHANICAL_RECONSTRUCTIBLE'
            : 'HUMAN_REVIEW_REQUIRED') as QaFinding['repairKind'],
          suggestedFix: String(f.suggestedFix || '').slice(0, 400),
        }))
        .filter((f: QaFinding) => f.issue.length > 0);

      // Inject deterministic structural/regression/vague errors as CRITICAL findings
      structuralResult.errors.forEach((err, i) => {
        findings.unshift({
          id: `DET-S${i + 1}`,
          gate: 'CONTENT',
          severity: 'CRITICAL',
          targetId: 'PACKET_STRUCTURE',
          issue: err,
          evidence: 'Deterministic checkV2Packet structural check failed.',
          repairKind: err.toLowerCase().includes('key order or repeat count mismatch')
            ? 'MECHANICAL_RECONSTRUCTIBLE'
            : 'HUMAN_REVIEW_REQUIRED',
          suggestedFix: err.toLowerCase().includes('key order or repeat count mismatch')
            ? 'Run mechanical key rebuild to match child page reading order.'
            : 'Resolve structural defect before Gate 1.',
        });
      });
      structuralResult.educationalRegressionErrors.forEach((err, i) => {
        findings.unshift({
          id: `DET-E${i + 1}`,
          gate: 'PHONICS',
          severity: 'CRITICAL',
          targetId: 'WORD_BANK',
          issue: err,
          evidence: 'Deterministic educational regression guard failed.',
          repairKind: 'HUMAN_REVIEW_REQUIRED',
          suggestedFix: 'Propose human-reviewed replacement obeying locked phonics scope.',
        });
      });
      structuralResult.vagueInstructionErrors.forEach((err, i) => {
        findings.unshift({
          id: `DET-V${i + 1}`,
          gate: 'INSTRUCTION',
          severity: 'CRITICAL',
          targetId: 'VA_COPY',
          issue: err,
          evidence: 'Deterministic novice-VA specificity guard detected vague instructions.',
          repairKind: 'HUMAN_REVIEW_REQUIRED',
          suggestedFix: 'Replace vague placeholder with exact literal wording.',
        });
      });

      const criticalCount = findings.filter((f) => f.severity === 'CRITICAL').length;
      const majorCount = findings.filter((f) => f.severity === 'MAJOR').length;
      const minorCount = findings.filter((f) => f.severity === 'MINOR').length;
      const overallQaScore = Math.round(
        validGates.reduce((acc, g) => acc + gateScores[g], 0) / validGates.length
      );

      const blockReasons: string[] = [];
      if (!structuralResult.passed) {
        blockReasons.push('Deterministic packet structure or regression validator failed.');
      }
      if (mismatches.length > 0) {
        blockReasons.push(`Hidden-key independent solver found ${mismatches.length} mismatch(es).`);
      }
      if (criticalCount > 0) {
        blockReasons.push(`${criticalCount} CRITICAL independent QA finding(s) must be resolved.`);
      }
      if (majorCount > 0) {
        blockReasons.push(`${majorCount} MAJOR independent QA finding(s) must be resolved before Gate 1.`);
      }

      const qaRun: QaReviewRun = {
        id: `qa_${Date.now().toString(36)}`,
        specRevisionId: spec.id,
        specVersionHash: currentHash,
        ranAt,
        reviewerStatus: 'COMPLETED',
        structuralResult,
        hiddenKeyAudit: {
          status: mismatches.length === 0 ? 'MATCH' : 'MISMATCH',
          checkedCount: spec.items.length,
          mismatches,
        },
        gateScores,
        overallQaScore,
        criticalCount,
        majorCount,
        minorCount,
        findings,
        repairPassCount: priorRepairPassCount,
        repairs: [],
        blocksGate1: blockReasons.length > 0,
        blockReasons,
      };

      return res.json({ qaRun });
    } catch (err) {
      // Fail-closed: unavailable/failed independent QA NEVER unlocks Gate 1
      const errMsg = err instanceof Error ? err.message : 'Independent QA reviewer unavailable.';
      const failClosedRun: QaReviewRun = {
        id: `qa_${Date.now().toString(36)}`,
        specRevisionId: spec.id,
        specVersionHash: currentHash,
        ranAt,
        reviewerStatus: 'UNAVAILABLE',
        structuralResult,
        hiddenKeyAudit: {
          status: 'UNAVAILABLE',
          checkedCount: 0,
          mismatches: [],
        },
        gateScores: {
          PHONICS: 0,
          CONTENT: 0,
          INSTRUCTION: 0,
          PRINT_ACCESSIBILITY: 0,
          STANDARDS_CLAIMS: 0,
        },
        overallQaScore: 0,
        criticalCount: structuralResult.errors.length + structuralResult.educationalRegressionErrors.length,
        majorCount: 0,
        minorCount: 0,
        findings: [],
        repairPassCount: priorRepairPassCount,
        repairs: [],
        blocksGate1: true,
        blockReasons: [
          `Independent AI QA reviewer unavailable (${errMsg}). Gate 1 remains strictly blocked until independent QA completes.`,
        ],
      };
      return res.status(200).json({ qaRun: failClosedRun });
    }
  });

  // ==========================================================================
  // PHASE 2 — RESTRICTED REPAIR LOOP (MAX 2 PASSES; AUTO MECHANICAL ONLY)
  // ==========================================================================
  app.post('/api/phase2/propose-repair', async (req, res) => {
    try {
      const spec = req.body?.spec as SpecRevision | undefined;
      const qaRun = req.body?.qaRun as QaReviewRun | undefined;
      const passNumber = Math.max(1, Number(req.body?.passNumber) || 1);

      if (!spec || !qaRun) {
        return res.status(400).json({ error: 'Provide both spec revision and QA run.' });
      }
      if (passNumber > 2) {
        return res.json({
          held: true,
          reason:
            'Maximum of 2 repair passes reached for this revision. Placed on HOLD for direct human owner intervention.',
          mechanicalSpec: null,
          repairs: [],
        });
      }

      const now = new Date().toISOString();
      const repairs: QaRepairRecord[] = [];
      let workingSpec = spec;

      // 1. Mechanical auto-repair ONLY for deterministic adult key sync
      const mech = mechanicallyRebuildAdultKeyItems(workingSpec);
      if (mech.changed) {
        workingSpec = {
          ...workingSpec,
          pages: mech.updatedPages,
          updatedAt: now,
        };
        workingSpec.versionHash = computeSpecVersionHash(workingSpec);
        repairs.push({
          passNumber,
          timestamp: now,
          kind: 'MECHANICAL_AUTO_APPLIED',
          author: 'Deterministic Key Rebuilder',
          reason: 'Rebuilt adult answer key page items directly from locked child page reading order.',
          affectedIds: mech.affectedPageIds,
          beforeSummary: mech.beforeSummary,
          afterSummary: mech.afterSummary,
          status: 'APPLIED',
        });
      }

      // 2. Stage human-review proposals ONLY for non-mechanical findings (words, objectives, scripts, rights)
      const humanFindings = qaRun.findings.filter(
        (f) => f.repairKind === 'HUMAN_REVIEW_REQUIRED' && (f.severity === 'CRITICAL' || f.severity === 'MAJOR')
      );

      if (humanFindings.length > 0) {
        const ai = getAiClient();
        const repairPrompt = `You are drafting HUMAN-REVIEWED REPAIR PROPOSALS for Phase 2 specification "${spec.project}".
CRITICAL RULE: Do NOT silently mutate words, phonics objectives, scoring, or rights. Instead, produce clear before/after diff proposals for the human owner to approve or reject.

Blocking Findings Requiring Human Approval:
${JSON.stringify(humanFindings.slice(0, 10), null, 2)}

Return pure JSON:
{
  "proposals": [
    {
      "reason": "Why this change fixes the finding",
      "affectedIds": ["01A"],
      "beforeSummary": "Current text/rule",
      "afterSummary": "Proposed replacement for human approval"
    }
  ]
}`;
        const response = await generateWithModelFallback((model) =>
          ai.models.generateContent({
            model,
            contents: repairPrompt,
            config: { responseMimeType: 'application/json' },
          })
        );
        const parsed = JSON.parse((response.text ?? '').trim());
        const props = Array.isArray(parsed.proposals) ? parsed.proposals : [];
        for (const p of props.slice(0, 10)) {
          repairs.push({
            passNumber,
            timestamp: now,
            kind: 'PROPOSED_FOR_HUMAN_REVIEW',
            author: 'AI Spec Repair Proposer',
            reason: String(p.reason || 'Addresses QA finding').slice(0, 320),
            affectedIds: Array.isArray(p.affectedIds)
              ? p.affectedIds.map((x: unknown) => String(x).slice(0, 40)).slice(0, 8)
              : ['SPEC'],
            beforeSummary: String(p.beforeSummary || '').slice(0, 320),
            afterSummary: String(p.afterSummary || '').slice(0, 320),
            status: 'PENDING_HUMAN_APPROVAL',
          });
        }
      }

      return res.json({
        held: false,
        passNumber,
        mechanicalApplied: mech.changed,
        mechanicalSpec: mech.changed ? workingSpec : null,
        repairs,
      });
    } catch (err) {
      const formatted = formatGeminiError(err, 'Failed to generate spec repair proposals.');
      console.error('Error in /api/phase2/propose-repair:', err);
      return res.status(formatted.status).json({ error: formatted.error });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Phonics Planet OS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Phonics Planet OS server:', err);
  process.exit(1);
});

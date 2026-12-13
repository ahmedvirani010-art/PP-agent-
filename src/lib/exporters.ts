import {
  type ApprovalItem,
  type EtsyReviewReport,
  type ExperimentRecord,
  type MetricSnapshot,
  type ProductMaster,
  type ResearchEntry,
  type StudioEconomicsProfile,
  type VersionHistoryEntry,
} from '../types/phonics';
import { formatV4ScoreDisplay } from './etsyV4Engine';

function triggerDownload(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportProductAsJson(
  product: ProductMaster,
  sub?: {
    reviews?: EtsyReviewReport[];
    metrics?: MetricSnapshot[];
    history?: VersionHistoryEntry[];
  }
) {
  const canonicalRecord = {
    schema_version: 'phonics-planet-product-master-v1.0',
    exported_at: new Date().toISOString(),
    product_id: product.productCode,
    identity: {
      name: product.name,
      family: product.family,
      series: product.series,
      product_type: product.productType,
      version: product.version,
      status: product.status,
      target_age: product.targetAge,
      grade: product.grade,
      audience: product.audience,
    },
    education: product.education,
    standards: product.standards,
    listing: product.listing,
    assets: product.assets,
    qa_summary: {
      latest_review_score: product.latestReviewScore,
      latest_review_status: product.latestReviewStatus,
    },
    reviews: sub?.reviews ?? [],
    performance: sub?.metrics ?? [],
    version_history: sub?.history ?? [],
  };

  triggerDownload(
    `${product.productCode.toLowerCase()}.product.json`,
    JSON.stringify(canonicalRecord, null, 2),
    'application/json;charset=utf-8'
  );
}

export function exportProductAsMarkdown(product: ProductMaster, latestReview?: EtsyReviewReport) {
  const lines: string[] = [
    `# ${product.name}`,
    ``,
    `- **Product ID:** \`${product.productCode}\``,
    `- **Status:** ${product.status} (v${product.version})`,
    `- **Family / Series:** ${product.family}${product.series ? ` · ${product.series}` : ''}`,
    `- **Type:** ${product.productType} · **Grade/Age:** ${product.grade || '—'} (${product.targetAge || '—'})`,
    `- **Audience:** ${product.audience || '—'}`,
    `- **Latest Etsy Review:** ${
      product.latestReviewStatus === 'UNREVIEWED'
        ? 'Unreviewed'
        : `${
            formatV4ScoreDisplay({
              overallScore: product.latestReviewScore,
              earned: product.latestReviewEarned,
              assessable: product.latestReviewAssessable,
              coveragePct: product.latestReviewCoveragePct,
            }).primaryLabel
          } (${
            formatV4ScoreDisplay({
              overallScore: product.latestReviewScore,
              earned: product.latestReviewEarned,
              assessable: product.latestReviewAssessable,
              coveragePct: product.latestReviewCoveragePct,
            }).secondaryLabel
          } · ${product.latestReviewStatus})`
    }`,
    ``,
    `## Education & Phonics Progression`,
    `- **Learning Objective:** ${product.education.learningObjective || '—'}`,
    `- **Phonics Skill:** ${product.education.phonicsSkill || '—'}`,
    `- **Prerequisites:** ${product.education.prerequisites || '—'}`,
    `- **Scope & Sequence:** ${product.education.scope || '—'} (${product.education.sequencePosition || '—'})`,
    `- **Decoding / Encoding:** ${product.education.decodingSkills || '—'} / ${product.education.encodingSkills || '—'}`,
    `- **Vocabulary Constraints:** ${product.education.vocabularyConstraints || '—'}`,
    `- **Sight / Heart Words:** ${product.education.heartWords || '—'}`,
    ``,
    `## Verified Standards Alignment`,
    ...(product.standards.length > 0
      ? product.standards.map(
          (s) =>
            `- **${s.standardCode}** (${s.framework} · ${s.jurisdiction} · Grade ${s.grade} · ${s.alignmentStrength}): ${s.standardText} *(Verified ${s.verificationDate || '—'})*`
        )
      : [`- None verified yet.`]),
    ``,
    `## Canonical Etsy Listing`,
    `- **SEO Title (${product.listing.etsyTitle.length}/140):** ${product.listing.etsyTitle || '—'}`,
    `- **Price:** ${product.listing.etsyPrice || '—'}`,
    `- **13 Etsy Tags (${product.listing.etsyTags.length}/13):** ${product.listing.etsyTags.join(', ') || '—'}`,
    `- **Attributes:** ${product.listing.etsyAttributes || '—'}`,
    ``,
    `### Description`,
    product.listing.etsyDescription || '_Not drafted yet._',
    ``,
    `### FAQ`,
    product.listing.etsyFaq || '_Not drafted yet._',
    ``,
    `### Listing Image Sequence`,
    ...(product.listing.etsyImageSequence.length > 0
      ? product.listing.etsyImageSequence.map((s, idx) => `${idx + 1}. ${s}`)
      : [`_Not defined yet._`]),
  ];

  if (latestReview) {
    const revScore = formatV4ScoreDisplay({
      overallScore: latestReview.overallScore,
      v4Current: latestReview.v4?.rubricScores?.current ?? null,
    });
    lines.push(
      ``,
      `## Latest AI Etsy Review Snapshot`,
      `- **Overall Score:** ${revScore.primaryLabel} (${revScore.secondaryLabel} · ${latestReview.verdict})`,
      `- **Issues:** ${latestReview.criticalCount} Critical · ${latestReview.majorCount} Major · ${latestReview.minorCount} Minor`,
      ``,
      latestReview.summary
    );
  }

  triggerDownload(
    `${product.productCode.toLowerCase()}.brief.md`,
    lines.join('\n'),
    'text/markdown;charset=utf-8'
  );
}

export function exportCatalogAsCsv(products: ProductMaster[]) {
  const headers = [
    'product_id',
    'name',
    'family',
    'series',
    'product_type',
    'status',
    'version',
    'grade',
    'target_age',
    'phonics_skill',
    'standards_codes',
    'etsy_price',
    'etsy_title',
    'etsy_tags',
    'etsy_url',
    'latest_review_score',
    'latest_review_status',
  ];

  const rows = products.map((p) => [
    p.productCode,
    p.name,
    p.family,
    p.series,
    p.productType,
    p.status,
    p.version,
    p.grade,
    p.targetAge,
    p.education.phonicsSkill,
    p.standards.map((s) => s.standardCode).join(' | '),
    p.listing.etsyPrice,
    p.listing.etsyTitle,
    p.listing.etsyTags.join(', '),
    p.listing.etsyUrl,
    p.latestReviewScore !== null ? p.latestReviewScore : 'Pending',
    p.latestReviewStatus,
  ]);

  const csv = [headers.map(csvEscape).join(','), ...rows.map((r) => r.map(csvEscape).join(','))].join(
    '\n'
  );

  triggerDownload('phonics-planet-etsy-catalog.csv', csv, 'text/csv;charset=utf-8');
}

export function exportWorkspaceAsJson(payload: {
  products: ProductMaster[];
  reviewsByProduct?: Record<string, EtsyReviewReport[]>;
  metricsByProduct?: Record<string, MetricSnapshot[]>;
  historyByProduct?: Record<string, VersionHistoryEntry[]>;
  approvals: ApprovalItem[];
  research: ResearchEntry[];
  experiments: ExperimentRecord[];
  policyWatch?: unknown;
  studioEconomics?: StudioEconomicsProfile;
  opportunityDecisions?: unknown[];
  reuseAssessments?: unknown[];
  specRevisions?: unknown[];
  qaRuns?: unknown[];
  vaChecklistsBySpecId?: Record<string, unknown>;
}) {
  triggerDownload(
    `phonics-planet-os-backup-${new Date().toISOString().slice(0, 10)}.json`,
    JSON.stringify(
      {
        schema_version: 'phonics-planet-os-v2.1',
        exported_at: new Date().toISOString(),
        ...payload,
      },
      null,
      2
    ),
    'application/json;charset=utf-8'
  );
}

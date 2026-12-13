import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileCheck2,
  ShieldAlert,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  type EtsyReviewReport,
  type V4AuditPayload,
  type V4CannibalizationOverlap,
  type V4DimensionKey,
  type V4Grade,
  type V4RevenueBridge,
} from '../types/phonics';
import { deriveV4StatusLedger, V4_DIMENSION_LABELS } from '../lib/etsyV4Engine';

function formatGrade(g: V4Grade): string {
  if (g === null) return 'Unknown';
  if (g === 1) return '1.0';
  if (g === 0.5) return '0.5';
  return '0';
}

function formatPts(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

interface V4ScorecardHeaderProps {
  report: EtsyReviewReport;
  v4: V4AuditPayload;
  productCode: string;
  children?: React.ReactNode;
}

export function V4ScorecardHeader({
  report,
  v4,
  productCode,
  children,
}: V4ScorecardHeaderProps) {
  const { current, comparison } = v4.rubricScores;
  const pr = v4.policyReadiness;

  const readinessTone =
    pr.status === 'Ready'
      ? 'text-[#15803D]'
      : pr.status === 'Policy issue identified'
        ? 'text-[#B91C1C]'
        : 'text-[#B45309]';

  const verdictTone =
    v4.editorialVerdict === 'Keep'
      ? 'text-[#15803D]'
      : v4.editorialVerdict === 'Minor edit'
        ? 'text-[#B45309]'
        : 'text-[#B91C1C]';

  const dims: V4DimensionKey[] = ['S', 'A', 'C', 'D', 'T'];
  const statusLedger =
    v4.statusLedger ??
    deriveV4StatusLedger({
      currentSummary: current,
      policyStatus: pr.status,
      publishReady: pr.publishReady,
      validationErrors: pr.errors,
      rawViolations: v4.rawValidationViolations ?? [],
      editorialChecks: pr.editorialChecks,
      criticalCount: report.criticalCount,
      majorCount: report.majorCount,
    });
  const isComplete = current.total_100 !== null;

  return (
    <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div className="min-w-0">
          <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-x-1.5 gap-y-1 mb-1">
            <span className="font-mono text-[#1C1917]">{productCode}</span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${verdictTone}`}>
              Editorial: {v4.editorialVerdict}
              {v4.provisional ? ' (Provisional)' : ''}
            </span>
            <span aria-hidden="true">·</span>
            <span className={`font-semibold ${readinessTone}`}>
              Policy &amp; Delivery: {pr.status}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono text-[#78716C]">
              Baseline {v4.policyBaselineDate}
            </span>
          </div>
          <h2 className="font-editorial text-2xl font-semibold text-[#1C1917]">
            Etsy Listing v4.0 Readiness Report
          </h2>
          <p className="text-xs text-[#78716C] mt-1 font-mono tabular-nums">
            {report.criticalCount} Critical · {report.majorCount} Major · {report.minorCount} Minor
            {comparison.delta !== null && comparison.assessable > 0 && (
              <>
                {' · '}
                <span className={comparison.delta >= 0 ? 'text-[#15803D] font-semibold' : 'text-[#B91C1C] font-semibold'}>
                  Proposed rewrite: {comparison.delta >= 0 ? '+' : ''}
                  {formatPts(comparison.delta)} pts on {formatPts(comparison.assessable)} shared pts
                </span>
              </>
            )}
          </p>
        </div>

        <div className="text-left sm:text-right shrink-0">
          <div className="text-xs text-[#78716C]">
            {isComplete ? 'Overall Score (Complete)' : 'Overall Score (/100)'}
          </div>
          <div className="font-mono tabular-nums text-3xl font-semibold text-[#1C1917]">
            {isComplete ? (
              <>
                {formatPts(current.earned)}
                <span className="text-base text-[#78716C] font-normal">/100</span>
              </>
            ) : (
              <span className="text-[#B45309]">Pending</span>
            )}
          </div>
          <div className="text-[11px] font-mono tabular-nums text-[#57534E] mt-0.5">
            {formatPts(current.earned)}/{formatPts(current.assessable)} assessable pts ·{' '}
            {current.coveragePct}% coverage
            {current.unknown.length > 0
              ? ` · ${current.unknown.length} outstanding`
              : ' · Complete'}
          </div>
        </div>
      </div>

      {/* Six Independent Compliance Statuses */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {(
          [
            [
              'Listing Quality',
              statusLedger.listingQuality,
              statusLedger.listingQuality.includes('Complete') ? 'text-[#15803D]' : 'text-[#B45309]',
            ],
            [
              'Evidence',
              statusLedger.evidenceCompleteness,
              statusLedger.evidenceCompleteness === 'Complete' ? 'text-[#15803D]' : 'text-[#B45309]',
            ],
            [
              'Policy',
              statusLedger.policyCompliance,
              statusLedger.policyCompliance === 'Ready'
                ? 'text-[#15803D]'
                : statusLedger.policyCompliance === 'Policy issue identified'
                  ? 'text-[#B91C1C]'
                  : 'text-[#B45309]',
            ],
            [
              'Editorial',
              statusLedger.editorialApproval,
              statusLedger.editorialApproval === 'Approved'
                ? 'text-[#15803D]'
                : statusLedger.editorialApproval === 'Revisions Needed'
                  ? 'text-[#B45309]'
                  : 'text-[#B91C1C]',
            ],
            [
              'Publish Gate',
              statusLedger.publicationReadiness,
              statusLedger.publicationReadiness === 'Ready'
                ? 'text-[#15803D]'
                : 'text-[#B91C1C]',
            ],
            [
              'Seller Sign-Off',
              statusLedger.sellerAuthorization,
              statusLedger.sellerAuthorization === 'Approved' ? 'text-[#15803D]' : 'text-[#57534E]',
            ],
          ] as Array<[string, string, string]>
        ).map(([label, val, tone]) => (
          <div key={label} className="p-2.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
            <div className="text-[10px] uppercase tracking-wide text-[#78716C]">{label}</div>
            <div className={`text-xs font-semibold mt-0.5 leading-snug ${tone}`}>{val}</div>
          </div>
        ))}
      </div>

      <p className="text-sm text-[#57534E] leading-relaxed">{report.summary}</p>

      {/* 5 Weighted v4.0 Dimensions */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
        {dims.map((dim) => {
          const d = current.dimensions[dim];
          return (
            <div
              key={dim}
              className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
            >
              <div className="text-[11px] text-[#78716C] truncate">
                {V4_DIMENSION_LABELS[dim]}
              </div>
              <div className="font-mono tabular-nums text-base font-semibold text-[#1C1917] mt-1">
                {formatPts(d.earned)}
                <span className="text-xs font-normal text-[#78716C]">
                  /{formatPts(d.assessable)}
                </span>
              </div>
              <div className="text-[10px] font-mono text-[#78716C] mt-0.5">
                Max {d.maxPoints} pts
              </div>
            </div>
          );
        })}
      </div>

      {children}
    </section>
  );
}

interface V4FindingsExtrasProps {
  v4: V4AuditPayload;
  cannibalizationOverlaps?: V4CannibalizationOverlap[];
}

export function V4FindingsExtras({
  v4,
  cannibalizationOverlaps = [],
}: V4FindingsExtrasProps) {
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const pr = v4.policyReadiness;
  const fileAudit = pr.fileGateAudit;
  const rawViolations = v4.rawValidationViolations || [];

  const readinessIcon =
    pr.status === 'Ready' ? (
      <ShieldCheck className="w-4 h-4 text-[#15803D] shrink-0" />
    ) : pr.status === 'Policy issue identified' ? (
      <ShieldAlert className="w-4 h-4 text-[#B91C1C] shrink-0" />
    ) : (
      <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0" />
    );

  const readinessTitleColor =
    pr.status === 'Ready'
      ? 'text-[#15803D]'
      : pr.status === 'Policy issue identified'
        ? 'text-[#B91C1C]'
        : 'text-[#B45309]';

  return (
    <div className="space-y-5">
      {/* Preserve List (What Not to Change) */}
      {v4.preserveList.length > 0 && (
        <div className="pb-4 border-b border-[#E7E5E4] space-y-2">
          <h4 className="font-editorial text-base font-semibold text-[#1C1917]">
            Preserve (What Not to Change)
          </h4>
          <ul className="space-y-1 text-xs text-[#57534E]">
            {v4.preserveList.map((item, idx) => (
              <li key={idx} className="flex items-start gap-2 leading-relaxed">
                <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Policy, Delivery & Uploaded Product File Readiness Gate (Separate from Editorial Score) */}
      <div className="p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {readinessIcon}
            <h4 className="text-sm font-semibold text-[#1C1917]">
              Policy &amp; Digital Delivery Readiness:{' '}
              <span className={readinessTitleColor}>{pr.status}</span>
            </h4>
          </div>
          <span className="font-mono text-[11px] text-[#78716C]">
            Publish Ready: {pr.publishReady ? 'YES' : 'NO'} · Independent of Editorial Score
          </span>
        </div>

        {/* Editorial Check Gates */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#57534E] font-mono">
          {(
            [
              ['Parent', pr.editorialChecks.parent],
              ['Teacher', pr.editorialChecks.teacher],
              ['Accuracy', pr.editorialChecks.accuracy],
              ['SEO', pr.editorialChecks.seo],
              ['AEO', pr.editorialChecks.aeo],
            ] as const
          ).map(([label, val]) => (
            <span key={label}>
              {label}:{' '}
              <strong
                className={
                  val === 'pass'
                    ? 'text-[#15803D]'
                    : val === 'revise'
                      ? 'text-[#B91C1C]'
                      : 'text-[#B45309]'
                }
              >
                {val}
              </strong>
            </span>
          ))}
        </div>

        {/* Policy Issues / Errors / Unresolved */}
        {pr.issues.length > 0 && (
          <div className="space-y-1 text-xs text-[#B91C1C]">
            <p className="font-semibold">Identified Policy Issues:</p>
            <ul className="list-disc list-inside space-y-0.5">
              {pr.issues.map((issue, idx) => (
                <li key={idx}>{issue}</li>
              ))}
            </ul>
          </div>
        )}

        {rawViolations.length > 0 && (
          <div className="p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-1 text-xs text-[#B91C1C]">
            <p className="font-semibold">
              Raw Generated Etsy Copy Limit Violations ({rawViolations.length} detected — no silent
              truncation):
            </p>
            <ul className="list-disc list-inside space-y-0.5">
              {rawViolations.map((vio, idx) => (
                <li key={idx}>
                  <span className="font-mono font-semibold">{vio.field}</span>: {vio.message} (raw{' '}
                  {vio.actualValue}, limit {vio.limit})
                </li>
              ))}
            </ul>
          </div>
        )}

        {pr.errors.length > 0 && (
          <div className="space-y-1 text-xs text-[#B91C1C]">
            <p className="font-semibold">Structural / Platform Limit Errors:</p>
            <ul className="list-disc list-inside space-y-0.5">
              {pr.errors.map((err, idx) => (
                <li key={idx}>{err}</li>
              ))}
            </ul>
          </div>
        )}

        {pr.unresolved.length > 0 && (
          <p className="text-xs text-[#57534E]">
            <span className="font-semibold text-[#B45309]">Needs seller confirmation: </span>
            <span className="font-mono">{pr.unresolved.join(', ')}</span>
          </p>
        )}

        {/* Uploaded Product File Gate Audit */}
        {fileAudit.fileAttached && (
          <div className="pt-3 border-t border-[#E7E5E4] space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-[#1C1917] inline-flex items-center gap-1.5">
                <FileCheck2 className="w-3.5 h-3.5 text-[#B8421B]" />
                Uploaded Product File Policy Gate: <span className="font-mono">{fileAudit.fileName}</span>
              </span>
              <span className="font-mono text-[#78716C]">
                {fileAudit.fileSizeMb !== null ? `${fileAudit.fileSizeMb} MB` : 'Size unknown'} ·{' '}
                {fileAudit.extension || 'no ext'} · Preview: {fileAudit.previewAlignment}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
              <div className="p-2 bg-white border border-[#E7E5E4] rounded">
                <span className="text-[#78716C] block">Filename (&lt;=70 safe chars)</span>
                <span
                  className={
                    fileAudit.deterministicChecks.filenameValid
                      ? 'font-semibold text-[#15803D]'
                      : 'font-semibold text-[#B91C1C]'
                  }
                >
                  {fileAudit.deterministicChecks.filenameValid ? 'Pass' : 'Fail'}
                </span>
                {fileAudit.deterministicChecks.filenameIssue && (
                  <p className="text-[11px] text-[#B91C1C] mt-0.5">
                    {fileAudit.deterministicChecks.filenameIssue}
                  </p>
                )}
              </div>
              <div className="p-2 bg-white border border-[#E7E5E4] rounded">
                <span className="text-[#78716C] block">File Size (&lt;=20 MB)</span>
                <span
                  className={
                    fileAudit.deterministicChecks.sizeValid
                      ? 'font-semibold text-[#15803D]'
                      : 'font-semibold text-[#B91C1C]'
                  }
                >
                  {fileAudit.deterministicChecks.sizeValid ? 'Pass' : 'Fail'}
                </span>
                {fileAudit.deterministicChecks.sizeIssue && (
                  <p className="text-[11px] text-[#B91C1C] mt-0.5">
                    {fileAudit.deterministicChecks.sizeIssue}
                  </p>
                )}
              </div>
              <div className="p-2 bg-white border border-[#E7E5E4] rounded">
                <span className="text-[#78716C] block">Etsy Format Support</span>
                <span
                  className={
                    fileAudit.deterministicChecks.extensionValid
                      ? 'font-semibold text-[#15803D]'
                      : 'font-semibold text-[#B91C1C]'
                  }
                >
                  {fileAudit.deterministicChecks.extensionValid ? 'Supported' : 'Unsupported'}
                </span>
                {fileAudit.deterministicChecks.extensionIssue && (
                  <p className="text-[11px] text-[#B91C1C] mt-0.5">
                    {fileAudit.deterministicChecks.extensionIssue}
                  </p>
                )}
              </div>
            </div>

            {fileAudit.components.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                      <th className="py-1.5 pr-3 font-medium">Delivered Component</th>
                      <th className="py-1.5 pr-3 font-medium">Type</th>
                      <th className="py-1.5 pr-3 font-medium">Functional Instructions</th>
                      <th className="py-1.5 pr-3 font-medium">AI Provenance</th>
                      <th className="py-1.5 font-medium">Gate Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4] text-[#57534E]">
                    {fileAudit.components.map((comp, idx) => (
                      <tr key={idx}>
                        <td className="py-2 pr-3 font-medium text-[#1C1917]">{comp.component}</td>
                        <td className="py-2 pr-3 font-mono text-[11px]">
                          {comp.category.replace('_', ' ')}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px]">
                          {comp.hasFunctionalInstructions ? 'Yes (check AI rule)' : 'No'}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[11px]">
                          {comp.aiProvenanceStatus.replace('_', ' ')}
                        </td>
                        <td
                          className={`py-2 font-mono text-[11px] font-semibold ${
                            comp.policyRisk === 'prohibited'
                              ? 'text-[#B91C1C]'
                              : comp.policyRisk === 'ok'
                                ? 'text-[#15803D]'
                                : 'text-[#B45309]'
                          }`}
                        >
                          {comp.policyRisk.replace('_', ' ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {fileAudit.insideFileRiskyClaims.length > 0 && (
              <div className="text-xs text-[#B45309]">
                <span className="font-semibold">Risky/unsupported claims observed inside file: </span>
                {fileAudit.insideFileRiskyClaims.join(' · ')}
              </div>
            )}

            {fileAudit.previewAlignmentNote && (
              <p className="text-xs text-[#57534E]">
                <span className="font-semibold text-[#1C1917]">Preview alignment: </span>
                {fileAudit.previewAlignmentNote}
              </p>
            )}
          </div>
        )}

        {fileAudit.groupedSellerQuestion && (
          <div className="p-3 bg-white border border-[#E7E5E4] rounded-lg text-xs text-[#1C1917]">
            <span className="font-semibold text-[#B8421B]">Confirmation needed from seller: </span>
            {fileAudit.groupedSellerQuestion}
          </div>
        )}
      </div>

      {/* Parent & Teacher Buyer Questions (AEO) */}
      {v4.buyerQuestions.length > 0 && (
        <div className="pt-2 space-y-2.5">
          <h4 className="font-editorial text-base font-semibold text-[#1C1917]">
            Parent &amp; Teacher Buyer Questions (AEO)
          </h4>
          <div className="overflow-x-auto border border-[#E7E5E4] rounded-lg">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E7E5E4] text-[#78716C]">
                  <th className="py-2 px-3 font-medium">Buyer</th>
                  <th className="py-2 px-3 font-medium">Question &amp; Verified Answer</th>
                  <th className="py-2 px-3 font-medium">Evidence &amp; Placement</th>
                  <th className="py-2 px-3 font-medium text-right">Check</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4] bg-white">
                {v4.buyerQuestions.map((row, idx) => (
                  <tr key={idx}>
                    <td className="py-2.5 px-3 font-semibold text-[#1C1917] align-top whitespace-nowrap">
                      {row.audience}
                    </td>
                    <td className="py-2.5 px-3 align-top space-y-1">
                      <p className="font-medium text-[#1C1917]">{row.question}</p>
                      <p className="text-[#57534E] leading-relaxed">{row.answer}</p>
                    </td>
                    <td className="py-2.5 px-3 align-top text-[#57534E] space-y-0.5">
                      <p>{row.evidence}</p>
                      <p className="font-mono text-[11px] text-[#78716C]">{row.placement}</p>
                    </td>
                    <td
                      className={`py-2.5 px-3 align-top text-right font-mono font-semibold whitespace-nowrap ${
                        row.readabilityStatus === 'pass'
                          ? 'text-[#15803D]'
                          : row.readabilityStatus === 'revise'
                            ? 'text-[#B91C1C]'
                            : 'text-[#B45309]'
                      }`}
                    >
                      {row.readabilityStatus}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Portfolio Cannibalization Overlap Check */}
      {cannibalizationOverlaps.length > 0 && (
        <div className="p-4 bg-[#FFFBEB] border border-[#FDE68A] rounded-lg space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-sm font-semibold text-[#1C1917]">
              Portfolio Cannibalization Check ({cannibalizationOverlaps.length} sibling overlap
              {cannibalizationOverlaps.length === 1 ? '' : 's'})
            </h4>
            <span className="font-mono text-[11px] text-[#B45309]">
              Compare against existing Product Master listings
            </span>
          </div>
          <div className="space-y-2">
            {cannibalizationOverlaps.map((ov) => (
              <div
                key={ov.productId}
                className="p-3 bg-white border border-[#E7E5E4] rounded-md text-xs space-y-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold text-[#1C1917]">
                    <span className="font-mono text-[#B8421B] mr-1.5">{ov.productCode}</span>
                    {ov.productName}
                  </span>
                  <span
                    className={`font-mono font-semibold ${
                      ov.severity === 'HIGH'
                        ? 'text-[#B91C1C]'
                        : ov.severity === 'MEDIUM'
                          ? 'text-[#B45309]'
                          : 'text-[#57534E]'
                    }`}
                  >
                    {ov.severity} OVERLAP · {ov.overlappingKeywords.length} shared term
                    {ov.overlappingKeywords.length === 1 ? '' : 's'}
                  </span>
                </div>
                {ov.overlappingKeywords.length > 0 && (
                  <p className="text-[#57534E]">
                    Shared terms: <span className="font-mono">{ov.overlappingKeywords.join(', ')}</span>
                  </p>
                )}
                <p className="text-[#57534E]">{ov.recommendation}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible 25-Check Rubric Ledger (S1–T5) */}
      <div className="pt-2 border-t border-[#E7E5E4]">
        <button
          type="button"
          onClick={() => setLedgerOpen((prev) => !prev)}
          className="w-full flex items-center justify-between py-2 text-xs font-semibold text-[#1C1917] hover:text-[#B8421B] cursor-pointer"
        >
          <span>
            25-Check v4.0 Rubric Ledger (S1–T5) ·{' '}
            <span className="font-mono font-normal text-[#78716C]">
              {formatPts(v4.rubricScores.current.earned)}/{formatPts(v4.rubricScores.current.assessable)} pts assessed
              ({v4.rubricScores.current.coveragePct}% coverage)
            </span>
          </span>
          {ledgerOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>

        {ledgerOpen && (
          <div className="mt-2 overflow-x-auto border border-[#E7E5E4] rounded-lg">
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr className="bg-[#FAF8F5] border-b border-[#E7E5E4] text-[#78716C]">
                  <th className="py-2 px-2.5 font-medium">ID</th>
                  <th className="py-2 px-2.5 font-medium">Criterion &amp; Observation</th>
                  <th className="py-2 px-2.5 font-medium text-right">Current</th>
                  <th className="py-2 px-2.5 font-medium text-right">Proposed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4] bg-white">
                {v4.rubricScores.criteria.map((c) => {
                  const curPts =
                    c.currentGrade !== null ? formatPts(c.currentGrade * c.maxPoints) : '—';
                  const propPts =
                    c.proposedGrade !== null ? formatPts(c.proposedGrade * c.maxPoints) : '—';
                  return (
                    <tr key={c.id}>
                      <td className="py-2 px-2.5 font-mono font-semibold text-[#1C1917] align-top whitespace-nowrap">
                        {c.id}
                        <span className="block text-[10px] font-normal text-[#78716C]">
                          /{c.maxPoints}p
                        </span>
                      </td>
                      <td className="py-2 px-2.5 align-top space-y-0.5">
                        <p className="font-medium text-[#1C1917]">{c.label}</p>
                        <p className="text-[#57534E] leading-relaxed">{c.observation}</p>
                        {c.nextAction && c.currentGrade !== 1 && (
                          <p className="text-[11px] text-[#B8421B]">Next: {c.nextAction}</p>
                        )}
                      </td>
                      <td className="py-2 px-2.5 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            c.currentGrade === 1
                              ? 'text-[#15803D] font-semibold'
                              : c.currentGrade === 0
                                ? 'text-[#B91C1C] font-semibold'
                                : c.currentGrade === 0.5
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#78716C]'
                          }
                        >
                          {formatGrade(c.currentGrade)}
                        </span>
                        <span className="block text-[10px] text-[#78716C]">{curPts}p</span>
                      </td>
                      <td className="py-2 px-2.5 align-top text-right font-mono tabular-nums whitespace-nowrap">
                        <span
                          className={
                            c.proposedGrade === 1
                              ? 'text-[#15803D] font-semibold'
                              : c.proposedGrade === 0
                                ? 'text-[#B91C1C] font-semibold'
                                : c.proposedGrade === 0.5
                                  ? 'text-[#B45309] font-semibold'
                                  : 'text-[#78716C]'
                          }
                        >
                          {formatGrade(c.proposedGrade)}
                        </span>
                        <span className="block text-[10px] text-[#78716C]">{propPts}p</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function V4AbHypothesesSection({
  v4,
  onPromoteHypothesis,
}: {
  v4: V4AuditPayload;
  onPromoteHypothesis?: (h: {
    slot: string;
    angle: string;
    title: string;
    firstImageHook: string;
    validatingMetric: string;
  }) => void;
}) {
  const [open, setOpen] = useState(false);
  if (!v4.abHypotheses || v4.abHypotheses.length === 0) return null;

  return (
    <div className="pt-4 border-t border-[#E7E5E4]">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between text-xs font-semibold text-[#1C1917] hover:text-[#B8421B] cursor-pointer"
      >
        <span>A/B Positioning Test Hypotheses ({v4.abHypotheses.length} angles)</span>
        {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
      </button>

      {open && (
        <div className="mt-3 grid grid-cols-1 gap-3">
          {v4.abHypotheses.map((h) => (
            <div
              key={h.slot}
              className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg space-y-1.5 text-xs"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-[#1C1917]">
                  Hypothesis {h.slot} — {h.angle}
                </span>
                <span className="font-mono text-[11px] text-[#78716C]">
                  Metric: {h.validatingMetric}
                </span>
              </div>
              <p className="text-[#1C1917] font-medium">Title: {h.title}</p>
              <p className="text-[#57534E]">First-image hook: {h.firstImageHook}</p>
              {onPromoteHypothesis && (
                <div className="pt-1.5">
                  <button
                    type="button"
                    onClick={() => onPromoteHypothesis(h)}
                    className="text-xs font-medium text-[#B8421B] hover:underline cursor-pointer"
                  >
                    + Log as Single-Variable A/B Experiment
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function V4RevenueBridgeCard({ bridge }: { bridge: V4RevenueBridge }) {
  const fmtSigned = (n: number) => `${n >= 0 ? '+' : '-'}$${Math.abs(n).toFixed(2)}`;
  const isDown = bridge.totalRevenueDelta < 0;

  return (
    <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#E7E5E4]">
        <div className="flex items-center gap-2">
          {isDown ? (
            <TrendingDown className="w-4 h-4 text-[#B91C1C]" />
          ) : (
            <TrendingUp className="w-4 h-4 text-[#15803D]" />
          )}
          <div>
            <p className="text-xs text-[#78716C]">
              Two-Period Sales Revenue Bridge ({bridge.period0Label} → {bridge.period1Label})
            </p>
            <h4 className="text-sm font-semibold text-[#1C1917]">
              Primary Driver: {bridge.primaryDriver} ({fmtSigned(bridge.totalRevenueDelta)} net)
            </h4>
          </div>
        </div>
        <span className="font-mono tabular-nums text-xs text-[#78716C]">
          CVR {bridge.c0.toFixed(2)}% → {bridge.c1.toFixed(2)}% (
          {bridge.conversionRatePp >= 0 ? '+' : ''}
          {bridge.conversionRatePp.toFixed(2)} pp)
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(
          [
            ['Traffic Contribution', bridge.trafficContribution, `${bridge.v0} → ${bridge.v1} visits`],
            ['Conversion Contribution', bridge.conversionContribution, `${bridge.c0.toFixed(2)}% → ${bridge.c1.toFixed(2)}%`],
            ['Order Value Contribution', bridge.orderValueContribution, `$${bridge.b0.toFixed(2)} → $${bridge.b1.toFixed(2)} AOV`],
          ] as Array<[string, number, string]>
        ).map(([label, val, sub]) => (
          <div key={label} className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
            <div className="text-[11px] text-[#78716C]">{label}</div>
            <div
              className={`font-mono tabular-nums text-base font-semibold mt-0.5 ${
                val < 0 ? 'text-[#B91C1C]' : val > 0 ? 'text-[#15803D]' : 'text-[#1C1917]'
              }`}
            >
              {fmtSigned(val)}
            </div>
            <div className="text-[11px] font-mono text-[#78716C] mt-0.5">{sub}</div>
          </div>
        ))}
      </div>

      <p className="text-xs text-[#57534E] leading-relaxed">{bridge.diagnosis}</p>

      {bridge.ctr0 !== null && bridge.ctr1 !== null && (
        <p className="text-[11px] font-mono text-[#78716C]">
          {bridge.ctrIsProxy ? 'Click-through proxy (visits / impressions)' : 'Search CTR (clicks / impressions)'}:{' '}
          {bridge.ctr0.toFixed(2)}% → {bridge.ctr1.toFixed(2)}%
        </p>
      )}
    </div>
  );
}

import { jsPDF } from 'jspdf';
import {
  type EtsyReviewReport,
  formatFirestoreDate,
  type ProductMaster,
  type V4DimensionKey,
  type V4Grade,
  type V4PolicyReadinessStatus,
} from '../types/phonics';
import { reconcileReportScoring } from './scoreMath';
import { deriveV4StatusLedger, getReportScoreDisplay } from './etsyV4Engine';

// Warm Editorial Publishing Studio palette (RGB)
const COLOR = {
  alabaster: [250, 248, 245] as [number, number, number],
  sand: [243, 239, 234] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  border: [231, 229, 228] as [number, number, number],
  ink: [28, 25, 23] as [number, number, number],
  muted: [87, 83, 78] as [number, number, number],
  subtle: [120, 113, 108] as [number, number, number],
  terracotta: [184, 66, 27] as [number, number, number],
  green: [21, 128, 61] as [number, number, number],
  greenSoft: [240, 253, 244] as [number, number, number],
  amber: [180, 83, 9] as [number, number, number],
  amberSoft: [255, 251, 235] as [number, number, number],
  red: [185, 28, 28] as [number, number, number],
  redSoft: [254, 242, 242] as [number, number, number],
};

const V4_DIMENSION_META: Array<{ key: V4DimensionKey; label: string; maxPoints: number }> = [
  { key: 'S', label: 'S - Search & Discoverability', maxPoints: 30 },
  { key: 'A', label: 'A - Answer-Engine & Buyer Clarity', maxPoints: 25 },
  { key: 'C', label: 'C - Conversion & Visual Proof', maxPoints: 25 },
  { key: 'D', label: 'D - Digital Delivery & Policy', maxPoints: 15 },
  { key: 'T', label: 'T - Shop Trust & Cohesion', maxPoints: 5 },
];

function cleanPdfText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2014/g, ' - ')
    .replace(/\u2013/g, '-')
    .replace(/\u2192/g, '->')
    .replace(/\u2022/g, '-')
    .replace(/\u00B7/g, ' | ')
    .replace(/\u2026/g, '...')
    .replace(/\r\n/g, '\n')
    // Strip characters outside printable Latin-1 so jsPDF core fonts never render garbled symbols
    .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '')
    .trim();
}

function getScoreColor(score: number): [number, number, number] {
  if (score >= 85) return COLOR.green;
  if (score >= 65) return COLOR.amber;
  return COLOR.red;
}

function getPolicyStatusColor(status: V4PolicyReadinessStatus): [number, number, number] {
  if (status === 'Ready') return COLOR.green;
  if (status === 'Needs confirmation') return COLOR.amber;
  return COLOR.red;
}

function getSeverityColor(sev: 'CRITICAL' | 'MAJOR' | 'MINOR'): [number, number, number] {
  if (sev === 'CRITICAL') return COLOR.red;
  if (sev === 'MAJOR') return COLOR.amber;
  return COLOR.muted;
}

function formatGrade(grade: V4Grade): string {
  if (grade === null) return 'Unknown';
  if (grade === 1) return 'Pass (1)';
  if (grade === 0.5) return 'Partial (0.5)';
  return 'Fail (0)';
}

function formatSignedMoney(val: number): string {
  const sign = val > 0 ? '+' : val < 0 ? '-' : '';
  return `${sign}$${Math.abs(val).toFixed(2)}`;
}

function drawScoreRing(
  doc: jsPDF,
  cx: number,
  cy: number,
  radius: number,
  earned: number,
  denominator: number,
  subLabel: string,
  accent: [number, number, number]
) {
  const pct = denominator > 0 ? Math.max(0, Math.min(100, (earned / denominator) * 100)) : 0;
  const segments = 72;

  // Background track ring
  doc.setDrawColor(...COLOR.border);
  doc.setLineWidth(7);
  doc.circle(cx, cy, radius, 'S');

  // Foreground progress arc starting at 12 o'clock (-90 deg) clockwise
  if (pct > 0) {
    doc.setDrawColor(...accent);
    doc.setLineWidth(7);
    const totalAngle = (pct / 100) * Math.PI * 2;
    const steps = Math.max(6, Math.round((pct / 100) * segments));
    for (let i = 0; i < steps; i++) {
      const a1 = -Math.PI / 2 + (totalAngle * i) / steps;
      const a2 = -Math.PI / 2 + (totalAngle * (i + 1)) / steps;
      const x1 = cx + radius * Math.cos(a1);
      const y1 = cy + radius * Math.sin(a1);
      const x2 = cx + radius * Math.cos(a2);
      const y2 = cy + radius * Math.sin(a2);
      doc.line(x1, y1, x2, y2);
    }
  }

  // Score number centered inside ring
  const displayEarned = Number.isInteger(earned) ? String(earned) : earned.toFixed(1);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(displayEarned.length > 3 ? 21 : 25);
  doc.setTextColor(...COLOR.ink);
  doc.text(displayEarned, cx, cy + 4, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.subtle);
  doc.text(cleanPdfText(subLabel), cx, cy + 17, { align: 'center' });
}

function buildEtsyReviewPdf(
  report: EtsyReviewReport,
  product?: ProductMaster | null
): { doc: jsPDF; filename: string } {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 612
  const pageHeight = doc.internal.pageSize.getHeight(); // 792
  const marginX = 42;
  const contentWidth = pageWidth - marginX * 2; // 528
  const footerReserved = 44;

  const v4 = report.v4;
  const scoring = reconcileReportScoring(report);
  const productCode = cleanPdfText(product?.productCode || 'PHONICS-PLANET');
  const productName = cleanPdfText(
    product?.name || report.inputSnapshot?.etsyTitle || 'Etsy Listing Audit'
  );
  const reportDate = cleanPdfText(
    formatFirestoreDate(report.createdAt) || new Date().toLocaleDateString('en-US')
  );
  const verdictLabel = v4
    ? cleanPdfText(`${v4.editorialVerdict}${v4.provisional ? ' (Provisional)' : ''}`)
    : cleanPdfText(report.verdict.replace('_', ' '));

  const scoreDisplay = getReportScoreDisplay(report);
  const statusLedger = v4
    ? v4.statusLedger ??
      deriveV4StatusLedger({
        currentSummary: v4.rubricScores.current,
        policyStatus: v4.policyReadiness.status,
        publishReady: v4.policyReadiness.publishReady,
        validationErrors: v4.policyReadiness.errors,
        rawViolations: v4.rawValidationViolations ?? [],
        editorialChecks: v4.policyReadiness.editorialChecks,
        criticalCount: report.criticalCount,
        majorCount: report.majorCount,
      })
    : null;

  const ringEarned = scoreDisplay.isComplete
    ? scoreDisplay.numericScore100 ?? 0
    : scoreDisplay.earned ?? 0;
  // Never extrapolate incomplete audits to a full 100% ring
  const ringDenom = 100;
  const ringSubLabel = scoreDisplay.isComplete
    ? 'OUT OF 100'
    : `OF ${scoreDisplay.assessable ?? 0} ASSESSED`;
  const overallAccent = scoreDisplay.isComplete
    ? getScoreColor(scoreDisplay.numericScore100 ?? 0)
    : COLOR.amber;

  let y = 0;
  let sectionCounter = 0;
  const nextSectionNum = () => {
    sectionCounter += 1;
    return `${String(sectionCounter).padStart(2, '0')}.`;
  };

  const startNewPage = () => {
    doc.addPage();
    doc.setFillColor(...COLOR.terracotta);
    doc.rect(0, 0, pageWidth, 3, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.subtle);
    doc.text(
      cleanPdfText(
        `${productCode}  |  Etsy Listing Readiness Report${v4 ? ' (v4.0)' : ''}`
      ),
      marginX,
      24
    );
    doc.setDrawColor(...COLOR.border);
    doc.setLineWidth(0.75);
    doc.line(marginX, 32, pageWidth - marginX, 32);
    y = 48;
  };

  const ensureSpace = (neededHeight: number) => {
    if (y + neededHeight > pageHeight - footerReserved) {
      startNewPage();
    }
  };

  const drawSectionHeader = (title: string, subtitle?: string) => {
    const num = nextSectionNum();
    ensureSpace(subtitle ? 44 : 30);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.terracotta);
    doc.text(num, marginX, y);

    doc.setFont('times', 'bold');
    doc.setFontSize(14.5);
    doc.setTextColor(...COLOR.ink);
    doc.text(cleanPdfText(title), marginX + 22, y);
    y += 6;

    doc.setDrawColor(...COLOR.border);
    doc.setLineWidth(0.8);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 12;

    if (subtitle) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(...COLOR.muted);
      const subLines = doc.splitTextToSize(cleanPdfText(subtitle), contentWidth);
      doc.text(subLines, marginX, y);
      y += subLines.length * 11.5 + 8;
    }
  };

  // =========================================================================
  // PAGE 1: EDITORIAL HEADER BANNER
  // =========================================================================
  doc.setFillColor(...COLOR.alabaster);
  doc.rect(0, 0, pageWidth, 108, 'F');

  doc.setFillColor(...COLOR.terracotta);
  doc.rect(0, 0, pageWidth, 4, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...COLOR.terracotta);
  doc.text(
    v4
      ? cleanPdfText(
          `PHONICS PLANET PUBLISHING STUDIO  |  ETSY AUDIT v4.0  |  POLICY BASELINE ${v4.policyBaselineDate}`
        )
      : 'PHONICS PLANET PUBLISHING STUDIO  |  ETSY LISTING AUDIT REPORT',
    marginX,
    28
  );

  doc.setFont('times', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(...COLOR.ink);
  const titleLines = doc.splitTextToSize(productName, contentWidth - 40).slice(0, 2);
  doc.text(titleLines, marginX, 50);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...COLOR.muted);
  const metaY = 50 + titleLines.length * 19 + 4;
  const headerMeta = v4
    ? `Product ID: ${productCode}  |  Date: ${reportDate}  |  Verdict: ${verdictLabel}  |  Policy: ${v4.policyReadiness.status}`
    : `Product ID: ${productCode}  |  Date: ${reportDate}  |  Status: ${verdictLabel}`;
  doc.text(cleanPdfText(headerMeta), marginX, Math.min(metaY, 96));

  doc.setDrawColor(...COLOR.border);
  doc.setLineWidth(1);
  doc.line(0, 108, pageWidth, 108);

  y = 124;

  // =========================================================================
  // VISUAL SCORECARD CARD (RING GAUGE + EXECUTIVE SUMMARY)
  // =========================================================================
  const summaryLines = doc.splitTextToSize(cleanPdfText(report.summary), contentWidth - 170);
  const scoreCardHeight = Math.max(v4 ? 174 : 154, (v4 ? 104 : 88) + summaryLines.length * 11.5);

  doc.setFillColor(...COLOR.white);
  doc.setDrawColor(...COLOR.border);
  doc.setLineWidth(1);
  doc.roundedRect(marginX, y, contentWidth, scoreCardHeight, 8, 8, 'FD');

  // Left side: Circular score gauge
  const ringCx = marginX + 76;
  const ringCy = y + 64;
  drawScoreRing(doc, ringCx, ringCy, 41, ringEarned, ringDenom, ringSubLabel, overallAccent);

  // Verdict text below gauge
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...overallAccent);
  doc.text(verdictLabel, ringCx, ringCy + 56, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.8);
  doc.setTextColor(...COLOR.subtle);
  if (v4) {
    doc.text(
      cleanPdfText(`Evidence Coverage: ${v4.rubricScores.current.coveragePct}%`),
      ringCx,
      ringCy + 69,
      { align: 'center' }
    );
    const pColor = getPolicyStatusColor(v4.policyReadiness.status);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(...pColor);
    doc.text(
      cleanPdfText(
        `Policy: ${v4.policyReadiness.status} (${v4.policyReadiness.publishReady ? 'Publish Ready' : 'Not Ready'})`
      ),
      ringCx,
      ringCy + 82,
      { align: 'center' }
    );
  } else {
    doc.text(
      `${report.criticalCount} Critical | ${report.majorCount} Major | ${report.minorCount} Minor`,
      ringCx,
      ringCy + 69,
      { align: 'center' }
    );
  }

  // Vertical divider inside scorecard
  const rightColX = marginX + 154;
  const rightColW = contentWidth - 168;
  doc.setDrawColor(...COLOR.border);
  doc.setLineWidth(0.75);
  doc.line(rightColX - 12, y + 14, rightColX - 12, y + scoreCardHeight - 14);

  // Right side: Executive summary
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...COLOR.ink);
  doc.text('Executive Summary', rightColX, y + 23);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...COLOR.muted);
  doc.text(summaryLines, rightColX, y + 37);

  // Callout bar inside scorecard
  const gapY = y + 44 + summaryLines.length * 11.5;
  doc.setFillColor(...COLOR.alabaster);
  doc.setDrawColor(...COLOR.border);
  doc.roundedRect(rightColX, gapY, rightColW, v4 ? 42 : 28, 5, 5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.3);
  doc.setTextColor(...COLOR.ink);
  if (v4) {
    const cmp = v4.rubricScores.comparison;
    const sharedDelta =
      cmp.delta !== null
        ? `${cmp.delta >= 0 ? '+' : ''}${cmp.delta} pts on ${cmp.assessable} shared pts (${cmp.current} -> ${cmp.proposed})`
        : 'Shared-criteria comparison unavailable';
    doc.text(cleanPdfText(`Proposed Improvement: ${sharedDelta}`), rightColX + 10, gapY + 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(...COLOR.muted);
    const unknownCount = v4.rubricScores.current.unknown.length;
    const gapSub = !scoreDisplay.isComplete
      ? `Audit Status: Incomplete (${scoreDisplay.earned ?? 0}/${scoreDisplay.assessable ?? 0} assessable, ${scoreDisplay.coveragePct}% cov, ${unknownCount} outstanding) | Overall: Pending`
      : `Deficiencies: ${report.criticalCount} Critical, ${report.majorCount} Major, ${report.minorCount} Minor | Overall: ${scoreDisplay.primaryLabel}`;
    doc.text(cleanPdfText(gapSub), rightColX + 10, gapY + 31);
  } else {
    const gapHeadline =
      scoring.pointsToPerfect === 0
        ? 'Complete audit: no open point deductions.'
        : scoring.pointsToPerfect !== null
          ? `Open findings: ${scoring.findings.length} finding(s) | Overall: ${scoreDisplay.primaryLabel}.`
          : `Audit status: Incomplete (${scoreDisplay.secondaryLabel}).`;
    doc.text(cleanPdfText(gapHeadline), rightColX + 10, gapY + 17);
  }

  y += scoreCardHeight + 14;

  // =========================================================================
  // SIX INDEPENDENT COMPLIANCE STATUS LEDGER (v4)
  // =========================================================================
  if (statusLedger) {
    const ledgerItems: Array<{ label: string; value: string; tone: [number, number, number] }> = [
      {
        label: 'Listing Quality',
        value: statusLedger.listingQuality,
        tone: statusLedger.listingQuality.includes('Complete') ? COLOR.green : COLOR.amber,
      },
      {
        label: 'Evidence Completeness',
        value: statusLedger.evidenceCompleteness,
        tone: statusLedger.evidenceCompleteness === 'Complete' ? COLOR.green : COLOR.amber,
      },
      {
        label: 'Policy Compliance',
        value: statusLedger.policyCompliance,
        tone: getPolicyStatusColor(statusLedger.policyCompliance),
      },
      {
        label: 'Editorial Approval',
        value: statusLedger.editorialApproval,
        tone:
          statusLedger.editorialApproval === 'Approved'
            ? COLOR.green
            : statusLedger.editorialApproval === 'Revisions Needed'
              ? COLOR.amber
              : COLOR.red,
      },
      {
        label: 'Publication Readiness',
        value: statusLedger.publicationReadiness,
        tone: statusLedger.publicationReadiness === 'Ready' ? COLOR.green : COLOR.red,
      },
      {
        label: 'Seller Authorization',
        value: statusLedger.sellerAuthorization,
        tone: statusLedger.sellerAuthorization === 'Approved' ? COLOR.green : COLOR.muted,
      },
    ];
    ensureSpace(64);
    const cellW = (contentWidth - 16) / 3;
    const cellH = 26;
    ledgerItems.forEach((item, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const lx = marginX + col * (cellW + 8);
      const ly = y + row * (cellH + 6);
      doc.setFillColor(...COLOR.alabaster);
      doc.setDrawColor(...COLOR.border);
      doc.setLineWidth(0.7);
      doc.roundedRect(lx, ly, cellW, cellH, 4, 4, 'FD');
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(...COLOR.subtle);
      doc.text(cleanPdfText(item.label.toUpperCase()), lx + 7, ly + 10);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...item.tone);
      doc.text(cleanPdfText(item.value), lx + 7, ly + 20);
    });
    y += 2 * (cellH + 6) + 8;
  }

  // =========================================================================
  // DIMENSION / PILLAR PROGRESS BARS
  // =========================================================================
  const colGap = 12;
  const cardW = (contentWidth - colGap) / 2;

  if (v4) {
    const dimH = 48;
    V4_DIMENSION_META.forEach((dim, idx) => {
      const isLastSingle = idx === V4_DIMENSION_META.length - 1 && V4_DIMENSION_META.length % 2 === 1;
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = isLastSingle ? marginX : marginX + col * (cardW + colGap);
      const pw = isLastSingle ? contentWidth : cardW;
      const py = y + row * (dimH + 8);

      const d = v4.rubricScores.current.dimensions[dim.key];
      const earned = d?.earned ?? 0;
      const assessable = d?.assessable ?? 0;
      const maxPts = d?.maxPoints ?? dim.maxPoints;
      const ratioPct = assessable > 0 ? Math.round((earned / assessable) * 100) : 0;
      const barColor = assessable > 0 ? getScoreColor(ratioPct) : COLOR.subtle;

      doc.setFillColor(...COLOR.alabaster);
      doc.setDrawColor(...COLOR.border);
      doc.setLineWidth(0.75);
      doc.roundedRect(px, py, pw, dimH, 6, 6, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLOR.ink);
      doc.text(cleanPdfText(dim.label), px + 10, py + 15);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...barColor);
      const scoreText =
        assessable < maxPts
          ? `${earned}/${assessable} (max ${maxPts})`
          : `${earned}/${maxPts}`;
      doc.text(scoreText, px + pw - 10, py + 15, { align: 'right' });

      const barX = px + 10;
      const barY = py + 23;
      const barW = pw - 20;
      doc.setFillColor(...COLOR.border);
      doc.roundedRect(barX, barY, barW, 5.5, 2.75, 2.75, 'F');

      const fillW = assessable > 0 ? Math.max(0, Math.min(barW, (earned / assessable) * barW)) : 0;
      if (fillW > 0) {
        doc.setFillColor(...barColor);
        doc.roundedRect(barX, barY, fillW, 5.5, 2.75, 2.75, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...COLOR.subtle);
      const note =
        assessable === 0
          ? 'Unassessed - missing evidence'
          : assessable < maxPts
            ? `${ratioPct}% of assessed points (${maxPts - assessable} pts unassessed)`
            : earned >= maxPts
              ? 'Full marks in this dimension'
              : `${ratioPct}% achieved (${(maxPts - earned).toFixed(1).replace(/\.0$/, '')} pts open)`;
      doc.text(cleanPdfText(note), px + 10, py + 40);
    });

    const rows = Math.ceil(V4_DIMENSION_META.length / 2);
    y += rows * (dimH + 8) + 12;
  } else {
    // Legacy 4-Pillar Visual Progress Bars (2x2 Grid)
    const pillars: Array<{
      key: 'SEO' | 'EDUCATIONAL' | 'CONVERSION' | 'VISUAL';
      label: string;
      score: number;
    }> = [
      { key: 'SEO', label: 'Etsy SEO & Tags', score: report.pillarScores.seo },
      { key: 'EDUCATIONAL', label: 'Education & Standards', score: report.pillarScores.educational },
      { key: 'CONVERSION', label: 'Buyer Conversion', score: report.pillarScores.conversion },
      { key: 'VISUAL', label: 'Visual & Image Sequence', score: report.pillarScores.visual },
    ];

    const pillarH = 54;
    pillars.forEach((p, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const px = marginX + col * (cardW + colGap);
      const py = y + row * (pillarH + 10);
      const barColor = getScoreColor(p.score);
      const pillarDeduction = scoring.deductionsByPillar[p.key] || 0;

      doc.setFillColor(...COLOR.alabaster);
      doc.setDrawColor(...COLOR.border);
      doc.setLineWidth(0.75);
      doc.roundedRect(px, py, cardW, pillarH, 6, 6, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(...COLOR.ink);
      doc.text(p.label, px + 12, py + 18);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...barColor);
      doc.text(`${p.score}/100`, px + cardW - 12, py + 18, { align: 'right' });

      const barX = px + 12;
      const barY = py + 26;
      const barW = cardW - 24;
      doc.setFillColor(...COLOR.border);
      doc.roundedRect(barX, barY, barW, 6, 3, 3, 'F');

      const fillW = Math.max(0, Math.min(barW, (p.score / 100) * barW));
      if (fillW > 0) {
        doc.setFillColor(...barColor);
        doc.roundedRect(barX, barY, fillW, 6, 3, 3, 'F');
      }

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...COLOR.subtle);
      const note =
        pillarDeduction > 0
          ? `Deficiencies deduct -${pillarDeduction} pts from overall score`
          : p.score >= 100
            ? 'Full marks in this pillar'
            : `${100 - p.score} pts room to strengthen this pillar`;
      doc.text(note, px + 12, py + 45);
    });

    y += pillarH * 2 + 28;
  }

  // =========================================================================
  // V4 SECTION: POLICY & UPLOADED PRODUCT-FILE READINESS GATE
  // =========================================================================
  if (v4) {
    const pr = v4.policyReadiness;
    const fg = pr.fileGateAudit;

    drawSectionHeader(
      'Policy & Digital Delivery Readiness Gate',
      `Tracked independently from editorial quality (Policy Baseline: ${v4.policyBaselineDate}).`
    );

    const statusColor = getPolicyStatusColor(pr.status);
    const basisLines = doc.splitTextToSize(cleanPdfText(pr.basis), contentWidth - 24);
    const headerBoxH = 38 + basisLines.length * 11.5;
    ensureSpace(headerBoxH + 8);

    doc.setFillColor(...COLOR.white);
    doc.setDrawColor(...COLOR.border);
    doc.setLineWidth(0.75);
    doc.roundedRect(marginX, y, contentWidth, headerBoxH, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...statusColor);
    doc.text(
      cleanPdfText(
        `Policy Readiness: ${pr.status}   |   Publish Ready: ${pr.publishReady ? 'YES' : 'NO'}`
      ),
      marginX + 12,
      y + 17
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.subtle);
    doc.text(
      cleanPdfText(
        `Title: ${pr.titleChars}/140 chars (${pr.titleWords} words)  |  Tags: ${pr.tagCount}/13`
      ),
      marginX + contentWidth - 12,
      y + 17,
      { align: 'right' }
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(basisLines, marginX + 12, y + 32);
    y += headerBoxH + 10;

    // Uploaded / Google Drive Product File Audit Card
    if (fg && fg.fileAttached) {
      const checksSummary = [
        `Filename <=70 safe chars: ${fg.deterministicChecks.filenameValid ? 'PASS' : `FAIL (${fg.deterministicChecks.filenameIssue || 'check'})`}`,
        `File Size <=20 MB: ${fg.deterministicChecks.sizeValid ? 'PASS' : `FAIL (${fg.deterministicChecks.sizeIssue || 'check'})`}`,
        `Supported Format (${fg.extension || 'unknown'}): ${fg.deterministicChecks.extensionValid ? 'PASS' : `FAIL (${fg.deterministicChecks.extensionIssue || 'check'})`}`,
        `File Count <=5: ${fg.deterministicChecks.fileCountValid ? 'PASS' : `FAIL (${fg.deterministicChecks.fileCountIssue || 'check'})`}`,
      ];
      const checkLines = doc.splitTextToSize(cleanPdfText(checksSummary.join('   |   ')), contentWidth - 24);
      const previewLines = doc.splitTextToSize(
        cleanPdfText(`Preview Alignment (${fg.previewAlignment.toUpperCase()}): ${fg.previewAlignmentNote || 'Checked against listing copy.'}`),
        contentWidth - 24
      );
      const riskyText =
        fg.insideFileRiskyClaims.length > 0
          ? `Inside-File Risky Claims: ${fg.insideFileRiskyClaims.join('; ')}`
          : 'Inside-File Risky Claims: None detected.';
      const riskyLines = doc.splitTextToSize(cleanPdfText(riskyText), contentWidth - 24);

      const fileBoxH =
        34 + checkLines.length * 11 + previewLines.length * 11 + riskyLines.length * 11 + 16;
      ensureSpace(fileBoxH + 8);

      doc.setFillColor(...COLOR.alabaster);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, fileBoxH, 6, 6, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(...COLOR.ink);
      doc.text(
        cleanPdfText(
          `Uploaded Product File Audited: ${fg.fileName}${fg.fileSizeMb !== null ? ` (${fg.fileSizeMb.toFixed(2)} MB)` : ''}`
        ),
        marginX + 12,
        y + 16
      );

      let fy = y + 30;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(...COLOR.muted);
      doc.text(checkLines, marginX + 12, fy);
      fy += checkLines.length * 11 + 4;

      doc.text(previewLines, marginX + 12, fy);
      fy += previewLines.length * 11 + 4;

      doc.setTextColor(...(fg.insideFileRiskyClaims.length > 0 ? COLOR.red : COLOR.green));
      doc.text(riskyLines, marginX + 12, fy);

      y += fileBoxH + 8;

      // Detected Product Components
      if (fg.components.length > 0) {
        for (const comp of fg.components) {
          const compLine = cleanPdfText(
            `${comp.component} [${comp.category.replace(/_/g, ' ')}] - Functional Instructions: ${comp.hasFunctionalInstructions ? 'YES' : 'NO'} | AI Provenance: ${comp.aiProvenanceStatus.replace(/_/g, ' ')} | Risk: ${comp.policyRisk.toUpperCase()}`
          );
          const compLines = doc.splitTextToSize(compLine, contentWidth - 24);
          const noteLines = comp.note
            ? doc.splitTextToSize(cleanPdfText(comp.note), contentWidth - 24)
            : [];
          const rowH = 14 + compLines.length * 11 + noteLines.length * 10.5 + 8;
          ensureSpace(rowH + 4);

          doc.setFillColor(...COLOR.white);
          doc.setDrawColor(...COLOR.border);
          doc.roundedRect(marginX, y, contentWidth, rowH, 5, 5, 'FD');

          doc.setFont('helvetica', 'bold');
          doc.setFontSize(8.1);
          doc.setTextColor(
            ...(comp.policyRisk === 'prohibited'
              ? COLOR.red
              : comp.policyRisk === 'needs_confirmation'
                ? COLOR.amber
                : COLOR.ink)
          );
          doc.text(compLines, marginX + 10, y + 14);

          if (noteLines.length > 0) {
            doc.setFont('helvetica', 'normal');
            doc.setFontSize(7.9);
            doc.setTextColor(...COLOR.muted);
            doc.text(noteLines, marginX + 10, y + 14 + compLines.length * 11 + 2);
          }

          y += rowH + 5;
        }
      }
    }

    // Policy Issues / Errors / Unresolved Confirmations / Grouped Seller Question
    const renderGateList = (
      label: string,
      items: string[],
      accentColor: [number, number, number]
    ) => {
      if (!items || items.length === 0) return;
      const joined = items.map((it) => `- ${cleanPdfText(it)}`).join('\n');
      const lines = doc.splitTextToSize(joined, contentWidth - 24);
      const boxH = 22 + lines.length * 11 + 8;
      ensureSpace(boxH + 6);

      doc.setFillColor(...COLOR.white);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, boxH, 5, 5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(...accentColor);
      doc.text(cleanPdfText(label), marginX + 10, y + 15);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(...COLOR.muted);
      doc.text(lines, marginX + 10, y + 27);
      y += boxH + 6;
    };

    renderGateList('Policy Issues Identified', pr.issues, COLOR.red);
    renderGateList('Delivery & Validation Blockers', pr.errors, COLOR.red);
    renderGateList('Unresolved Seller Confirmations', pr.unresolved, COLOR.amber);

    if (fg?.groupedSellerQuestion) {
      const qLines = doc.splitTextToSize(
        cleanPdfText(`Seller Confirmation Needed: ${fg.groupedSellerQuestion}`),
        contentWidth - 24
      );
      const qH = 16 + qLines.length * 11.5 + 8;
      ensureSpace(qH + 6);
      doc.setFillColor(...COLOR.amberSoft);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, qH, 5, 5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.3);
      doc.setTextColor(...COLOR.amber);
      doc.text(qLines, marginX + 10, y + 15);
      y += qH + 8;
    }

    // Preserve List (What Not to Change)
    if (v4.preserveList.length > 0) {
      const pText = v4.preserveList.map((item) => `- ${cleanPdfText(item)}`).join('\n');
      const pLines = doc.splitTextToSize(pText, contentWidth - 24);
      const pH = 22 + pLines.length * 11 + 8;
      ensureSpace(pH + 8);
      doc.setFillColor(...COLOR.greenSoft);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, pH, 5, 5, 'FD');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLOR.green);
      doc.text('Preserve (What Not to Change)', marginX + 10, y + 15);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.1);
      doc.setTextColor(...COLOR.ink);
      doc.text(pLines, marginX + 10, y + 27);
      y += pH + 10;
    }
  }

  // =========================================================================
  // DEFICIENCY SCORE BREAKDOWN
  // =========================================================================
  drawSectionHeader(
    `Deficiency Breakdown (${scoring.findings.length} Items)`,
    'Each deficiency shows its exact point deduction from 100 and what is required to recover those points.'
  );

  if (scoring.findings.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.green);
    doc.text('No deficiencies were detected in this audit.', marginX, y);
    y += 22;
  } else {
    for (const finding of scoring.findings) {
      const titleLinesF = doc.splitTextToSize(cleanPdfText(finding.title), contentWidth - 95);
      const detailLinesF = doc.splitTextToSize(cleanPdfText(finding.detail), contentWidth - 24);
      const fixLinesF = doc.splitTextToSize(
        cleanPdfText(`Fix: ${finding.fixAction}`),
        contentWidth - 24
      );
      const perfectText =
        finding.howToReachPerfect && finding.howToReachPerfect !== finding.fixAction
          ? cleanPdfText(`Target Standard: ${finding.howToReachPerfect}`)
          : '';
      const perfectLinesF = perfectText ? doc.splitTextToSize(perfectText, contentWidth - 24) : [];

      const cardHeight =
        28 +
        titleLinesF.length * 13 +
        detailLinesF.length * 11.5 +
        fixLinesF.length * 11.5 +
        (perfectLinesF.length > 0 ? perfectLinesF.length * 11.5 + 4 : 0) +
        14;

      ensureSpace(cardHeight + 8);

      const sevColor = getSeverityColor(finding.severity);

      doc.setFillColor(...COLOR.white);
      doc.setDrawColor(...COLOR.border);
      doc.setLineWidth(0.75);
      doc.roundedRect(marginX, y, contentWidth, cardHeight, 6, 6, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(...sevColor);
      doc.text(finding.severity, marginX + 12, y + 16);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(...COLOR.subtle);
      doc.text(
        cleanPdfText(`  |  ${finding.pillar}  |  Evidence: ${finding.evidenceType}`),
        marginX + 12 + doc.getTextWidth(finding.severity) + 4,
        y + 16
      );

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...(finding.pointImpact > 0 ? COLOR.red : COLOR.subtle));
      doc.text(
        finding.pointImpact > 0 ? `-${finding.pointImpact} pts` : '0 pts',
        marginX + contentWidth - 12,
        y + 16,
        { align: 'right' }
      );

      let cy = y + 31;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.setTextColor(...COLOR.ink);
      doc.text(titleLinesF, marginX + 12, cy);
      cy += titleLinesF.length * 13 + 2;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(...COLOR.muted);
      doc.text(detailLinesF, marginX + 12, cy);
      cy += detailLinesF.length * 11.5 + 4;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(...COLOR.terracotta);
      doc.text(fixLinesF, marginX + 12, cy);
      cy += fixLinesF.length * 11.5;

      if (perfectLinesF.length > 0) {
        cy += 4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8.4);
        doc.setTextColor(...COLOR.green);
        doc.text(perfectLinesF, marginX + 12, cy);
      }

      y += cardHeight + 9;
    }
  }

  y += 6;

  // =========================================================================
  // EVIDENCE-BASED IMPROVEMENT PLAN (NO EXTRAPOLATED 100/100 CLAIMS)
  // =========================================================================
  const improvementSteps = scoring.improvementPlan;
  drawSectionHeader(
    'Evidence-Based Improvement Plan',
    improvementSteps.length > 0
      ? `${improvementSteps.length} prioritized actions tied to assessed rubric shortfalls, policy/limit blockers, and missing evidence.`
      : 'No open rubric shortfalls, policy blockers, or missing evidence items detected.'
  );

  ensureSpace(44);
  doc.setFillColor(...COLOR.alabaster);
  doc.setDrawColor(...COLOR.border);
  doc.roundedRect(marginX, y, contentWidth, 34, 6, 6, 'FD');

  const trackX = marginX + 12;
  const trackY = y + 19;
  const trackW = contentWidth - 24;
  const barPct = scoreDisplay.isComplete
    ? scoreDisplay.numericScore100 ?? 0
    : scoreDisplay.coveragePct ?? 0;
  const currentW = (Math.max(0, Math.min(100, barPct)) / 100) * trackW;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...COLOR.ink);
  doc.text(
    cleanPdfText(
      scoreDisplay.isComplete
        ? `Assessed Overall Score: ${scoreDisplay.primaryLabel}`
        : `Audit Incomplete: ${scoreDisplay.secondaryLabel}`
    ),
    trackX,
    y + 13
  );
  doc.setTextColor(...COLOR.terracotta);
  doc.text(
    cleanPdfText(
      scoreDisplay.isComplete
        ? `Evidence Coverage: ${scoreDisplay.coveragePct}%`
        : `Overall /100: Pending (${scoreDisplay.coveragePct}% evidence coverage)`
    ),
    trackX + trackW,
    y + 13,
    { align: 'right' }
  );

  doc.setFillColor(...COLOR.border);
  doc.roundedRect(trackX, trackY, trackW, 7, 3.5, 3.5, 'F');
  if (currentW > 0) {
    doc.setFillColor(...(scoreDisplay.isComplete ? COLOR.ink : COLOR.amber));
    doc.roundedRect(trackX, trackY, currentW, 7, 3.5, 3.5, 'F');
  }

  y += 44;

  for (const step of improvementSteps) {
    const stepTitleLines = doc.splitTextToSize(
      cleanPdfText(`${String(step.stepOrder).padStart(2, '0')}. [${step.category}] ${step.actionTitle}`),
      contentWidth - 140
    );
    const stepDetailLines = doc.splitTextToSize(cleanPdfText(step.exactSteps), contentWidth - 24);
    const rowH = 20 + stepTitleLines.length * 13 + stepDetailLines.length * 11.5 + 10;

    ensureSpace(rowH + 6);

    doc.setFillColor(...COLOR.white);
    doc.setDrawColor(...COLOR.border);
    doc.roundedRect(marginX, y, contentWidth, rowH, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR.ink);
    doc.text(stepTitleLines, marginX + 12, y + 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(
      ...(step.category === 'POLICY_GATE'
        ? COLOR.red
        : step.category === 'MISSING_EVIDENCE'
          ? COLOR.amber
          : COLOR.green)
    );
    doc.text(
      cleanPdfText(step.evidenceBasis),
      marginX + contentWidth - 12,
      y + 18,
      { align: 'right' }
    );

    const detailY = y + 18 + stepTitleLines.length * 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...COLOR.muted);
    doc.text(stepDetailLines, marginX + 12, detailY);

    y += rowH + 8;
  }

  y += 6;

  // =========================================================================
  // V4 SECTION: PARENT & TEACHER BUYER QUESTIONS (AEO)
  // =========================================================================
  if (v4 && v4.buyerQuestions.length > 0) {
    drawSectionHeader(
      'Parent & Teacher Buyer Questions (AEO)',
      'Answer-Engine Optimization audit ensuring both parents and classroom teachers get clear, scannable answers.'
    );

    for (const row of v4.buyerQuestions) {
      const qLines = doc.splitTextToSize(cleanPdfText(row.question), contentWidth - 135);
      const aLines = doc.splitTextToSize(cleanPdfText(`Answer: ${row.answer}`), contentWidth - 24);
      const metaLine = cleanPdfText(
        `Placement: ${row.placement}  |  Evidence: ${row.evidence}`
      );
      const metaLines = doc.splitTextToSize(metaLine, contentWidth - 24);
      const rowH = 18 + qLines.length * 12 + aLines.length * 11 + metaLines.length * 10 + 10;
      ensureSpace(rowH + 6);

      doc.setFillColor(...COLOR.white);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, rowH, 5, 5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.6);
      doc.setTextColor(...COLOR.ink);
      doc.text(qLines, marginX + 10, y + 15);

      const badgeColor =
        row.readabilityStatus === 'pass'
          ? COLOR.green
          : row.readabilityStatus === 'revise'
            ? COLOR.amber
            : COLOR.subtle;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(...badgeColor);
      doc.text(
        cleanPdfText(`${row.audience.toUpperCase()} | ${row.readabilityStatus.toUpperCase()}`),
        marginX + contentWidth - 10,
        y + 15,
        { align: 'right' }
      );

      let qy = y + 15 + qLines.length * 12 + 2;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.2);
      doc.setTextColor(...COLOR.muted);
      doc.text(aLines, marginX + 10, qy);
      qy += aLines.length * 11 + 2;

      doc.setFontSize(7.6);
      doc.setTextColor(...COLOR.subtle);
      doc.text(metaLines, marginX + 10, qy);

      y += rowH + 6;
    }

    y += 4;
  }

  // =========================================================================
  // V4 SECTION: TWO-PERIOD SALES-DECLINE REVENUE BRIDGE
  // =========================================================================
  if (v4 && v4.revenueBridge) {
    const rb = v4.revenueBridge;
    drawSectionHeader(
      'Two-Period Sales-Decline Revenue Bridge',
      `${rb.period0Label} vs. ${rb.period1Label} deterministic revenue decomposition (Traffic + Conversion + Order Value = Exact Revenue Delta).`
    );

    const diagLines = doc.splitTextToSize(cleanPdfText(rb.diagnosis), contentWidth - 24);
    const bridgeH = 74 + diagLines.length * 11.5;
    ensureSpace(bridgeH + 8);

    doc.setFillColor(...COLOR.alabaster);
    doc.setDrawColor(...COLOR.border);
    doc.roundedRect(marginX, y, contentWidth, bridgeH, 6, 6, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.ink);
    doc.text(
      cleanPdfText(
        `Revenue: $${rb.r0.toFixed(2)} -> $${rb.r1.toFixed(2)} (${formatSignedMoney(rb.totalRevenueDelta)})   |   Primary Driver: ${rb.primaryDriver}`
      ),
      marginX + 12,
      y + 18
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR.muted);
    doc.text(
      cleanPdfText(
        `Visits: ${rb.v0} -> ${rb.v1} (${formatSignedMoney(rb.trafficContribution)})   |   CR: ${(rb.c0 * 100).toFixed(2)}% -> ${(rb.c1 * 100).toFixed(2)}% (${formatSignedMoney(rb.conversionContribution)})   |   AOV: $${rb.b0.toFixed(2)} -> $${rb.b1.toFixed(2)} (${formatSignedMoney(rb.orderValueContribution)})`
      ),
      marginX + 12,
      y + 36
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(...COLOR.terracotta);
    doc.text('Diagnosis:', marginX + 12, y + 54);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR.ink);
    doc.text(diagLines, marginX + 12, y + 66);

    y += bridgeH + 12;
  }

  // =========================================================================
  // V4 SECTION: 25-CHECK RUBRIC LEDGER (S1-T5)
  // =========================================================================
  if (v4 && v4.rubricScores.criteria.length > 0) {
    drawSectionHeader(
      '25-Check v4.0 Rubric Ledger (S1-T5)',
      'Deterministic score breakdown by criterion showing current vs. proposed grade and exact next action.'
    );

    for (const c of v4.rubricScores.criteria) {
      const obsLines = doc.splitTextToSize(
        cleanPdfText(`${c.observation}${c.nextAction ? `  ->  Next: ${c.nextAction}` : ''}`),
        contentWidth - 20
      );
      const rowH = 18 + obsLines.length * 10.5 + 8;
      ensureSpace(rowH + 4);

      doc.setFillColor(...COLOR.white);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, rowH, 4, 4, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.2);
      doc.setTextColor(...COLOR.ink);
      doc.text(cleanPdfText(`${c.id}  ${c.label} (${c.maxPoints} pts)`), marginX + 10, y + 13);

      const gradeText = `${formatGrade(c.currentGrade)} -> ${formatGrade(c.proposedGrade)}`;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.8);
      doc.setTextColor(
        ...(c.currentGrade === 1
          ? COLOR.green
          : c.currentGrade === 0
            ? COLOR.red
            : c.currentGrade === 0.5
              ? COLOR.amber
              : COLOR.subtle)
      );
      doc.text(cleanPdfText(gradeText), marginX + contentWidth - 10, y + 13, { align: 'right' });

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(...COLOR.muted);
      doc.text(obsLines, marginX + 10, y + 25);

      y += rowH + 4;
    }

    y += 6;
  }

  // =========================================================================
  // READY-TO-PASTE OPTIMIZED ETSY PACKAGE
  // =========================================================================
  drawSectionHeader(
    'Ready-to-Paste Optimized Etsy Listing',
    'Apply these optimized fields directly to your Etsy listing or queue them in Phonics Planet Approval Queue.'
  );

  const renderCopyBlock = (label: string, text: string) => {
    const cleaned = cleanPdfText(text);
    if (!cleaned) return;
    const lines = doc.splitTextToSize(cleaned, contentWidth - 24);

    ensureSpace(34);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...COLOR.ink);
    doc.text(cleanPdfText(label), marginX, y);
    y += 8;

    let cursor = 0;
    while (cursor < lines.length) {
      const availableLines = Math.max(
        3,
        Math.floor((pageHeight - footerReserved - y - 24) / 12)
      );
      const chunk = lines.slice(cursor, cursor + availableLines);
      const boxH = chunk.length * 12 + 18;

      if (y + boxH > pageHeight - footerReserved) {
        startNewPage();
        continue;
      }

      doc.setFillColor(...COLOR.alabaster);
      doc.setDrawColor(...COLOR.border);
      doc.roundedRect(marginX, y, contentWidth, boxH, 6, 6, 'FD');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(...COLOR.ink);
      doc.text(chunk, marginX + 12, y + 15);

      y += boxH + 10;
      cursor += chunk.length;
    }
  };

  renderCopyBlock(
    `Optimized Etsy SEO Title (${report.rewrittenListing.etsyTitle.length}/140 chars)`,
    report.rewrittenListing.etsyTitle
  );

  if (report.rewrittenListing.etsyTags.length > 0) {
    const tagSummary = report.rewrittenListing.etsyTags
      .map((t, i) => `${i + 1}. ${t} (${t.length}/20)`)
      .join('   |   ');
    renderCopyBlock(
      `13 Optimized Etsy Tags (${report.rewrittenListing.etsyTags.length}/13)`,
      tagSummary
    );
  }

  renderCopyBlock('Optimized Etsy Listing Description', report.rewrittenListing.etsyDescription);

  if (report.rewrittenListing.etsyAttributes) {
    renderCopyBlock('Recommended Etsy Attributes & Category', report.rewrittenListing.etsyAttributes);
  }

  if (report.rewrittenListing.etsyFaq) {
    renderCopyBlock('Recommended Buyer FAQ', report.rewrittenListing.etsyFaq);
  }

  if (report.rewrittenListing.etsyImageSequence.length > 0) {
    const seqText = report.rewrittenListing.etsyImageSequence
      .map((slot, i) => `${i + 1}. ${slot}`)
      .join('\n');
    renderCopyBlock('10-Slot Listing Image Sequence', seqText);
  }

  if (v4 && v4.abHypotheses.length > 0) {
    const abText = v4.abHypotheses
      .map(
        (h) =>
          `Variant ${h.slot} (${h.angle}): ${h.title}\n  First Image Hook: ${h.firstImageHook} | Metric: ${h.validatingMetric}`
      )
      .join('\n\n');
    renderCopyBlock('Controlled A/B/C Test Hypotheses', abText);
  }

  // =========================================================================
  // ADD PAGE FOOTERS TO ALL PAGES
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(...COLOR.border);
    doc.setLineWidth(0.6);
    doc.line(marginX, pageHeight - 32, pageWidth - marginX, pageHeight - 32);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR.subtle);
    doc.text(
      v4
        ? `Phonics Planet OS  |  Etsy Audit v4.0 (Policy Baseline ${v4.policyBaselineDate})`
        : 'Phonics Planet OS  |  Etsy Listing Readiness Audit',
      marginX,
      pageHeight - 19
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 19, {
      align: 'right',
    });
  }

  const safeSlug =
    productCode
      .toLowerCase()
      .replace(/[^a-z0-9-]+/g, '-')
      .replace(/^-|-$/g, '') || 'etsy-listing';
  return { doc, filename: `${safeSlug}-etsy-audit-report.pdf` };
}

export function createEtsyReviewPdfBlob(
  report: EtsyReviewReport,
  product?: ProductMaster | null
): { blob: Blob; filename: string } {
  const { doc, filename } = buildEtsyReviewPdf(report, product);
  return { blob: doc.output('blob'), filename };
}

export function exportEtsyReviewPdf(
  report: EtsyReviewReport,
  product?: ProductMaster | null
): string {
  const { blob, filename } = createEtsyReviewPdfBlob(report, product);
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return filename;
}

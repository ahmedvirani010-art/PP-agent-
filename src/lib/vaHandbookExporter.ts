/**
 * Audience-Separated VA Handoff Exporters (Phase 2)
 * - VA Production Handbook PDF (jsPDF — strictly internal work spec, zero owner economics/margins)
 * - Placement Register CSV (returnable VA tracking sheet)
 * - Packet JSON Manifest (check_packet.py-compatible deterministic structure)
 */

import { jsPDF } from 'jspdf';
import type { SpecRevision, VaChecklistState } from '../types/phonics';
import { checkV2Packet } from './v2AnalyzerEngine';

const INK = [28, 25, 23] as const; // #1C1917
const SLATE = [87, 83, 78] as const; // #57534E
const MUTED = [120, 113, 108] as const; // #78716C
const ACCENT = [184, 66, 27] as const; // #B8421B
const RULE = [231, 229, 228] as const; // #E7E5E4
const SURFACE = [250, 248, 245] as const; // #FAF8F5
const PASS_GREEN = [21, 128, 61] as const;
const WARN_AMBER = [180, 83, 9] as const;

function sanitizeAscii(raw: string): string {
  return String(raw ?? '')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2022/g, '*')
    .replace(/\u00D7/g, 'x')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2192/g, '->')
    .replace(/\u00A0/g, ' ')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ');
}

function slugify(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 48) || 'spec'
  );
}

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function triggerBlobDownload(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function getReleaseBanner(spec: SpecRevision): { label: string; color: readonly [number, number, number] } {
  if (spec.isTrainingFixture) {
    return { label: 'INTERNAL TRAINING FIXTURE - SANDBOX ONLY', color: WARN_AMBER };
  }
  if (spec.status === 'GATE_1_SIGNED' && spec.gate1SignOff) {
    return {
      label: `GATE 1 SIGNED - VA EXECUTION COPY (${spec.gate1SignOff.signedAt.slice(0, 10)})`,
      color: PASS_GREEN,
    };
  }
  if (spec.status === 'SUPERSEDED') {
    return { label: 'SUPERSEDED REVISION - DO NOT PRODUCE FROM THIS FILE', color: ACCENT };
  }
  return { label: `DRAFT SPECIFICATION (${spec.status}) - NOT GATE 1 SIGNED`, color: WARN_AMBER };
}

export function buildVaHandbookFilename(spec: SpecRevision): string {
  const statusTag = spec.isTrainingFixture
    ? 'training'
    : spec.status === 'GATE_1_SIGNED'
      ? 'gate1-signed'
      : 'draft';
  return `${slugify(spec.project)}-${slugify(spec.version)}-r${spec.revisionNumber}-${spec.versionHash}-${statusTag}-va-handbook.pdf`;
}

export function createVaHandbookPdfBlob(
  spec: SpecRevision,
  checklist?: VaChecklistState
): { blob: Blob; filename: string } {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();
  const margin = 40;
  const contentW = pageW - margin * 2;
  let y = 52;

  const banner = getReleaseBanner(spec);
  const validation = checkV2Packet(spec);
  const itemById = new Map(spec.items.map((i) => [i.id, i]));

  const stampFooter = (pageNum: number, totalPages: number) => {
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.75);
    doc.line(margin, pageH - 34, pageW - margin, pageH - 34);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...MUTED);
    doc.text(
      sanitizeAscii(
        `VA PRODUCTION HANDBOOK | ${spec.project} ${spec.version} (Rev #${spec.revisionNumber}) | Hash: ${spec.versionHash} | Owner financials omitted`
      ),
      margin,
      pageH - 20
    );
    doc.text(`Page ${pageNum} of ${totalPages}`, pageW - margin, pageH - 20, { align: 'right' });
  };

  const ensureSpace = (needed: number) => {
    if (y + needed > pageH - 52) {
      doc.addPage();
      y = 48;
    }
  };

  const drawSectionHeading = (num: string, title: string) => {
    ensureSpace(38);
    y += 6;
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.75);
    doc.line(margin, y, pageW - margin, y);
    y += 16;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...ACCENT);
    doc.text(sanitizeAscii(`${num}. ${title.toUpperCase()}`), margin, y);
    y += 14;
  };

  const drawKeyValue = (label: string, value: string, indent = 0) => {
    const cleanVal = sanitizeAscii(value || '—');
    const cleanLbl = sanitizeAscii(`${label}:`);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    const lblW = Math.min(130, doc.getTextWidth(cleanLbl) + 8);
    doc.setFont('helvetica', 'normal');
    const lines = doc.splitTextToSize(cleanVal, contentW - indent - lblW);
    ensureSpace(lines.length * 11 + 6);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...SLATE);
    doc.text(cleanLbl, margin + indent, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...INK);
    doc.text(lines, margin + indent + lblW, y);
    y += Math.max(12, lines.length * 11) + 3;
  };

  const drawParagraph = (text: string, fontSize = 8.5, color: readonly [number, number, number] = INK) => {
    const lines = doc.splitTextToSize(sanitizeAscii(text || '—'), contentW);
    ensureSpace(lines.length * (fontSize + 2.5) + 6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(...color);
    doc.text(lines, margin, y);
    y += lines.length * (fontSize + 2.5) + 4;
  };

  const drawBullets = (items: string[]) => {
    for (const raw of items) {
      const lines = doc.splitTextToSize(sanitizeAscii(`* ${raw}`), contentW - 8);
      ensureSpace(lines.length * 11 + 3);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(...INK);
      doc.text(lines, margin + 6, y);
      y += lines.length * 11 + 2;
    }
  };

  // === COVER HEADER BLOCK ===
  doc.setFillColor(...SURFACE);
  doc.setDrawColor(...RULE);
  doc.rect(margin, 32, contentW, 88, 'FD');

  doc.setFillColor(...banner.color);
  doc.rect(margin, 32, contentW, 18, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(255, 255, 255);
  doc.text(sanitizeAscii(banner.label), margin + 10, 44);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.setTextColor(...INK);
  doc.text(sanitizeAscii(`${spec.project} — VA Production Handbook`), margin + 10, 68);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text(
    sanitizeAscii(
      `Version: ${spec.version} (Revision #${spec.revisionNumber})   |   Hash: ${spec.versionHash}   |   Paper Sizes: ${spec.declared_sizes.join(' & ')}`
    ),
    margin + 10,
    86
  );
  doc.text(
    sanitizeAscii(
      `Deterministic Structure: ${validation.structure} (${validation.itemsCount} distinct words, ${validation.instancesCount} learner placements, ${validation.pagesPerSize} pages/size, ${validation.filesCount} files)`
    ),
    margin + 10,
    102
  );

  y = 136;

  // === 1. JOB TICKET & BOUNDARIES ===
  drawSectionHeading('1', 'Job Ticket & Production Boundaries');
  drawKeyValue('Project / Version', `${spec.jobTicket.projectId} · ${spec.jobTicket.versionLabel} (${spec.jobTicket.stage})`);
  drawKeyValue('Owner Role', spec.jobTicket.ownerRole);
  drawKeyValue('VA Role', spec.jobTicket.vaRole);
  drawKeyValue('Reviewer Role', spec.jobTicket.reviewerRole);
  drawKeyValue('Allowed Work', spec.jobTicket.allowedWork);
  drawKeyValue('Sequence Rule', spec.jobTicket.sequenceNote);
  drawKeyValue('Deadlines', spec.jobTicket.deadlines);
  drawKeyValue('Source Folders', spec.jobTicket.sourceFolders.join(' | '));
  drawKeyValue('Expected Outputs', spec.jobTicket.expectedOutputNames.join(' | '));

  if (spec.jobTicket.taskHourBudget.length > 0) {
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text('Task Hour Budget (Time Only — No Financial Rates):', margin, y);
    y += 12;
    drawBullets(
      spec.jobTicket.taskHourBudget.map(
        (t) => `${t.task} [${t.role.toUpperCase()}]: ${t.hours}h estimated`
      )
    );
  }

  ensureSpace(22);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(...ACCENT);
  doc.text('STOP RULES & FORBIDDEN CHANGES (DO NOT OVERRIDE WITHOUT OWNER SIGN-OFF):', margin, y);
  y += 12;
  drawBullets([...spec.jobTicket.stopRules, ...spec.jobTicket.forbiddenChanges]);

  // === 2. NOVICE VA BRIEFING ===
  drawSectionHeading('2', 'Novice VA Briefing (Zero Phonics Background Required)');
  drawKeyValue('Plain-English Job', spec.noviceBriefing.plainEnglishJob);
  drawKeyValue('Worked Example', spec.noviceBriefing.workedExample);
  drawKeyValue('Plausible Mistake', spec.noviceBriefing.plausibleMistake);
  drawKeyValue('Exact Adult Response', spec.noviceBriefing.exactAdultResponse);

  if (spec.noviceBriefing.glossary.length > 0) {
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text('Plain Glossary:', margin, y);
    y += 12;
    drawBullets(
      spec.noviceBriefing.glossary.map((g) => `${g.term}: ${g.plainDefinition}`)
    );
  }
  if (spec.noviceBriefing.escalationTriggers.length > 0) {
    ensureSpace(20);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text('When to Stop and Escalate to Owner:', margin, y);
    y += 12;
    drawBullets(spec.noviceBriefing.escalationTriggers);
  }

  // === 3. SCOPE CONTRACT & PEDAGOGICAL CONSTRAINTS ===
  drawSectionHeading('3', 'Scope Contract & Locked Phonics Boundaries');
  drawKeyValue('Target Buyer', spec.scopeContract.buyer);
  drawKeyValue('Learner Prerequisite', spec.scopeContract.learnerPrerequisite);
  drawKeyValue('Target Patterns', spec.scopeContract.targetPatterns);
  drawKeyValue('Instructional Order', spec.scopeContract.instructionalOrder);
  drawKeyValue('Allowed Exceptions', spec.scopeContract.allowedExceptions);
  drawKeyValue('Supported Dialect', spec.scopeContract.supportedDialect);
  drawKeyValue('Vocabulary Guidance', spec.scopeContract.oralVocabularyGuidance);
  drawKeyValue('Completion Behavior', spec.scopeContract.completionBehavior);
  if (spec.scopeContract.forbiddenSubstitutions.length > 0) {
    drawKeyValue('Forbidden Substitutions', spec.scopeContract.forbiddenSubstitutions.join('; '));
  }
  if (spec.scopeContract.cannotClaim.length > 0) {
    drawKeyValue('Cannot Claim', spec.scopeContract.cannotClaim.join('; '));
  }

  // === 4. PRINT, PAPER SIZE & COORDINATE RULES ===
  drawSectionHeading('4', 'Print, Paper-Size & Coordinate Rules');
  drawKeyValue('Declared Sizes', `${spec.printRules.declaredSizes.join(', ')} (${spec.printRules.orientation})`);
  drawKeyValue('Coordinate Origin', spec.printRules.coordinateOrigin);
  drawKeyValue(
    'Shared Working Frame',
    `${spec.printRules.workingFrameMm.width} x ${spec.printRules.workingFrameMm.height} mm`
  );
  const originStrings = Object.entries(spec.printRules.frameOriginsBySizeMm).map(
    ([sz, pt]) => `${sz}: x=${pt?.x ?? 0}mm, y=${pt?.y ?? 0}mm`
  );
  drawKeyValue('Frame Origins by Size', originStrings.join('  |  '));
  drawKeyValue('Safe Margins', spec.printRules.safeMarginsNote);
  drawKeyValue('Color & Contrast', spec.printRules.colorAndContrast);
  drawKeyValue('Ruler Check Rule', spec.printRules.rulerCheckRule);
  drawKeyValue('Overflow Rule', spec.printRules.overflowRule);

  if (spec.printRules.typography.length > 0) {
    ensureSpace(24);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...SLATE);
    doc.text('Typography Specifications:', margin, y);
    y += 12;
    drawBullets(
      spec.printRules.typography.map(
        (t) =>
          `${t.role}: ${t.fontName} ${t.sizePt}pt ${t.weight}${t.leadingPt ? ` / ${t.leadingPt}pt leading` : ''} (${t.licenseNote})`
      )
    );
  }

  // === 5. ACTIVITY LOGIC ===
  drawSectionHeading('5', 'Activity Logic & Oral Correction Scripts');
  drawKeyValue('Setup', spec.activityLogic.setup);
  drawKeyValue('Adult Role', spec.activityLogic.adultRole);
  drawKeyValue('Child Role', spec.activityLogic.childRole);
  drawKeyValue('Exact Turn Script', spec.activityLogic.exactTurnScript);
  drawKeyValue('Correct Path', spec.activityLogic.correctPath);
  drawKeyValue('Incorrect Path', spec.activityLogic.incorrectPath);
  drawKeyValue('No-Response Path', spec.activityLogic.noResponsePath);
  drawKeyValue('Reset / Finish Rules', `${spec.activityLogic.resetRule} | ${spec.activityLogic.finishRule}`);
  drawKeyValue('Independent Check', spec.activityLogic.supportAndIndependentCheck);

  // === 6. LOCKED WORD BANK ===
  drawSectionHeading('6', `Locked Word Bank (${spec.items.length} Distinct Items)`);
  const wbCols = [42, 62, 68, 56, 62, contentW - 290];
  const wbHeaders = ['ID', 'Word', 'Groups', 'Role', 'Answer', 'Verification Check'];

  const drawWbHeader = () => {
    ensureSpace(22);
    doc.setFillColor(...SURFACE);
    doc.setDrawColor(...RULE);
    doc.rect(margin, y - 10, contentW, 16, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(...SLATE);
    let cx = margin + 4;
    wbHeaders.forEach((h, i) => {
      doc.text(h, cx, y);
      cx += wbCols[i];
    });
    y += 14;
  };

  drawWbHeader();
  for (const item of spec.items) {
    const checkLines = doc.splitTextToSize(sanitizeAscii(item.check), wbCols[5] - 6);
    const rowH = Math.max(13, checkLines.length * 9.5 + 3);
    if (y + rowH > pageH - 52) {
      doc.addPage();
      y = 48;
      drawWbHeader();
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(...INK);
    let cx = margin + 4;
    doc.text(sanitizeAscii(item.id), cx, y);
    cx += wbCols[0];
    doc.setFont('helvetica', 'bold');
    doc.text(sanitizeAscii(item.text), cx, y);
    doc.setFont('helvetica', 'normal');
    cx += wbCols[1];
    doc.text(sanitizeAscii(item.groups.join(' - ')), cx, y);
    cx += wbCols[2];
    doc.text(sanitizeAscii(item.role), cx, y);
    cx += wbCols[3];
    doc.text(sanitizeAscii(item.answer), cx, y);
    cx += wbCols[4];
    doc.text(checkLines, cx, y);
    doc.setDrawColor(...RULE);
    doc.setLineWidth(0.35);
    doc.line(margin, y + rowH - 8, pageW - margin, y + rowH - 8);
    y += rowH;
  }

  // === 7. PAGE-BY-PAGE BLUEPRINT ===
  drawSectionHeading('7', `Page-by-Page Blueprint & Exact Coordinates (${spec.pages.length} Pages)`);
  for (const page of spec.pages) {
    ensureSpace(88);
    doc.setFillColor(...SURFACE);
    doc.setDrawColor(...RULE);
    doc.rect(margin, y - 10, contentW, 18, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...INK);
    doc.text(
      sanitizeAscii(
        `${page.id} (Page ${page.pageNumber}) | ${page.audience.toUpperCase()} | Template: ${page.template} | Items: ${page.items.length}`
      ),
      margin + 6,
      y + 2
    );
    y += 18;

    drawKeyValue('Purpose', page.purpose, 4);
    drawKeyValue('Visible Title', page.visibleTitle, 4);
    drawKeyValue('Adult Copy', page.adultCopy, 4);
    drawKeyValue('Child Copy', page.childCopy, 4);
    drawKeyValue('Footer Text', page.footerText, 4);
    drawKeyValue('Reading Order', page.readingOrder, 4);
    drawKeyValue('Ordered Item IDs', page.items.length > 0 ? page.items.join(', ') : 'None (instructions/cover)', 4);
    drawKeyValue('Acceptance Check', page.check, 4);

    if (page.placements.length > 0) {
      ensureSpace(28);
      const pCols = [58, 36, 44, 92, 92, contentW - 322];
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.setTextColor(...SLATE);
      let cx = margin + 4;
      ['Occ ID', 'Item', 'R/C', 'Coords (x,y,w,h mm)', 'Literal Copy', 'Expected / Key'].forEach(
        (h, i) => {
          doc.text(h, cx, y);
          cx += pCols[i];
        }
      );
      y += 11;

      for (const pl of page.placements) {
        const expText = `${pl.expectedResponse}${pl.keyRowRef ? ` [Key #${pl.keyRowRef}]` : ''}`;
        const expLines = doc.splitTextToSize(sanitizeAscii(expText), pCols[5] - 6);
        const litLines = doc.splitTextToSize(sanitizeAscii(pl.literalCopy), pCols[4] - 6);
        const rowH = Math.max(12, Math.max(expLines.length, litLines.length) * 9 + 3);
        ensureSpace(rowH + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(...INK);
        let px = margin + 4;
        doc.text(sanitizeAscii(pl.occurrenceId), px, y);
        px += pCols[0];
        doc.text(sanitizeAscii(pl.itemId), px, y);
        px += pCols[1];
        doc.text(`R${pl.row}/C${pl.column}`, px, y);
        px += pCols[2];
        doc.text(`${pl.xMm}, ${pl.yMm}, ${pl.widthMm}x${pl.heightMm}`, px, y);
        px += pCols[3];
        doc.text(litLines, px, y);
        px += pCols[4];
        doc.text(expLines, px, y);
        y += rowH;
      }
    }
    y += 6;
  }

  // === 8. COMPLETE ORDERED ADULT ANSWER KEY ===
  const keyPages = spec.pages.filter((p) => p.audience === 'adult' && Array.isArray(p.key_for) && p.key_for.length > 0);
  if (keyPages.length > 0) {
    drawSectionHeading('8', 'Complete Ordered Adult Answer Key (Exact Sequence Including Repeats)');
    for (const kp of keyPages) {
      drawParagraph(
        `${kp.id} covers child pages [${(kp.key_for ?? []).join(', ')}] — ${kp.items.length} ordered placements:`,
        8.5,
        SLATE
      );
      let rowNum = 1;
      for (const cid of kp.key_for ?? []) {
        const childPage = spec.pages.find((p) => p.id === cid);
        if (!childPage) continue;
        for (let idx = 0; idx < childPage.items.length; idx += 2) {
          const idA = childPage.items[idx];
          const idB = childPage.items[idx + 1];
          const itemA = itemById.get(idA);
          const itemB = idB ? itemById.get(idB) : undefined;
          const line = itemB
            ? `Key Row ${String(rowNum).padStart(2, '0')} (${cid}): ${idA} "${itemA?.text ?? '?'}" [ans: ${itemA?.answer ?? '?'}]  |  ${idB} "${itemB.text}" [ans: ${itemB.answer}]`
            : `Key Row ${String(rowNum).padStart(2, '0')} (${cid}): ${idA} "${itemA?.text ?? '?'}" [ans: ${itemA?.answer ?? '?'}]`;
          ensureSpace(13);
          doc.setFont('courier', 'normal');
          doc.setFontSize(7.8);
          doc.setTextColor(...INK);
          doc.text(sanitizeAscii(line), margin + 4, y);
          y += 11;
          rowNum += 1;
        }
      }
      y += 6;
    }
  }

  // === 9. VA PRE-FLIGHT & SIGN-OFF CHECKLIST ===
  drawSectionHeading('9', 'VA Pre-Flight, Proof & Sign-Off Checklist');
  const chkLines = [
    `[${checklist?.setupAcknowledged ? 'X' : ' '}] Setup & folder structure acknowledged (version hash ${spec.versionHash})`,
    `[${checklist?.noRewriteRuleAcknowledged ? 'X' : ' '}] No-rewrite rule acknowledged (no word, pattern, or key edits without owner sign-off)`,
    ...spec.declared_sizes.map(
      (sz) =>
        `[${checklist?.proofSequenceBySize?.[sz] ? 'X' : ' '}] ${sz} 100%-scale print & ruler proof completed (${spec.printRules.workingFrameMm.width} x ${spec.printRules.workingFrameMm.height} mm frame)`
    ),
    `[${checklist?.countsReconciled ? 'X' : ' '}] Counts reconciled (${validation.itemsCount} words, ${validation.instancesCount} child placements, ${validation.pagesPerSize} pages/size)`,
    `[${checklist?.keyReconciled ? 'X' : ' '}] Adult answer key verified in exact reading order including repeated items`,
  ];
  drawBullets(chkLines);

  if (checklist && checklist.blockers.length > 0) {
    ensureSpace(22);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(...ACCENT);
    doc.text('Recorded Blockers:', margin, y);
    y += 12;
    drawBullets(
      checklist.blockers.map(
        (b) => `[${b.status}] ${b.targetId}: ${b.description}${b.resolutionNote ? ` -> ${b.resolutionNote}` : ''}`
      )
    );
  }

  ensureSpace(34);
  y += 10;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...SLATE);
  doc.text(
    `VA Sign-Off: ${sanitizeAscii(checklist?.vaSignOffName || '____________________________')}   Date: ${sanitizeAscii(checklist?.vaSignOffAt?.slice(0, 10) || '____________')}`,
    margin,
    y
  );
  y += 16;
  doc.text(
    `Independent Reviewer: ${sanitizeAscii(checklist?.reviewerName || '____________________________')}   Spec Hash: ${spec.versionHash}`,
    margin,
    y
  );

  // Stamp footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i += 1) {
    doc.setPage(i);
    stampFooter(i, totalPages);
  }

  const filename = buildVaHandbookFilename(spec);
  const blob = doc.output('blob');
  return { blob, filename };
}

export function exportVaHandbookPdf(spec: SpecRevision, checklist?: VaChecklistState): string {
  const { blob, filename } = createVaHandbookPdfBlob(spec, checklist);
  triggerBlobDownload(filename, blob);
  return filename;
}

export function exportPlacementRegisterCsv(spec: SpecRevision, checklist?: VaChecklistState): string {
  const itemById = new Map(spec.items.map((i) => [i.id, i]));
  const headers = [
    'spec_project',
    'spec_version',
    'revision_number',
    'version_hash',
    'page_id',
    'page_number',
    'audience',
    'occurrence_id',
    'item_id',
    'word_text',
    'grapheme_groups',
    'item_role',
    'row',
    'column',
    'x_mm',
    'y_mm',
    'width_mm',
    'height_mm',
    'literal_copy',
    'expected_response',
    'key_row_ref',
    'styling',
    'correction_branch',
    'va_page_completed',
    'va_page_notes',
  ];

  const rows: string[][] = [];
  for (const page of spec.pages) {
    const done = checklist?.pageCompleted?.[page.id] ? 'YES' : 'NO';
    const notes = checklist?.pageNotes?.[page.id] ?? '';
    if (page.placements.length === 0) {
      rows.push([
        spec.project,
        spec.version,
        String(spec.revisionNumber),
        spec.versionHash,
        page.id,
        String(page.pageNumber),
        page.audience,
        `${page.id}.PAGE`,
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        page.visibleTitle,
        page.check,
        '',
        page.template,
        '',
        done,
        notes,
      ]);
      continue;
    }
    for (const pl of page.placements) {
      const item = itemById.get(pl.itemId);
      rows.push([
        spec.project,
        spec.version,
        String(spec.revisionNumber),
        spec.versionHash,
        page.id,
        String(page.pageNumber),
        page.audience,
        pl.occurrenceId,
        pl.itemId,
        item?.text ?? '',
        item ? item.groups.join('-') : '',
        item?.role ?? '',
        String(pl.row),
        String(pl.column),
        String(pl.xMm),
        String(pl.yMm),
        String(pl.widthMm),
        String(pl.heightMm),
        pl.literalCopy,
        pl.expectedResponse,
        pl.keyRowRef ? String(pl.keyRowRef) : '',
        pl.styling,
        pl.correctionBranch,
        done,
        notes,
      ]);
    }
  }

  const csv = [
    headers.map(csvEscape).join(','),
    ...rows.map((r) => r.map(csvEscape).join(',')),
  ].join('\n');

  const filename = `${slugify(spec.project)}-${slugify(spec.version)}-r${spec.revisionNumber}-${spec.versionHash}-placements.csv`;
  triggerBlobDownload(filename, new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  return filename;
}

export function exportPacketManifestJson(spec: SpecRevision): string {
  // Audience-separated check_packet.py-compatible JSON manifest (zero owner economics)
  const manifest = {
    schema_version: 'phonics-planet-phase2-packet-v2.0',
    exported_at: new Date().toISOString(),
    is_training_fixture: spec.isTrainingFixture,
    revision_number: spec.revisionNumber,
    version_hash: spec.versionHash,
    status: spec.status,
    gate1_signed_at: spec.gate1SignOff?.signedAt ?? null,
    project: spec.project,
    version: spec.version,
    key_required: spec.key_required,
    literal_reading: spec.literal_reading,
    declared_sizes: spec.declared_sizes,
    scope_contract: spec.scopeContract,
    print_rules: spec.printRules,
    items: spec.items.map((item) => ({
      id: item.id,
      text: item.text,
      groups: item.groups,
      answer: item.answer,
      role: item.role,
      check: item.check,
      targetPattern: item.targetPattern,
    })),
    pages: spec.pages.map((page) => ({
      id: page.id,
      pageNumber: page.pageNumber,
      template: page.template,
      audience: page.audience,
      copy: page.copy,
      check: page.check,
      items: page.items,
      ...(page.key_for ? { key_for: page.key_for } : {}),
      visibleTitle: page.visibleTitle,
      adultCopy: page.adultCopy,
      childCopy: page.childCopy,
      footerText: page.footerText,
      placements: page.placements,
    })),
    files: spec.files,
  };

  const filename = `${slugify(spec.project)}-${slugify(spec.version)}-r${spec.revisionNumber}-${spec.versionHash}-packet.json`;
  triggerBlobDownload(
    filename,
    new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json;charset=utf-8' })
  );
  return filename;
}

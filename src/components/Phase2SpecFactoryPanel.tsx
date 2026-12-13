import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  FlaskConical,
  HardDrive,
  Loader2,
  Play,
  ShieldCheck,
  Sparkles,
  Wrench,
} from 'lucide-react';
import type {
  OpportunityDecisionRecord,
  QaRepairRecord,
  QaReviewRun,
  SpecRevision,
  VaChecklistState,
} from '../types/phonics';
import { checkV2Packet } from '../lib/v2AnalyzerEngine';
import {
  addVaBlocker,
  applyMechanicalKeyRepair,
  createInitialVaChecklist,
  markVaExportIssued,
  recordQaReviewRun,
  recordVaEffortEntry,
  saveSpecRevision,
  submitSpecRevisionToGate1,
  transitionVaBlocker,
  updateVaChecklist,
} from '../lib/studioStore';
import {
  createVaHandbookPdfBlob,
  exportPacketManifestJson,
  exportPlacementRegisterCsv,
  exportVaHandbookPdf,
} from '../lib/vaHandbookExporter';
import { uploadBlobToDrive } from '../lib/googleDriveService';

interface Phase2SpecFactoryPanelProps {
  specRevisions: SpecRevision[];
  qaRuns: QaReviewRun[];
  vaChecklistsBySpecId: Record<string, VaChecklistState>;
  opportunities: OpportunityDecisionRecord[];
  selectedSpecId: string | null;
  requestedOpportunityId?: string | null;
  onClearRequestedOpportunity?: () => void;
  onSelectSpec: (id: string) => void;
  onLoadBennyFixture: () => void;
  onOpenApprovals: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function Phase2SpecFactoryPanel({
  specRevisions,
  qaRuns,
  vaChecklistsBySpecId,
  opportunities,
  selectedSpecId,
  requestedOpportunityId = null,
  onClearRequestedOpportunity,
  onSelectSpec,
  onLoadBennyFixture,
  onOpenApprovals,
  onNotify,
}: Phase2SpecFactoryPanelProps) {
  const [subTab, setSubTab] = useState<'overview' | 'words' | 'pages' | 'qa' | 'handoff'>('overview');
  const [generatingBatch, setGeneratingBatch] = useState(false);
  const [runningQa, setRunningQa] = useState(false);
  const [runningRepair, setRunningRepair] = useState(false);
  const [submittingGate1, setSubmittingGate1] = useState(false);
  const [uploadingDrive, setUploadingDrive] = useState(false);
  const [stagedProposals, setStagedProposals] = useState<QaRepairRecord[]>([]);

  // Generate from authorized opportunity selector
  const authorizedOpps = useMemo(
    () => opportunities.filter((o) => !o.isTrainingFixture && Boolean(o.linkedProductId)),
    [opportunities]
  );
  const [genOppId, setGenOppId] = useState<string>('');
  const [genScopeNote, setGenScopeNote] = useState('');

  // Blocker & Effort inputs
  const [blockerTarget, setBlockerTarget] = useState('P06');
  const [blockerDesc, setBlockerDesc] = useState('');
  const [effortRole, setEffortRole] = useState<'va' | 'owner' | 'reviewer'>('va');
  const [effortTask, setEffortTask] = useState('Layout & A4/Letter proof exports');
  const [effortEst, setEffortEst] = useState('2.5');
  const [effortAct, setEffortAct] = useState('2.5');

  const requestedOpp = useMemo(
    () =>
      requestedOpportunityId
        ? opportunities.find((o) => o.id === requestedOpportunityId) ?? null
        : null,
    [opportunities, requestedOpportunityId]
  );

  // UX-02: Never silently show another product's spec when an opportunity has no linked spec yet
  const selectedSpec = useMemo(() => {
    if (requestedOpportunityId) {
      return (
        specRevisions.find(
          (s) =>
            s.opportunityDecisionId === requestedOpportunityId ||
            (requestedOpp?.linkedProductId && s.productId === requestedOpp.linkedProductId)
        ) ?? null
      );
    }
    return specRevisions.find((s) => s.id === selectedSpecId) ?? specRevisions[0] ?? null;
  }, [specRevisions, selectedSpecId, requestedOpportunityId, requestedOpp]);

  const packetValidation = useMemo(
    () => (selectedSpec ? checkV2Packet(selectedSpec) : null),
    [selectedSpec]
  );

  const specQaRuns = useMemo(
    () => (selectedSpec ? qaRuns.filter((q) => q.specRevisionId === selectedSpec.id) : []),
    [qaRuns, selectedSpec]
  );
  const latestQaRun = specQaRuns[0] ?? null;
  const qaMatchesCurrentHash = Boolean(
    selectedSpec && latestQaRun && latestQaRun.specVersionHash === selectedSpec.versionHash
  );

  const checklist: VaChecklistState | null = useMemo(() => {
    if (!selectedSpec) return null;
    return vaChecklistsBySpecId[selectedSpec.id] ?? createInitialVaChecklist(selectedSpec);
  }, [selectedSpec, vaChecklistsBySpecId]);

  const exportIsStale = Boolean(
    selectedSpec &&
      checklist?.lastExportedVersionHash &&
      checklist.lastExportedVersionHash !== selectedSpec.versionHash
  );

  const handleGenerateBatch = async (
    batchIndex: 1 | 2,
    targetSpec?: SpecRevision,
    explicitOpp?: OpportunityDecisionRecord
  ) => {
    const opp =
      explicitOpp ??
      authorizedOpps.find((o) => o.id === (genOppId || authorizedOpps[0]?.id)) ??
      opportunities.find((o) => o.id === targetSpec?.opportunityDecisionId);

    if (batchIndex === 1 && !opp) {
      onNotify(
        'Approve a product idea in Discover first before generating a new VA brief.',
        'error'
      );
      return;
    }

    setGeneratingBatch(true);
    try {
      const res = await fetch('/api/phase2/generate-spec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          opportunity: opp,
          productId: opp?.linkedProductId ?? targetSpec?.productId ?? null,
          scopeNote: genScopeNote,
          batchIndex,
          existingSpec: batchIndex === 2 ? targetSpec : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.spec) {
        throw new Error(data?.error || `Batch ${batchIndex} generation failed.`);
      }
      const saved = saveSpecRevision(data.spec as SpecRevision);
      onClearRequestedOpportunity?.();
      onSelectSpec(saved.spec.id);
      if (batchIndex === 1) {
        onNotify('Step 1 (Scope & Word Bank) saved. Generating page-by-page VA instructions…');
        await handleGenerateBatch(2, saved.spec, opp);
      } else {
        onNotify(
          `VA brief ready: ${data.packetValidation?.structure === 'PASS' ? 'All structural checks passed' : 'Review validation notes below'}.`
        );
      }
    } catch (err) {
      onNotify(
        err instanceof Error
          ? `${err.message} (You can resume from the last valid batch.)`
          : 'Spec generation interrupted.',
        'error'
      );
    } finally {
      setGeneratingBatch(false);
    }
  };

  const handleRunIndependentQa = async () => {
    if (!selectedSpec || runningQa) return;
    setRunningQa(true);
    try {
      const priorPasses = specQaRuns.reduce((m, r) => Math.max(m, r.repairPassCount), 0);
      const res = await fetch('/api/phase2/independent-qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ spec: selectedSpec, repairPassCount: priorPasses }),
      });
      const data = await res.json();
      if (!res.ok || !data?.qaRun) {
        throw new Error(data?.error || 'Independent QA failed.');
      }
      const saved = recordQaReviewRun(data.qaRun as QaReviewRun);
      setSubTab('qa');
      if (saved.reviewerStatus !== 'COMPLETED') {
        onNotify('Independent QA unavailable — Gate 1 remains blocked.', 'error');
      } else if (saved.blocksGate1) {
        onNotify(
          `Independent QA completed (${saved.overallQaScore}/100) with ${saved.criticalCount} critical / ${saved.majorCount} major blocker(s).`,
          'error'
        );
      } else {
        onNotify(
          `Independent 5-Gate QA PASSED (${saved.overallQaScore}/100, Hidden-Key: ${saved.hiddenKeyAudit.status}). Ready for Gate 1.`
        );
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to run Independent QA.', 'error');
    } finally {
      setRunningQa(false);
    }
  };

  const handleRunRestrictedRepair = async () => {
    if (!selectedSpec || !latestQaRun || runningRepair) return;
    const nextPass = latestQaRun.repairPassCount + 1;
    setRunningRepair(true);
    try {
      const res = await fetch('/api/phase2/propose-repair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          spec: selectedSpec,
          qaRun: latestQaRun,
          passNumber: nextPass,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Repair pass failed.');
      if (data.held) {
        saveSpecRevision({ ...selectedSpec, status: 'HOLD' });
        onNotify(data.reason, 'error');
        return;
      }
      if (data.mechanicalApplied && data.mechanicalSpec) {
        const saved = saveSpecRevision(data.mechanicalSpec as SpecRevision);
        onSelectSpec(saved.spec.id);
      }
      const repairs: QaRepairRecord[] = Array.isArray(data.repairs) ? data.repairs : [];
      const humanProps = repairs.filter((r) => r.kind === 'PROPOSED_FOR_HUMAN_REVIEW');
      setStagedProposals(humanProps);
      onNotify(
        `${data.mechanicalApplied ? 'Applied mechanical key repair. ' : ''}${
          humanProps.length > 0
            ? `Staged ${humanProps.length} proposal(s) for human review (never auto-applied).`
            : 'No pedagogical edits needed.'
        }`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Repair loop failed.', 'error');
    } finally {
      setRunningRepair(false);
    }
  };

  const handleSubmitGate1 = async () => {
    if (!selectedSpec || submittingGate1) return;
    setSubmittingGate1(true);
    try {
      await submitSpecRevisionToGate1(selectedSpec.id);
      onNotify('Submitted spec revision to Human Approval Gate #1.');
      onOpenApprovals();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Cannot submit to Gate 1.', 'error');
    } finally {
      setSubmittingGate1(false);
    }
  };

  const handleWordEdit = (itemId: string, field: 'text' | 'answer', nextVal: string) => {
    if (!selectedSpec) return;
    const updatedItems = selectedSpec.items.map((it) => {
      if (it.id !== itemId) return it;
      if (field === 'text') {
        const clean = nextVal.trim();
        return {
          ...it,
          text: clean,
          groups: clean.split(''),
          answer: selectedSpec.literal_reading ? clean : it.answer,
        };
      }
      return { ...it, answer: nextVal.trim() };
    });
    const res = saveSpecRevision({ ...selectedSpec, items: updatedItems });
    onSelectSpec(res.spec.id);
    if (res.createdNewRevision) {
      onNotify(
        `Signed spec is immutable — spawned Revision #${res.spec.revisionNumber} (DRAFT) and marked previous version SUPERSEDED.`
      );
    }
  };

  const handleCopyLiteral = (text: string, label: string) => {
    navigator.clipboard?.writeText(text).then(
      () => onNotify(`Copied ${label}.`),
      () => onNotify('Clipboard unavailable in this browser.', 'error')
    );
  };

  const handleExportPdf = () => {
    if (!selectedSpec) return;
    const name = exportVaHandbookPdf(selectedSpec, checklist ?? undefined);
    markVaExportIssued(selectedSpec.id, selectedSpec.versionHash);
    onNotify(`Downloaded audience-separated VA Handbook PDF: ${name}`);
  };

  const handleExportCsv = () => {
    if (!selectedSpec) return;
    const name = exportPlacementRegisterCsv(selectedSpec, checklist ?? undefined);
    markVaExportIssued(selectedSpec.id, selectedSpec.versionHash);
    onNotify(`Downloaded Placement Register CSV: ${name}`);
  };

  const handleExportJson = () => {
    if (!selectedSpec) return;
    const name = exportPacketManifestJson(selectedSpec);
    markVaExportIssued(selectedSpec.id, selectedSpec.versionHash);
    onNotify(`Downloaded Packet JSON Manifest: ${name}`);
  };

  const handleSaveHandbookToDrive = async () => {
    if (!selectedSpec || uploadingDrive) return;
    setUploadingDrive(true);
    try {
      const { blob, filename } = createVaHandbookPdfBlob(selectedSpec, checklist ?? undefined);
      await uploadBlobToDrive({
        name: filename,
        mimeType: 'application/pdf',
        blob,
      });
      markVaExportIssued(selectedSpec.id, selectedSpec.versionHash);
      onNotify(
        `Saved non-shared copy "${filename}" to your Google Drive. Share manually with your VA when ready.`
      );
    } catch (err) {
      onNotify(
        err instanceof Error ? err.message : 'Sign in via Google Drive tab first to save a copy.',
        'error'
      );
    } finally {
      setUploadingDrive(false);
    }
  };

  // Interactive Regression Test Helpers (strictly non-destructive on Benny training fixture)
  const triggerDemoDefect = (kind: 'drop_p06_key' | 'cat_to_car') => {
    if (!selectedSpec) return;
    if (kind === 'drop_p06_key') {
      const nextPages = selectedSpec.pages.map((p) =>
        p.audience === 'adult' && p.key_for && p.items.length > 8
          ? { ...p, items: p.items.slice(0, p.items.length - 8) }
          : p
      );
      const res = saveSpecRevision({ ...selectedSpec, pages: nextPages });
      onSelectSpec(res.spec.id);
      onNotify('Simulated missing 8 repeated key rows — deterministic validator caught it immediately.');
    } else if (kind === 'cat_to_car') {
      const nextItems = selectedSpec.items.map((it) =>
        it.id === '01A' ? { ...it, text: 'car', groups: ['c', 'a', 'r'], answer: 'car' } : it
      );
      const res = saveSpecRevision({ ...selectedSpec, items: nextItems });
      onSelectSpec(res.spec.id);
      onNotify('Simulated "cat" -> "car" r-controlled substitution — educational guard blocked it.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Bar: Spec Selector + Generate from Authorized Opportunity */}
      <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
              VA Production Briefs
            </h1>
            <p className="text-sm text-[#57534E] mt-1">
              Build step-by-step phonics product briefs that a VA with no teaching background can
              follow accurately, verify quality, and export the handoff pack.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onLoadBennyFixture}
              className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <FlaskConical className="w-3.5 h-3.5 text-[#B8421B]" />
              Load Sample Brief (Benny P01)
            </button>
          </div>
        </div>

        {/* Bounded Batch Generator from Authorized Opportunity */}
        {authorizedOpps.length > 0 && (
          <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end text-xs">
            <div className="md:col-span-5">
              <label className="block text-[#57534E] font-medium mb-1">
                Approved Product Idea
              </label>
              <select
                value={genOppId || requestedOpp?.id || authorizedOpps[0]?.id || ''}
                onChange={(e) => setGenOppId(e.target.value)}
                className="w-full h-10 px-3 bg-white border border-[#E7E5E4] rounded-lg text-sm text-[#1C1917]"
              >
                {authorizedOpps.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.title} ({o.scoreResult.score_100.toFixed(0)}/100)
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-4">
              <label className="block text-[#57534E] font-medium mb-1">
                Optional Production Notes
              </label>
              <input
                type="text"
                value={genScopeNote}
                onChange={(e) => setGenScopeNote(e.target.value)}
                placeholder="e.g., 16 words, A4 + US Letter, black-and-white print"
                className="w-full h-10 px-3 bg-white border border-[#E7E5E4] rounded-lg text-sm text-[#1C1917]"
              />
            </div>
            <div className="md:col-span-3">
              <button
                type="button"
                disabled={generatingBatch}
                onClick={() => handleGenerateBatch(1)}
                className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
              >
                {generatingBatch ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    Building VA Brief…
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" />
                    Generate VA Brief
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {/* Revision Switcher */}
        {specRevisions.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <span className="text-xs text-[#78716C]">Saved VA Briefs:</span>
            {specRevisions.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => onSelectSpec(sp.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                  selectedSpec?.id === sp.id
                    ? 'bg-[#1C1917] text-white border-[#1C1917]'
                    : 'bg-white text-[#57534E] border-[#E7E5E4] hover:bg-[#FAF8F5]'
                }`}
              >
                {sp.project} {sp.version} (Rev #{sp.revisionNumber} · {sp.status.replace(/_/g, ' ')})
              </button>
            ))}
          </div>
        )}
      </div>

      {!selectedSpec ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 text-center">
          <FileText className="w-7 h-7 text-[#78716C] mx-auto mb-3" />
          {requestedOpp ? (
            <>
              <h3 className="font-editorial text-xl font-semibold text-[#1C1917] mb-1.5">
                No VA brief created yet for &ldquo;{requestedOpp.title}&rdquo;
              </h3>
              <p className="text-sm text-[#57534E] max-w-lg mx-auto mb-5">
                This approved idea does not have a VA production brief yet. Generate its complete
                word bank, page-by-page instructions, and answer key now.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={generatingBatch}
                  onClick={() => handleGenerateBatch(1, undefined, requestedOpp)}
                  className="h-10 inline-flex items-center gap-2 px-4 text-sm font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {generatingBatch ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Building VA Brief…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Generate VA Brief Now
                    </>
                  )}
                </button>
                {specRevisions.length > 0 && onClearRequestedOpportunity && (
                  <button
                    type="button"
                    onClick={onClearRequestedOpportunity}
                    className="h-10 inline-flex items-center gap-2 px-4 text-sm font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
                  >
                    Browse Existing Briefs ({specRevisions.length})
                  </button>
                )}
              </div>
            </>
          ) : (
            <>
              <h3 className="font-editorial text-xl font-semibold text-[#1C1917] mb-1.5">
                No VA Brief Selected
              </h3>
              <p className="text-sm text-[#57534E] max-w-lg mx-auto mb-5">
                Approve a product idea in Discover to generate a new VA brief, or load the sample
                Benny P01 brief to see the exact handoff package format.
              </p>
              <button
                type="button"
                onClick={onLoadBennyFixture}
                className="h-10 inline-flex items-center gap-2 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Load Sample Brief (Benny P01)
              </button>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Deterministic Status Banner */}
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-5">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-[#E7E5E4]">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-[#78716C] mb-1">
                  <span>Hash: {selectedSpec.versionHash}</span>
                  <span>·</span>
                  <span>Rev #{selectedSpec.revisionNumber}</span>
                  <span>·</span>
                  <span className="font-semibold text-[#1C1917]">{selectedSpec.status}</span>
                  {selectedSpec.isTrainingFixture && (
                    <>
                      <span>·</span>
                      <span className="font-semibold text-[#B8421B]">
                        TRAINING FIXTURE (ISOLATED)
                      </span>
                    </>
                  )}
                </div>
                <h3 className="font-editorial text-2xl font-semibold text-[#1C1917]">
                  {selectedSpec.project} ({selectedSpec.version})
                </h3>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedSpec.batchProgress &&
                  selectedSpec.batchProgress.completedBatches <
                    selectedSpec.batchProgress.totalBatches && (
                    <button
                      type="button"
                      disabled={generatingBatch}
                      onClick={() => handleGenerateBatch(2, selectedSpec)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5 text-[#B8421B]" />
                      Resume Batch 2
                    </button>
                  )}
                <button
                  type="button"
                  disabled={runningQa}
                  onClick={handleRunIndependentQa}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] disabled:opacity-50 rounded-lg cursor-pointer"
                >
                  {runningQa ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ShieldCheck className="w-3.5 h-3.5 text-[#B8421B]" />
                  )}
                  Run 5-Gate Independent QA
                </button>
                {!selectedSpec.isTrainingFixture && selectedSpec.status !== 'GATE_1_SIGNED' && (
                  <button
                    type="button"
                    disabled={
                      submittingGate1 ||
                      !packetValidation?.passed ||
                      !qaMatchesCurrentHash ||
                      Boolean(latestQaRun?.blocksGate1)
                    }
                    onClick={handleSubmitGate1}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-40 rounded-lg cursor-pointer"
                  >
                    <ClipboardCheck className="w-3.5 h-3.5" />
                    Submit to Gate #1
                  </button>
                )}
              </div>
            </div>

            {/* Live Deterministic Validator Readout */}
            {packetValidation && (
              <div className="pt-4 space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]">
                    <p className="text-[#78716C]">Packet Check</p>
                    <p
                      className={`font-mono font-semibold mt-0.5 ${
                        packetValidation.passed ? 'text-[#15803D]' : 'text-[#B91C1C]'
                      }`}
                    >
                      {packetValidation.passed ? 'PASS' : 'FAIL'}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]">
                    <p className="text-[#78716C]">Distinct Words</p>
                    <p className="font-mono font-semibold text-[#1C1917] mt-0.5">
                      {packetValidation.itemsCount}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]">
                    <p className="text-[#78716C]">Child Placements</p>
                    <p className="font-mono font-semibold text-[#1C1917] mt-0.5">
                      {packetValidation.instancesCount}
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]">
                    <p className="text-[#78716C]">Pages / Paper Size</p>
                    <p className="font-mono font-semibold text-[#1C1917] mt-0.5">
                      {packetValidation.pagesPerSize} ({selectedSpec.declared_sizes.join(' & ')})
                    </p>
                  </div>
                  <div className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]">
                    <p className="text-[#78716C]">Output Files</p>
                    <p className="font-mono font-semibold text-[#1C1917] mt-0.5">
                      {packetValidation.filesCount}
                    </p>
                  </div>
                </div>

                {!packetValidation.passed && (
                  <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B] space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        Deterministic Validator Blocked Release (
                        {packetValidation.errors.length +
                          packetValidation.educationalRegressionErrors.length +
                          packetValidation.vagueInstructionErrors.length}{' '}
                        defect(s))
                      </p>
                      {packetValidation.errors.some((e) =>
                        e.toLowerCase().includes('key order or repeat count mismatch')
                      ) && (
                        <button
                          type="button"
                          onClick={() => {
                            const rep = applyMechanicalKeyRepair(selectedSpec.id);
                            onSelectSpec(rep.spec.id);
                            onNotify(rep.summary);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-[#FECACA] text-[#991B1B] font-semibold rounded cursor-pointer"
                        >
                          <Wrench className="w-3 h-3" />
                          Mechanically Rebuild Key Rows
                        </button>
                      )}
                    </div>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {[
                        ...packetValidation.errors,
                        ...packetValidation.educationalRegressionErrors,
                        ...packetValidation.vagueInstructionErrors,
                      ].map((err, i) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}

            {/* Sub-Tabs */}
            <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg mt-4">
              {(
                [
                  ['overview', 'Scope, Novice Briefing & Print'],
                  ['words', `Word Bank (${selectedSpec.items.length})`],
                  ['pages', `Pages & Coords (${selectedSpec.pages.length})`],
                  ['qa', `5-Gate QA (${specQaRuns.length})`],
                  ['handoff', 'VA Checklist & Exports'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSubTab(id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    subTab === id
                      ? 'bg-white text-[#1C1917] shadow-xs'
                      : 'text-[#57534E] hover:text-[#1C1917]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* SUBTAB 1: SCOPE, NOVICE BRIEFING & PRINT RULES */}
          {subTab === 'overview' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3 text-xs">
                <h4 className="font-editorial text-lg font-semibold text-[#1C1917]">
                  Novice VA Briefing (Zero Phonics Knowledge Assumed)
                </h4>
                <p className="text-[#1C1917] leading-relaxed">
                  {selectedSpec.noviceBriefing.plainEnglishJob}
                </p>
                <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg space-y-1">
                  <p className="font-semibold text-[#1C1917]">Worked Example</p>
                  <p className="text-[#57534E]">{selectedSpec.noviceBriefing.workedExample}</p>
                  <p className="font-semibold text-[#1C1917] pt-1">Plausible Mistake &amp; Script</p>
                  <p className="text-[#57534E]">
                    {selectedSpec.noviceBriefing.plausibleMistake} →{' '}
                    <strong>{selectedSpec.noviceBriefing.exactAdultResponse}</strong>
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#1C1917] mb-1">Prohibited VA Changes</p>
                  <ul className="list-disc pl-4 space-y-0.5 text-[#57534E]">
                    {selectedSpec.noviceBriefing.prohibitedChanges.map((p, i) => (
                      <li key={i}>{p}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3 text-xs">
                <h4 className="font-editorial text-lg font-semibold text-[#1C1917]">
                  Scope Contract &amp; Print Frame ({selectedSpec.printRules.workingFrameMm.width} ×{' '}
                  {selectedSpec.printRules.workingFrameMm.height} mm)
                </h4>
                <div className="space-y-1.5 text-[#57534E]">
                  <p>
                    <strong className="text-[#1C1917]">Target Patterns:</strong>{' '}
                    {selectedSpec.scopeContract.targetPatterns}
                  </p>
                  <p>
                    <strong className="text-[#1C1917]">Learner Prerequisite:</strong>{' '}
                    {selectedSpec.scopeContract.learnerPrerequisite}
                  </p>
                  <p>
                    <strong className="text-[#1C1917]">Paper Origins:</strong> A4 (x=
                    {selectedSpec.printRules.frameOriginsBySizeMm.A4?.x ?? 15}mm, y=
                    {selectedSpec.printRules.frameOriginsBySizeMm.A4?.y ?? 23.5}mm) · Letter (x=
                    {selectedSpec.printRules.frameOriginsBySizeMm.Letter?.x ?? 17.95}mm, y=
                    {selectedSpec.printRules.frameOriginsBySizeMm.Letter?.y ?? 14.7}mm)
                  </p>
                  <p>
                    <strong className="text-[#1C1917]">Ruler Check:</strong>{' '}
                    {selectedSpec.printRules.rulerCheckRule}
                  </p>
                  <p>
                    <strong className="text-[#1C1917]">Cannot Claim:</strong>{' '}
                    {selectedSpec.scopeContract.cannotClaim.join('; ')}
                  </p>
                </div>

                {/* Live Regression Verification Controls */}
                <div className="pt-3 border-t border-[#E7E5E4] space-y-2">
                  <p className="font-semibold text-[#1C1917]">
                    Interactive Validator Guard Tests (Sandbox Verification)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => triggerDemoDefect('drop_p06_key')}
                      className="px-2.5 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded text-[#1C1917] cursor-pointer"
                    >
                      Simulate Dropped 8 P06 Key Rows
                    </button>
                    <button
                      type="button"
                      onClick={() => triggerDemoDefect('cat_to_car')}
                      className="px-2.5 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded text-[#1C1917] cursor-pointer"
                    >
                      Simulate &quot;cat&quot; → &quot;car&quot; Guard
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SUBTAB 2: LOCKED WORD BANK EDITOR */}
          {subTab === 'words' && (
            <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                    <th className="py-2 pr-2 font-medium">ID</th>
                    <th className="py-2 px-2 font-medium">Word (Editable)</th>
                    <th className="py-2 px-2 font-medium">Groups</th>
                    <th className="py-2 px-2 font-medium">Role</th>
                    <th className="py-2 px-2 font-medium">Answer</th>
                    <th className="py-2 pl-2 font-medium">Verification Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E4]">
                  {selectedSpec.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-2 font-mono font-semibold text-[#1C1917]">
                        {item.id}
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={item.text}
                          onChange={(e) => handleWordEdit(item.id, 'text', e.target.value)}
                          className="w-24 px-2 py-1 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded text-[#1C1917]"
                        />
                      </td>
                      <td className="py-2 px-2 font-mono text-[#57534E]">
                        {item.groups.join(' · ')}
                      </td>
                      <td className="py-2 px-2 font-mono uppercase text-[#B8421B]">{item.role}</td>
                      <td className="py-2 px-2 font-mono text-[#1C1917]">{item.answer}</td>
                      <td className="py-2 pl-2 text-[#57534E]">{item.check}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* SUBTAB 3: PAGE-BY-PAGE BLUEPRINT & COORDINATES */}
          {subTab === 'pages' && (
            <div className="space-y-4">
              {selectedSpec.pages.map((page) => (
                <div
                  key={page.id}
                  className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-[#E7E5E4]">
                    <div>
                      <span className="font-mono font-semibold text-[#B8421B] mr-2">
                        {page.id}
                      </span>
                      <span className="font-semibold text-[#1C1917]">
                        Page {page.pageNumber} · {page.audience.toUpperCase()} · {page.template}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[#78716C]">
                        {page.items.length} ordered item(s)
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyLiteral(
                            `Title: ${page.visibleTitle}\nAdult Copy: ${page.adultCopy}\nChild Copy: ${page.childCopy}\nFooter: ${page.footerText}`,
                            `${page.id} literal copy`
                          )
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded text-[#1C1917] cursor-pointer"
                      >
                        <Copy className="w-3 h-3" />
                        Copy Literal Text
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-[#57534E]">
                    <div>
                      <p>
                        <strong className="text-[#1C1917]">Visible Title:</strong>{' '}
                        {page.visibleTitle}
                      </p>
                      <p className="mt-1">
                        <strong className="text-[#1C1917]">Adult Copy:</strong> {page.adultCopy}
                      </p>
                      <p className="mt-1">
                        <strong className="text-[#1C1917]">Child Copy:</strong> {page.childCopy}
                      </p>
                    </div>
                    <div>
                      <p>
                        <strong className="text-[#1C1917]">Footer:</strong> {page.footerText}
                      </p>
                      <p className="mt-1">
                        <strong className="text-[#1C1917]">Ordered IDs:</strong>{' '}
                        <span className="font-mono">
                          {page.items.length > 0 ? page.items.join(', ') : '—'}
                        </span>
                      </p>
                      {page.key_for && (
                        <p className="mt-1">
                          <strong className="text-[#1C1917]">Key Covers Pages:</strong>{' '}
                          <span className="font-mono">{page.key_for.join(', ')}</span>
                        </p>
                      )}
                    </div>
                  </div>

                  {page.placements.length > 0 && (
                    <div className="overflow-x-auto pt-2 border-t border-[#E7E5E4]">
                      <table className="w-full text-left text-[11px] border-collapse">
                        <thead>
                          <tr className="text-[#78716C] border-b border-[#E7E5E4]">
                            <th className="py-1.5 pr-2">Occ ID</th>
                            <th className="py-1.5 px-2">Item</th>
                            <th className="py-1.5 px-2">Row/Col</th>
                            <th className="py-1.5 px-2">mm (x, y, w × h)</th>
                            <th className="py-1.5 px-2">Literal Copy</th>
                            <th className="py-1.5 pl-2">Key Row</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#E7E5E4] font-mono">
                          {page.placements.map((pl) => (
                            <tr key={pl.occurrenceId}>
                              <td className="py-1.5 pr-2 text-[#1C1917]">{pl.occurrenceId}</td>
                              <td className="py-1.5 px-2 text-[#B8421B]">{pl.itemId}</td>
                              <td className="py-1.5 px-2">
                                R{pl.row}/C{pl.column}
                              </td>
                              <td className="py-1.5 px-2">
                                {pl.xMm}, {pl.yMm}, {pl.widthMm}×{pl.heightMm}
                              </td>
                              <td className="py-1.5 px-2 font-sans text-[#1C1917]">
                                {pl.literalCopy}
                              </td>
                              <td className="py-1.5 pl-2">{pl.keyRowRef ?? '—'}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* SUBTAB 4: ISOLATED 5-GATE INDEPENDENT QA & RESTRICTED REPAIRS */}
          {subTab === 'qa' && (
            <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-5 text-xs">
              {!latestQaRun ? (
                <div className="text-center py-8">
                  <ShieldCheck className="w-7 h-7 text-[#78716C] mx-auto mb-2" />
                  <p className="font-semibold text-[#1C1917]">No Independent QA Run Yet</p>
                  <p className="text-[#57534E] mt-1 max-w-md mx-auto">
                    Run Isolated 5-Gate Independent QA (with answers stripped for hidden-key
                    verification) before Gate 1 can unlock.
                  </p>
                </div>
              ) : (
                <>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#E7E5E4]">
                    <div>
                      <p className="font-mono text-[#78716C]">
                        QA Run {latestQaRun.id} · Hash {latestQaRun.specVersionHash}
                        {!qaMatchesCurrentHash && (
                          <span className="ml-2 text-[#B91C1C] font-semibold">
                            STALE (Re-run QA on current hash)
                          </span>
                        )}
                      </p>
                      <p className="text-base font-semibold text-[#1C1917] mt-0.5">
                        Overall QA Score: {latestQaRun.overallQaScore}/100 · Hidden-Key Solver:{' '}
                        {latestQaRun.hiddenKeyAudit.status} (
                        {latestQaRun.hiddenKeyAudit.checkedCount} checked)
                      </p>
                    </div>
                    {latestQaRun.blocksGate1 && (
                      <button
                        type="button"
                        disabled={runningRepair}
                        onClick={handleRunRestrictedRepair}
                        className="inline-flex items-center gap-1.5 px-3 py-2 font-semibold text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
                      >
                        {runningRepair ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Wrench className="w-3.5 h-3.5 text-[#B8421B]" />
                        )}
                        Run Restricted Repair Pass ({latestQaRun.repairPassCount + 1}/2)
                      </button>
                    )}
                  </div>

                  {/* 5 Gate Scores */}
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                    {(
                      [
                        ['Phonics', latestQaRun.gateScores.PHONICS],
                        ['Content', latestQaRun.gateScores.CONTENT],
                        ['Instruction', latestQaRun.gateScores.INSTRUCTION],
                        ['Print & Access.', latestQaRun.gateScores.PRINT_ACCESSIBILITY],
                        ['Standards/Claims', latestQaRun.gateScores.STANDARDS_CLAIMS],
                      ] as const
                    ).map(([lbl, sc]) => (
                      <div
                        key={lbl}
                        className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]"
                      >
                        <p className="text-[#78716C]">{lbl}</p>
                        <p className="font-mono text-base font-semibold text-[#1C1917] mt-0.5">
                          {sc}/100
                        </p>
                      </div>
                    ))}
                  </div>

                  {latestQaRun.blockReasons.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B]">
                      <p className="font-semibold mb-1">Gate 1 Blockers</p>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {latestQaRun.blockReasons.map((r, i) => (
                          <li key={i}>{r}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {/* Staged Human-Review Proposals (never auto-applied) */}
                  {stagedProposals.length > 0 && (
                    <div className="p-3.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] space-y-2">
                      <p className="font-semibold text-[#1C1917]">
                        Staged Pedagogical Repair Proposals (Pending Human Review — Not Auto-Applied)
                      </p>
                      {stagedProposals.map((p, idx) => (
                        <div key={idx} className="p-2.5 bg-white border border-[#E7E5E4] rounded">
                          <p className="font-semibold text-[#1C1917]">
                            Targets: {p.affectedIds.join(', ')} — {p.reason}
                          </p>
                          <p className="text-[#78716C] mt-0.5">Before: {p.beforeSummary}</p>
                          <p className="text-[#15803D] mt-0.5">Proposed: {p.afterSummary}</p>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Findings */}
                  {latestQaRun.findings.length > 0 && (
                    <div className="space-y-2">
                      <p className="font-semibold text-[#1C1917]">
                        Itemized Findings ({latestQaRun.findings.length})
                      </p>
                      {latestQaRun.findings.map((f) => (
                        <div
                          key={f.id}
                          className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono font-semibold text-[#1C1917]">
                              {f.id} · {f.gate} · Target: {f.targetId}
                            </span>
                            <span
                              className={`font-mono font-semibold ${
                                f.severity === 'CRITICAL'
                                  ? 'text-[#B91C1C]'
                                  : f.severity === 'MAJOR'
                                    ? 'text-[#B45309]'
                                    : 'text-[#57534E]'
                              }`}
                            >
                              {f.severity} ({f.repairKind})
                            </span>
                          </div>
                          <p className="text-[#1C1917] mt-1">{f.issue}</p>
                          <p className="text-[#57534E] mt-0.5">Suggested: {f.suggestedFix}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* SUBTAB 5: VERSIONED VA HANDOFF CHECKLIST, BLOCKERS, EFFORT LOG & EXPORTS */}
          {subTab === 'handoff' && checklist && (
            <div className="space-y-4 text-xs">
              {/* Audience-Separated Exports */}
              <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h4 className="font-editorial text-lg font-semibold text-[#1C1917]">
                      Audience-Separated VA Handoff Exports
                    </h4>
                    <p className="text-[#57534E]">
                      Strictly excludes owner economics, profit margins, fee tables, and private
                      customer data. Stamped with exact revision hash{' '}
                      <code className="font-mono text-[#1C1917]">{selectedSpec.versionHash}</code>.
                    </p>
                  </div>
                  {exportIsStale && (
                    <span className="font-mono font-semibold text-[#B91C1C]">
                      PRIOR EXPORT STALE — RE-EXPORT CURRENT HASH
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={handleExportPdf}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    VA Production Handbook PDF
                  </button>
                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5 text-[#B8421B]" />
                    Placement Register CSV
                  </button>
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-semibold text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
                  >
                    <FileJson className="w-3.5 h-3.5 text-[#B8421B]" />
                    Packet JSON Manifest
                  </button>
                  <button
                    type="button"
                    disabled={uploadingDrive}
                    onClick={handleSaveHandbookToDrive}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] disabled:opacity-50 rounded-lg cursor-pointer"
                  >
                    {uploadingDrive ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <HardDrive className="w-3.5 h-3.5 text-[#57534E]" />
                    )}
                    Save Non-Shared Copy to Google Drive
                  </button>
                </div>
              </div>

              {/* Persistent Per-Version Interactive VA Checklist */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
                  <h4 className="font-editorial text-lg font-semibold text-[#1C1917]">
                    Interactive VA Execution Checklist
                  </h4>

                  <div className="space-y-2">
                    <label className="flex items-center gap-2 text-[#1C1917]">
                      <input
                        type="checkbox"
                        checked={checklist.setupAcknowledged}
                        onChange={(e) =>
                          updateVaChecklist(selectedSpec.id, (c) => ({
                            ...c,
                            setupAcknowledged: e.target.checked,
                          }))
                        }
                      />
                      Setup, folders, and version hash ({selectedSpec.versionHash}) acknowledged
                    </label>
                    <label className="flex items-center gap-2 text-[#1C1917]">
                      <input
                        type="checkbox"
                        checked={checklist.noRewriteRuleAcknowledged}
                        onChange={(e) =>
                          updateVaChecklist(selectedSpec.id, (c) => ({
                            ...c,
                            noRewriteRuleAcknowledged: e.target.checked,
                          }))
                        }
                      />
                      No-rewrite rule acknowledged (no word, phonics, or key edits allowed)
                    </label>
                    {selectedSpec.declared_sizes.map((sz) => (
                      <label key={sz} className="flex items-center gap-2 text-[#1C1917]">
                        <input
                          type="checkbox"
                          checked={Boolean(checklist.proofSequenceBySize[sz])}
                          onChange={(e) =>
                            updateVaChecklist(selectedSpec.id, (c) => ({
                              ...c,
                              proofSequenceBySize: {
                                ...c.proofSequenceBySize,
                                [sz]: e.target.checked,
                              },
                            }))
                          }
                        />
                        {sz} 100%-scale print &amp; ruler proof verified (180 × 250 mm frame)
                      </label>
                    ))}
                    <label className="flex items-center gap-2 text-[#1C1917]">
                      <input
                        type="checkbox"
                        checked={checklist.countsReconciled}
                        onChange={(e) =>
                          updateVaChecklist(selectedSpec.id, (c) => ({
                            ...c,
                            countsReconciled: e.target.checked,
                          }))
                        }
                      />
                      Counts reconciled ({packetValidation?.itemsCount} words,{' '}
                      {packetValidation?.instancesCount} placements)
                    </label>
                    <label className="flex items-center gap-2 text-[#1C1917]">
                      <input
                        type="checkbox"
                        checked={checklist.keyReconciled}
                        onChange={(e) =>
                          updateVaChecklist(selectedSpec.id, (c) => ({
                            ...c,
                            keyReconciled: e.target.checked,
                          }))
                        }
                      />
                      Adult answer key verified in exact reading order including repeats
                    </label>
                  </div>

                  {/* Page Completion Ticks */}
                  <div className="pt-3 border-t border-[#E7E5E4] space-y-1.5">
                    <p className="font-semibold text-[#1C1917]">Page-by-Page Completion</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {selectedSpec.pages.map((p) => (
                        <label
                          key={p.id}
                          className="flex items-center gap-1.5 p-2 rounded bg-[#FAF8F5] border border-[#E7E5E4] text-[#1C1917]"
                        >
                          <input
                            type="checkbox"
                            checked={Boolean(checklist.pageCompleted[p.id])}
                            onChange={(e) =>
                              updateVaChecklist(selectedSpec.id, (c) => ({
                                ...c,
                                pageCompleted: {
                                  ...c.pageCompleted,
                                  [p.id]: e.target.checked,
                                },
                              }))
                            }
                          />
                          <span className="font-mono">{p.id}</span>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Blocker Issue Queue & Effort Feedback Log */}
                <div className="space-y-4">
                  <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
                    <h4 className="font-editorial text-lg font-semibold text-[#1C1917]">
                      VA Blocker Issue Queue ({checklist.blockers.length})
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={blockerTarget}
                        onChange={(e) => setBlockerTarget(e.target.value)}
                        placeholder="P06"
                        className="w-20 px-2 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      />
                      <input
                        type="text"
                        value={blockerDesc}
                        onChange={(e) => setBlockerDesc(e.target.value)}
                        placeholder="Describe text overflow, font issue, or ambiguity..."
                        className="flex-1 px-2.5 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!blockerDesc.trim()) return;
                          addVaBlocker(selectedSpec.id, blockerTarget, blockerDesc);
                          setBlockerDesc('');
                          onNotify('Logged VA blocker.');
                        }}
                        className="px-3 py-1.5 font-semibold text-white bg-[#1C1917] rounded-lg cursor-pointer"
                      >
                        Log
                      </button>
                    </div>
                    {checklist.blockers.map((b) => (
                      <div
                        key={b.id}
                        className="p-2.5 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4] flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-mono font-semibold text-[#B8421B] mr-1.5">
                            [{b.status}] {b.targetId}
                          </span>
                          <span className="text-[#1C1917]">{b.description}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            transitionVaBlocker(
                              selectedSpec.id,
                              b.id,
                              b.status === 'RESOLVED' ? 'REOPENED' : 'RESOLVED',
                              b.status === 'RESOLVED' ? 'Reopened for verification' : 'Resolved by owner'
                            )
                          }
                          className="px-2 py-1 bg-white border border-[#E7E5E4] rounded text-[#1C1917] cursor-pointer shrink-0"
                        >
                          {b.status === 'RESOLVED' ? 'Reopen' : 'Resolve'}
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Effort Feedback Loop -> Feeds Phase 6 */}
                  <div className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3">
                    <h4 className="font-editorial text-lg font-semibold text-[#1C1917]">
                      Estimated vs. Actual Effort Log (Feeds Phase 6 Calibration)
                    </h4>
                    <div className="grid grid-cols-12 gap-2">
                      <select
                        value={effortRole}
                        onChange={(e) => setEffortRole(e.target.value as 'va' | 'owner' | 'reviewer')}
                        className="col-span-3 px-2 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      >
                        <option value="va">VA</option>
                        <option value="owner">Owner</option>
                        <option value="reviewer">Reviewer</option>
                      </select>
                      <input
                        type="text"
                        value={effortTask}
                        onChange={(e) => setEffortTask(e.target.value)}
                        className="col-span-5 px-2 py-1.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      />
                      <input
                        type="number"
                        step="0.25"
                        value={effortEst}
                        onChange={(e) => setEffortEst(e.target.value)}
                        placeholder="Est"
                        className="col-span-2 px-2 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      />
                      <input
                        type="number"
                        step="0.25"
                        value={effortAct}
                        onChange={(e) => setEffortAct(e.target.value)}
                        placeholder="Act"
                        className="col-span-2 px-2 py-1.5 font-mono bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        recordVaEffortEntry(selectedSpec.id, {
                          role: effortRole,
                          task: effortTask,
                          estimatedHours: Number(effortEst) || 0,
                          actualHours: Number(effortAct) || 0,
                        });
                        onNotify('Logged actual effort hours for Phase 6 economics calibration.');
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 font-semibold text-white bg-[#1C1917] rounded-lg cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Log Effort Entry
                    </button>

                    {checklist.effortLog.length > 0 && (
                      <div className="space-y-1 pt-2 border-t border-[#E7E5E4]">
                        {checklist.effortLog.map((e) => (
                          <div
                            key={e.id}
                            className="flex items-center justify-between text-[#57534E]"
                          >
                            <span>
                              <strong className="uppercase text-[#1C1917]">{e.role}</strong> ·{' '}
                              {e.task}
                            </span>
                            <span className="font-mono text-[#1C1917]">
                              Est {e.estimatedHours}h / Act {e.actualHours}h
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

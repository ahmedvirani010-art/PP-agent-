import React, { useState } from 'react';
import { FlaskConical, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import {
  type EvidenceType,
  type ExperimentRecord,
  type ExperimentStatus,
  formatFirestoreDate,
  PHONICS_FAMILIES,
  type PolicyWatchState,
  type ProductMaster,
  type RefreshCadence,
  type ResearchEntry,
  type ResearchEntryType,
} from '../types/phonics';
import {
  createExperimentRecord,
  createResearchEntry,
  deleteResearchEntry,
  updateExperimentRecord,
} from '../lib/studioStore';
import { PolicyWatchPanel } from './PolicyWatchBar';

interface ResearchViewProps {
  research: ResearchEntry[];
  experiments: ExperimentRecord[];
  products: ProductMaster[];
  policyWatch: PolicyWatchState;
  checkingPolicies: boolean;
  onRunPolicyCheck: () => Promise<void>;
  onAcknowledgePolicyCheck: (checkId: string, notes?: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function ResearchView({
  research,
  experiments,
  products,
  policyWatch,
  checkingPolicies,
  onRunPolicyCheck,
  onAcknowledgePolicyCheck,
  onNotify,
}: ResearchViewProps) {
  const [activeTab, setActiveTab] = useState<'research' | 'feedback' | 'experiments' | 'policy'>('research');
  const hasPendingPolicyChange = Boolean(policyWatch.pendingCheckId);

  // Research entry form
  const [entryType, setEntryType] = useState<ResearchEntryType>('COMPETITOR');
  const [family, setFamily] = useState<string>(PHONICS_FAMILIES[0]);
  const [title, setTitle] = useState('');
  const [source, setSource] = useState('Etsy');
  const [evidenceType, setEvidenceType] = useState<EvidenceType>('OBSERVED');
  const [refreshCadence, setRefreshCadence] = useState<RefreshCadence>('MONTHLY');
  const [summary, setSummary] = useState('');
  const [savingResearch, setSavingResearch] = useState(false);

  // Raw customer review -> AI Feedback Intelligence
  const [rawFeedback, setRawFeedback] = useState('');
  const [feedbackFamily, setFeedbackFamily] = useState<string>(PHONICS_FAMILIES[0]);
  const [feedbackSource, setFeedbackSource] = useState('Etsy Customer Review');
  const [analyzingFeedback, setAnalyzingFeedback] = useState(false);

  // New Experiment form
  const [expProductId, setExpProductId] = useState(products[0]?.id || '');
  const [expCode, setExpCode] = useState('PP-EXP-001');
  const [expHypothesis, setExpHypothesis] = useState('');
  const [expVariable, setExpVariable] = useState('Thumbnail only');
  const [expBaseline, setExpBaseline] = useState('');
  const [expTarget, setExpTarget] = useState('');
  const [expSuccessThreshold, setExpSuccessThreshold] = useState(
    'Hold >=14 days with >=100 visits and beat target metric by >=10%.'
  );
  const [expStopRule, setExpStopRule] = useState(
    'Stop early and revert if CTR or CVR drops >15% vs baseline after 7 days.'
  );
  const [expSingleVarConfirmed, setExpSingleVarConfirmed] = useState(true);
  const [expResultNotes, setExpResultNotes] = useState<Record<string, string>>({});
  const [expVerdicts, setExpVerdicts] = useState<
    Record<string, 'PENDING' | 'WIN' | 'INCONCLUSIVE' | 'LOSS'>
  >({});

  const handleSaveResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !summary.trim()) {
      onNotify('Enter a title and summary for the research entry.', 'error');
      return;
    }
    setSavingResearch(true);
    try {
      await createResearchEntry({
        entryType,
        family,
        title: title.trim(),
        source: source.trim() || 'Etsy',
        evidenceType,
        summary: summary.trim(),
        refreshCadence,
        lastVerifiedDate: new Date().toISOString().slice(0, 10),
      });
      setTitle('');
      setSummary('');
      onNotify('Saved to Shared Research Store (automatically reused by AI Etsy Reviews).');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save research note.', 'error');
    } finally {
      setSavingResearch(false);
    }
  };

  const handleAnalyzeFeedback = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rawFeedback.trim()) {
      onNotify('Paste customer review text first.', 'error');
      return;
    }
    setAnalyzingFeedback(true);
    try {
      const res = await fetch('/api/feedback-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rawFeedback,
          family: feedbackFamily,
          source: feedbackSource,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Feedback analysis failed.');

      await createResearchEntry({
        entryType: 'FEEDBACK',
        family: feedbackFamily,
        title: data.title || 'Customer Feedback Insight',
        source: feedbackSource,
        evidenceType: 'OBSERVED',
        summary: `${data.summary}\n\nOpportunity: ${data.recommendedOpportunity}`,
        structuredData: {
          feedbackType: data.feedbackType || 'PRODUCT GAP',
          skill: data.skill || 'GENERAL',
          request: data.request || '',
          recommendedOpportunity: data.recommendedOpportunity || '',
        },
        refreshCadence: 'WEEKLY',
        lastVerifiedDate: new Date().toISOString().slice(0, 10),
      });
      setRawFeedback('');
      setActiveTab('research');
      onNotify(`Structured feedback saved (${data.feedbackType} · ${data.skill}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to structure feedback.', 'error');
    } finally {
      setAnalyzingFeedback(false);
    }
  };

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === (expProductId || products[0]?.id));
    if (!prod) {
      onNotify('Create a Product Master record before logging an experiment.', 'error');
      return;
    }
    if (!expHypothesis.trim()) {
      onNotify('Enter a clear single-variable hypothesis.', 'error');
      return;
    }
    if (!expSingleVarConfirmed) {
      onNotify('Confirm only one listing variable is changing before logging an A/B test.', 'error');
      return;
    }
    try {
      await createExperimentRecord({
        experimentCode: expCode,
        productId: prod.id,
        productName: prod.name,
        hypothesis: expHypothesis.trim(),
        variable: expVariable.trim() || 'Thumbnail only',
        baselineMetric: expBaseline.trim() || 'Baseline TBD',
        targetMetric: expTarget.trim() || 'Target TBD',
        successThreshold: expSuccessThreshold.trim() || undefined,
        stopRule: expStopRule.trim() || undefined,
        singleVariableConfirmed: expSingleVarConfirmed,
        status: 'PROPOSED',
      });
      setExpHypothesis('');
      setExpBaseline('');
      setExpTarget('');
      onNotify(`Logged controlled experiment ${expCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create experiment.', 'error');
    }
  };

  const handleUpdateExpStatus = async (exp: ExperimentRecord, nextStatus: ExperimentStatus) => {
    try {
      const verdict =
        nextStatus === 'COMPLETED'
          ? expVerdicts[exp.id] ?? exp.outcomeVerdict ?? 'INCONCLUSIVE'
          : nextStatus === 'CANCELLED'
            ? 'LOSS'
            : exp.outcomeVerdict ?? 'PENDING';
      await updateExperimentRecord(
        exp.id,
        nextStatus,
        expResultNotes[exp.id] ?? exp.resultSummary ?? '',
        verdict
      );
      onNotify(`Updated ${exp.experimentCode} to ${nextStatus}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update experiment.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <p className="text-xs font-medium text-[#B8421B] mb-1">
            Minimum-Duplication Rule · Research Once, Reuse Everywhere
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#1C1917] tracking-tight">
            Shared Research &amp; Experiments
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Store competitor patterns, structured customer reviews, keyword notes, and single-variable
            Etsy experiments centrally so AI Etsy Reviews automatically draw on institutional memory.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('research')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              activeTab === 'research'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Research Store ({research.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('feedback')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              activeTab === 'feedback'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            AI Feedback Extractor
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('experiments')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              activeTab === 'experiments'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Experiments ({experiments.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('policy')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
              activeTab === 'policy'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <span>Policy Watch</span>
            {hasPendingPolicyChange && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-[#B45309]"
                aria-label="Policy updates awaiting review"
              />
            )}
          </button>
        </div>
      </div>

      {/* Tab 1: Shared Research Store */}
      {activeTab === 'research' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleSaveResearch}
            className="lg:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
              Add Reusable Intelligence
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Entry Type</label>
                <select
                  value={entryType}
                  onChange={(e) => setEntryType(e.target.value as ResearchEntryType)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                >
                  <option value="COMPETITOR">Competitor Observation</option>
                  <option value="KEYWORD_NOTE">Keyword / Search Note</option>
                  <option value="FEEDBACK">Customer Feedback</option>
                  <option value="STANDARDS_NOTE">Standards Reference</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Phonics Family</label>
                <select
                  value={family}
                  onChange={(e) => setFamily(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                >
                  {PHONICS_FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., Top Etsy CVC packs emphasize no-prep answer keys"
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Source</label>
                <input
                  type="text"
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="Etsy / TPT"
                  className="w-full px-2.5 py-1.5 text-xs border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Evidence</label>
                <select
                  value={evidenceType}
                  onChange={(e) => setEvidenceType(e.target.value as EvidenceType)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                >
                  <option value="OBSERVED">Observed</option>
                  <option value="INFERENCE">Inference</option>
                  <option value="UNKNOWN">Unknown</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Freshness</label>
                <select
                  value={refreshCadence}
                  onChange={(e) => setRefreshCadence(e.target.value as RefreshCadence)}
                  className="w-full px-2.5 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                >
                  <option value="WEEKLY">Weekly</option>
                  <option value="MONTHLY">Monthly</option>
                  <option value="PERIODIC">Periodic</option>
                  <option value="VERSION_CHANGE">Version Change</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Observation / Insight</label>
              <textarea
                rows={4}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Capture exact competitor pricing, bundle framing, thumbnail conventions, or buyer language…"
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <button
              type="submit"
              disabled={savingResearch}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {savingResearch ? 'Saving…' : 'Save to Shared Research Store'}
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-4">
              Stored Intelligence Registry
            </h2>
            {research.length === 0 ? (
              <p className="text-sm text-[#57534E] py-6">
                No shared research notes yet. Add competitor observations, Etsy buyer language, or
                run the AI Feedback Extractor to populate institutional memory.
              </p>
            ) : (
              <ul className="divide-y divide-[#E7E5E4]">
                {research.map((entry) => (
                  <li key={entry.id} className="py-4 first:pt-1 last:pb-1">
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5 mb-1">
                          <span className="font-semibold text-[#B8421B]">{entry.entryType}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.family}</span>
                          <span aria-hidden="true">·</span>
                          <span>{entry.source}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono">{entry.evidenceType}</span>
                          <span aria-hidden="true">·</span>
                          <span>
                            Verified {entry.lastVerifiedDate || formatFirestoreDate(entry.updatedAt)}{' '}
                            ({entry.refreshCadence.toLowerCase()})
                          </span>
                        </div>
                        <p className="text-sm font-semibold text-[#1C1917]">{entry.title}</p>
                        <p className="text-xs text-[#57534E] mt-1 whitespace-pre-wrap leading-relaxed">
                          {entry.summary}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          deleteResearchEntry(entry.id).then(() =>
                            onNotify('Removed research entry.')
                          )
                        }
                        className="p-1.5 text-[#78716C] hover:text-[#B91C1C] cursor-pointer shrink-0"
                        aria-label="Delete research entry"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: AI Feedback Extractor */}
      {activeTab === 'feedback' && (
        <form
          onSubmit={handleAnalyzeFeedback}
          className="max-w-2xl bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4"
        >
          <div>
            <p className="text-xs font-medium text-[#B8421B] mb-1">Layer 12 · Feedback Intelligence</p>
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              Convert Customer Reviews into Structured Product Intelligence
            </h2>
            <p className="text-xs text-[#57534E] mt-1">
              Paste raw Etsy reviews or teacher messages. AI extracts structured Type, Phonics
              Skill, Request, and Opportunity ideas and stores them cleanly in your Research Store.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Phonics Family</label>
              <select
                value={feedbackFamily}
                onChange={(e) => setFeedbackFamily(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg"
              >
                {PHONICS_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Source</label>
              <input
                type="text"
                value={feedbackSource}
                onChange={(e) => setFeedbackSource(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs text-[#57534E] mb-1">Raw Customer Review / Message</label>
            <textarea
              rows={5}
              value={rawFeedback}
              onChange={(e) => setRawFeedback(e.target.value)}
              placeholder='e.g., "Great worksheets for my kindergarten group, I just wish there were more independent writing lines for spelling practice."'
              className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
            />
          </div>
          <button
            type="submit"
            disabled={analyzingFeedback}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer"
          >
            {analyzingFeedback ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Structuring Feedback…
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" />
                Extract &amp; Save Feedback Intelligence
              </>
            )}
          </button>
        </form>
      )}

      {/* Tab 3: Controlled Single-Variable Experiments */}
      {activeTab === 'experiments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateExperiment}
            className="lg:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4"
          >
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
              Log Controlled Etsy Experiment
            </h2>
            <p className="text-xs text-[#78716C]">
              Change one variable at a time so listing optimizations never create unmeasured churn.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Experiment ID</label>
                <input
                  type="text"
                  value={expCode}
                  onChange={(e) => setExpCode(e.target.value.toUpperCase())}
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Single Variable</label>
                <input
                  type="text"
                  value={expVariable}
                  onChange={(e) => setExpVariable(e.target.value)}
                  placeholder="Thumbnail only"
                  className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Target Product</label>
              <select
                value={expProductId || products[0]?.id || ''}
                onChange={(e) => setExpProductId(e.target.value)}
                disabled={products.length === 0}
                className="w-full px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg"
              >
                {products.length === 0 ? (
                  <option value="">Create a Product Master first</option>
                ) : (
                  products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.productCode} — {p.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Hypothesis</label>
              <textarea
                rows={2}
                value={expHypothesis}
                onChange={(e) => setExpHypothesis(e.target.value)}
                placeholder="Simpler high-contrast thumbnail increases Etsy search CTR."
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Baseline Metric</label>
                <input
                  type="text"
                  value={expBaseline}
                  onChange={(e) => setExpBaseline(e.target.value)}
                  placeholder="CTR 1.8%"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs text-[#57534E] mb-1">Target Metric</label>
                <input
                  type="text"
                  value={expTarget}
                  onChange={(e) => setExpTarget(e.target.value)}
                  placeholder="CTR 2.2%"
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Success Threshold</label>
              <input
                type="text"
                value={expSuccessThreshold}
                onChange={(e) => setExpSuccessThreshold(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs text-[#57534E] mb-1">Stop / Revert Rule</label>
              <input
                type="text"
                value={expStopRule}
                onChange={(e) => setExpStopRule(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-[#57534E]">
              <input
                type="checkbox"
                checked={expSingleVarConfirmed}
                onChange={(e) => setExpSingleVarConfirmed(e.target.checked)}
                className="mt-0.5"
              />
              <span>
                Single-variable isolation confirmed (title, tags, price, and other slots stay
                unchanged during test window).
              </span>
            </label>
            <button
              type="submit"
              disabled={products.length === 0}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Create Experiment
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-4">
              Active &amp; Completed Experiments
            </h2>
            {experiments.length === 0 ? (
              <p className="text-sm text-[#57534E] py-6">
                No Etsy experiments logged yet. Generate proposals during an AI Etsy Listing Review
                or log one on the left.
              </p>
            ) : (
              <div className="divide-y divide-[#E7E5E4]">
                {experiments.map((exp) => {
                  const isTerminal = exp.status === 'COMPLETED' || exp.status === 'CANCELLED';
                  return (
                    <div key={exp.id} className="py-4 first:pt-1 last:pb-1 space-y-2.5">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5">
                            <span className="font-mono font-semibold text-[#1C1917]">
                              {exp.experimentCode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{exp.productName}</span>
                            <span aria-hidden="true">·</span>
                            <span>Variable: {exp.variable}</span>
                            {exp.singleVariableConfirmed && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono text-[#15803D]">1-Var Isolated</span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-[#1C1917] mt-1">
                            {exp.hypothesis}
                          </p>
                          <p className="text-xs font-mono text-[#57534E] mt-1">
                            Baseline: {exp.baselineMetric} → Target: {exp.targetMetric}
                          </p>
                          {(exp.successThreshold || exp.stopRule) && (
                            <div className="text-[11px] text-[#78716C] mt-1 space-y-0.5">
                              {exp.successThreshold && <p>Success: {exp.successThreshold}</p>}
                              {exp.stopRule && <p>Stop rule: {exp.stopRule}</p>}
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span
                            className={`block text-xs font-mono font-semibold ${
                              exp.status === 'COMPLETED'
                                ? 'text-[#15803D]'
                                : exp.status === 'RUNNING'
                                  ? 'text-[#B8421B]'
                                  : 'text-[#78716C]'
                            }`}
                          >
                            {exp.status}
                          </span>
                          {exp.outcomeVerdict && exp.outcomeVerdict !== 'PENDING' && (
                            <span className="block text-[11px] font-mono text-[#57534E] mt-0.5">
                              {exp.outcomeVerdict}
                            </span>
                          )}
                        </div>
                      </div>

                      {!isTerminal ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={expResultNotes[exp.id] ?? exp.resultSummary ?? ''}
                            onChange={(e) =>
                              setExpResultNotes((prev) => ({ ...prev, [exp.id]: e.target.value }))
                            }
                            placeholder="Observed result note…"
                            className="flex-1 min-w-[160px] px-2.5 py-1.5 text-xs border border-[#E7E5E4] rounded-lg"
                          />
                          <select
                            value={expVerdicts[exp.id] ?? exp.outcomeVerdict ?? 'INCONCLUSIVE'}
                            onChange={(e) =>
                              setExpVerdicts((prev) => ({
                                ...prev,
                                [exp.id]: e.target.value as
                                  | 'PENDING'
                                  | 'WIN'
                                  | 'INCONCLUSIVE'
                                  | 'LOSS',
                              }))
                            }
                            aria-label="Experiment outcome verdict"
                            className="px-2 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                          >
                            <option value="WIN">Verdict: WIN</option>
                            <option value="INCONCLUSIVE">Verdict: INCONCLUSIVE</option>
                            <option value="LOSS">Verdict: LOSS (Revert)</option>
                          </select>
                          {exp.status === 'PROPOSED' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateExpStatus(exp, 'RUNNING')}
                              className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#B8421B] rounded-lg cursor-pointer"
                            >
                              Start Test
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUpdateExpStatus(exp, 'COMPLETED')}
                            className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#15803D] rounded-lg cursor-pointer"
                          >
                            Complete
                          </button>
                          <button
                            type="button"
                            onClick={() => handleUpdateExpStatus(exp, 'CANCELLED')}
                            className="px-2.5 py-1.5 text-xs font-medium text-[#57534E] border border-[#E7E5E4] rounded-lg cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        exp.resultSummary && (
                          <p className="text-xs text-[#57534E]">Result: {exp.resultSummary}</p>
                        )
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 4: Monthly Etsy Policy Watch */}
      {activeTab === 'policy' && (
        <PolicyWatchPanel
          policyWatch={policyWatch}
          checking={checkingPolicies}
          onRunCheck={onRunPolicyCheck}
          onAcknowledge={onAcknowledgePolicyCheck}
        />
      )}
    </div>
  );
}

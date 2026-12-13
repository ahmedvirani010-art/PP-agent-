import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  CheckCircle2,
  FlaskConical,
  Plus,
  TrendingUp,
} from 'lucide-react';
import type {
  ApprovalItem,
  ExperimentRecord,
  ExperimentStatus,
  MetricSnapshot,
  ProductMaster,
  StudioEconomicsProfile,
} from '../types/phonics';
import {
  addMetricSnapshot,
  createExperimentRecord,
  updateExperimentRecord,
} from '../lib/studioStore';
import { formatV4ScoreDisplay } from '../lib/etsyV4Engine';

interface PerformanceViewProps {
  products: ProductMaster[];
  metricsByProduct: Record<string, MetricSnapshot[]>;
  experiments: ExperimentRecord[];
  approvals: ApprovalItem[];
  studioEconomics: StudioEconomicsProfile;
  onOpenProduct: (productId: string) => void;
  onReviewProduct: (productId: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function PerformanceView({
  products,
  metricsByProduct,
  experiments,
  approvals,
  studioEconomics,
  onOpenProduct,
  onReviewProduct,
  onNotify,
}: PerformanceViewProps) {
  const [subTab, setSubTab] = useState<'sales' | 'experiments' | 'changes'>('sales');

  // Quick metric logging form
  const [metricProductId, setMetricProductId] = useState(products[0]?.id || '');
  const [periodLabel, setPeriodLabel] = useState(
    new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' })
  );
  const [views, setViews] = useState('');
  const [clicks, setClicks] = useState('');
  const [favorites, setFavorites] = useState('');
  const [orders, setOrders] = useState('');
  const [revenue, setRevenue] = useState('');
  const [savingMetric, setSavingMetric] = useState(false);

  // Experiment creation form
  const [expProductId, setExpProductId] = useState(products[0]?.id || '');
  const [expCode, setExpCode] = useState(`PP-EXP-${String(experiments.length + 1).padStart(3, '0')}`);
  const [expHypothesis, setExpHypothesis] = useState('');
  const [expVariable, setExpVariable] = useState('First thumbnail only');
  const [expBaseline, setExpBaseline] = useState('');
  const [expTarget, setExpTarget] = useState('');
  const [expSuccessThreshold, setExpSuccessThreshold] = useState(
    'Hold >=14 days with >=100 visits and beat target metric by >=10%.'
  );
  const [expStopRule, setExpStopRule] = useState(
    'Revert after 7-14 days if CTR or conversion drops >15% vs baseline.'
  );
  const [expSingleVar, setExpSingleVar] = useState(true);
  const [expNotes, setExpNotes] = useState<Record<string, string>>({});
  const [expVerdicts, setExpVerdicts] = useState<
    Record<string, 'PENDING' | 'WIN' | 'INCONCLUSIVE' | 'LOSS'>
  >({});

  const productMetricsSummary = useMemo(() => {
    return products.map((p) => {
      const list = metricsByProduct[p.id] ?? [];
      const latest = list[0] ?? null;
      const prior = list[1] ?? null;
      const revDelta =
        latest && prior ? Number((latest.revenue - prior.revenue).toFixed(2)) : null;
      return { product: p, latest, prior, revDelta, snapshotCount: list.length };
    });
  }, [products, metricsByProduct]);

  const totalLatestRevenue = useMemo(
    () =>
      Number(
        productMetricsSummary
          .reduce((sum, row) => sum + (row.latest?.revenue ?? 0), 0)
          .toFixed(2)
      ),
    [productMetricsSummary]
  );

  const totalLatestOrders = useMemo(
    () => productMetricsSummary.reduce((sum, row) => sum + (row.latest?.orders ?? 0), 0),
    [productMetricsSummary]
  );

  const totalLatestViews = useMemo(
    () => productMetricsSummary.reduce((sum, row) => sum + (row.latest?.views ?? 0), 0),
    [productMetricsSummary]
  );

  const blendedCvr = totalLatestViews > 0 ? (totalLatestOrders / totalLatestViews) * 100 : null;
  const targetPct =
    studioEconomics.monthlyContributionTarget > 0
      ? Math.min(999, Math.round((totalLatestRevenue / studioEconomics.monthlyContributionTarget) * 100))
      : 0;

  const approvedChanges = useMemo(
    () => approvals.filter((a) => a.status === 'APPROVED'),
    [approvals]
  );

  const handleLogMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    const pid = metricProductId || products[0]?.id;
    if (!pid) {
      onNotify('Add a product first before logging sales metrics.', 'error');
      return;
    }
    const v = Math.max(0, Number(views) || 0);
    const o = Math.max(0, Number(orders) || 0);
    const rev = Math.max(0, Number(revenue) || 0);
    setSavingMetric(true);
    try {
      const c = Math.max(0, Number(clicks) || 0);
      await addMetricSnapshot(pid, {
        channel: 'Etsy',
        periodLabel: periodLabel.trim() || 'Current period',
        views: v,
        clicks: c,
        ctr: v > 0 ? Number(((c / v) * 100).toFixed(2)) : 0,
        favorites: Math.max(0, Number(favorites) || 0),
        orders: o,
        conversionRate: v > 0 ? Number(((o / v) * 100).toFixed(2)) : 0,
        revenue: rev,
        reviewsCount: 0,
        avgRating: 0,
        notes: 'Logged from Performance workspace.',
      });
      setViews('');
      setClicks('');
      setFavorites('');
      setOrders('');
      setRevenue('');
      onNotify('Saved sales snapshot to product history.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save snapshot.', 'error');
    } finally {
      setSavingMetric(false);
    }
  };

  const handleCreateExperiment = async (e: React.FormEvent) => {
    e.preventDefault();
    const prod = products.find((p) => p.id === (expProductId || products[0]?.id));
    if (!prod) {
      onNotify('Add a product first before logging an experiment.', 'error');
      return;
    }
    if (!expHypothesis.trim()) {
      onNotify('Enter what you expect this change to improve.', 'error');
      return;
    }
    if (!expSingleVar) {
      onNotify('Confirm only one variable is changing so results stay trustworthy.', 'error');
      return;
    }
    try {
      await createExperimentRecord({
        experimentCode: expCode.trim() || `PP-EXP-${experiments.length + 1}`,
        productId: prod.id,
        productName: prod.name,
        hypothesis: expHypothesis.trim(),
        variable: expVariable.trim() || 'Thumbnail only',
        baselineMetric: expBaseline.trim() || 'Baseline TBD',
        targetMetric: expTarget.trim() || 'Target TBD',
        successThreshold: expSuccessThreshold.trim() || undefined,
        stopRule: expStopRule.trim() || undefined,
        singleVariableConfirmed: true,
        status: 'PROPOSED',
      });
      setExpHypothesis('');
      setExpBaseline('');
      setExpTarget('');
      onNotify('Logged single-variable test.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not save test.', 'error');
    }
  };

  const handleUpdateExp = async (exp: ExperimentRecord, nextStatus: ExperimentStatus) => {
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
        expNotes[exp.id] ?? exp.resultSummary ?? '',
        verdict
      );
      onNotify(`Updated ${exp.experimentCode} to ${nextStatus.toLowerCase()}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update test.', 'error');
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
            Performance
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Track monthly sales against your target, run controlled single-variable listing tests,
            and check whether recent changes improved conversion.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg shrink-0 self-start sm:self-auto">
          {(
            [
              ['sales', 'Sales & Traffic'],
              ['experiments', `Tests (${experiments.length})`],
              ['changes', `Listing Changes (${approvedChanges.length})`],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSubTab(id)}
              className={`px-3.5 py-2 text-xs sm:text-[13px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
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

      {/* 4-Column Business Performance Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-5">
          <p className="text-xs text-[#78716C] mb-1.5">Recorded Monthly Revenue</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            ${totalLatestRevenue.toFixed(2)}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {targetPct}% of ${studioEconomics.monthlyContributionTarget} target
          </p>
        </div>
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-5">
          <p className="text-xs text-[#78716C] mb-1.5">Recorded Orders</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            {totalLatestOrders}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            Across {totalLatestViews.toLocaleString()} views
          </p>
        </div>
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-5">
          <p className="text-xs text-[#78716C] mb-1.5">Blended Conversion</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            {blendedCvr !== null ? `${blendedCvr.toFixed(2)}%` : '—'}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {blendedCvr !== null ? 'Latest logged period' : 'Log snapshots below'}
          </p>
        </div>
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-5">
          <p className="text-xs text-[#78716C] mb-1.5">Active Tests</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            {experiments.filter((e) => e.status === 'RUNNING').length}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {experiments.filter((e) => e.status === 'COMPLETED').length} completed
          </p>
        </div>
      </div>

      {/* TAB 1: SALES & TRAFFIC */}
      {subTab === 'sales' && (
        <div className="space-y-6">
          <section className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-[#E7E5E4] flex items-center justify-between gap-4">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                  Product Sales &amp; Conversion
                </h2>
                <p className="text-xs text-[#78716C]">
                  Compare latest logged performance against listing health to spot quick wins.
                </p>
              </div>
            </div>
            {products.length === 0 ? (
              <div className="p-10 text-center">
                <BarChart3 className="w-7 h-7 text-[#78716C] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#1C1917]">No products tracked yet</p>
                <p className="text-xs text-[#57534E] mt-1">
                  Add or import a product in Products to start tracking traffic and revenue.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-xs font-medium text-[#78716C]">
                      <th className="py-3 px-6">Product</th>
                      <th className="py-3 px-4">Period</th>
                      <th className="py-3 px-4 text-right">Views</th>
                      <th className="py-3 px-4 text-right">Orders</th>
                      <th className="py-3 px-4 text-right">Conversion</th>
                      <th className="py-3 px-4 text-right">Revenue</th>
                      <th className="py-3 px-4 text-right">Listing Score</th>
                      <th className="py-3 px-6 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4] text-sm">
                    {productMetricsSummary.map(({ product, latest, revDelta }) => {
                      const scoreDisp = formatV4ScoreDisplay({
                        overallScore: product.latestReviewScore,
                        earned: product.latestReviewEarned,
                        assessable: product.latestReviewAssessable,
                        coveragePct: product.latestReviewCoveragePct,
                      });
                      return (
                        <tr key={product.id} className="hover:bg-[#FAF8F5]">
                          <td className="py-3.5 px-6">
                            <button
                              type="button"
                              onClick={() => onOpenProduct(product.id)}
                              className="text-left font-medium text-[#1C1917] hover:text-[#B8421B] cursor-pointer"
                            >
                              {product.name}
                            </button>
                            <div className="text-xs text-[#78716C]">{product.family}</div>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#57534E]">
                            {latest ? latest.periodLabel : 'Not logged'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#1C1917]">
                            {latest ? latest.views.toLocaleString() : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#1C1917]">
                            {latest ? latest.orders : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#1C1917]">
                            {latest ? `${latest.conversionRate.toFixed(2)}%` : '—'}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                            {latest ? (
                              <span className="font-semibold text-[#1C1917]">
                                ${latest.revenue.toFixed(2)}
                                {revDelta !== null && (
                                  <span
                                    className={`ml-1.5 font-normal ${
                                      revDelta >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
                                    }`}
                                  >
                                    ({revDelta >= 0 ? '+' : ''}
                                    {revDelta.toFixed(2)})
                                  </span>
                                )}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#57534E]">
                            {product.latestReviewStatus === 'UNREVIEWED'
                              ? 'Unreviewed'
                              : scoreDisp.compactLabel}
                          </td>
                          <td className="py-3.5 px-6 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => onReviewProduct(product.id)}
                              className="text-xs font-medium text-[#B8421B] hover:underline cursor-pointer"
                            >
                              Review listing
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Quick Sales Snapshot Form */}
          {products.length > 0 && (
            <form
              onSubmit={handleLogMetric}
              className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4"
            >
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                  Log Monthly Etsy Snapshot
                </h2>
                <p className="text-xs text-[#78716C]">
                  Record observed Etsy Stats numbers to track before-and-after impact over time.
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 lg:grid-cols-7 gap-3 text-sm">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Product</label>
                  <select
                    value={metricProductId || products[0]?.id || ''}
                    onChange={(e) => setMetricProductId(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Period</label>
                  <input
                    type="text"
                    value={periodLabel}
                    onChange={(e) => setPeriodLabel(e.target.value)}
                    className="w-full h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Views</label>
                  <input
                    type="number"
                    min="0"
                    value={views}
                    onChange={(e) => setViews(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Orders</label>
                  <input
                    type="number"
                    min="0"
                    value={orders}
                    onChange={(e) => setOrders(e.target.value)}
                    placeholder="0"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Revenue ($)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={revenue}
                    onChange={(e) => setRevenue(e.target.value)}
                    placeholder="0.00"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="submit"
                    disabled={savingMetric}
                    className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Save Snapshot
                  </button>
                </div>
              </div>
            </form>
          )}
        </div>
      )}

      {/* TAB 2: CONTROLLED EXPERIMENTS */}
      {subTab === 'experiments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateExperiment}
            className="lg:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4"
          >
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Start a Listing Test
              </h2>
              <p className="text-xs text-[#78716C] mt-0.5">
                Change one variable at a time so you know for sure what moved conversion.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Test ID</label>
                <input
                  type="text"
                  value={expCode}
                  onChange={(e) => setExpCode(e.target.value.toUpperCase())}
                  className="w-full h-10 px-3 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  What is changing?
                </label>
                <input
                  type="text"
                  value={expVariable}
                  onChange={(e) => setExpVariable(e.target.value)}
                  className="w-full h-10 px-3 text-xs border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Product</label>
              <select
                value={expProductId || products[0]?.id || ''}
                onChange={(e) => setExpProductId(e.target.value)}
                disabled={products.length === 0}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg"
              >
                {products.length === 0 ? (
                  <option value="">Add a product first</option>
                ) : (
                  products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                What do you expect to improve?
              </label>
              <textarea
                rows={2}
                value={expHypothesis}
                onChange={(e) => setExpHypothesis(e.target.value)}
                placeholder="Clearer cover thumbnail showing inside worksheet pages increases clicks."
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Starting Metric
                </label>
                <input
                  type="text"
                  value={expBaseline}
                  onChange={(e) => setExpBaseline(e.target.value)}
                  placeholder="CTR 1.8%"
                  className="w-full h-10 px-3 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Goal Metric
                </label>
                <input
                  type="text"
                  value={expTarget}
                  onChange={(e) => setExpTarget(e.target.value)}
                  placeholder="CTR 2.3%"
                  className="w-full h-10 px-3 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Success Threshold
              </label>
              <input
                type="text"
                value={expSuccessThreshold}
                onChange={(e) => setExpSuccessThreshold(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                When to Revert (Stop Rule)
              </label>
              <input
                type="text"
                value={expStopRule}
                onChange={(e) => setExpStopRule(e.target.value)}
                className="w-full h-10 px-3 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <label className="flex items-start gap-2 text-xs text-[#57534E]">
              <input
                type="checkbox"
                checked={expSingleVar}
                onChange={(e) => setExpSingleVar(e.target.checked)}
                className="mt-0.5"
              />
              <span>Confirm only this single variable will change during the test window.</span>
            </label>
            <button
              type="submit"
              disabled={products.length === 0}
              className="w-full h-10 inline-flex items-center justify-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-40 rounded-lg cursor-pointer"
            >
              <FlaskConical className="w-3.5 h-3.5" />
              Save Test
            </button>
          </form>

          <div className="lg:col-span-7 bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-4">
              Active &amp; Completed Tests
            </h2>
            {experiments.length === 0 ? (
              <p className="text-sm text-[#57534E] py-6">
                No tests logged yet. Start one on the left or promote an A/B hypothesis from a
                listing review.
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
                            <span>·</span>
                            <span>{exp.productName}</span>
                            <span>·</span>
                            <span>{exp.variable}</span>
                          </div>
                          <p className="text-sm font-semibold text-[#1C1917] mt-1">
                            {exp.hypothesis}
                          </p>
                          <p className="text-xs font-mono text-[#57534E] mt-1">
                            {exp.baselineMetric} → {exp.targetMetric}
                          </p>
                          {(exp.successThreshold || exp.stopRule) && (
                            <div className="text-xs text-[#78716C] mt-1 space-y-0.5">
                              {exp.successThreshold && <p>Success: {exp.successThreshold}</p>}
                              {exp.stopRule && <p>Stop rule: {exp.stopRule}</p>}
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="block text-xs font-mono font-semibold text-[#1C1917]">
                            {exp.status}
                          </span>
                          {exp.outcomeVerdict && exp.outcomeVerdict !== 'PENDING' && (
                            <span className="block text-xs font-mono text-[#15803D] mt-0.5">
                              {exp.outcomeVerdict}
                            </span>
                          )}
                        </div>
                      </div>
                      {!isTerminal ? (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          <input
                            type="text"
                            value={expNotes[exp.id] ?? exp.resultSummary ?? ''}
                            onChange={(e) =>
                              setExpNotes((prev) => ({ ...prev, [exp.id]: e.target.value }))
                            }
                            placeholder="Observed result…"
                            className="flex-1 min-w-[160px] h-9 px-2.5 text-xs border border-[#E7E5E4] rounded-lg"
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
                            className="h-9 px-2 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                          >
                            <option value="WIN">Win</option>
                            <option value="INCONCLUSIVE">Inconclusive</option>
                            <option value="LOSS">Loss (Revert)</option>
                          </select>
                          {exp.status === 'PROPOSED' && (
                            <button
                              type="button"
                              onClick={() => handleUpdateExp(exp, 'RUNNING')}
                              className="h-9 px-3 text-xs font-semibold text-white bg-[#B8421B] rounded-lg cursor-pointer"
                            >
                              Start
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleUpdateExp(exp, 'COMPLETED')}
                            className="h-9 px-3 text-xs font-semibold text-white bg-[#15803D] rounded-lg cursor-pointer"
                          >
                            Complete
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

      {/* TAB 3: APPROVED LISTING CHANGES & ETSY SYNC STATUS */}
      {subTab === 'changes' && (
        <section className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5E4]">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
              Approved Listing Changes &amp; Follow-up Checks
            </h2>
            <p className="text-xs text-[#78716C]">
              Track which approved changes are live on Etsy and when their 14-day review is due.
            </p>
          </div>
          {approvedChanges.length === 0 ? (
            <div className="p-10 text-center">
              <TrendingUp className="w-7 h-7 text-[#78716C] mx-auto mb-2" />
              <p className="text-sm font-medium text-[#1C1917]">No approved listing changes yet</p>
              <p className="text-xs text-[#57534E] mt-1">
                Approved recommendations from listing reviews will appear here with follow-up dates.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E4]">
              {approvedChanges.map((item) => (
                <div
                  key={item.id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5">
                      <span className="font-mono text-[#1C1917]">{item.productCode}</span>
                      <span>·</span>
                      <span>{item.productName}</span>
                      <span>·</span>
                      <span
                        className={
                          item.etsyLiveSyncedAt
                            ? 'text-[#15803D] font-semibold'
                            : 'text-[#B45309] font-semibold'
                        }
                      >
                        {item.etsyLiveSyncedAt ? 'Updated on Etsy' : 'Applied internally only'}
                      </span>
                    </div>
                    <p className="text-sm font-semibold text-[#1C1917] mt-0.5">
                      {item.recommendation}
                    </p>
                    {item.performanceReviewDueAt && (
                      <p className="text-xs text-[#57534E] mt-0.5">
                        Performance check due: {item.performanceReviewDueAt}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenProduct(item.productId)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#B8421B] hover:underline cursor-pointer shrink-0"
                  >
                    Open product
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

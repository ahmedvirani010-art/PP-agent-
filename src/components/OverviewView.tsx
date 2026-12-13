import React, { useMemo } from 'react';
import {
  ArrowRight,
  Compass,
  FileSearch,
  Globe,
  Plus,
} from 'lucide-react';
import {
  type ApprovalItem,
  type MetricSnapshot,
  type OpportunityDecisionRecord,
  type ProductMaster,
  type SpecRevision,
  type StudioEconomicsProfile,
} from '../types/phonics';
import { formatV4ScoreDisplay } from '../lib/etsyV4Engine';

export type PrimaryRoute =
  | 'home'
  | 'products'
  | 'review'
  | 'discover'
  | 'production'
  | 'performance'
  | 'approvals'
  | 'settings';

interface OverviewViewProps {
  products: ProductMaster[];
  approvals: ApprovalItem[];
  opportunities: OpportunityDecisionRecord[];
  specRevisions: SpecRevision[];
  metricsByProduct: Record<string, MetricSnapshot[]>;
  studioEconomics: StudioEconomicsProfile;
  onNavigate: (tab: PrimaryRoute) => void;
  onStartNewProduct: () => void;
  onOpenProduct: (productId: string) => void;
  onReviewProduct: (productId: string) => void;
  onOpenOpportunity: (opportunityId: string) => void;
  onOpenSpec: (specId: string) => void;
  onOpenEtsyImport: (tab?: 'api' | 'csv' | 'url' | 'raw', url?: string) => void;
}

interface PriorityItem {
  id: string;
  priority: 'High' | 'Medium' | 'Normal';
  task: string;
  detail: string;
  actionLabel: string;
  onAction: () => void;
}

export function OverviewView({
  products,
  approvals,
  opportunities,
  specRevisions,
  metricsByProduct,
  studioEconomics,
  onNavigate,
  onStartNewProduct,
  onOpenProduct,
  onReviewProduct,
  onOpenOpportunity,
  onOpenSpec,
  onOpenEtsyImport,
}: OverviewViewProps) {
  const pendingApprovals = useMemo(
    () => approvals.filter((a) => a.status === 'PENDING' || a.status === 'REVISION_REQUESTED'),
    [approvals]
  );

  const approvedNotSynced = useMemo(
    () => approvals.filter((a) => a.status === 'APPROVED' && !a.etsyLiveSyncedAt),
    [approvals]
  );

  const monthlyRevenue = useMemo(() => {
    const sum = products.reduce((acc, p) => {
      const latest = metricsByProduct[p.id]?.[0];
      return acc + (latest?.revenue ?? 0);
    }, 0);
    return Number(sum.toFixed(2));
  }, [products, metricsByProduct]);

  const monthlyTarget = studioEconomics.monthlyContributionTarget || 300;
  const targetPct = monthlyTarget > 0 ? Math.round((monthlyRevenue / monthlyTarget) * 100) : 0;

  const listingsNeedingAttention = useMemo(() => {
    return products.filter((p) => {
      if (p.latestReviewStatus === 'CRITICAL_FAIL' || p.latestReviewStatus === 'NEEDS_REVISION') {
        return true;
      }
      if (p.latestReviewStatus === 'UNREVIEWED') return true;
      if (typeof p.latestReviewScore === 'number' && p.latestReviewScore < 80) return true;
      return false;
    });
  }, [products]);

  const realOpportunities = useMemo(
    () => opportunities.filter((o) => !o.isTrainingFixture),
    [opportunities]
  );

  const realSpecs = useMemo(
    () => specRevisions.filter((s) => !s.isTrainingFixture),
    [specRevisions]
  );

  const priorityRows = useMemo<PriorityItem[]>(() => {
    const items: PriorityItem[] = [];

    // 1. Pending approvals first
    for (const item of pendingApprovals.slice(0, 3)) {
      items.push({
        id: `approval-${item.id}`,
        priority: 'High',
        task: `Approve changes for ${item.productName}`,
        detail: item.recommendation,
        actionLabel: 'Review decision',
        onAction: () => onNavigate('approvals'),
      });
    }

    // 2. Approved internally but not yet marked updated on Etsy
    for (const item of approvedNotSynced.slice(0, 2)) {
      items.push({
        id: `sync-${item.id}`,
        priority: 'Medium',
        task: `Publish approved copy on Etsy for ${item.productName}`,
        detail: 'Approved internally — copy to Etsy and mark live so 14-day tracking starts.',
        actionLabel: 'Open approvals',
        onAction: () => onNavigate('approvals'),
      });
    }

    // 3. Listings with critical issues or low scores
    const urgentListings = products
      .filter(
        (p) =>
          p.latestReviewStatus === 'CRITICAL_FAIL' ||
          p.latestReviewStatus === 'NEEDS_REVISION' ||
          (typeof p.latestReviewScore === 'number' && p.latestReviewScore < 75)
      )
      .slice(0, 3);

    for (const prod of urgentListings) {
      const score = formatV4ScoreDisplay({
        overallScore: prod.latestReviewScore,
        earned: prod.latestReviewEarned,
        assessable: prod.latestReviewAssessable,
        coveragePct: prod.latestReviewCoveragePct,
      });
      items.push({
        id: `listing-fix-${prod.id}`,
        priority: prod.latestReviewStatus === 'CRITICAL_FAIL' ? 'High' : 'Medium',
        task: `Improve ${prod.name}`,
        detail: `Latest listing check: ${score.compactLabel} · ${prod.latestReviewStatus.replace('_', ' ')}`,
        actionLabel: 'Review listing',
        onAction: () => onReviewProduct(prod.id),
      });
    }

    // 4. Unreviewed listings
    const unreviewed = products.filter((p) => p.latestReviewStatus === 'UNREVIEWED').slice(0, 2);
    for (const prod of unreviewed) {
      items.push({
        id: `listing-unreviewed-${prod.id}`,
        priority: 'Medium',
        task: `Run first Etsy check on ${prod.name}`,
        detail: `${prod.family} · Not reviewed yet`,
        actionLabel: 'Review listing',
        onAction: () => onReviewProduct(prod.id),
      });
    }

    // 5. Ready opportunities awaiting decision
    for (const opp of realOpportunities.filter((o) => !o.linkedProductId).slice(0, 2)) {
      const unitProfit = opp.scoreResult.economics?.scenarios.base.unit_contribution ?? 0;
      items.push({
        id: `opp-${opp.id}`,
        priority: opp.scoreResult.indicative_verdict === 'BUILD NOW' ? 'Medium' : 'Normal',
        task: `Review product idea: ${opp.title}`,
        detail: `${opp.scoreResult.indicative_verdict} · Est. $${unitProfit.toFixed(2)} profit/sale`,
        actionLabel: 'Open idea',
        onAction: () => onOpenOpportunity(opp.id),
      });
    }

    // 6. Active VA briefs needing QA or handoff
    for (const spec of realSpecs
      .filter((s) => s.status !== 'GATE_1_SIGNED' && s.status !== 'SUPERSEDED')
      .slice(0, 2)) {
      items.push({
        id: `spec-${spec.id}`,
        priority: 'Normal',
        task: `Prepare VA brief: ${spec.project}`,
        detail: `Status: ${spec.status.replace(/_/g, ' ')}`,
        actionLabel: 'Open brief',
        onAction: () => onOpenSpec(spec.id),
      });
    }

    return items.slice(0, 8);
  }, [
    pendingApprovals,
    approvedNotSynced,
    products,
    realOpportunities,
    realSpecs,
    onNavigate,
    onReviewProduct,
    onOpenOpportunity,
    onOpenSpec,
  ]);

  const priorityTone = (level: PriorityItem['priority']) => {
    if (level === 'High') return 'text-[#B91C1C] font-semibold';
    if (level === 'Medium') return 'text-[#B45309] font-semibold';
    return 'text-[#57534E] font-medium';
  };

  return (
    <div className="space-y-8">
      {/* Studio Headline */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
            Phonics Planet Home
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            See what needs attention today, keep your Etsy listings sharp, and choose your next
            profitable phonics product.
          </p>
        </div>

        {/* 3 Clear Quick Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('review')}
            className="h-10 inline-flex items-center gap-2 px-4 text-sm font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSearch className="w-4 h-4" />
            Review an Etsy listing
          </button>
          <button
            type="button"
            onClick={() => onNavigate('discover')}
            className="h-10 inline-flex items-center gap-2 px-4 text-sm font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Compass className="w-4 h-4 text-[#B8421B]" />
            Find my next product
          </button>
          <button
            type="button"
            onClick={onStartNewProduct}
            className="h-10 inline-flex items-center gap-2 px-3.5 text-sm font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Add a new product
          </button>
        </div>
      </div>

      {/* 4-Column Business KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('performance')}
          className="text-left bg-white border border-[#E7E5E4] hover:border-[#D6D3D1] rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#78716C] mb-1.5">Monthly revenue</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            ${monthlyRevenue.toFixed(2)}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {monthlyRevenue > 0 ? `${targetPct}% of monthly goal` : 'Log sales in Performance'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="text-left bg-white border border-[#E7E5E4] hover:border-[#D6D3D1] rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#78716C] mb-1.5">Monthly target</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            ${monthlyTarget.toFixed(0)}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {studioEconomics.defaultMaxHoursBudget} hrs cap · ${studioEconomics.defaultMaxCashBudget} cash cap
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('products')}
          className="text-left bg-white border border-[#E7E5E4] hover:border-[#D6D3D1] rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#78716C] mb-1.5">Listings needing attention</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            {listingsNeedingAttention.length}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {products.length === 0
              ? 'No products added yet'
              : `Out of ${products.length} saved product${products.length === 1 ? '' : 's'}`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('approvals')}
          className="text-left bg-white border border-[#E7E5E4] hover:border-[#D6D3D1] rounded-xl p-5 transition-colors cursor-pointer"
        >
          <p className="text-xs text-[#78716C] mb-1.5">Pending decisions</p>
          <p className="font-mono tabular-nums text-2xl font-semibold text-[#1C1917]">
            {pendingApprovals.length}
          </p>
          <p className="text-xs text-[#57534E] mt-1">
            {pendingApprovals.length > 0
              ? 'Changes waiting for your sign-off'
              : approvedNotSynced.length > 0
                ? `${approvedNotSynced.length} approved · ready to copy to Etsy`
                : 'All caught up'}
          </p>
        </button>
      </div>

      {/* Today's Priorities OR Clean Onboarding Card */}
      {products.length === 0 && priorityRows.length === 0 ? (
        <section className="bg-white border border-[#E7E5E4] rounded-xl p-8">
          <div className="max-w-2xl">
            <h2 className="font-editorial text-2xl font-semibold text-[#1C1917] mb-2">
              Start with your first Phonics Planet listing or product idea
            </h2>
            <p className="text-sm text-[#57534E] leading-relaxed mb-6">
              Import an existing Etsy listing to see what to improve first, or explore profitable
              phonics product ideas before investing your time.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenEtsyImport('api')}
                className="h-10 inline-flex items-center gap-2 px-4 text-sm font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-4 h-4" />
                Import from Etsy
              </button>
              <button
                type="button"
                onClick={() => onNavigate('review')}
                className="h-10 inline-flex items-center gap-2 px-4 text-sm font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileSearch className="w-4 h-4" />
                Review a listing now
              </button>
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="h-10 inline-flex items-center gap-2 px-4 text-sm font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Compass className="w-4 h-4" />
                Discover next product
              </button>
            </div>
          </div>
        </section>
      ) : (
        <section className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5E4] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Today&apos;s priorities
              </h2>
              <p className="text-xs text-[#78716C]">
                Most important actions across your listings, approvals, ideas, and VA briefs
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-[#B8421B] hover:text-[#9A3412] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              View all products
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {priorityRows.length === 0 ? (
            <div className="px-6 py-8 text-sm text-[#57534E]">
              Everything in your catalog looks healthy right now. Ready to explore your next product
              idea in{' '}
              <button
                type="button"
                onClick={() => onNavigate('discover')}
                className="font-medium text-[#B8421B] hover:underline cursor-pointer"
              >
                Discover
              </button>
              ?
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-xs font-medium text-[#78716C]">
                    <th className="py-3 px-6 w-28">Priority</th>
                    <th className="py-3 px-4">Task</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E4] text-sm">
                  {priorityRows.map((row) => (
                    <tr key={row.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className={`py-3.5 px-6 text-xs whitespace-nowrap ${priorityTone(row.priority)}`}>
                        {row.priority}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-[#1C1917]">{row.task}</p>
                        <p className="text-xs text-[#57534E] mt-0.5 line-clamp-1">{row.detail}</p>
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={row.onAction}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#B8421B] hover:text-[#9A3412] cursor-pointer"
                        >
                          {row.actionLabel}
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Compact Recent Products Snapshot (only when products exist) */}
      {products.length > 0 && (
        <section className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-[#E7E5E4] flex items-center justify-between gap-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Your Phonics Products
              </h2>
              <p className="text-xs text-[#78716C]">
                Jump directly into any product record or Etsy listing check
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('products')}
              className="text-xs font-medium text-[#B8421B] hover:text-[#9A3412] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Manage catalog
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-xs font-medium text-[#78716C]">
                  <th className="py-3 px-6">Product</th>
                  <th className="py-3 px-4">Phonics Skill</th>
                  <th className="py-3 px-4 text-right">Listing Health</th>
                  <th className="py-3 px-6 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7E5E4] text-sm">
                {products.slice(0, 6).map((p) => {
                  const display = formatV4ScoreDisplay({
                    overallScore: p.latestReviewScore,
                    earned: p.latestReviewEarned,
                    assessable: p.latestReviewAssessable,
                    coveragePct: p.latestReviewCoveragePct,
                  });
                  return (
                    <tr key={p.id} className="hover:bg-[#FAF8F5] transition-colors">
                      <td className="py-3.5 px-6">
                        <button
                          type="button"
                          onClick={() => onOpenProduct(p.id)}
                          className="text-left group cursor-pointer"
                        >
                          <div className="font-medium text-[#1C1917] group-hover:text-[#B8421B] transition-colors">
                            {p.name}
                          </div>
                          <div className="text-xs text-[#78716C] mt-0.5 font-mono">
                            {p.productCode}
                          </div>
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#57534E]">{p.family}</td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                        {p.latestReviewStatus === 'UNREVIEWED' ? (
                          <span className="text-[#78716C]">Not reviewed yet</span>
                        ) : (
                          <span
                            className={
                              p.latestReviewStatus === 'PASS' && display.isComplete
                                ? 'text-[#15803D] font-semibold'
                                : p.latestReviewStatus === 'CRITICAL_FAIL'
                                  ? 'text-[#B91C1C] font-semibold'
                                  : 'text-[#B45309] font-semibold'
                            }
                          >
                            {display.compactLabel}
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 px-6 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onReviewProduct(p.id)}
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
        </section>
      )}
    </div>
  );
}

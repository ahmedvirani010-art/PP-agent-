import React, { useEffect, useState } from 'react';
import { Compass, FileText } from 'lucide-react';
import type {
  MetricSnapshot,
  OpportunityDecisionRecord,
  ProductMaster,
  QaReviewRun,
  ResearchEntry,
  ReuseAssessmentResult,
  SpecRevision,
  StudioEconomicsProfile,
  VaChecklistState,
  WorkspaceCapabilities,
} from '../types/phonics';
import { loadBennyP01TrainingFixture } from '../lib/studioStore';
import { Phase6DiscoveryPanel } from './Phase6DiscoveryPanel';
import { Phase2SpecFactoryPanel } from './Phase2SpecFactoryPanel';

interface OpportunitiesFactoryViewProps {
  opportunities: OpportunityDecisionRecord[];
  reuseAssessments: ReuseAssessmentResult[];
  specRevisions: SpecRevision[];
  qaRuns: QaReviewRun[];
  vaChecklistsBySpecId: Record<string, VaChecklistState>;
  products: ProductMaster[];
  research: ResearchEntry[];
  metricsByProduct: Record<string, MetricSnapshot[]>;
  studioEconomics: StudioEconomicsProfile;
  onOpenStudioEconomics: () => void;
  onOpenApprovals: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function OpportunitiesFactoryView({
  opportunities,
  reuseAssessments,
  specRevisions,
  qaRuns,
  vaChecklistsBySpecId,
  products,
  research,
  metricsByProduct,
  studioEconomics,
  onOpenStudioEconomics,
  onOpenApprovals,
  onNotify,
}: OpportunitiesFactoryViewProps) {
  const [mode, setMode] = useState<'phase6' | 'phase2'>('phase6');
  const [selectedOppId, setSelectedOppId] = useState<string | null>(
    opportunities[0]?.id ?? null
  );
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(
    specRevisions[0]?.id ?? null
  );
  const [capabilities, setCapabilities] = useState<WorkspaceCapabilities | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && data) setCapabilities(data as WorkspaceCapabilities);
      })
      .catch(() => {
        // Ignore network errors silently
      });
    return () => {
      active = false;
    };
  }, []);

  const handleLoadBennyFixture = () => {
    const { opportunityId, specRevisionId } = loadBennyP01TrainingFixture();
    setSelectedOppId(opportunityId);
    setSelectedSpecId(specRevisionId);
    onNotify(
      'Loaded Benny P01 Training Fixture (66.75/100, Grade C, 32 words, 40 placements, A4 & Letter). Isolated from Product Master.'
    );
  };

  const handleOpenSpecForOpportunity = (opp: OpportunityDecisionRecord) => {
    const linked = specRevisions.find(
      (s) =>
        (opp.isTrainingFixture && s.isTrainingFixture) ||
        s.opportunityDecisionId === opp.id ||
        (opp.linkedProductId && s.productId === opp.linkedProductId)
    );
    if (linked) {
      setSelectedSpecId(linked.id);
    }
    setMode('phase2');
  };

  return (
    <div className="space-y-6">
      {/* Header + Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <p className="text-xs font-medium text-[#B8421B] mb-1">
            Phases 6 &amp; 2 · Commercial Discovery → Non-Visual VA Specification Factory
          </p>
          <h1 className="font-editorial text-3xl font-semibold text-[#1C1917] tracking-tight">
            Opportunities &amp; Spec Factory
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Score next phonics product opportunities with exact v2 economics and evidence caps, then
            generate novice-proof, independently QA-checked VA specifications and exports.
          </p>
          {capabilities && (
            <p className="text-[11px] font-mono text-[#78716C] mt-2">
              Channels: AI Discovery/QA {capabilities.geminiConfigured ? 'Ready' : 'Key Missing'} ·
              Private Etsy API {capabilities.etsyApiConfigured ? 'Configured' : 'Not Connected (Public Mode)'} ·
              Google Drive Optional Copy Supported
            </p>
          )}
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg shrink-0 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setMode('phase6')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'phase6'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <Compass className="w-3.5 h-3.5" />
            Phase 6 · Opportunities ({opportunities.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('phase2')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'phase2'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Phase 2 · Spec Factory ({specRevisions.length})
          </button>
        </div>
      </div>

      {mode === 'phase6' ? (
        <Phase6DiscoveryPanel
          opportunities={opportunities}
          reuseAssessments={reuseAssessments}
          products={products}
          research={research}
          metricsByProduct={metricsByProduct}
          vaChecklistsBySpecId={vaChecklistsBySpecId}
          studioEconomics={studioEconomics}
          onOpenStudioEconomics={onOpenStudioEconomics}
          selectedOppId={selectedOppId}
          onSelectOpp={setSelectedOppId}
          onOpenSpecForOpportunity={handleOpenSpecForOpportunity}
          onLoadBennyFixture={handleLoadBennyFixture}
          onNotify={onNotify}
        />
      ) : (
        <Phase2SpecFactoryPanel
          specRevisions={specRevisions}
          qaRuns={qaRuns}
          vaChecklistsBySpecId={vaChecklistsBySpecId}
          opportunities={opportunities}
          selectedSpecId={selectedSpecId}
          onSelectSpec={setSelectedSpecId}
          onLoadBennyFixture={handleLoadBennyFixture}
          onOpenApprovals={onOpenApprovals}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

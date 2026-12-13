import React, { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  ClipboardCheck,
  Compass,
  FileSearch,
  FileText,
  Home,
  Menu,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  X,
} from 'lucide-react';
import {
  acknowledgePolicyWatchCheck,
  getStudioState,
  loadBennyP01TrainingFixture,
  recordPolicyWatchCheck,
  subscribeStudioState,
  type StudioState,
} from './lib/studioStore';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewView, type PrimaryRoute } from './components/OverviewView';
import { EtsyReviewStudio } from './components/EtsyReviewStudio';
import { ProductMasterView } from './components/ProductMasterView';
import { ApprovalQueueView } from './components/ApprovalQueueView';
import { Phase6DiscoveryPanel } from './components/Phase6DiscoveryPanel';
import { Phase2SpecFactoryPanel } from './components/Phase2SpecFactoryPanel';
import { PerformanceView } from './components/PerformanceView';
import { SettingsView, type SettingsSubTab } from './components/SettingsView';
import { EtsyImportModal, type EtsyImportTab } from './components/EtsyImportModal';
import { PolicyWatchBar } from './components/PolicyWatchBar';
import { type ExtractedEtsyListing } from './lib/etsyImporter';
import { type UploadedProductFile } from './lib/productFileUpload';
import { type OpportunityDecisionRecord } from './types/phonics';

const PRIMARY_NAV_ITEMS: Array<{
  id: PrimaryRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'products', label: 'Products', icon: Package },
  { id: 'discover', label: 'Discover', icon: Compass },
  { id: 'production', label: 'Production', icon: FileText },
  { id: 'performance', label: 'Performance', icon: BarChart3 },
];

const SECONDARY_NAV_ITEMS: Array<{
  id: PrimaryRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'approvals', label: 'Approvals', icon: ClipboardCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const VALID_ROUTES: PrimaryRoute[] = [
  'home',
  'products',
  'review',
  'discover',
  'production',
  'performance',
  'approvals',
  'settings',
];

const VALID_SETTINGS_TABS: SettingsSubTab[] = [
  'economics',
  'research',
  'policy',
  'drive',
  'integrations',
];

function parseHashRoute(): {
  route: PrimaryRoute;
  entityId: string | null;
  settingsTab: SettingsSubTab;
} {
  if (typeof window === 'undefined') {
    return { route: 'home', entityId: null, settingsTab: 'economics' };
  }
  const raw = window.location.hash.replace(/^#\/?/, '').trim();
  if (!raw) return { route: 'home', entityId: null, settingsTab: 'economics' };
  const parts = raw.split('/').map((p) => decodeURIComponent(p));
  const head = parts[0] as PrimaryRoute;
  if (!VALID_ROUTES.includes(head)) {
    return { route: 'home', entityId: null, settingsTab: 'economics' };
  }
  if (head === 'settings') {
    const sub = parts[1] as SettingsSubTab | undefined;
    return {
      route: 'settings',
      entityId: null,
      settingsTab: sub && VALID_SETTINGS_TABS.includes(sub) ? sub : 'economics',
    };
  }
  return {
    route: head,
    entityId: parts[1] || null,
    settingsTab: 'economics',
  };
}

function buildHash(
  route: PrimaryRoute,
  entityId?: string | null,
  settingsTab?: SettingsSubTab
): string {
  if (route === 'settings') {
    return `#settings/${settingsTab || 'economics'}`;
  }
  if (entityId) {
    return `#${route}/${encodeURIComponent(entityId)}`;
  }
  return `#${route}`;
}

function WorkspaceShell() {
  const [studio, setStudio] = useState<StudioState>(() => getStudioState());
  const initialHash = parseHashRoute();

  const [activeTab, setActiveTab] = useState<PrimaryRoute>(initialHash.route);
  const [settingsSubTab, setSettingsSubTab] = useState<SettingsSubTab>(initialHash.settingsTab);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Cross-view selection state
  const [selectedProductId, setSelectedProductId] = useState<string | null>(
    initialHash.route === 'products' ? initialHash.entityId : null
  );
  const [reviewProductId, setReviewProductId] = useState<string | null>(
    initialHash.route === 'review' ? initialHash.entityId : null
  );
  const [selectedOppId, setSelectedOppId] = useState<string | null>(
    initialHash.route === 'discover' ? initialHash.entityId : null
  );
  const [selectedSpecId, setSelectedSpecId] = useState<string | null>(
    initialHash.route === 'production' ? initialHash.entityId : null
  );
  const [requestedOpportunityId, setRequestedOpportunityId] = useState<string | null>(null);

  const [openCreateProductModal, setOpenCreateProductModal] = useState(false);
  const [etsyImportModal, setEtsyImportModal] = useState<{
    open: boolean;
    tab: EtsyImportTab;
    url?: string;
  }>({ open: false, tab: 'api' });
  const [pendingReviewDraft, setPendingReviewDraft] = useState<ExtractedEtsyListing | null>(null);
  const [incomingDriveFile, setIncomingDriveFile] = useState<{
    file: UploadedProductFile;
    webViewLink?: string;
  } | null>(null);
  const [toast, setToast] = useState<{ msg: string; tone: 'success' | 'error' } | null>(null);
  const [checkingPolicies, setCheckingPolicies] = useState(false);

  const openEtsyImport = (tab: EtsyImportTab = 'api', url?: string) => {
    setEtsyImportModal({ open: true, tab, url });
  };

  useEffect(() => {
    return subscribeStudioState((next) => setStudio(next));
  }, []);

  // UX-06: Sync browser URL hash with active screen & record
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const entityId =
      activeTab === 'products'
        ? selectedProductId
        : activeTab === 'review'
          ? reviewProductId
          : activeTab === 'discover'
            ? selectedOppId
            : activeTab === 'production'
              ? selectedSpecId
              : null;
    const nextHash = buildHash(activeTab, entityId, settingsSubTab);
    if (window.location.hash !== nextHash) {
      window.history.replaceState(null, '', nextHash);
    }
  }, [activeTab, selectedProductId, reviewProductId, selectedOppId, selectedSpecId, settingsSubTab]);

  // Listen for browser Back/Forward hash navigation
  useEffect(() => {
    const onHashChange = () => {
      const parsed = parseHashRoute();
      setActiveTab(parsed.route);
      if (parsed.route === 'settings') setSettingsSubTab(parsed.settingsTab);
      if (parsed.route === 'products') setSelectedProductId(parsed.entityId);
      if (parsed.route === 'review') setReviewProductId(parsed.entityId);
      if (parsed.route === 'discover') setSelectedOppId(parsed.entityId);
      if (parsed.route === 'production') {
        setSelectedSpecId(parsed.entityId);
        setRequestedOpportunityId(null);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const showToast = useCallback((msg: string, tone: 'success' | 'error' = 'success') => {
    setToast({ msg, tone });
    setTimeout(() => {
      setToast((prev) => (prev?.msg === msg ? null : prev));
    }, 4000);
  }, []);

  const handleRunPolicyCheck = async () => {
    if (checkingPolicies) return;
    setCheckingPolicies(true);
    try {
      const res = await fetch('/api/etsy-policy-watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          baselineVerifiedDate: studio.policyWatch.baselineVerifiedDate,
          baselineNotes: studio.policyWatch.baselineNotes,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.check) {
        throw new Error(data?.error || 'Failed to check official Etsy policies.');
      }
      const saved = recordPolicyWatchCheck(data.check);
      if (saved.status === 'CHANGES_DETECTED') {
        showToast(
          `Etsy Policy Watch found ${saved.changes.length} update(s). Review and confirm before adopting.`
        );
      } else {
        showToast(`Official Etsy policies verified up to date (${saved.checkedAt.slice(0, 10)}).`);
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to check official Etsy policies right now.',
        'error'
      );
    } finally {
      setCheckingPolicies(false);
    }
  };

  const handleAcknowledgePolicyCheck = (checkId: string, notes?: string) => {
    acknowledgePolicyWatchCheck(checkId, notes);
    showToast('Confirmed policy review and updated active Etsy policy baseline.');
  };

  const handleLoadBennyFixture = () => {
    const { opportunityId, specRevisionId } = loadBennyP01TrainingFixture();
    setSelectedOppId(opportunityId);
    setSelectedSpecId(specRevisionId);
    setRequestedOpportunityId(null);
    showToast(
      'Loaded sample training example (Benny P01). Kept separate from your live catalog.'
    );
  };

  const {
    products,
    approvals,
    research,
    experiments,
    policyWatch,
    opportunityDecisions,
    reuseAssessments,
    specRevisions,
    qaRuns,
    vaChecklistsBySpecId,
    metricsByProduct,
    studioEconomics,
  } = studio;

  // UX-02: Never silently show another opportunity's spec when opening an opportunity without one
  const handleOpenSpecForOpportunity = (opp: OpportunityDecisionRecord) => {
    const linked = specRevisions.find(
      (s) =>
        (opp.isTrainingFixture && s.isTrainingFixture) ||
        s.opportunityDecisionId === opp.id ||
        (opp.linkedProductId && s.productId === opp.linkedProductId)
    );
    if (linked) {
      setSelectedSpecId(linked.id);
      setRequestedOpportunityId(null);
    } else {
      setSelectedSpecId(null);
      setRequestedOpportunityId(opp.id);
    }
    setActiveTab('production');
  };

  const pendingApprovalsCount = approvals.filter(
    (a) => a.status === 'PENDING' || a.status === 'REVISION_REQUESTED'
  ).length;

  const currentBreadcrumb =
    activeTab === 'home'
      ? 'Home'
      : activeTab === 'products'
        ? selectedProductId
          ? `Products / ${products.find((p) => p.id === selectedProductId)?.name || 'Details'}`
          : 'Products'
        : activeTab === 'review'
          ? reviewProductId
            ? `Listing Review / ${products.find((p) => p.id === reviewProductId)?.name || 'Etsy Listing'}`
            : 'Etsy Listing Review'
          : activeTab === 'discover'
            ? 'Discover Next Product'
            : activeTab === 'production'
              ? 'VA Production Briefs'
              : activeTab === 'performance'
                ? 'Performance & Tests'
                : activeTab === 'approvals'
                  ? 'Approvals'
                  : 'Settings & Library';

  const navigateTo = (tab: PrimaryRoute) => {
    if (tab === 'products') setSelectedProductId(null);
    if (tab === 'production') setRequestedOpportunityId(null);
    setActiveTab(tab);
    setMobileMenuOpen(false);
  };

  const isNavItemActive = (id: PrimaryRoute) => {
    if (id === 'products' && activeTab === 'review') return true;
    return activeTab === id;
  };

  return (
    <div className="min-h-screen bg-[#FAF8F5] flex">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={`hidden lg:flex lg:flex-col shrink-0 bg-white border-r border-[#E7E5E4] sticky top-0 h-screen transition-[width] duration-200 ${
          sidebarCollapsed ? 'lg:w-[68px]' : 'lg:w-[236px]'
        }`}
      >
        <div
          className={`h-16 flex items-center border-b border-[#E7E5E4] ${
            sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-5'
          }`}
        >
          {!sidebarCollapsed && (
            <button
              type="button"
              onClick={() => navigateTo('home')}
              className="font-editorial text-lg font-semibold tracking-tight text-[#1C1917] whitespace-nowrap cursor-pointer"
            >
              Phonics Planet
            </button>
          )}
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="p-1.5 text-[#78716C] hover:text-[#1C1917] rounded-lg hover:bg-[#FAF8F5] cursor-pointer"
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>

        {/* 5 Primary Navigation Items */}
        <nav className="flex-1 px-2.5 py-4 space-y-1">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = isNavItemActive(item.id);
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } h-10 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FAF8F5] text-[#B8421B]'
                    : 'text-[#57534E] hover:bg-[#FAF8F5] hover:text-[#1C1917]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Secondary Footer Items: Approvals & Settings */}
        <div className="px-2.5 py-3 border-t border-[#E7E5E4] space-y-1">
          {SECONDARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                title={sidebarCollapsed ? item.label : undefined}
                onClick={() => navigateTo(item.id)}
                className={`w-full flex items-center ${
                  sidebarCollapsed ? 'justify-center px-2' : 'justify-between px-3'
                } h-10 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#FAF8F5] text-[#B8421B]'
                    : 'text-[#57534E] hover:bg-[#FAF8F5] hover:text-[#1C1917]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className="w-4 h-4 shrink-0" />
                  {!sidebarCollapsed && <span>{item.label}</span>}
                </span>
                {!sidebarCollapsed && item.id === 'approvals' && pendingApprovalsCount > 0 && (
                  <span className="font-mono tabular-nums text-xs font-semibold text-[#B8421B]">
                    {pendingApprovalsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-white border-r border-[#E7E5E4] h-full flex flex-col">
            <div className="h-14 px-5 flex items-center justify-between border-b border-[#E7E5E4]">
              <span className="font-editorial text-base font-semibold text-[#1C1917]">
                Phonics Planet
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#57534E]"
                aria-label="Close navigation"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 h-10 text-sm font-medium rounded-lg ${
                      active ? 'bg-[#FAF8F5] text-[#B8421B]' : 'text-[#57534E]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-[#E7E5E4] space-y-1">
              {SECONDARY_NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigateTo(item.id)}
                    className={`w-full flex items-center justify-between px-3 h-10 text-sm font-medium rounded-lg ${
                      active ? 'bg-[#FAF8F5] text-[#B8421B]' : 'text-[#57534E]'
                    }`}
                  >
                    <span className="flex items-center gap-2.5">
                      <Icon className="w-4 h-4" />
                      {item.label}
                    </span>
                    {item.id === 'approvals' && pendingApprovalsCount > 0 && (
                      <span className="font-mono text-xs font-semibold text-[#B8421B]">
                        {pendingApprovalsCount}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
          <div
            className="flex-1 bg-[#1C1917]/30"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar: Breadcrumb on Left, Focused Actions on Right */}
        <header className="h-16 px-4 sm:px-8 bg-white border-b border-[#E7E5E4] flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 -ml-1.5 text-[#57534E] hover:text-[#1C1917]"
              aria-label="Open navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#78716C] truncate">
              <span className="hidden sm:inline">Phonics Planet</span>
              <span className="hidden sm:inline mx-2 text-[#D6D3D1]">/</span>
              <span className="font-medium text-[#1C1917]">{currentBreadcrumb}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {activeTab !== 'review' && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('review');
                }}
                className="hidden sm:inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileSearch className="w-3.5 h-3.5 text-[#B8421B]" />
                Review Listing
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedProductId(null);
                setActiveTab('products');
                setOpenCreateProductModal(true);
              }}
              className="inline-flex items-center gap-1.5 h-10 px-3.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              New Product
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="@container flex-1 w-full max-w-[1280px] mx-auto px-4 sm:px-8 py-6 sm:py-8">
          {activeTab === 'home' && (
            <OverviewView
              products={products}
              approvals={approvals}
              opportunities={opportunityDecisions}
              specRevisions={specRevisions}
              metricsByProduct={metricsByProduct}
              studioEconomics={studioEconomics}
              onNavigate={navigateTo}
              onStartNewProduct={() => {
                setSelectedProductId(null);
                setActiveTab('products');
                setOpenCreateProductModal(true);
              }}
              onOpenProduct={(id) => {
                setSelectedProductId(id);
                setActiveTab('products');
              }}
              onReviewProduct={(id) => {
                setReviewProductId(id);
                setActiveTab('review');
              }}
              onOpenOpportunity={(oppId) => {
                setSelectedOppId(oppId);
                setActiveTab('discover');
              }}
              onOpenSpec={(specId) => {
                setSelectedSpecId(specId);
                setRequestedOpportunityId(null);
                setActiveTab('production');
              }}
              onOpenEtsyImport={openEtsyImport}
            />
          )}

          {activeTab === 'products' && (
            <ProductMasterView
              products={products}
              selectedProductId={selectedProductId}
              openCreateModal={openCreateProductModal}
              onOpenCreateModal={() => setOpenCreateProductModal(true)}
              onCloseCreateModal={() => setOpenCreateProductModal(false)}
              onSelectProduct={setSelectedProductId}
              onReviewProduct={(id) => {
                setReviewProductId(id);
                setActiveTab('review');
              }}
              onOpenEtsyImport={openEtsyImport}
              onNotify={showToast}
            />
          )}

          {activeTab === 'review' && (
            <EtsyReviewStudio
              products={products}
              research={research}
              preselectedProductId={reviewProductId}
              importedDraft={pendingReviewDraft}
              onConsumeImportedDraft={() => setPendingReviewDraft(null)}
              incomingDriveFile={incomingDriveFile}
              onConsumeIncomingDriveFile={() => setIncomingDriveFile(null)}
              onOpenEtsyImport={openEtsyImport}
              onSelectProductMaster={(id) => {
                setSelectedProductId(id);
                setActiveTab('products');
              }}
              onOpenApprovals={() => setActiveTab('approvals')}
              onNotify={showToast}
              policyBaselineDate={policyWatch.baselineVerifiedDate}
              policyWatchBar={
                <PolicyWatchBar
                  policyWatch={policyWatch}
                  checking={checkingPolicies}
                  onRunCheck={handleRunPolicyCheck}
                  onAcknowledge={handleAcknowledgePolicyCheck}
                />
              }
            />
          )}

          {activeTab === 'discover' && (
            <Phase6DiscoveryPanel
              opportunities={opportunityDecisions}
              reuseAssessments={reuseAssessments}
              products={products}
              research={research}
              metricsByProduct={metricsByProduct}
              vaChecklistsBySpecId={vaChecklistsBySpecId}
              studioEconomics={studioEconomics}
              onOpenStudioEconomics={() => {
                setSettingsSubTab('economics');
                setActiveTab('settings');
              }}
              selectedOppId={selectedOppId}
              onSelectOpp={setSelectedOppId}
              onOpenSpecForOpportunity={handleOpenSpecForOpportunity}
              onLoadBennyFixture={handleLoadBennyFixture}
              onNotify={showToast}
            />
          )}

          {activeTab === 'production' && (
            <Phase2SpecFactoryPanel
              specRevisions={specRevisions}
              qaRuns={qaRuns}
              vaChecklistsBySpecId={vaChecklistsBySpecId}
              opportunities={opportunityDecisions}
              selectedSpecId={selectedSpecId}
              requestedOpportunityId={requestedOpportunityId}
              onClearRequestedOpportunity={() => setRequestedOpportunityId(null)}
              onSelectSpec={(id) => {
                setSelectedSpecId(id);
                setRequestedOpportunityId(null);
              }}
              onLoadBennyFixture={handleLoadBennyFixture}
              onOpenApprovals={() => setActiveTab('approvals')}
              onNotify={showToast}
            />
          )}

          {activeTab === 'performance' && (
            <PerformanceView
              products={products}
              metricsByProduct={metricsByProduct}
              experiments={experiments}
              approvals={approvals}
              studioEconomics={studioEconomics}
              onOpenProduct={(id) => {
                setSelectedProductId(id);
                setActiveTab('products');
              }}
              onReviewProduct={(id) => {
                setReviewProductId(id);
                setActiveTab('review');
              }}
              onNotify={showToast}
            />
          )}

          {activeTab === 'approvals' && (
            <ApprovalQueueView
              approvals={approvals}
              products={products}
              onOpenProduct={(id) => {
                setSelectedProductId(id);
                setActiveTab('products');
              }}
              onOpenReview={() => setActiveTab('review')}
              onNotify={showToast}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView
              activeSubTab={settingsSubTab}
              onChangeSubTab={setSettingsSubTab}
              studioEconomics={studioEconomics}
              products={products}
              research={research}
              experiments={experiments}
              policyWatch={policyWatch}
              checkingPolicies={checkingPolicies}
              onRunPolicyCheck={handleRunPolicyCheck}
              onAcknowledgePolicyCheck={handleAcknowledgePolicyCheck}
              onOpenEtsyImport={openEtsyImport}
              onLoadDriveFileIntoReview={(file, webViewLink) => {
                setIncomingDriveFile({ file, webViewLink });
                setActiveTab('review');
              }}
              onNotify={showToast}
            />
          )}
        </main>
      </div>

      {etsyImportModal.open && (
        <EtsyImportModal
          initialTab={etsyImportModal.tab}
          initialUrl={etsyImportModal.url}
          onClose={() => setEtsyImportModal((prev) => ({ ...prev, open: false }))}
          onLoadIntoReview={(item) => {
            setPendingReviewDraft(item);
            setReviewProductId(null);
            setActiveTab('review');
            showToast('Loaded Etsy listing into Listing Review.');
          }}
          onImportedProducts={(count, firstId) => {
            if (count === 1 && firstId) {
              setSelectedProductId(firstId);
              setActiveTab('products');
            } else if (activeTab === 'home') {
              setSelectedProductId(null);
              setActiveTab('products');
            }
          }}
          onNotify={showToast}
        />
      )}

      {/* Dismissible Action Toast */}
      {toast && (
        <div
          role="status"
          className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-lg border text-xs font-medium flex items-center justify-between gap-3 ${
            toast.tone === 'error'
              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C]'
              : 'bg-[#1C1917] border-[#1C1917] text-white'
          }`}
        >
          <span>{toast.msg}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <WorkspaceShell />
    </ErrorBoundary>
  );
}

import React from 'react';
import {
  BookOpen,
  Calculator,
  Download,
  Globe,
  HardDrive,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import type {
  ExperimentRecord,
  PolicyWatchState,
  ProductMaster,
  ResearchEntry,
  StudioEconomicsProfile,
} from '../types/phonics';
import { exportWorkspaceAsJson } from '../lib/exporters';
import { getStudioState, importWorkspaceBackup } from '../lib/studioStore';
import { StudioEconomicsView } from './StudioEconomicsView';
import { ResearchView } from './ResearchView';
import { GoogleDriveView } from './GoogleDriveView';
import { PolicyWatchPanel } from './PolicyWatchBar';
import type { UploadedProductFile } from '../lib/productFileUpload';
import type { EtsyImportTab } from './EtsyImportModal';

export type SettingsSubTab = 'economics' | 'research' | 'policy' | 'drive' | 'integrations';

interface SettingsViewProps {
  activeSubTab: SettingsSubTab;
  onChangeSubTab: (tab: SettingsSubTab) => void;
  studioEconomics: StudioEconomicsProfile;
  products: ProductMaster[];
  research: ResearchEntry[];
  experiments: ExperimentRecord[];
  policyWatch: PolicyWatchState;
  checkingPolicies: boolean;
  onRunPolicyCheck: () => Promise<void>;
  onAcknowledgePolicyCheck: (checkId: string, notes?: string) => void;
  onOpenEtsyImport: (tab?: EtsyImportTab, url?: string) => void;
  onLoadDriveFileIntoReview: (file: UploadedProductFile, webViewLink?: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const SUB_TABS: Array<{
  id: SettingsSubTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'economics', label: 'Economics', icon: Calculator },
  { id: 'research', label: 'Research Library', icon: BookOpen },
  { id: 'policy', label: 'Etsy Policy Watch', icon: ShieldCheck },
  { id: 'drive', label: 'Google Drive', icon: HardDrive },
  { id: 'integrations', label: 'Etsy & Backup', icon: Globe },
];

export function SettingsView({
  activeSubTab,
  onChangeSubTab,
  studioEconomics,
  products,
  research,
  experiments,
  policyWatch,
  checkingPolicies,
  onRunPolicyCheck,
  onAcknowledgePolicyCheck,
  onOpenEtsyImport,
  onLoadDriveFileIntoReview,
  onNotify,
}: SettingsViewProps) {
  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const result = importWorkspaceBackup(String(reader.result || ''));
        onNotify(`Restored backup (${result.productsCount} products).`);
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Invalid backup file.', 'error');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
            Settings &amp; Library
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Configure your shop economics, reusable market research, Etsy policy checks, Google
            Drive connection, and workspace backups.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg shrink-0 self-start md:self-auto">
          {SUB_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onChangeSubTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white text-[#1C1917] shadow-xs'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {activeSubTab === 'economics' && (
        <StudioEconomicsView profile={studioEconomics} onNotify={onNotify} />
      )}

      {activeSubTab === 'research' && (
        <ResearchView
          research={research}
          experiments={experiments}
          products={products}
          policyWatch={policyWatch}
          checkingPolicies={checkingPolicies}
          onRunPolicyCheck={onRunPolicyCheck}
          onAcknowledgePolicyCheck={onAcknowledgePolicyCheck}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === 'policy' && (
        <PolicyWatchPanel
          policyWatch={policyWatch}
          checking={checkingPolicies}
          onRunCheck={onRunPolicyCheck}
          onAcknowledge={onAcknowledgePolicyCheck}
        />
      )}

      {activeSubTab === 'drive' && (
        <GoogleDriveView
          products={products}
          onLoadIntoEtsyReview={(file, driveItem) => {
            onLoadDriveFileIntoReview(file, driveItem.webViewLink);
            onNotify(`Loaded "${driveItem.name}" into Etsy Listing Review.`);
          }}
          onNotify={onNotify}
        />
      )}

      {activeSubTab === 'integrations' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Etsy Shop Connection &amp; Bulk Import
              </h2>
              <p className="text-sm text-[#57534E] mt-1">
                Import your existing Etsy listings via API, CSV export, direct URL, or pasted copy.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenEtsyImport('api')}
                className="h-10 inline-flex items-center gap-2 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-4 h-4" />
                Open Etsy Importer
              </button>
              <button
                type="button"
                onClick={() => onOpenEtsyImport('csv')}
                className="h-10 inline-flex items-center gap-2 px-4 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
              >
                Import Etsy CSV
              </button>
            </div>
          </section>

          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Workspace Backup &amp; Restore
              </h2>
              <p className="text-sm text-[#57534E] mt-1">
                Download a full JSON snapshot of your products, reviews, economics profile,
                opportunities, and VA briefs—or restore a saved backup.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  exportWorkspaceAsJson(getStudioState());
                  onNotify('Downloaded full Phonics Planet backup JSON.');
                }}
                className="h-10 inline-flex items-center gap-2 px-4 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Export Backup JSON
              </button>
              <label className="h-10 inline-flex items-center gap-2 px-4 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap">
                <Upload className="w-4 h-4" />
                Restore Backup JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportBackup}
                  className="hidden"
                />
              </label>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}

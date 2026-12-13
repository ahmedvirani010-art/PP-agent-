import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileJson,
  FileSearch,
  FileText,
  FileUp,
  Globe,
  HardDrive,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import {
  type EtsyReviewReport,
  formatFirestoreDate,
  getStateMeta,
  type MetricSnapshot,
  PHONICS_FAMILIES,
  PRODUCT_STATES,
  PRODUCT_TYPES,
  type ProductMaster,
  type ProductStatus,
  type ProductSyncResult,
  type StandardAlignment,
  type VersionHistoryEntry,
} from '../types/phonics';
import {
  addMetricSnapshot,
  createApprovalItem,
  createProductMaster,
  deleteProductMaster,
  listProductSubcollections,
  sanitizeProductCode,
  transitionProductStatus,
  updateProductMaster,
} from '../lib/studioStore';
import {
  exportCatalogAsCsv,
  exportProductAsJson,
  exportProductAsMarkdown,
} from '../lib/exporters';
import {
  formatFileSize,
  PRODUCT_FILE_ACCEPT,
  readProductFileAsBase64,
  type UploadedProductFile,
} from '../lib/productFileUpload';
import { exportEtsyReviewPdf } from '../lib/pdfReportExporter';
import { formatV4ScoreDisplay, getReportScoreDisplay } from '../lib/etsyV4Engine';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';

interface ProductMasterViewProps {
  products: ProductMaster[];
  selectedProductId: string | null;
  openCreateModal: boolean;
  onCloseCreateModal: () => void;
  onOpenCreateModal: () => void;
  onSelectProduct: (id: string | null) => void;
  onReviewProduct: (id: string) => void;
  onOpenEtsyImport: (tab?: 'api' | 'csv' | 'url' | 'raw', url?: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

type InspectorTab = 'identity' | 'education' | 'commercial' | 'assets' | 'history';

export function ProductMasterView({
  products,
  selectedProductId,
  openCreateModal,
  onCloseCreateModal,
  onOpenCreateModal,
  onSelectProduct,
  onReviewProduct,
  onOpenEtsyImport,
  onNotify,
}: ProductMasterViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [familyFilter, setFamilyFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [healthFilter, setHealthFilter] = useState<'ALL' | 'NEEDS_ATTENTION' | 'GOOD' | 'UNREVIEWED'>('ALL');
  const [sortBy, setSortBy] = useState<'PRIORITY' | 'UPDATED' | 'NAME'>('PRIORITY');

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = products.filter((p) => {
      const matchesSearch =
        !q ||
        p.productCode.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        p.listing.etsyTitle.toLowerCase().includes(q) ||
        p.education.phonicsSkill.toLowerCase().includes(q);
      const matchesFamily = familyFilter === 'ALL' || p.family === familyFilter;
      const matchesStatus = statusFilter === 'ALL' || p.status === statusFilter;

      const isNeedsAttention =
        p.latestReviewStatus === 'CRITICAL_FAIL' ||
        p.latestReviewStatus === 'NEEDS_REVISION' ||
        (typeof p.latestReviewScore === 'number' && p.latestReviewScore < 80);
      const isGood =
        p.latestReviewStatus === 'PASS' &&
        (p.latestReviewScore === null || p.latestReviewScore >= 80);

      const matchesHealth =
        healthFilter === 'ALL' ||
        (healthFilter === 'NEEDS_ATTENTION' && isNeedsAttention) ||
        (healthFilter === 'GOOD' && isGood) ||
        (healthFilter === 'UNREVIEWED' && p.latestReviewStatus === 'UNREVIEWED');

      return matchesSearch && matchesFamily && matchesStatus && matchesHealth;
    });

    const priorityRank = (p: ProductMaster) => {
      if (p.latestReviewStatus === 'CRITICAL_FAIL') return 0;
      if (p.latestReviewStatus === 'NEEDS_REVISION') return 1;
      if (p.latestReviewStatus === 'UNREVIEWED') return 2;
      return 3;
    };

    return [...list].sort((a, b) => {
      if (sortBy === 'PRIORITY') {
        const diff = priorityRank(a) - priorityRank(b);
        if (diff !== 0) return diff;
        return a.name.localeCompare(b.name);
      }
      if (sortBy === 'NAME') {
        return a.name.localeCompare(b.name);
      }
      return String(b.updatedAt || '').localeCompare(String(a.updatedAt || ''));
    });
  }, [products, searchQuery, familyFilter, statusFilter, healthFilter, sortBy]);

  return (
    <div className="space-y-6">
      {selectedProduct ? (
        <ProductInspector
          product={selectedProduct}
          onBack={() => onSelectProduct(null)}
          onReview={() => onReviewProduct(selectedProduct.id)}
          onDeleted={() => onSelectProduct(null)}
          onNotify={onNotify}
        />
      ) : (
        <>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
            <div>
              <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
                Products
              </h1>
              <p className="text-sm text-[#57534E] mt-1">
                Manage your Phonics Planet catalog, check listing health, and open any Etsy listing
                for review.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={() => onOpenEtsyImport('api')}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5 text-[#B8421B]" />
                Import from Etsy
              </button>
              <button
                type="button"
                onClick={() => exportCatalogAsCsv(products)}
                disabled={products.length === 0}
                className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] disabled:opacity-40 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </button>
              <button
                type="button"
                onClick={onOpenCreateModal}
                className="h-10 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                New Product
              </button>
            </div>
          </div>

          {/* Search, Filter & Sort Bar */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
            <div className="relative lg:col-span-4">
              <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by name, skill, ID, or Etsy title…"
                className="w-full h-10 pl-9 pr-3.5 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
            <select
              value={familyFilter}
              onChange={(e) => setFamilyFilter(e.target.value)}
              className="lg:col-span-2 h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B8421B]"
            >
              <option value="ALL">All Phonics Skills</option>
              {PHONICS_FAMILIES.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <select
              value={healthFilter}
              onChange={(e) =>
                setHealthFilter(
                  e.target.value as 'ALL' | 'NEEDS_ATTENTION' | 'GOOD' | 'UNREVIEWED'
                )
              }
              className="lg:col-span-2 h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B8421B]"
            >
              <option value="ALL">All Listing Health</option>
              <option value="NEEDS_ATTENTION">Needs Attention</option>
              <option value="GOOD">Ready / Good</option>
              <option value="UNREVIEWED">Not Reviewed Yet</option>
            </select>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="lg:col-span-2 h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B8421B]"
            >
              <option value="ALL">All Stages</option>
              {PRODUCT_STATES.map((s) => (
                <option key={s.status} value={s.status}>
                  {s.label}
                </option>
              ))}
            </select>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'PRIORITY' | 'UPDATED' | 'NAME')}
              className="lg:col-span-2 h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg text-[#1C1917] focus:outline-none focus:border-[#B8421B]"
            >
              <option value="PRIORITY">Sort: Priority First</option>
              <option value="UPDATED">Sort: Recently Updated</option>
              <option value="NAME">Sort: Name A–Z</option>
            </select>
          </div>

          {/* Table or Empty State */}
          {products.length === 0 ? (
            <div className="bg-white border border-[#E7E5E4] rounded-xl p-12 text-center">
              <h2 className="font-editorial text-xl font-semibold text-[#1C1917] mb-2">
                No Product Master records yet
              </h2>
              <p className="text-sm text-[#57534E] max-w-md mx-auto mb-6">
                Create your first Phonics Planet product record (for example{' '}
                <span className="font-mono text-xs text-[#1C1917]">PP-CVC-SHORT-A-001</span>) to
                centralize its phonics scope, verified standards, and Etsy listing copy.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => onOpenEtsyImport('api')}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer"
                >
                  <Globe className="w-4 h-4" />
                  Sync Whole Etsy Store
                </button>
                <button
                  type="button"
                  onClick={onOpenCreateModal}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Create First Product Record
                </button>
              </div>
            </div>
          ) : filteredProducts.length === 0 ? (
            <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 text-center">
              <p className="text-sm text-[#57534E]">
                No products match your current search or filter criteria.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setFamilyFilter('ALL');
                  setStatusFilter('ALL');
                }}
                className="mt-3 text-xs font-medium text-[#B8421B] hover:text-[#9A3412] cursor-pointer"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <div className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-xs font-medium text-[#78716C]">
                      <th className="py-3 px-5">Product ID &amp; Name</th>
                      <th className="py-3 px-4">Family / Type</th>
                      <th className="py-3 px-4">State</th>
                      <th className="py-3 px-4 text-right">Standards</th>
                      <th className="py-3 px-4 text-right">Etsy Tags</th>
                      <th className="py-3 px-4 text-right">Review Score</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4] text-sm">
                    {filteredProducts.map((p) => {
                      const stateMeta = getStateMeta(p.status);
                      return (
                        <tr key={p.id} className="hover:bg-[#FAF8F5] transition-colors">
                          <td className="py-3.5 px-5">
                            <button
                              type="button"
                              onClick={() => onSelectProduct(p.id)}
                              className="text-left group cursor-pointer"
                            >
                              <div className="font-mono text-xs text-[#78716C]">
                                {p.productCode} · v{p.version}
                              </div>
                              <div className="font-medium text-[#1C1917] group-hover:text-[#B8421B] transition-colors">
                                {p.name}
                              </div>
                            </button>
                          </td>
                          <td className="py-3.5 px-4 text-xs text-[#57534E]">
                            <div>{p.family}</div>
                            <div className="text-[#78716C]">
                              {p.productType}
                              {p.grade ? ` · ${p.grade}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-xs">
                            <div className="font-medium text-[#1C1917] whitespace-nowrap">
                              {stateMeta.label}
                            </div>
                            <div className="text-[#78716C]">{stateMeta.phase}</div>
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#57534E]">
                            {p.standards.length}
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs text-[#57534E]">
                            {p.listing.etsyTags.length}/13
                          </td>
                          <td className="py-3.5 px-4 text-right font-mono tabular-nums text-xs">
                            {p.latestReviewStatus === 'UNREVIEWED' ? (
                              <span className="text-[#78716C]">—</span>
                            ) : (
                              (() => {
                                const display = formatV4ScoreDisplay({
                                  overallScore: p.latestReviewScore,
                                  earned: p.latestReviewEarned,
                                  assessable: p.latestReviewAssessable,
                                  coveragePct: p.latestReviewCoveragePct,
                                });
                                return (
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
                                );
                              })()
                            )}
                          </td>
                          <td className="py-3.5 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3">
                              <button
                                type="button"
                                onClick={() => onReviewProduct(p.id)}
                                className="text-xs font-medium text-[#B8421B] hover:text-[#9A3412] cursor-pointer"
                              >
                                Etsy Review
                              </button>
                              <button
                                type="button"
                                onClick={() => onSelectProduct(p.id)}
                                className="text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                              >
                                Inspect
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}

      {openCreateModal && (
        <CreateProductModal
          onClose={onCloseCreateModal}
          onCreated={(prod) => {
            onCloseCreateModal();
            onSelectProduct(prod.id);
            onNotify(`Created Product Master record ${prod.productCode}.`);
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

function CreateProductModal({
  onClose,
  onCreated,
  onNotify,
}: {
  onClose: () => void;
  onCreated: (product: ProductMaster) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [productCode, setProductCode] = useState('PP-CVC-SHORT-A-001');
  const [name, setName] = useState('');
  const [family, setFamily] = useState<string>(PHONICS_FAMILIES[0]);
  const [series, setSeries] = useState('');
  const [productType, setProductType] = useState<string>(PRODUCT_TYPES[0]);
  const [grade, setGrade] = useState('Kindergarten – 1st Grade');
  const [targetAge, setTargetAge] = useState('5–7 years');
  const [audience, setAudience] = useState('Teachers & Parents');
  const [status, setStatus] = useState<ProductStatus>('LISTING_ASSETS_READY');
  const [phonicsSkill, setPhonicsSkill] = useState('');
  const [etsyTitle, setEtsyTitle] = useState('');
  const [etsyPrice, setEtsyPrice] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('Please enter a product name.', 'error');
      return;
    }
    setSaving(true);
    try {
      const created = await createProductMaster({
        productCode: sanitizeProductCode(productCode),
        name: name.trim(),
        family,
        series,
        productType,
        grade,
        targetAge,
        audience,
        status,
        education: { phonicsSkill },
        listing: { etsyTitle, etsyPrice },
      });
      onCreated(created);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to create product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1917]/40 flex items-center justify-center p-4">
      <div className="w-full max-w-2xl bg-white border border-[#E7E5E4] rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E7E5E4] flex items-center justify-between">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              Create Product Master Record
            </h2>
            <p className="text-xs text-[#78716C]">
              Assign a permanent Product ID as the single source of truth.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#78716C] hover:text-[#1C1917] rounded-lg cursor-pointer"
            aria-label="Close modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Permanent Product ID
              </label>
              <input
                type="text"
                value={productCode}
                onChange={(e) => setProductCode(e.target.value.toUpperCase())}
                required
                placeholder="PP-CVC-SHORT-A-001"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Initial Workflow State
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              >
                {PRODUCT_STATES.map((s) => (
                  <option key={s.status} value={s.status}>
                    {s.label} ({s.phase})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">Product Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              placeholder="e.g., CVC Short A Decodable Worksheets & Blending Pack"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Phonics Family
              </label>
              <select
                value={family}
                onChange={(e) => setFamily(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              >
                {PHONICS_FAMILIES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Product Type</label>
              <select
                value={productType}
                onChange={(e) => setProductType(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              >
                {PRODUCT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Series (Optional)
              </label>
              <input
                type="text"
                value={series}
                onChange={(e) => setSeries(e.target.value)}
                placeholder="e.g., CVC Safari Series"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Grade Level</label>
              <input
                type="text"
                value={grade}
                onChange={(e) => setGrade(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Target Age</label>
              <input
                type="text"
                value={targetAge}
                onChange={(e) => setTargetAge(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Audience</label>
              <input
                type="text"
                value={audience}
                onChange={(e) => setAudience(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
          </div>

          <div className="pt-2 border-t border-[#E7E5E4] grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Primary Phonics Skill (Optional)
              </label>
              <input
                type="text"
                value={phonicsSkill}
                onChange={(e) => setPhonicsSkill(e.target.value)}
                placeholder="e.g., Short /a/ CVC word families (-at, -an, -ap, -am)"
                className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Etsy Price (Optional)
              </label>
              <input
                type="text"
                value={etsyPrice}
                onChange={(e) => setEtsyPrice(e.target.value)}
                placeholder="$4.99"
                className="w-full px-3 py-2 text-sm font-mono bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Current Etsy Title (Optional · {etsyTitle.length}/140)
            </label>
            <input
              type="text"
              value={etsyTitle}
              onChange={(e) => setEtsyTitle(e.target.value)}
              maxLength={200}
              placeholder="Paste existing Etsy title if already drafted or published"
              className="w-full px-3 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
            />
          </div>

          <div className="pt-4 border-t border-[#E7E5E4] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              {saving ? 'Creating…' : 'Create Product Record'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProductInspector({
  product,
  onBack,
  onReview,
  onDeleted,
  onNotify,
}: {
  product: ProductMaster;
  onBack: () => void;
  onReview: () => void;
  onDeleted: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}) {
  const [tab, setTab] = useState<InspectorTab>('identity');
  const [draft, setDraft] = useState<ProductMaster>(product);
  const [tagsText, setTagsText] = useState(product.listing.etsyTags.join(', '));
  const [imgSeqText, setImgSeqText] = useState(product.listing.etsyImageSequence.join('\n'));
  const [altTextStr, setAltTextStr] = useState(product.listing.etsyImageAltTexts.join('\n'));
  const [saving, setSaving] = useState(false);
  const [transitionNote, setTransitionNote] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Subcollections
  const [subLoading, setSubLoading] = useState(false);
  const [reviews, setReviews] = useState<EtsyReviewReport[]>([]);
  const [metrics, setMetrics] = useState<MetricSnapshot[]>([]);
  const [history, setHistory] = useState<VersionHistoryEntry[]>([]);

  // New standard form
  const [newStd, setNewStd] = useState<StandardAlignment>({
    jurisdiction: 'US',
    framework: 'Common Core (CCSS)',
    grade: product.grade || 'K',
    standardCode: '',
    standardText: '',
    alignmentStrength: 'Direct',
    evidence: '',
    verificationDate: new Date().toISOString().slice(0, 10),
  });

  // New metric snapshot form
  const [metricForm, setMetricForm] = useState({
    channel: 'Etsy' as MetricSnapshot['channel'],
    periodLabel: 'Last 30 Days',
    views: '',
    clicks: '',
    favorites: '',
    orders: '',
    revenue: '',
    reviewsCount: '',
    avgRating: '',
    notes: '',
  });

  // Uploaded product file for description & scope sync (held in memory only, never persisted as raw bytes)
  const [uploadedFile, setUploadedFile] = useState<UploadedProductFile | null>(null);
  const [syncingProduct, setSyncingProduct] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<ProductSyncResult | null>(null);
  const [syncQueued, setSyncQueued] = useState(false);
  const [drivePickerMode, setDrivePickerMode] = useState<'product-sync' | 'link-only' | null>(null);

  useEffect(() => {
    setDraft(product);
    setTagsText(product.listing.etsyTags.join(', '));
    setImgSeqText(product.listing.etsyImageSequence.join('\n'));
    setAltTextStr(product.listing.etsyImageAltTexts.join('\n'));
  }, [product]);

  useEffect(() => {
    setUploadedFile(null);
    setSyncResult(null);
    setSyncError(null);
    setSyncQueued(false);
  }, [product.id]);

  const loadSubcollections = async () => {
    setSubLoading(true);
    try {
      const data = await listProductSubcollections(product.id);
      setReviews(data.reviews);
      setMetrics(data.metrics);
      setHistory(data.history);
    } catch (err) {
      console.error(err);
    } finally {
      setSubLoading(false);
    }
  };

  useEffect(() => {
    loadSubcollections();
  }, [product.id]);

  const stateMeta = getStateMeta(product.status);

  const handleSave = async () => {
    setSaving(true);
    try {
      const parsedTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 13);
      const parsedSeq = imgSeqText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      const parsedAlt = altTextStr
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      await updateProductMaster(product.id, {
        productCode: draft.productCode,
        name: draft.name,
        family: draft.family,
        series: draft.series,
        productType: draft.productType,
        version: draft.version,
        targetAge: draft.targetAge,
        grade: draft.grade,
        audience: draft.audience,
        education: draft.education,
        standards: draft.standards,
        listing: {
          ...draft.listing,
          etsyTags: parsedTags,
          etsyImageSequence: parsedSeq,
          etsyImageAltTexts: parsedAlt,
        },
        assets: draft.assets,
      });
      onNotify(`Saved changes to ${draft.productCode}.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save Product Master.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleProductFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSyncError(null);
    try {
      const loaded = await readProductFileAsBase64(file);
      setUploadedFile(loaded);
      setSyncResult(null);
      setSyncQueued(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read product file.';
      setSyncError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleRunProductSync = async () => {
    if (!uploadedFile) {
      setSyncError('Upload your product file (PDF, page image, or text) first.');
      return;
    }
    setSyncingProduct(true);
    setSyncError(null);
    setSyncQueued(false);
    try {
      const parsedTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 13);

      const response = await fetch('/api/product-sync-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: {
            productCode: draft.productCode,
            name: draft.name,
            family: draft.family,
            series: draft.series,
            productType: draft.productType,
            grade: draft.grade,
            targetAge: draft.targetAge,
            audience: draft.audience,
            education: draft.education,
            standards: draft.standards,
          },
          listing: {
            ...draft.listing,
            etsyTags: parsedTags,
          },
          file: {
            name: uploadedFile.name,
            mimeType: uploadedFile.mimeType,
            data: uploadedFile.data,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not sync description with uploaded product.');
      }
      setSyncResult(data as ProductSyncResult);
      onNotify(`Analyzed ${uploadedFile.name}. Review and apply the synced description below.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Product sync failed.';
      setSyncError(msg);
      onNotify(msg, 'error');
    } finally {
      setSyncingProduct(false);
    }
  };

  const handleApplySyncedProduct = async () => {
    if (!syncResult) return;
    setSaving(true);
    try {
      const parsedTags = tagsText
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 13);
      const parsedSeq = imgSeqText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);
      const parsedAlt = altTextStr
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 10);

      const nextListing = {
        ...draft.listing,
        etsyDescription: syncResult.syncedListing.etsyDescription || draft.listing.etsyDescription,
        etsyAttributes: syncResult.syncedListing.etsyAttributes || draft.listing.etsyAttributes,
        etsyFaq: syncResult.syncedListing.etsyFaq || draft.listing.etsyFaq,
        etsyTags: parsedTags,
        etsyImageSequence: parsedSeq,
        etsyImageAltTexts: parsedAlt,
      };

      const nextEducation = {
        ...draft.education,
        learningObjective: syncResult.syncedEducation.learningObjective || draft.education.learningObjective,
        phonicsSkill: syncResult.syncedEducation.phonicsSkill || draft.education.phonicsSkill,
        scope: syncResult.syncedEducation.scope || draft.education.scope,
        decodingSkills: syncResult.syncedEducation.decodingSkills || draft.education.decodingSkills,
        encodingSkills: syncResult.syncedEducation.encodingSkills || draft.education.encodingSkills,
        vocabularyConstraints:
          syncResult.syncedEducation.vocabularyConstraints || draft.education.vocabularyConstraints,
        heartWords: syncResult.syncedEducation.heartWords || draft.education.heartWords,
      };

      const nextAssets = {
        ...draft.assets,
        uploadedFileName: uploadedFile?.name || draft.assets.uploadedFileName || '',
        uploadedFileSummary: syncResult.fileSummary || draft.assets.uploadedFileSummary || '',
        uploadedAt: new Date().toISOString(),
      };

      const nextGrade = syncResult.syncedEducation.targetGrade || draft.grade;
      const nextTargetAge = syncResult.syncedEducation.targetAge || draft.targetAge;

      setDraft((prev) => ({
        ...prev,
        grade: nextGrade,
        targetAge: nextTargetAge,
        education: nextEducation,
        listing: nextListing,
        assets: nextAssets,
      }));

      await updateProductMaster(product.id, {
        productCode: draft.productCode,
        name: draft.name,
        family: draft.family,
        series: draft.series,
        productType: draft.productType,
        version: draft.version,
        targetAge: nextTargetAge,
        grade: nextGrade,
        audience: draft.audience,
        education: nextEducation,
        standards: draft.standards,
        listing: nextListing,
        assets: nextAssets,
      });

      onNotify(`Synced Etsy description & educational scope with ${uploadedFile?.name || 'uploaded product'}.`);
      loadSubcollections();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to apply synced description.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleQueueSyncedApproval = async () => {
    if (!syncResult) return;
    try {
      await createApprovalItem({
        productId: product.id,
        productCode: draft.productCode,
        productName: draft.name,
        gateType: 'LISTING_OPTIMIZATION',
        recommendation: `Sync Etsy description, attributes, and FAQ with uploaded product file (${uploadedFile?.name || 'digital product'})`,
        why:
          syncResult.discrepancies.length > 0
            ? `${syncResult.discrepancies.length} discrepancy(ies) found between current Etsy copy and the uploaded product file.`
            : 'Aligns Etsy listing copy directly with observed pages, activities, and phonics patterns in the uploaded file.',
        evidence: `${syncResult.observedPageCount} · Answer Key: ${syncResult.hasAnswerKey}. ${syncResult.fileSummary}`,
        evidenceType: 'OBSERVED',
        confidence: 'HIGH',
        expectedImpact: 'Eliminates buyer confusion and matches storefront copy 100% with the actual downloadable product.',
        action: 'Approve to apply the product-synced description, attributes, and FAQ to the Product Master Record.',
        proposedPatch: {
          etsyDescription: syncResult.syncedListing.etsyDescription,
          etsyAttributes: syncResult.syncedListing.etsyAttributes,
          etsyFaq: syncResult.syncedListing.etsyFaq,
        },
      });
      setSyncQueued(true);
      onNotify('Queued product-synced description in Human Approval Queue.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not queue approval.', 'error');
    }
  };

  const handleTransition = async (nextStatus: ProductStatus) => {
    const nextMeta = getStateMeta(nextStatus);
    if (nextMeta.requiresGate) {
      try {
        await createApprovalItem({
          productId: product.id,
          productCode: product.productCode,
          productName: product.name,
          gateType: nextMeta.requiresGate,
          recommendation:
            nextMeta.requiresGate === 'GATE_1_PRODUCT'
              ? `Approve educational product ${product.productCode} to enter Asset & Commercial Factory`
              : `Approve commercial package for ${product.productCode} to go live on Etsy`,
          why: `State machine transition from ${product.status} to ${nextStatus} requires explicit human approval per Phonics Planet Governance.`,
          evidence:
            product.latestReviewStatus === 'UNREVIEWED'
              ? 'No AI Etsy review logged yet; manual review required.'
              : (() => {
                  const display = formatV4ScoreDisplay({
                    overallScore: product.latestReviewScore,
                    earned: product.latestReviewEarned,
                    assessable: product.latestReviewAssessable,
                    coveragePct: product.latestReviewCoveragePct,
                  });
                  return `Latest AI Etsy Review: ${display.primaryLabel} (${display.secondaryLabel} · ${product.latestReviewStatus}). Standards verified: ${product.standards.length}.`;
                })(),
          evidenceType: 'OBSERVED',
          confidence: 'HIGH',
          expectedImpact: 'Unlocks next controlled publishing phase',
          action: `Approve to advance ${product.productCode} to ${nextStatus}.`,
          proposedPatch: { targetStatus: nextStatus },
        });
        onNotify(
          `Queued Human Approval ${nextMeta.requiresGate === 'GATE_1_PRODUCT' ? 'Gate #1' : 'Gate #2'} in Approval Queue.`
        );
      } catch (err) {
        onNotify(err instanceof Error ? err.message : 'Could not queue gate approval.', 'error');
      }
      return;
    }

    try {
      await transitionProductStatus(
        product,
        nextStatus,
        transitionNote || `Orchestrator transition to ${nextStatus}.`
      );
      setTransitionNote('');
      onNotify(`Advanced ${product.productCode} to ${nextMeta.label}.`);
      loadSubcollections();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to change state.', 'error');
    }
  };

  const handleAddStandard = () => {
    if (!newStd.standardCode.trim() || !newStd.standardText.trim()) {
      onNotify('Enter both a standard code and standard text.', 'error');
      return;
    }
    setDraft((prev) => ({
      ...prev,
      standards: [...prev.standards, { ...newStd }],
    }));
    setNewStd({
      ...newStd,
      standardCode: '',
      standardText: '',
      evidence: '',
    });
  };

  const handleAddMetric = async (e: React.FormEvent) => {
    e.preventDefault();
    const views = Number(metricForm.views) || 0;
    const clicks = Number(metricForm.clicks) || 0;
    const orders = Number(metricForm.orders) || 0;
    const ctr = views > 0 ? Number(((clicks / views) * 100).toFixed(2)) : 0;
    const conversionRate = clicks > 0 ? Number(((orders / clicks) * 100).toFixed(2)) : 0;

    try {
      await addMetricSnapshot(product.id, {
        channel: metricForm.channel,
        periodLabel: metricForm.periodLabel,
        views,
        clicks,
        ctr,
        favorites: Number(metricForm.favorites) || 0,
        orders,
        conversionRate,
        revenue: Number(metricForm.revenue) || 0,
        reviewsCount: Number(metricForm.reviewsCount) || 0,
        avgRating: Number(metricForm.avgRating) || 0,
        notes: metricForm.notes,
      });
      setMetricForm({
        channel: 'Etsy',
        periodLabel: 'Last 30 Days',
        views: '',
        clicks: '',
        favorites: '',
        orders: '',
        revenue: '',
        reviewsCount: '',
        avgRating: '',
        notes: '',
      });
      onNotify('Logged timestamped MetricSnapshot.');
      loadSubcollections();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to log metrics.', 'error');
    }
  };

  const handleDelete = async () => {
    try {
      await deleteProductMaster(product.id);
      onNotify(`Deleted ${product.productCode}.`);
      onDeleted();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to delete product.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Action Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
        <div>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#57534E] hover:text-[#1C1917] mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Product Master DB
          </button>
          <div className="flex flex-wrap items-baseline gap-2.5">
            <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917]">
              {product.name}
            </h1>
            <span className="font-mono text-xs text-[#78716C]">
              {product.productCode} · v{product.version} · {stateMeta.label}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => exportProductAsJson(product, { reviews, metrics, history })}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            product.json
          </button>
          <button
            type="button"
            onClick={() => exportProductAsMarkdown(product, reviews[0])}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            Markdown
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-[#F3EFEA] hover:bg-[#E7E5E4] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {saving ? 'Saving…' : 'Save Changes'}
          </button>
          <button
            type="button"
            onClick={onReview}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer whitespace-nowrap"
          >
            <FileSearch className="w-3.5 h-3.5" />
            Run Etsy Review
          </button>
        </div>
      </div>

      {/* Segmented Inspector Navigation */}
      <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg overflow-x-auto w-fit max-w-full">
        {(
          [
            ['identity', 'Identity & State'],
            ['education', `Education & Standards (${draft.standards.length})`],
            ['commercial', 'Etsy & Commercial'],
            ['assets', 'Assets & Links'],
            ['history', `Reviews & Metrics (${reviews.length})`],
          ] as Array<[InspectorTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              tab === key
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Tab 1: Identity & State Machine */}
      {tab === 'identity' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
              Canonical Identity
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Product ID</label>
                <input
                  type="text"
                  value={draft.productCode}
                  onChange={(e) => setDraft({ ...draft, productCode: e.target.value.toUpperCase() })}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Version</label>
                <input
                  type="text"
                  value={draft.version}
                  onChange={(e) => setDraft({ ...draft, version: e.target.value })}
                  className="w-full px-3 py-2 text-sm font-mono border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Product Name</label>
              <input
                type="text"
                value={draft.name}
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Family</label>
                <select
                  value={draft.family}
                  onChange={(e) => setDraft({ ...draft, family: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg bg-white"
                >
                  {PHONICS_FAMILIES.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Type</label>
                <select
                  value={draft.productType}
                  onChange={(e) => setDraft({ ...draft, productType: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg bg-white"
                >
                  {PRODUCT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Series</label>
                <input
                  type="text"
                  value={draft.series}
                  onChange={(e) => setDraft({ ...draft, series: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Grade</label>
                <input
                  type="text"
                  value={draft.grade}
                  onChange={(e) => setDraft({ ...draft, grade: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Target Age</label>
                <input
                  type="text"
                  value={draft.targetAge}
                  onChange={(e) => setDraft({ ...draft, targetAge: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Audience</label>
                <input
                  type="text"
                  value={draft.audience}
                  onChange={(e) => setDraft({ ...draft, audience: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>

            <div className="pt-4 border-t border-[#E7E5E4] flex items-center justify-between">
              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-[#B91C1C] hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete product record
                </button>
              ) : (
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-[#B91C1C] font-medium">Confirm permanent deletion?</span>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="px-2.5 py-1 bg-[#B91C1C] text-white rounded cursor-pointer"
                  >
                    Yes, Delete
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    className="text-[#57534E] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save Identity'}
              </button>
            </div>
          </div>

          {/* Orchestrator & State Machine */}
          <div className="lg:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
            <div>
              <p className="text-xs font-medium text-[#B8421B] mb-1">Orchestrator / Router</p>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Controlled State Machine
              </h2>
              <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                {stateMeta.orchestratorGuidance}
              </p>
            </div>

            <div className="p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
              <div className="text-xs text-[#78716C]">Current State</div>
              <div className="font-mono text-sm font-semibold text-[#1C1917] mt-0.5">
                {product.status}
              </div>
              <div className="text-xs text-[#57534E] mt-1">
                Phase: {stateMeta.phase} · Updated {formatFirestoreDate(product.updatedAt)}
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Transition Note (logged to Version History)
              </label>
              <input
                type="text"
                value={transitionNote}
                onChange={(e) => setTransitionNote(e.target.value)}
                placeholder="Optional rationale for advancing state…"
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              />
            </div>

            <div className="space-y-2">
              <p className="text-xs font-medium text-[#57534E]">Permitted Next Transitions</p>
              {stateMeta.nextAllowed.map((nextSt) => {
                const nm = getStateMeta(nextSt);
                return (
                  <button
                    key={nextSt}
                    type="button"
                    onClick={() => handleTransition(nextSt)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 text-left text-xs bg-white border border-[#E7E5E4] hover:border-[#B8421B] rounded-lg transition-colors cursor-pointer"
                  >
                    <div>
                      <span className="font-semibold text-[#1C1917]">{nm.label}</span>
                      <span className="text-[#78716C] ml-2 font-mono">{nm.phase}</span>
                    </div>
                    {nm.requiresGate ? (
                      <span className="inline-flex items-center gap-1 text-[#B8421B] font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Queue Approval
                      </span>
                    ) : (
                      <ArrowRight className="w-3.5 h-3.5 text-[#57534E]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 2: Education & Standards */}
      {tab === 'education' && (
        <div className="space-y-6">
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                  Phonics Progression &amp; Instructional Scope
                </h2>
                <p className="text-xs text-[#78716C]">
                  Instructional logic comes first; AI Etsy Listing Reviews read these constraints
                  directly.
                </p>
              </div>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
              >
                {saving ? 'Saving…' : 'Save Education'}
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Learning Objective
                </label>
                <textarea
                  rows={2}
                  value={draft.education.learningObjective}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, learningObjective: e.target.value },
                    })
                  }
                  placeholder="Students will decode and encode CVC short-a words with accuracy..."
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Target Phonics Skill
                </label>
                <input
                  type="text"
                  value={draft.education.phonicsSkill}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, phonicsSkill: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Sequence Position
                </label>
                <input
                  type="text"
                  value={draft.education.sequencePosition}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, sequencePosition: e.target.value },
                    })
                  }
                  placeholder="e.g., Unit 2 · Short Vowels Step 1"
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Prerequisites
                </label>
                <input
                  type="text"
                  value={draft.education.prerequisites}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, prerequisites: e.target.value },
                    })
                  }
                  placeholder="Letter-sound correspondence for consonants & short a"
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Difficulty Level
                </label>
                <input
                  type="text"
                  value={draft.education.difficultyLevel}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, difficultyLevel: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Decoding Skills
                </label>
                <input
                  type="text"
                  value={draft.education.decodingSkills}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, decodingSkills: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Encoding Skills
                </label>
                <input
                  type="text"
                  value={draft.education.encodingSkills}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, encodingSkills: e.target.value },
                    })
                  }
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Vocabulary / Decodability Constraints
                </label>
                <input
                  type="text"
                  value={draft.education.vocabularyConstraints}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, vocabularyConstraints: e.target.value },
                    })
                  }
                  placeholder="Strict CVC decodable words; no digraphs or blends"
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Sight / Heart Words
                </label>
                <input
                  type="text"
                  value={draft.education.heartWords}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      education: { ...draft.education, heartWords: e.target.value },
                    })
                  }
                  placeholder="the, is, a, to"
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
          </div>

          {/* Structured Verified Standards */}
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Verified Standards Alignment (Stored Separately)
              </h2>
              <p className="text-xs text-[#78716C]">
                Write once here so Etsy, TPT, Teacher Guides, and Canva assets reuse verified
                mappings without re-researching.
              </p>
            </div>

            {draft.standards.length > 0 && (
              <div className="divide-y divide-[#E7E5E4] border-y border-[#E7E5E4]">
                {draft.standards.map((s, idx) => (
                  <div key={`${s.standardCode}-${idx}`} className="py-3 flex items-start justify-between gap-4">
                    <div>
                      <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5">
                        <span className="font-mono font-semibold text-[#1C1917]">
                          {s.standardCode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{s.framework}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {s.jurisdiction} / Grade {s.grade}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="text-[#15803D] font-medium">{s.alignmentStrength}</span>
                        {s.verificationDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>Verified {s.verificationDate}</span>
                          </>
                        )}
                      </div>
                      <p className="text-sm text-[#1C1917] mt-1">{s.standardText}</p>
                      {s.evidence && (
                        <p className="text-xs text-[#57534E] mt-0.5">Evidence: {s.evidence}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setDraft((prev) => ({
                          ...prev,
                          standards: prev.standards.filter((_, i) => i !== idx),
                        }))
                      }
                      className="text-xs text-[#B91C1C] hover:underline shrink-0 cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2">
              <input
                type="text"
                value={newStd.standardCode}
                onChange={(e) => setNewStd({ ...newStd, standardCode: e.target.value })}
                placeholder="Code (e.g., CCSS.RF.K.2)"
                className="px-3 py-2 text-xs font-mono border border-[#E7E5E4] rounded-lg"
              />
              <input
                type="text"
                value={newStd.framework}
                onChange={(e) => setNewStd({ ...newStd, framework: e.target.value })}
                placeholder="Framework (CCSS, TEKS, UK)"
                className="px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
              <input
                type="text"
                value={newStd.jurisdiction}
                onChange={(e) => setNewStd({ ...newStd, jurisdiction: e.target.value })}
                placeholder="Jurisdiction (US, UK, AU)"
                className="px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
              <select
                value={newStd.alignmentStrength}
                onChange={(e) =>
                  setNewStd({
                    ...newStd,
                    alignmentStrength: e.target.value as StandardAlignment['alignmentStrength'],
                  })
                }
                className="px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg bg-white"
              >
                <option value="Direct">Direct Alignment</option>
                <option value="Supporting">Supporting</option>
                <option value="Prerequisite">Prerequisite</option>
              </select>
              <input
                type="text"
                value={newStd.standardText}
                onChange={(e) => setNewStd({ ...newStd, standardText: e.target.value })}
                placeholder="Official standard text"
                className="sm:col-span-2 px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
              <input
                type="text"
                value={newStd.evidence}
                onChange={(e) => setNewStd({ ...newStd, evidence: e.target.value })}
                placeholder="How product activities prove alignment"
                className="sm:col-span-2 px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={handleAddStandard}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Standard Mapping
              </button>
              <span className="text-xs text-[#78716C]">
                Click Save Changes after adding or removing standards.
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Etsy & Commercial */}
      {tab === 'commercial' && (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Canonical Etsy &amp; Multi-Channel Commercial Copy
              </h2>
              <p className="text-xs text-[#78716C]">
                Etsy-first fields plus TPT and Website placeholders ready for Phase 3.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Commercial Data'}
            </button>
          </div>

          {/* Upload Digital Product File to Sync Description */}
          <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[#B8421B]">Product-to-Listing Sync</p>
                <h3 className="font-editorial text-base font-semibold text-[#1C1917] mt-0.5">
                  Upload Product File to Sync Description
                </h3>
                <p className="text-xs text-[#57534E] mt-0.5">
                  Upload your actual digital product (PDF pack, printable page image, or text guide, up to 15 MB).
                  Phonics Planet inspects the real pages and syncs your Etsy description, attributes, FAQ, and skill scope.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap transition-colors">
                  <FileUp className="w-3.5 h-3.5 text-[#B8421B]" />
                  {uploadedFile ? 'Replace Product File' : 'Upload Product File'}
                  <input
                    type="file"
                    accept={PRODUCT_FILE_ACCEPT}
                    onChange={handleProductFileSelect}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setDrivePickerMode('product-sync')}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#D6D3D1] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap transition-colors"
                >
                  <HardDrive className="w-3.5 h-3.5 text-[#B8421B]" />
                  Pick from Drive
                </button>
                {uploadedFile && (
                  <button
                    type="button"
                    onClick={handleRunProductSync}
                    disabled={syncingProduct}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap transition-colors"
                  >
                    {syncingProduct ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Inspecting Product…
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        Sync Description with Product
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {uploadedFile && (
              <div className="flex items-center justify-between gap-3 px-3.5 py-2.5 bg-white border border-[#E7E5E4] rounded-lg text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-[#B8421B] shrink-0" />
                  <span className="font-medium text-[#1C1917] truncate">{uploadedFile.name}</span>
                  <span className="font-mono text-[#78716C] shrink-0">
                    ({formatFileSize(uploadedFile.sizeBytes)})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setUploadedFile(null);
                    setSyncResult(null);
                    setSyncError(null);
                  }}
                  className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer shrink-0"
                  aria-label="Remove uploaded product file"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {!uploadedFile && draft.assets.uploadedFileName && (
              <div className="px-3.5 py-2.5 bg-white border border-[#E7E5E4] rounded-lg text-xs text-[#57534E]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-medium text-[#1C1917]">
                    Last synced product file:{' '}
                    <span className="font-mono text-[#B8421B]">{draft.assets.uploadedFileName}</span>
                  </span>
                  {draft.assets.uploadedAt && (
                    <span className="font-mono text-[#78716C]">
                      {formatFirestoreDate(draft.assets.uploadedAt)}
                    </span>
                  )}
                </div>
                {draft.assets.uploadedFileSummary && (
                  <p className="mt-1 text-[#57534E] leading-relaxed">
                    {draft.assets.uploadedFileSummary}
                  </p>
                )}
              </div>
            )}

            {syncError && (
              <div className="flex items-start gap-2 p-3 bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-xs text-[#B91C1C]">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{syncError}</span>
              </div>
            )}

            {syncResult && (
              <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-[#E7E5E4]">
                  <div>
                    <p className="text-xs font-semibold text-[#15803D] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Product Inspected &amp; Ready to Sync
                    </p>
                    <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                      {syncResult.fileSummary}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleApplySyncedProduct}
                      disabled={saving}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Apply Synced Description &amp; Scope
                    </button>
                    <button
                      type="button"
                      onClick={handleQueueSyncedApproval}
                      disabled={syncQueued}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:border-[#B8421B] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      {syncQueued ? 'Queued for Approval' : 'Queue for Approval'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                    <p className="text-[#78716C]">Observed Scope / Pages</p>
                    <p className="font-mono font-medium text-[#1C1917] mt-0.5">
                      {syncResult.observedPageCount}
                    </p>
                  </div>
                  <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                    <p className="text-[#78716C]">Answer Key in File</p>
                    <p className="font-mono font-medium text-[#1C1917] mt-0.5">
                      {syncResult.hasAnswerKey}
                    </p>
                  </div>
                  <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                    <p className="text-[#78716C]">Observed Target Grade</p>
                    <p className="font-medium text-[#1C1917] mt-0.5">
                      {syncResult.syncedEducation.targetGrade || draft.grade || 'Not specified'}
                    </p>
                  </div>
                </div>

                {(syncResult.observedActivities.length > 0 ||
                  syncResult.observedPhonicsPatterns.length > 0) && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                    {syncResult.observedActivities.length > 0 && (
                      <div>
                        <p className="font-medium text-[#1C1917] mb-1">Observed Activities</p>
                        <ul className="list-disc pl-4 space-y-0.5 text-[#57534E]">
                          {syncResult.observedActivities.map((act, idx) => (
                            <li key={idx}>{act}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {syncResult.observedPhonicsPatterns.length > 0 && (
                      <div>
                        <p className="font-medium text-[#1C1917] mb-1">Observed Phonics Patterns</p>
                        <p className="text-[#57534E] leading-relaxed">
                          {syncResult.observedPhonicsPatterns.join(' · ')}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {syncResult.discrepancies.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-[#1C1917]">
                      Discrepancies Found vs. Current Listing ({syncResult.discrepancies.length})
                    </p>
                    <div className="space-y-2">
                      {syncResult.discrepancies.map((d, idx) => (
                        <div
                          key={idx}
                          className="p-2.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-xs"
                        >
                          <div className="flex items-center gap-2 font-mono font-semibold">
                            <span
                              className={
                                d.severity === 'CRITICAL'
                                  ? 'text-[#B91C1C]'
                                  : d.severity === 'MAJOR'
                                    ? 'text-[#B8421B]'
                                    : 'text-[#57534E]'
                              }
                            >
                              {d.severity}
                            </span>
                            <span className="font-sans font-medium text-[#1C1917]">{d.issue}</span>
                          </div>
                          <p className="text-[#57534E] mt-0.5">Fix applied: {d.fixApplied}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {syncResult.syncedListing.suggestedTitleTweaks && (
                  <p className="text-xs text-[#57534E]">
                    <span className="font-medium text-[#1C1917]">Title check: </span>
                    {syncResult.syncedListing.suggestedTitleTweaks}
                  </p>
                )}

                <div>
                  <p className="text-xs font-medium text-[#1C1917] mb-1">
                    Synced Etsy Description Preview
                  </p>
                  <pre className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-xs text-[#1C1917] whitespace-pre-wrap font-sans leading-relaxed max-h-56 overflow-y-auto">
                    {syncResult.syncedListing.etsyDescription}
                  </pre>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Etsy SEO Title{' '}
                <span className="font-mono text-[#78716C]">
                  ({draft.listing.etsyTitle.length}/140)
                </span>
              </label>
              <input
                type="text"
                value={draft.listing.etsyTitle}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    listing: { ...draft.listing, etsyTitle: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Etsy Price</label>
              <input
                type="text"
                value={draft.listing.etsyPrice}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    listing: { ...draft.listing, etsyPrice: e.target.value },
                  })
                }
                placeholder="$4.99"
                className="w-full px-3 py-2 text-sm font-mono border border-[#E7E5E4] rounded-lg"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              13 Etsy Tags (comma-separated, max 20 chars each)
            </label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              placeholder="cvc worksheets, short a phonics, kindergarten reading, ..."
              className="w-full px-3 py-2 text-sm font-mono border border-[#E7E5E4] rounded-lg"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Etsy Listing Description
            </label>
            <textarea
              rows={7}
              value={draft.listing.etsyDescription}
              onChange={(e) =>
                setDraft({
                  ...draft,
                  listing: { ...draft.listing, etsyDescription: e.target.value },
                })
              }
              className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg leading-relaxed"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Etsy Attributes &amp; Category Notes
              </label>
              <textarea
                rows={3}
                value={draft.listing.etsyAttributes}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    listing: { ...draft.listing, etsyAttributes: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Etsy FAQ</label>
              <textarea
                rows={3}
                value={draft.listing.etsyFaq}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    listing: { ...draft.listing, etsyFaq: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                10-Slot Listing Image Sequence (one per line)
              </label>
              <textarea
                rows={5}
                value={imgSeqText}
                onChange={(e) => setImgSeqText(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Image Alt Texts (one per line)
              </label>
              <textarea
                rows={5}
                value={altTextStr}
                onChange={(e) => setAltTextStr(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E7E5E4] grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Live Etsy URL (Optional)
              </label>
              <input
                type="text"
                value={draft.listing.etsyUrl}
                onChange={(e) =>
                  setDraft({ ...draft, listing: { ...draft.listing, etsyUrl: e.target.value } })
                }
                placeholder="https://www.etsy.com/listing/..."
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                TPT Title (Phase 3 Ready)
              </label>
              <input
                type="text"
                value={draft.listing.tptTitle}
                onChange={(e) =>
                  setDraft({ ...draft, listing: { ...draft.listing, tptTitle: e.target.value } })
                }
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Website Title (Phase 5 Ready)
              </label>
              <input
                type="text"
                value={draft.listing.websiteTitle}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    listing: { ...draft.listing, websiteTitle: e.target.value },
                  })
                }
                className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
              />
            </div>
          </div>
        </div>
      )}

      {/* Tab 4: Assets & Links */}
      {tab === 'assets' && (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Centralized Asset Registry
              </h2>
              <p className="text-xs text-[#78716C]">
                Keep Canva designs, PDFs, answer keys, previews, and video links attached to this
                Product ID.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer"
            >
              {saving ? 'Saving…' : 'Save Asset Links'}
            </button>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-xl">
            <div className="text-xs space-y-1">
              <p className="font-medium text-[#1C1917]">
                {draft.assets.uploadedFileName
                  ? `Synced Product File: ${draft.assets.uploadedFileName}`
                  : 'No digital product file synced yet'}
              </p>
              <p className="text-[#57534E]">
                {draft.assets.uploadedFileSummary ||
                  'Upload your PDF or printable pack in Etsy & Commercial to keep your listing description synced with the actual product.'}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setDrivePickerMode('link-only')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <HardDrive className="w-3.5 h-3.5 text-[#B8421B]" />
                Link from Drive
              </button>
              <button
                type="button"
                onClick={() => setTab('commercial')}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#B8421B] bg-white border border-[#E7E5E4] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <FileUp className="w-3.5 h-3.5" />
                Upload &amp; Sync Description
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(
              [
                ['canvaUrl', 'Canva Master Design URL'],
                ['pdfUrl', 'Final Printable PDF Link'],
                ['answerKeyUrl', 'Answer Key Link'],
                ['previewPdfUrl', 'Product Preview PDF Link'],
                ['teacherGuideUrl', 'Teacher / Parent Guide Link'],
                ['zipUrl', 'Etsy / TPT ZIP Package Link'],
                ['pinterestUrl', 'Pinterest Graphics Folder'],
                ['videoUrl', 'Remotion / Product Video Link'],
              ] as Array<[keyof ProductMaster['assets'], string]>
            ).map(([field, label]) => (
              <div key={field}>
                <label className="block text-xs font-medium text-[#57534E] mb-1">{label}</label>
                <input
                  type="text"
                  value={draft.assets[field] ?? ''}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      assets: { ...draft.assets, [field]: e.target.value },
                    })
                  }
                  placeholder="https://..."
                  className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 5: Reviews, Metrics & Version History */}
      {tab === 'history' && (
        <div className="space-y-6">
          {/* Past AI Etsy Reviews */}
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                  AI Etsy Review History
                </h2>
                <p className="text-xs text-[#78716C]">
                  Immutable audit records saved for {product.productCode}
                </p>
              </div>
              <button
                type="button"
                onClick={onReview}
                className="text-xs font-medium text-[#B8421B] hover:text-[#9A3412] cursor-pointer"
              >
                + Run New Review
              </button>
            </div>
            {subLoading ? (
              <p className="text-xs text-[#78716C]">Loading audit history…</p>
            ) : reviews.length === 0 ? (
              <p className="text-sm text-[#57534E]">
                No AI Etsy Listing Reviews recorded yet for this product.
              </p>
            ) : (
              <div className="divide-y divide-[#E7E5E4]">
                {reviews.map((r) => {
                  const scoreDisplay = getReportScoreDisplay(r);
                  const unknownCount = r.v4?.rubricScores.current.unknown.length ?? 0;
                  return (
                    <div key={r.id} className="py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                        <div className="text-xs flex items-center gap-2">
                          <span className="font-mono font-semibold text-[#1C1917]">
                            {scoreDisplay.compactLabel}
                          </span>
                          <span aria-hidden="true" className="text-[#D6D3D1]">
                            ·
                          </span>
                          <span
                            className={
                              r.verdict === 'PASS' && scoreDisplay.isComplete
                                ? 'text-[#15803D] font-semibold'
                                : r.verdict === 'CRITICAL_FAIL'
                                  ? 'text-[#B91C1C] font-semibold'
                                  : 'text-[#B45309] font-semibold'
                            }
                          >
                            {r.verdict.replace('_', ' ')}
                          </span>
                          <span aria-hidden="true" className="text-[#D6D3D1]">
                            ·
                          </span>
                          <span className="font-mono text-[#57534E]">
                            SEO {r.pillarScores.seo} / Edu {r.pillarScores.educational} / Conv{' '}
                            {r.pillarScores.conversion} / Vis {r.pillarScores.visual}
                          </span>
                        </div>
                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-xs text-[#78716C]">
                            {formatFirestoreDate(r.createdAt)}
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              exportEtsyReviewPdf(r, product);
                              onNotify(`Downloaded visual PDF report for ${product.productCode}.`);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:border-[#B8421B] hover:text-[#B8421B] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            Export PDF
                          </button>
                        </div>
                      </div>
                      <p className="text-sm text-[#57534E] leading-relaxed">{r.summary}</p>
                      <p className="text-xs font-mono text-[#78716C] mt-1.5">
                        {r.criticalCount} Critical · {r.majorCount} Major · {r.minorCount} Minor ·{' '}
                        {scoreDisplay.isComplete
                          ? `${scoreDisplay.coveragePct}% coverage (Complete)`
                          : `Incomplete (${scoreDisplay.coveragePct}% coverage · ${unknownCount} outstanding criteria)`}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Timestamped MetricSnapshots */}
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4">
            <div>
              <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Performance Metric Snapshots
              </h2>
              <p className="text-xs text-[#78716C]">
                Stored as timestamped observations (never overwriting historical numbers).
              </p>
            </div>
            <form
              onSubmit={handleAddMetric}
              className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
            >
              <input
                type="text"
                value={metricForm.periodLabel}
                onChange={(e) => setMetricForm({ ...metricForm, periodLabel: e.target.value })}
                placeholder="Period (e.g. Nov 2026)"
                className="px-2.5 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded"
              />
              <input
                type="number"
                min="0"
                value={metricForm.views}
                onChange={(e) => setMetricForm({ ...metricForm, views: e.target.value })}
                placeholder="Views / Impr."
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E7E5E4] rounded"
              />
              <input
                type="number"
                min="0"
                value={metricForm.clicks}
                onChange={(e) => setMetricForm({ ...metricForm, clicks: e.target.value })}
                placeholder="Clicks / Visits"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E7E5E4] rounded"
              />
              <input
                type="number"
                min="0"
                value={metricForm.favorites}
                onChange={(e) => setMetricForm({ ...metricForm, favorites: e.target.value })}
                placeholder="Favorites"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E7E5E4] rounded"
              />
              <input
                type="number"
                min="0"
                value={metricForm.orders}
                onChange={(e) => setMetricForm({ ...metricForm, orders: e.target.value })}
                placeholder="Orders"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E7E5E4] rounded"
              />
              <input
                type="number"
                min="0"
                step="0.01"
                value={metricForm.revenue}
                onChange={(e) => setMetricForm({ ...metricForm, revenue: e.target.value })}
                placeholder="Revenue ($)"
                className="px-2.5 py-1.5 text-xs font-mono bg-white border border-[#E7E5E4] rounded"
              />
              <input
                type="text"
                value={metricForm.notes}
                onChange={(e) => setMetricForm({ ...metricForm, notes: e.target.value })}
                placeholder="Observation note (optional)"
                className="col-span-2 sm:col-span-3 lg:col-span-5 px-2.5 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded cursor-pointer"
              >
                Log Snapshot
              </button>
            </form>

            {metrics.length > 0 && (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] text-[#78716C]">
                      <th className="py-2 pr-4">Period</th>
                      <th className="py-2 px-3 text-right">Views</th>
                      <th className="py-2 px-3 text-right">Clicks</th>
                      <th className="py-2 px-3 text-right">CTR</th>
                      <th className="py-2 px-3 text-right">Favs</th>
                      <th className="py-2 px-3 text-right">Orders</th>
                      <th className="py-2 px-3 text-right">Conv.</th>
                      <th className="py-2 pl-3 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4] font-mono tabular-nums">
                    {metrics.map((m) => (
                      <tr key={m.id}>
                        <td className="py-2.5 pr-4 font-sans text-[#1C1917]">{m.periodLabel}</td>
                        <td className="py-2.5 px-3 text-right">{m.views}</td>
                        <td className="py-2.5 px-3 text-right">{m.clicks}</td>
                        <td className="py-2.5 px-3 text-right">{m.ctr}%</td>
                        <td className="py-2.5 px-3 text-right">{m.favorites}</td>
                        <td className="py-2.5 px-3 text-right">{m.orders}</td>
                        <td className="py-2.5 px-3 text-right">{m.conversionRate}%</td>
                        <td className="py-2.5 pl-3 text-right">${m.revenue.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Version & Audit History */}
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-3">
              Version &amp; Governance Trail
            </h2>
            {history.length === 0 ? (
              <p className="text-xs text-[#78716C]">No history entries recorded yet.</p>
            ) : (
              <ul className="divide-y divide-[#E7E5E4] text-xs">
                {history.map((h) => (
                  <li key={h.id} className="py-2.5 flex items-start justify-between gap-4">
                    <div>
                      <span className="font-mono text-[#1C1917] font-medium">{h.action}</span>
                      <span className="text-[#57534E] ml-2">{h.summary}</span>
                      {h.actorNote && (
                        <div className="text-[#78716C] mt-0.5">{h.actorNote}</div>
                      )}
                    </div>
                    <span className="text-[#78716C] whitespace-nowrap shrink-0">
                      {formatFirestoreDate(h.createdAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
      {drivePickerMode && (
        <GoogleDrivePickerModal
          mode={drivePickerMode}
          onClose={() => setDrivePickerMode(null)}
          onSelectDownloadedFile={(file, driveItem) => {
            setUploadedFile(file);
            setSyncResult(null);
            setSyncError(null);
            setSyncQueued(false);
            if (driveItem.webViewLink && !draft.assets.pdfUrl) {
              setDraft((prev) => ({
                ...prev,
                assets: { ...prev.assets, pdfUrl: driveItem.webViewLink || prev.assets.pdfUrl },
              }));
            }
          }}
          onSelectDriveItem={(driveItem) => {
            const url =
              driveItem.webViewLink || `https://drive.google.com/file/d/${driveItem.id}/view`;
            setDraft((prev) => ({
              ...prev,
              assets: { ...prev.assets, pdfUrl: url },
            }));
            onNotify(`Linked "${driveItem.name}" to Final Printable PDF Link. Click Save Asset Links to persist.`);
          }}
          onNotify={onNotify}
        />
      )}
    </div>
  );
}

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Edit3,
  FileDown,
  FileSearch,
  FileText,
  FileUp,
  FlaskConical,
  Globe,
  HardDrive,
  ImagePlus,
  Loader2,
  RefreshCw,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import {
  type EtsyReviewReport,
  type ExperimentProposal,
  PHONICS_FAMILIES,
  PRODUCT_TYPES,
  type ProductMaster,
  type ProductSyncResult,
  type ProposedPatch,
  type ResearchEntry,
  type ReviewRecommendation,
  type RewrittenEtsyListing,
  type V4PolicyChecksInput,
} from '../types/phonics';
import {
  createApprovalItem,
  createExperimentRecord,
  createProductMaster,
  listProductSubcollections,
  sanitizeProductCode,
  saveEtsyReviewReport,
  updateProductMaster,
  upsertProductMastersFromEtsy,
} from '../lib/studioStore';
import { type ExtractedEtsyListing } from '../lib/etsyImporter';
import {
  formatFileSize,
  PRODUCT_FILE_ACCEPT,
  readProductFileAsBase64,
  type UploadedProductFile,
} from '../lib/productFileUpload';
import { reconcileReportScoring, type ReconciledFinding } from '../lib/scoreMath';
import {
  analyzePortfolioCannibalization,
  buildEmptyPolicyChecks,
  ETSY_POLICY_BASELINE_DATE,
  getReportScoreDisplay,
  validateEtsyListingV4,
  validateSingleFileDeterministic,
} from '../lib/etsyV4Engine';
import { createEtsyReviewPdfBlob, exportEtsyReviewPdf } from '../lib/pdfReportExporter';
import { googleSignIn, subscribeGoogleDriveAuth } from '../lib/firebase';
import { uploadBlobToDrive } from '../lib/googleDriveService';
import { GoogleDrivePickerModal } from './GoogleDrivePickerModal';
import { GoogleSignInButton } from './GoogleSignInButton';
import {
  V4AbHypothesesSection,
  V4FindingsExtras,
  V4RevenueBridgeCard,
  V4ScorecardHeader,
} from './EtsyV4AuditPanels';

interface EtsyReviewStudioProps {
  products: ProductMaster[];
  research: ResearchEntry[];
  preselectedProductId: string | null;
  importedDraft: ExtractedEtsyListing | null;
  onConsumeImportedDraft: () => void;
  incomingDriveFile?: { file: UploadedProductFile; webViewLink?: string } | null;
  onConsumeIncomingDriveFile?: () => void;
  policyBaselineDate?: string;
  policyWatchBar?: React.ReactNode;
  onOpenEtsyImport: (tab?: 'api' | 'csv' | 'url' | 'raw', url?: string) => void;
  onSelectProductMaster: (productId: string) => void;
  onOpenApprovals: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface AttachedScreenshot {
  name: string;
  mimeType: string;
  data: string;
  previewUrl: string;
}

export function EtsyReviewStudio({
  products,
  research,
  preselectedProductId,
  importedDraft,
  onConsumeImportedDraft,
  incomingDriveFile,
  onConsumeIncomingDriveFile,
  policyBaselineDate = ETSY_POLICY_BASELINE_DATE,
  policyWatchBar,
  onOpenEtsyImport,
  onSelectProductMaster,
  onOpenApprovals,
  onNotify,
}: EtsyReviewStudioProps) {
  const [mode, setMode] = useState<'existing' | 'new'>(
    products.length > 0 ? 'existing' : 'new'
  );
  const [selectedProductId, setSelectedProductId] = useState<string>(
    preselectedProductId || products[0]?.id || ''
  );

  // Zero-typing direct Etsy fetch state for existing/old listings
  const [directEtsyInput, setDirectEtsyInput] = useState('');
  const [fetchingFromEtsy, setFetchingFromEtsy] = useState(false);
  const [extractedDirectly, setExtractedDirectly] = useState(false);
  const [showManualEditFields, setShowManualEditFields] = useState(false);

  // Inline new-product fields when mode === 'new'
  const [newCode, setNewCode] = useState('PP-CVC-SHORT-A-001');
  const [newName, setNewName] = useState('');
  const [newFamily, setNewFamily] = useState<string>(PHONICS_FAMILIES[0]);
  const [newType, setNewType] = useState<string>(PRODUCT_TYPES[0]);
  const [newGrade, setNewGrade] = useState('Kindergarten – 1st Grade');
  const [newPhonicsSkill, setNewPhonicsSkill] = useState('');

  // Etsy Listing intake fields
  const [etsyTitle, setEtsyTitle] = useState('');
  const [etsyPrice, setEtsyPrice] = useState('');
  const [etsyUrl, setEtsyUrl] = useState('');
  const [etsyTagsInput, setEtsyTagsInput] = useState('');
  const [etsyDescription, setEtsyDescription] = useState('');
  const [etsyAttributes, setEtsyAttributes] = useState('');
  const [etsyFaq, setEtsyFaq] = useState('');
  const [etsyImageSeqInput, setEtsyImageSeqInput] = useState('');
  const [etsyAltTextInput, setEtsyAltTextInput] = useState('');

  // Optional collapsible Policy & Delivery confirmations (v4.0)
  const [showPolicyDrawer, setShowPolicyDrawer] = useState(false);
  const [policyChecks, setPolicyChecks] = useState<V4PolicyChecksInput>(() =>
    buildEmptyPolicyChecks()
  );
  const [deliveryMode, setDeliveryMode] = useState<'instant' | 'made_to_order' | ''>('');
  const [digitalVariations, setDigitalVariations] = useState<'unknown' | 'no' | 'yes'>('unknown');

  // Optional observed performance signals + Two-Period Revenue Bridge
  const [showMetrics, setShowMetrics] = useState(false);
  const [views, setViews] = useState('');
  const [clicks, setClicks] = useState('');
  const [favorites, setFavorites] = useState('');
  const [orders, setOrders] = useState('');
  const [reviewsCount, setReviewsCount] = useState('');
  const [avgRating, setAvgRating] = useState('');
  const [compareTwoPeriods, setCompareTwoPeriods] = useState(false);
  const [p0Label, setP0Label] = useState('Prior 30d');
  const [p0Visits, setP0Visits] = useState('');
  const [p0Orders, setP0Orders] = useState('');
  const [p0Revenue, setP0Revenue] = useState('');
  const [p0Impressions, setP0Impressions] = useState('');
  const [p0Clicks, setP0Clicks] = useState('');
  const [p1Label, setP1Label] = useState('Recent 30d');
  const [p1Visits, setP1Visits] = useState('');
  const [p1Orders, setP1Orders] = useState('');
  const [p1Revenue, setP1Revenue] = useState('');
  const [p1Impressions, setP1Impressions] = useState('');
  const [p1Clicks, setP1Clicks] = useState('');

  // Optional listing screenshots for multimodal visual critique
  const [screenshots, setScreenshots] = useState<AttachedScreenshot[]>([]);

  // Optional digital product file (PDF / page images / text) to sync description & audit against real contents
  const [productFile, setProductFile] = useState<UploadedProductFile | null>(null);
  const [syncingFromProduct, setSyncingFromProduct] = useState(false);
  const [productSyncInfo, setProductSyncInfo] = useState<ProductSyncResult | null>(null);

  // Review state
  const [running, setRunning] = useState(false);
  const [loadingSavedReport, setLoadingSavedReport] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [activeReport, setActiveReport] = useState<EtsyReviewReport | null>(null);
  const [activeProductRef, setActiveProductRef] = useState<ProductMaster | null>(null);
  const [findingSeverityFilter, setFindingSeverityFilter] = useState<'ALL' | 'CRITICAL' | 'MAJOR' | 'MINOR'>('ALL');
  const [resultTab, setResultTab] = useState<'summary' | 'copy' | 'visuals' | 'seo' | 'evidence'>('summary');
  const [entryIntent, setEntryIntent] = useState<'existing_url' | 'saved_product' | 'new_listing'>(
    products.length > 0 ? 'saved_product' : 'existing_url'
  );
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [copyDecisions, setCopyDecisions] = useState<
    Record<'title' | 'tags' | 'description' | 'faq' | 'attributes', 'accept' | 'edit' | 'skip'>
  >({
    title: 'accept',
    tags: 'accept',
    description: 'accept',
    faq: 'accept',
    attributes: 'accept',
  });
  const [editedCopy, setEditedCopy] = useState<{
    title?: string;
    tags?: string;
    description?: string;
    faq?: string;
    attributes?: string;
  }>({});
  const [queuedRecIndexes, setQueuedRecIndexes] = useState<Record<number, boolean>>({});
  const [queuedFullRewrite, setQueuedFullRewrite] = useState(false);
  const [savedExperiment, setSavedExperiment] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Google Drive integration state (picker + explicit confirmation modal for saving PDF report)
  const [drivePickerOpen, setDrivePickerOpen] = useState(false);
  const [driveAuth, setDriveAuth] = useState<{
    email: string | null;
    accessToken: string | null;
  }>({ email: null, accessToken: null });
  const [savePdfDialogOpen, setSavePdfDialogOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [signingInDrive, setSigningInDrive] = useState(false);
  const [savingPdfToDrive, setSavingPdfToDrive] = useState(false);
  const [driveSaveError, setDriveSaveError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeGoogleDriveAuth(({ user, accessToken }) => {
      setDriveAuth({ email: user?.email ?? null, accessToken });
    });
  }, []);

  const selectedProduct = useMemo(
    () => products.find((p) => p.id === selectedProductId) ?? null,
    [products, selectedProductId]
  );

  // Sync preselected product from navigation
  useEffect(() => {
    if (preselectedProductId) {
      setMode('existing');
      setSelectedProductId(preselectedProductId);
    }
  }, [preselectedProductId]);

  // Populate intake form when an Etsy listing is imported from EtsyImportModal
  useEffect(() => {
    if (!importedDraft) return;
    setMode('new');
    setSelectedProductId('');
    setNewCode(importedDraft.productCode || 'PP-ETSY-001');
    setNewName(importedDraft.name || importedDraft.etsyTitle.slice(0, 90) || '');
    setNewFamily(
      PHONICS_FAMILIES.includes(importedDraft.family as (typeof PHONICS_FAMILIES)[number])
        ? importedDraft.family
        : PHONICS_FAMILIES[0]
    );
    setNewType(
      PRODUCT_TYPES.includes(importedDraft.productType as (typeof PRODUCT_TYPES)[number])
        ? importedDraft.productType
        : PRODUCT_TYPES[0]
    );
    setNewGrade(importedDraft.grade || 'Kindergarten – 1st Grade');
    setNewPhonicsSkill(importedDraft.phonicsSkill || '');
    setEtsyTitle(importedDraft.etsyTitle || '');
    setEtsyPrice(importedDraft.etsyPrice || '');
    setEtsyUrl(importedDraft.etsyUrl || '');
    setEtsyTagsInput((importedDraft.etsyTags || []).join(', '));
    setEtsyDescription(importedDraft.etsyDescription || '');
    setEtsyAttributes(importedDraft.etsyAttributes || '');
    setEtsyFaq(importedDraft.etsyFaq || '');
    setEtsyImageSeqInput((importedDraft.etsyImageSequence || []).join('\n'));
    setEtsyAltTextInput((importedDraft.etsyImageAltTexts || []).join('\n'));
    if (
      typeof importedDraft.observedMetrics?.views === 'number' ||
      typeof importedDraft.observedMetrics?.favorites === 'number'
    ) {
      setShowMetrics(true);
      if (typeof importedDraft.observedMetrics?.views === 'number') {
        setViews(String(importedDraft.observedMetrics.views));
      }
      if (typeof importedDraft.observedMetrics?.favorites === 'number') {
        setFavorites(String(importedDraft.observedMetrics.favorites));
      }
    }
    setActiveReport(null);
    setReviewError(null);
    onConsumeImportedDraft();
  }, [importedDraft, onConsumeImportedDraft]);

  // UX-01 & UX-03: Reset all product-specific state immediately on product switch & load fresh saved report
  const DRAFT_STORAGE_KEY = 'phonics_planet_review_drafts_v1';
  const activeDraftKey = mode === 'existing' && selectedProductId ? selectedProductId : '__new__';

  useEffect(() => {
    if (mode !== 'existing' || !selectedProduct) return;

    // UX-01: Clear previous product's screenshots, policy confirmations, delivery settings, and metrics
    setScreenshots([]);
    setPolicyChecks(buildEmptyPolicyChecks());
    setDeliveryMode('');
    setDigitalVariations('unknown');
    setViews('');
    setClicks('');
    setFavorites('');
    setOrders('');
    setReviewsCount('');
    setAvgRating('');
    setCompareTwoPeriods(false);
    setP0Visits('');
    setP0Orders('');
    setP0Revenue('');
    setP0Impressions('');
    setP0Clicks('');
    setP1Visits('');
    setP1Orders('');
    setP1Revenue('');
    setP1Impressions('');
    setP1Clicks('');
    setDirectEtsyInput('');
    setExtractedDirectly(false);
    setReviewError(null);
    setEditedCopy({});
    setCopyDecisions({
      title: 'accept',
      tags: 'accept',
      description: 'accept',
      faq: 'accept',
      attributes: 'accept',
    });

    // UX-04: Restore unsaved local draft for this product if one exists; otherwise populate from Product Master
    let restoredDraft: Record<string, string> | null = null;
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const all = JSON.parse(raw) as Record<string, Record<string, string>>;
        if (all && all[selectedProduct.id]) {
          restoredDraft = all[selectedProduct.id];
        }
      }
    } catch {
      restoredDraft = null;
    }

    setEtsyTitle(restoredDraft?.etsyTitle ?? selectedProduct.listing.etsyTitle ?? '');
    setEtsyPrice(restoredDraft?.etsyPrice ?? selectedProduct.listing.etsyPrice ?? '');
    setEtsyUrl(restoredDraft?.etsyUrl ?? selectedProduct.listing.etsyUrl ?? '');
    setEtsyTagsInput(restoredDraft?.etsyTagsInput ?? selectedProduct.listing.etsyTags.join(', '));
    setEtsyDescription(restoredDraft?.etsyDescription ?? selectedProduct.listing.etsyDescription ?? '');
    setEtsyAttributes(restoredDraft?.etsyAttributes ?? selectedProduct.listing.etsyAttributes ?? '');
    setEtsyFaq(restoredDraft?.etsyFaq ?? selectedProduct.listing.etsyFaq ?? '');
    setEtsyImageSeqInput(
      restoredDraft?.etsyImageSeqInput ?? selectedProduct.listing.etsyImageSequence.join('\n')
    );
    setEtsyAltTextInput(
      restoredDraft?.etsyAltTextInput ?? selectedProduct.listing.etsyImageAltTexts.join('\n')
    );
    setDraftSavedAt(restoredDraft?.savedAt ?? null);

    if (!incomingDriveFile) {
      setProductFile(null);
      setProductSyncInfo(null);
    }

    // UX-03: Clear stale report immediately while loading this product's saved report
    setActiveReport(null);
    setActiveProductRef(null);
    setLoadingSavedReport(true);

    let cancelled = false;
    listProductSubcollections(selectedProduct.id)
      .then((sub) => {
        if (cancelled) return;
        if (sub.reviews.length > 0) {
          setActiveReport(sub.reviews[0]);
          setActiveProductRef(selectedProduct);
          setQueuedRecIndexes({});
          setQueuedFullRewrite(false);
          setSavedExperiment(false);
        } else {
          setActiveReport(null);
        }
      })
      .catch(() => {
        if (!cancelled) setActiveReport(null);
      })
      .finally(() => {
        if (!cancelled) setLoadingSavedReport(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, selectedProduct?.id]);

  // UX-04: Persist form edits automatically so switching views never loses work
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!etsyTitle && !etsyDescription && !etsyTagsInput) return;
    const timer = window.setTimeout(() => {
      try {
        const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
        const all = raw ? (JSON.parse(raw) as Record<string, Record<string, string>>) : {};
        const savedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        all[activeDraftKey] = {
          etsyTitle,
          etsyPrice,
          etsyUrl,
          etsyTagsInput,
          etsyDescription,
          etsyAttributes,
          etsyFaq,
          etsyImageSeqInput,
          etsyAltTextInput,
          savedAt,
        };
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(all));
        setDraftSavedAt(savedAt);
      } catch {
        // Ignore storage quota errors
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [
    activeDraftKey,
    etsyTitle,
    etsyPrice,
    etsyUrl,
    etsyTagsInput,
    etsyDescription,
    etsyAttributes,
    etsyFaq,
    etsyImageSeqInput,
    etsyAltTextInput,
  ]);

  const handleClearCurrentDraft = () => {
    try {
      const raw = window.localStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const all = JSON.parse(raw) as Record<string, Record<string, string>>;
        delete all[activeDraftKey];
        window.localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(all));
      }
    } catch {
      // Ignore
    }
    setDraftSavedAt(null);
    if (mode === 'existing' && selectedProduct) {
      setEtsyTitle(selectedProduct.listing.etsyTitle || '');
      setEtsyPrice(selectedProduct.listing.etsyPrice || '');
      setEtsyUrl(selectedProduct.listing.etsyUrl || '');
      setEtsyTagsInput(selectedProduct.listing.etsyTags.join(', '));
      setEtsyDescription(selectedProduct.listing.etsyDescription || '');
      setEtsyAttributes(selectedProduct.listing.etsyAttributes || '');
      setEtsyFaq(selectedProduct.listing.etsyFaq || '');
      setEtsyImageSeqInput(selectedProduct.listing.etsyImageSequence.join('\n'));
      setEtsyAltTextInput(selectedProduct.listing.etsyImageAltTexts.join('\n'));
    }
    onNotify('Reset unsaved listing draft.');
  };

  // Apply product file handed off from Google Drive view
  useEffect(() => {
    if (!incomingDriveFile) return;
    setProductFile(incomingDriveFile.file);
    setProductSyncInfo(null);
    onConsumeIncomingDriveFile?.();
  }, [incomingDriveFile, onConsumeIncomingDriveFile]);

  // Live tag parsing & deterministic v4.0 validation
  const parsedTags = useMemo(() => {
    return etsyTagsInput
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);
  }, [etsyTagsInput]);

  const liveListingValidation = useMemo(
    () =>
      validateEtsyListingV4({
        title: etsyTitle,
        description: etsyDescription,
        tags: parsedTags,
      }),
    [etsyTitle, etsyDescription, parsedTags]
  );

  const liveProductFileGate = useMemo(() => {
    if (!productFile) return null;
    const sizeMb = Math.max(0.01, Math.round((productFile.sizeBytes / (1024 * 1024)) * 100) / 100);
    return {
      sizeMb,
      ...validateSingleFileDeterministic(productFile.name, sizeMb, 1),
    };
  }, [productFile]);

  const overLengthTags = useMemo(() => parsedTags.filter((t) => t.length > 20), [parsedTags]);

  const activeFamily = mode === 'existing' ? selectedProduct?.family || '' : newFamily;
  const matchingResearch = useMemo(() => {
    if (!activeFamily) return [];
    return research.filter((r) => r.family === activeFamily || r.family === 'Other');
  }, [research, activeFamily]);

  // Zero-typing direct extract from Etsy by URL or numeric Listing ID
  const handleDirectFetchFromEtsy = async (urlOrIdOverride?: string) => {
    const targetInput = (urlOrIdOverride ?? directEtsyInput).trim();
    if (!targetInput) {
      setReviewError('Paste an Etsy listing URL or numeric Listing ID to fetch directly.');
      return;
    }
    setFetchingFromEtsy(true);
    setReviewError(null);
    try {
      const response = await fetch('/api/etsy-extract-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: targetInput }),
      });
      const data = await response.json();
      if (!response.ok || !data?.extracted) {
        throw new Error(data?.error || 'Could not fetch live listing from Etsy.');
      }
      const ext = data.extracted as ExtractedEtsyListing;
      const result = upsertProductMastersFromEtsy([
        {
          source: ext.source === 'ETSY_API' ? 'ETSY_API' : 'ETSY_URL',
          productCode: ext.productCode,
          name: ext.name,
          family: ext.family,
          productType: ext.productType,
          grade: ext.grade,
          targetAge: ext.targetAge,
          phonicsSkill: ext.phonicsSkill,
          etsyTitle: ext.etsyTitle,
          etsyDescription: ext.etsyDescription,
          etsyTags: ext.etsyTags || [],
          etsyPrice: ext.etsyPrice || '',
          etsyAttributes: ext.etsyAttributes || '',
          etsyFaq: ext.etsyFaq || '',
          etsyImageSequence: ext.etsyImageSequence || [],
          etsyImageAltTexts: ext.etsyImageAltTexts || [],
          etsyUrl: ext.etsyUrl || targetInput,
          observedMetrics: ext.observedMetrics,
        },
      ]);

      setEtsyTitle(ext.etsyTitle || '');
      setEtsyPrice(ext.etsyPrice || '');
      setEtsyUrl(ext.etsyUrl || '');
      setEtsyTagsInput((ext.etsyTags || []).join(', '));
      setEtsyDescription(ext.etsyDescription || '');
      setEtsyAttributes(ext.etsyAttributes || '');
      setEtsyFaq(ext.etsyFaq || '');
      setEtsyImageSeqInput((ext.etsyImageSequence || []).join('\n'));
      setEtsyAltTextInput((ext.etsyImageAltTexts || []).join('\n'));
      if (typeof ext.observedMetrics?.views === 'number') {
        setViews(String(ext.observedMetrics.views));
      }
      if (typeof ext.observedMetrics?.favorites === 'number') {
        setFavorites(String(ext.observedMetrics.favorites));
      }
      setExtractedDirectly(true);
      setShowManualEditFields(false);
      setMode('existing');
      if (result.firstProductId) {
        setSelectedProductId(result.firstProductId);
      }
      setDirectEtsyInput('');
      onNotify(
        ext.source === 'ETSY_API'
          ? `Fetched live listing directly from Etsy API (${ext.etsyTags?.length || 0} tags loaded).`
          : `Extracted listing directly from Etsy (${ext.etsyTitle.slice(0, 48)}…).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to fetch listing from Etsy.';
      setReviewError(msg);
      onNotify(msg, 'error');
    } finally {
      setFetchingFromEtsy(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []).slice(0, 3 - screenshots.length);
    for (const file of files) {
      if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
        onNotify('Only PNG, JPEG, or WebP listing screenshots are supported.', 'error');
        continue;
      }
      if (file.size > 4 * 1024 * 1024) {
        onNotify(`${file.name} exceeds 4 MB. Please use a smaller screenshot.`, 'error');
        continue;
      }
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const base64 = result.includes(',') ? result.split(',')[1] : '';
        if (base64) {
          setScreenshots((prev) =>
            prev.length >= 3
              ? prev
              : [...prev, { name: file.name, mimeType: file.type, data: base64, previewUrl: result }]
          );
        }
      };
      reader.readAsDataURL(file);
    }
    e.target.value = '';
  };

  const handleProductFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setReviewError(null);
    try {
      const loaded = await readProductFileAsBase64(file);
      setProductFile(loaded);
      setProductSyncInfo(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not read product file.';
      setReviewError(msg);
      onNotify(msg, 'error');
    }
  };

  const handleSyncDescriptionFromProduct = async () => {
    if (!productFile) {
      setReviewError('Upload your digital product file first.');
      return;
    }
    setSyncingFromProduct(true);
    setReviewError(null);
    try {
      const targetProduct = mode === 'existing' ? selectedProduct : null;
      const response = await fetch('/api/product-sync-description', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          product: {
            productCode: targetProduct?.productCode || newCode,
            name: targetProduct?.name || newName,
            family: targetProduct?.family || newFamily,
            series: targetProduct?.series || '',
            productType: targetProduct?.productType || newType,
            grade: targetProduct?.grade || newGrade,
            targetAge: targetProduct?.targetAge || '',
            audience: targetProduct?.audience || '',
            education: targetProduct?.education || { phonicsSkill: newPhonicsSkill },
            standards: targetProduct?.standards || [],
          },
          listing: {
            etsyTitle: etsyTitle.trim(),
            etsyPrice: etsyPrice.trim(),
            etsyDescription: etsyDescription.trim(),
            etsyAttributes: etsyAttributes.trim(),
            etsyFaq: etsyFaq.trim(),
            etsyTags: parsedTags.slice(0, 13),
          },
          file: {
            name: productFile.name,
            mimeType: productFile.mimeType,
            data: productFile.data,
          },
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not sync description from uploaded product.');
      }
      const synced = data as ProductSyncResult;
      setProductSyncInfo(synced);

      if (synced.syncedListing.etsyDescription) {
        setEtsyDescription(synced.syncedListing.etsyDescription);
      }
      if (synced.syncedListing.etsyAttributes) {
        setEtsyAttributes(synced.syncedListing.etsyAttributes);
      }
      if (synced.syncedListing.etsyFaq) {
        setEtsyFaq(synced.syncedListing.etsyFaq);
      }
      if (mode === 'new') {
        if (synced.syncedEducation.phonicsSkill) {
          setNewPhonicsSkill(synced.syncedEducation.phonicsSkill);
        }
        if (synced.syncedEducation.targetGrade) {
          setNewGrade(synced.syncedEducation.targetGrade);
        }
      } else if (targetProduct) {
        await updateProductMaster(targetProduct.id, {
          productCode: targetProduct.productCode,
          name: targetProduct.name,
          family: targetProduct.family,
          series: targetProduct.series,
          productType: targetProduct.productType,
          version: targetProduct.version,
          targetAge: synced.syncedEducation.targetAge || targetProduct.targetAge,
          grade: synced.syncedEducation.targetGrade || targetProduct.grade,
          audience: targetProduct.audience,
          education: {
            ...targetProduct.education,
            learningObjective:
              synced.syncedEducation.learningObjective || targetProduct.education.learningObjective,
            phonicsSkill:
              synced.syncedEducation.phonicsSkill || targetProduct.education.phonicsSkill,
            scope: synced.syncedEducation.scope || targetProduct.education.scope,
            decodingSkills:
              synced.syncedEducation.decodingSkills || targetProduct.education.decodingSkills,
            encodingSkills:
              synced.syncedEducation.encodingSkills || targetProduct.education.encodingSkills,
            vocabularyConstraints:
              synced.syncedEducation.vocabularyConstraints ||
              targetProduct.education.vocabularyConstraints,
            heartWords: synced.syncedEducation.heartWords || targetProduct.education.heartWords,
          },
          standards: targetProduct.standards,
          listing: {
            ...targetProduct.listing,
            etsyDescription: synced.syncedListing.etsyDescription || targetProduct.listing.etsyDescription,
            etsyAttributes: synced.syncedListing.etsyAttributes || targetProduct.listing.etsyAttributes,
            etsyFaq: synced.syncedListing.etsyFaq || targetProduct.listing.etsyFaq,
          },
          assets: {
            ...targetProduct.assets,
            uploadedFileName: productFile.name,
            uploadedFileSummary: synced.fileSummary,
            uploadedAt: new Date().toISOString(),
          },
        });
      }

      onNotify(`Synced Etsy description with ${productFile.name}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to sync description from product.';
      setReviewError(msg);
      onNotify(msg, 'error');
    } finally {
      setSyncingFromProduct(false);
    }
  };

  const handleRunReview = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);

    if (
      !etsyTitle.trim() &&
      !etsyDescription.trim() &&
      parsedTags.length === 0 &&
      screenshots.length === 0 &&
      !productFile
    ) {
      setReviewError(
        'Enter an Etsy title, description, tags, listing screenshot, or upload your product file first.'
      );
      return;
    }

    setRunning(true);
    try {
      let targetProduct = selectedProduct;

      const cleanListing = {
        etsyTitle: etsyTitle.trim(),
        etsyDescription: etsyDescription.trim(),
        etsyTags: parsedTags.map((t) => t.slice(0, 20)).slice(0, 13),
        etsyPrice: etsyPrice.trim(),
        etsyAttributes: etsyAttributes.trim(),
        etsyFaq: etsyFaq.trim(),
        etsyImageSequence: etsyImageSeqInput
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        etsyImageAltTexts: etsyAltTextInput
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        etsyUrl: etsyUrl.trim(),
        tptTitle: targetProduct?.listing.tptTitle || '',
        websiteTitle: targetProduct?.listing.websiteTitle || '',
        keywords: targetProduct?.listing.keywords || [],
        positioning: targetProduct?.listing.positioning || '',
      };

      // If creating new product inline, save canonical Product Master first
      if (mode === 'new' || !targetProduct) {
        const derivedName =
          newName.trim() || etsyTitle.trim().slice(0, 90) || 'Phonics Planet Etsy Resource';
        targetProduct = await createProductMaster({
          productCode: sanitizeProductCode(newCode || 'PP-ETSY-001'),
          name: derivedName,
          family: newFamily,
          productType: newType,
          grade: newGrade,
          status: 'LISTING_ASSETS_READY',
          education: { phonicsSkill: newPhonicsSkill },
          listing: cleanListing,
          assets: productFile
            ? {
                uploadedFileName: productFile.name,
                uploadedFileSummary: productSyncInfo?.fileSummary || '',
                uploadedAt: new Date().toISOString(),
              }
            : undefined,
        });
        setMode('existing');
        setSelectedProductId(targetProduct.id);
      }

      const viewsNum = Number(views) || 0;
      const clicksNum = Number(clicks) || 0;
      const ordersNum = Number(orders) || 0;
      const hasMetrics = Boolean(views || clicks || favorites || orders || reviewsCount);
      const metricsPayload = hasMetrics
        ? {
            views: viewsNum,
            clicks: clicksNum,
            ctrPercent: viewsNum > 0 ? Number(((clicksNum / viewsNum) * 100).toFixed(2)) : null,
            favorites: Number(favorites) || 0,
            orders: ordersNum,
            conversionRatePercent:
              clicksNum > 0 ? Number(((ordersNum / clicksNum) * 100).toFixed(2)) : null,
            reviewsCount: Number(reviewsCount) || 0,
            avgRating: Number(avgRating) || null,
          }
        : null;

      const twoPeriodPayload =
        compareTwoPeriods &&
        Number(p0Visits) > 0 &&
        Number(p1Visits) > 0
          ? {
              period0: {
                label: p0Label.trim() || 'Period 0',
                visits: Number(p0Visits) || 0,
                orders: Number(p0Orders) || 0,
                revenue: Number(p0Revenue) || 0,
                impressions: p0Impressions ? Number(p0Impressions) : null,
                clicks: p0Clicks ? Number(p0Clicks) : null,
              },
              period1: {
                label: p1Label.trim() || 'Period 1',
                visits: Number(p1Visits) || 0,
                orders: Number(p1Orders) || 0,
                revenue: Number(p1Revenue) || 0,
                impressions: p1Impressions ? Number(p1Impressions) : null,
                clicks: p1Clicks ? Number(p1Clicks) : null,
              },
            }
          : null;

      const response = await fetch('/api/etsy-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          policyBaselineDate,
          product: {
            productCode: targetProduct.productCode,
            name: targetProduct.name,
            family: targetProduct.family,
            series: targetProduct.series,
            productType: targetProduct.productType,
            status: targetProduct.status,
            targetAge: targetProduct.targetAge,
            grade: targetProduct.grade,
            audience: targetProduct.audience,
            education: targetProduct.education,
            standards: targetProduct.standards,
          },
          listing: cleanListing,
          policyChecks,
          delivery: {
            mode: deliveryMode || null,
            digital_variations:
              digitalVariations === 'no' ? false : digitalVariations === 'yes' ? true : null,
          },
          media: {
            photo_count: screenshots.length > 0 ? screenshots.length : null,
            alt_texts: cleanListing.etsyImageAltTexts,
          },
          metrics: metricsPayload,
          twoPeriodMetrics: twoPeriodPayload,
          researchContext: matchingResearch.map((r) => ({
            type: r.entryType,
            title: r.title,
            source: r.source,
            evidenceType: r.evidenceType,
            summary: r.summary,
          })),
          screenshots: screenshots.map((s) => ({ mimeType: s.mimeType, data: s.data })),
          productFile: productFile
            ? {
                name: productFile.name,
                mimeType: productFile.mimeType,
                sizeBytes: productFile.sizeBytes,
                data: productFile.data,
              }
            : null,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data?.error || 'AI Etsy review request failed.');
      }

      const saved = await saveEtsyReviewReport(targetProduct, cleanListing, {
        ...data,
        hadScreenshots: screenshots.length > 0,
        hadProductFile: Boolean(productFile),
        productFileName: productFile?.name,
        extractedFromEtsy: extractedDirectly || Boolean(cleanListing.etsyUrl),
      });

      setActiveReport(saved);
      setActiveProductRef(targetProduct);
      setQueuedRecIndexes({});
      setQueuedFullRewrite(false);
      setSavedExperiment(false);
      setResultTab('summary');
      const savedDisplay = getReportScoreDisplay(saved);
      onNotify(
        saved.v4
          ? `v4.0 Audit saved to ${targetProduct.productCode} (${savedDisplay.compactLabel} · ${saved.v4.policyReadiness.status}).`
          : `AI Etsy Review saved to ${targetProduct.productCode} (${savedDisplay.compactLabel}).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to complete AI Etsy listing review.';
      setReviewError(msg);
      onNotify(msg, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleCopy = (key: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1600);
  };

  const handleQueueRecommendation = async (rec: ReviewRecommendation, index: number) => {
    if (!activeReport || !activeProductRef) return;
    const patch: ProposedPatch = {};
    for (const field of rec.appliesListingFields || []) {
      const val = activeReport.rewrittenListing[field];
      if (val !== undefined) {
        (patch as Record<string, unknown>)[field] = val;
      }
    }
    try {
      await createApprovalItem({
        productId: activeProductRef.id,
        productCode: activeProductRef.productCode,
        productName: activeProductRef.name,
        gateType: rec.gateType,
        recommendation: rec.recommendation,
        why: rec.why,
        evidence: rec.evidence,
        evidenceType: rec.evidenceType,
        confidence: rec.confidence,
        expectedImpact: rec.expectedImpact,
        action: rec.action,
        proposedPatch: patch,
      });
      setQueuedRecIndexes((prev) => ({ ...prev, [index]: true }));
      onNotify('Decision card sent to Human Approval Queue.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to queue recommendation.', 'error');
    }
  };

  const handleQueueFullRewrite = async (selectiveOnly = false) => {
    if (!activeReport || !activeProductRef) return;
    const rw = activeReport.rewrittenListing;
    const reportDisplay = getReportScoreDisplay(activeReport);

    const patch: ProposedPatch = {};
    if (!selectiveOnly || copyDecisions.title !== 'skip') {
      patch.etsyTitle =
        selectiveOnly && copyDecisions.title === 'edit' && editedCopy.title !== undefined
          ? editedCopy.title
          : rw.etsyTitle;
    }
    if (!selectiveOnly || copyDecisions.description !== 'skip') {
      patch.etsyDescription =
        selectiveOnly &&
        copyDecisions.description === 'edit' &&
        editedCopy.description !== undefined
          ? editedCopy.description
          : rw.etsyDescription;
    }
    if (!selectiveOnly || copyDecisions.tags !== 'skip') {
      patch.etsyTags =
        selectiveOnly && copyDecisions.tags === 'edit' && editedCopy.tags !== undefined
          ? editedCopy.tags
              .split(/[\n,]/)
              .map((t) => t.trim())
              .filter(Boolean)
          : rw.etsyTags;
    }
    if (!selectiveOnly || copyDecisions.attributes !== 'skip') {
      patch.etsyAttributes =
        selectiveOnly &&
        copyDecisions.attributes === 'edit' &&
        editedCopy.attributes !== undefined
          ? editedCopy.attributes
          : rw.etsyAttributes;
    }
    if (!selectiveOnly || copyDecisions.faq !== 'skip') {
      patch.etsyFaq =
        selectiveOnly && copyDecisions.faq === 'edit' && editedCopy.faq !== undefined
          ? editedCopy.faq
          : rw.etsyFaq;
    }
    if (!selectiveOnly) {
      patch.etsyImageAltTexts = rw.etsyImageAltTexts;
      patch.etsyImageSequence = rw.etsyImageSequence;
    }

    const fieldCount = Object.keys(patch).length;
    if (fieldCount === 0) {
      onNotify('Accept or edit at least one field before sending to Approvals.', 'error');
      return;
    }

    try {
      await createApprovalItem({
        productId: activeProductRef.id,
        productCode: activeProductRef.productCode,
        productName: activeProductRef.name,
        gateType: 'LISTING_OPTIMIZATION',
        recommendation: selectiveOnly
          ? `Apply ${fieldCount} selected listing copy update${fieldCount === 1 ? '' : 's'} (${reportDisplay.compactLabel} check)`
          : `Apply full recommended Etsy listing package (${reportDisplay.compactLabel} check)`,
        why: activeReport.summary,
        evidence: `Listing review (${reportDisplay.primaryLabel} · ${reportDisplay.secondaryLabel}) identified ${activeReport.criticalCount} critical, ${activeReport.majorCount} major, and ${activeReport.minorCount} minor improvements.`,
        evidenceType: 'OBSERVED',
        confidence: 'HIGH',
        expectedImpact: 'Improves Etsy search visibility, buyer clarity, and conversion',
        action:
          'Review side by side in Approvals, apply to your Phonics Planet record, then copy to Etsy.',
        proposedPatch: patch,
      });
      setQueuedFullRewrite(true);
      onNotify('Sent selected listing updates to Approvals.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to queue rewrite.', 'error');
    }
  };

  const handleSaveExperiment = async (
    proposal: ExperimentProposal,
    opts?: { successThreshold?: string; stopRule?: string; singleVariableConfirmed?: boolean }
  ) => {
    if (!activeProductRef) return;
    const code = `PP-EXP-${Math.floor(100 + Math.random() * 899)}`;
    try {
      await createExperimentRecord({
        experimentCode: code,
        productId: activeProductRef.id,
        productName: activeProductRef.name,
        hypothesis: proposal.hypothesis,
        variable: proposal.variable,
        baselineMetric: proposal.baselineMetric,
        targetMetric: proposal.targetMetric,
        successThreshold:
          opts?.successThreshold ||
          `Reach ${proposal.targetMetric} over 14+ days with >=100 visits.`,
        stopRule:
          opts?.stopRule ||
          'Revert after 14 days if CTR or conversion drops >15% vs baseline.',
        singleVariableConfirmed: opts?.singleVariableConfirmed ?? true,
        status: 'PROPOSED',
      });
      setSavedExperiment(true);
      onNotify(`Saved controlled single-variable experiment ${code} to Research & Experiments.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save experiment.', 'error');
    }
  };

  const reconciledScoring = useMemo(
    () => (activeReport ? reconcileReportScoring(activeReport) : null),
    [activeReport]
  );

  const cannibalizationOverlaps = useMemo(() => {
    if (!activeProductRef) return [];
    const effectiveTitle =
      activeReport?.rewrittenListing?.etsyTitle || activeProductRef.listing.etsyTitle;
    const effectiveTags =
      activeReport?.rewrittenListing?.etsyTags?.length
        ? activeReport.rewrittenListing.etsyTags
        : activeProductRef.listing.etsyTags;
    return analyzePortfolioCannibalization(
      {
        productId: activeProductRef.id,
        family: activeProductRef.family,
        phonicsSkill: activeProductRef.education.phonicsSkill,
        audience: activeProductRef.audience,
        etsyTitle: effectiveTitle,
        etsyTags: effectiveTags,
      },
      products
    );
  }, [activeProductRef, activeReport, products]);

  const filteredFindings = useMemo(() => {
    if (!reconciledScoring) return [];
    if (findingSeverityFilter === 'ALL') return reconciledScoring.findings;
    return reconciledScoring.findings.filter((f) => f.severity === findingSeverityFilter);
  }, [reconciledScoring, findingSeverityFilter]);

  const handleExportPdf = () => {
    if (!activeReport || exportingPdf) return;
    setExportingPdf(true);
    try {
      const filename = exportEtsyReviewPdf(activeReport, activeProductRef);
      onNotify(`Exported formatted PDF report (${filename}).`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to generate PDF report.', 'error');
    } finally {
      setTimeout(() => setExportingPdf(false), 350);
    }
  };

  const pendingPdfFilename = useMemo(() => {
    const code = activeProductRef?.productCode || 'etsy-listing';
    const slug =
      code.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'etsy-listing';
    return `${slug}-etsy-audit-report.pdf`;
  }, [activeProductRef]);

  const handleDriveSignInForPdf = async () => {
    setSigningInDrive(true);
    setDriveSaveError(null);
    try {
      await googleSignIn();
      onNotify('Connected to Google Drive.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setDriveSaveError(msg);
      onNotify(msg, 'error');
    } finally {
      setSigningInDrive(false);
    }
  };

  const handleConfirmSavePdfToDrive = async () => {
    if (!activeReport) return;
    setSavingPdfToDrive(true);
    setDriveSaveError(null);
    try {
      const { blob, filename } = createEtsyReviewPdfBlob(activeReport, activeProductRef);
      await uploadBlobToDrive({
        name: filename,
        mimeType: 'application/pdf',
        blob,
      });
      setSavePdfDialogOpen(false);
      onNotify(`Saved "${filename}" to Google Drive.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save PDF report to Google Drive.';
      setDriveSaveError(msg);
      onNotify(msg, 'error');
    } finally {
      setSavingPdfToDrive(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
            Etsy Listing Review
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Check if your listing is ready for Etsy, see what to fix first, and edit recommended
            title, description, and tags side by side.
          </p>
        </div>

        {/* Starting Mode Selector */}
        <div className="flex flex-wrap items-center gap-2 shrink-0 self-start sm:self-auto">
          <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg">
            <button
              type="button"
              onClick={() => {
                setEntryIntent('existing_url');
                setMode('existing');
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                entryIntent === 'existing_url'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Review existing listing
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryIntent('saved_product');
                setMode('existing');
              }}
              disabled={products.length === 0}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 ${
                entryIntent === 'saved_product'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Improve saved ({products.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setEntryIntent('new_listing');
                setMode('new');
              }}
              className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                entryIntent === 'new_listing'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              Create new listing
            </button>
          </div>
          <button
            type="button"
            onClick={() => onOpenEtsyImport('api')}
            className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Globe className="w-3.5 h-3.5 text-[#B8421B]" />
            Bulk Import
          </button>
        </div>
      </div>

      {/* UX-04 Draft Status & UX-07 Mobile Jump Link */}
      {(draftSavedAt || activeReport) && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#57534E]">
          <div className="flex items-center gap-2">
            {draftSavedAt && (
              <>
                <span>Draft auto-saved at {draftSavedAt}</span>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleClearCurrentDraft}
                  className="text-[#B8421B] hover:underline cursor-pointer"
                >
                  Reset draft
                </button>
              </>
            )}
          </div>
          {activeReport && (
            <button
              type="button"
              onClick={() =>
                document
                  .getElementById('etsy-review-results')
                  ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
              className="@[760px]:hidden font-semibold text-[#B8421B] hover:underline cursor-pointer"
            >
              Jump to review results ↓
            </button>
          )}
        </div>
      )}

      {/* Optional Monthly Policy Watch quiet status line */}
      {policyWatchBar}

      {/* Main Two-Column Studio Workspace */}
      <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-6 items-start">
        {/* LEFT: Etsy Listing Intake Form */}
        <form
          onSubmit={handleRunReview}
          className="@[760px]:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-5 min-w-0"
        >
          {/* Zero-Typing Direct Extract Bar — prominent for URL reviews, optional otherwise */}
          {entryIntent === 'existing_url' && (
            <div className="pb-4 border-b border-[#E7E5E4] space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#1C1917]">
                  Extract Existing Etsy Listing
                </label>
                <span className="text-[11px] text-[#78716C] whitespace-nowrap">URL or Listing ID</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={directEtsyInput}
                  onChange={(e) => setDirectEtsyInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleDirectFetchFromEtsy();
                    }
                  }}
                  placeholder="Paste etsy.com/listing/... or ID"
                  className="min-w-0 flex-1 h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                />
                <button
                  type="button"
                  onClick={() => handleDirectFetchFromEtsy()}
                  disabled={fetchingFromEtsy || !directEtsyInput.trim()}
                  className="h-10 inline-flex items-center justify-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {fetchingFromEtsy ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Fetching…
                    </>
                  ) : (
                    <>
                      <Globe className="w-3.5 h-3.5" />
                      Fetch Live
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {mode === 'existing' && products.length > 0 ? (
            <div className="space-y-2.5 pb-4 border-b border-[#E7E5E4]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-semibold text-[#1C1917]">
                  Saved Product Record
                </label>
                <div className="flex items-center gap-3">
                  {selectedProduct?.listing.etsyUrl && (
                    <button
                      type="button"
                      onClick={() => handleDirectFetchFromEtsy(selectedProduct.listing.etsyUrl)}
                      disabled={fetchingFromEtsy}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#1C1917] hover:text-[#B8421B] disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw
                        className={`w-3 h-3 ${fetchingFromEtsy ? 'animate-spin' : ''}`}
                      />
                      Refresh Live
                    </button>
                  )}
                  {selectedProduct && (
                    <button
                      type="button"
                      onClick={() => onSelectProductMaster(selectedProduct.id)}
                      className="text-xs font-medium text-[#B8421B] hover:underline cursor-pointer"
                    >
                      Inspect record →
                    </button>
                  )}
                </div>
              </div>
              <select
                value={selectedProductId}
                onChange={(e) => {
                  setSelectedProductId(e.target.value);
                  setShowManualEditFields(false);
                }}
                className="w-full h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
              >
                {products.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.productCode} — {p.name}
                  </option>
                ))}
              </select>
              {selectedProduct && (
                <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5 pt-0.5">
                  <span>{selectedProduct.family}</span>
                  <span aria-hidden="true">·</span>
                  <span>{selectedProduct.standards.length} verified standards</span>
                  <span aria-hidden="true">·</span>
                  <span>{matchingResearch.length} research notes</span>
                </div>
              )}

              {/* Read-First Extracted Listing Preview (Zero Typing for Old Listings) */}
              <div className="mt-2 p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-[#1C1917]">Extracted Listing Snapshot</span>
                  <button
                    type="button"
                    onClick={() => setShowManualEditFields((v) => !v)}
                    className="text-xs text-[#B8421B] hover:underline cursor-pointer"
                  >
                    {showManualEditFields ? 'Hide fields' : 'Edit fields'}
                  </button>
                </div>
                <p className="text-[#1C1917] font-medium leading-snug">
                  {etsyTitle || <span className="text-[#78716C] italic">No title loaded yet</span>}
                </p>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-[#57534E]">
                  <span className={etsyTitle.length > 140 ? 'text-[#B91C1C] font-semibold' : ''}>
                    {etsyTitle.length}/140 chars · {liveListingValidation.metrics.title_words} words
                  </span>
                  <span
                    className={
                      parsedTags.length > 13 || overLengthTags.length > 0
                        ? 'text-[#B91C1C] font-semibold'
                        : ''
                    }
                  >
                    {parsedTags.length}/13 tags
                  </span>
                  {etsyPrice && <span>{etsyPrice}</span>}
                </div>
                {etsyDescription && (
                  <p className="text-[#57534E] line-clamp-2 leading-relaxed">
                    {etsyDescription}
                  </p>
                )}
                {liveListingValidation.errors.length > 0 && (
                  <p className="text-[11px] text-[#B91C1C]">
                    {liveListingValidation.errors[0]}
                  </p>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3 pb-4 border-b border-[#E7E5E4]">
              <p className="text-xs font-semibold text-[#1C1917]">
                New Product Master Identity (saved automatically)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#57534E] mb-1">Product ID</label>
                  <input
                    type="text"
                    value={newCode}
                    onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                    placeholder="PP-CVC-SHORT-A-001"
                    className="w-full px-3 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-[#57534E] mb-1">Phonics Family</label>
                  <select
                    value={newFamily}
                    onChange={(e) => setNewFamily(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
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
                <label className="block text-xs text-[#57534E] mb-1">Product Name</label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., CVC Short A Worksheets & Blending Pack"
                  className="w-full px-3 py-1.5 text-sm border border-[#E7E5E4] rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#57534E] mb-1">Product Type</label>
                  <select
                    value={newType}
                    onChange={(e) => setNewType(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                  >
                    {PRODUCT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#57534E] mb-1">Grade / Age</label>
                  <input
                    type="text"
                    value={newGrade}
                    onChange={(e) => setNewGrade(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-[#E7E5E4] rounded-lg"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#57534E] mb-1">
                  Target Phonics Skill (Optional)
                </label>
                <input
                  type="text"
                  value={newPhonicsSkill}
                  onChange={(e) => setNewPhonicsSkill(e.target.value)}
                  placeholder="e.g., Decoding & encoding short /a/ CVC words (-at, -an, -ap)"
                  className="w-full px-3 py-1.5 text-xs border border-[#E7E5E4] rounded-lg"
                />
              </div>
            </div>
          )}

          {(mode === 'new' || products.length === 0 || showManualEditFields) && (
            <div className="space-y-4">
              {/* Etsy Title + Live 140-char & April 2026 word-count validator */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#57534E]">Etsy Listing Title</label>
                  <span
                    className={`font-mono tabular-nums text-xs ${
                      etsyTitle.length > 140
                        ? 'text-[#B91C1C] font-semibold'
                        : liveListingValidation.metrics.title_words > 15
                          ? 'text-[#B45309]'
                          : etsyTitle.length >= 60
                            ? 'text-[#15803D]'
                            : 'text-[#78716C]'
                    }`}
                  >
                    {etsyTitle.length}/140 chars · {liveListingValidation.metrics.title_words} words
                  </span>
                </div>
                <input
                  type="text"
                  value={etsyTitle}
                  onChange={(e) => setEtsyTitle(e.target.value)}
                  placeholder="Enter draft Etsy SEO title…"
                  className="w-full h-10 px-3 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">Price</label>
                  <input
                    type="text"
                    value={etsyPrice}
                    onChange={(e) => setEtsyPrice(e.target.value)}
                    placeholder="$4.99"
                    className="w-full h-10 px-3 text-sm font-mono bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Etsy URL (Optional)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={etsyUrl}
                      onChange={(e) => setEtsyUrl(e.target.value)}
                      placeholder="https://etsy.com/listing/..."
                      className="min-w-0 flex-1 h-10 px-3 text-xs bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                    />
                    <button
                      type="button"
                      onClick={() => handleDirectFetchFromEtsy(etsyUrl)}
                      disabled={fetchingFromEtsy || !etsyUrl.trim()}
                      title="Fetch listing directly from Etsy"
                      className="h-10 px-2.5 text-xs font-medium text-[#B8421B] bg-[#FAF8F5] border border-[#E7E5E4] hover:border-[#B8421B] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      Fetch
                    </button>
                  </div>
                </div>
              </div>

              {/* 13 Etsy Tags + live v4 validator */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-[#57534E]">
                    13 Etsy Tags (comma-separated)
                  </label>
                  <span
                    className={`font-mono tabular-nums text-xs ${
                      parsedTags.length > 13 || overLengthTags.length > 0
                        ? 'text-[#B91C1C] font-semibold'
                        : parsedTags.length === 13
                          ? 'text-[#15803D]'
                          : 'text-[#78716C]'
                    }`}
                  >
                    {parsedTags.length}/13 tags
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={etsyTagsInput}
                  onChange={(e) => setEtsyTagsInput(e.target.value)}
                  placeholder="cvc worksheets, short a phonics, kindergarten reading, printable phonics, ..."
                  className="w-full px-3 py-2 text-xs font-mono border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                />
                {overLengthTags.length > 0 && (
                  <p className="text-xs text-[#B91C1C] mt-1">
                    Exceeds Etsy 20-char tag limit: {overLengthTags.join(', ')}
                  </p>
                )}
              </div>

              {/* Description */}
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Etsy Listing Description
                </label>
                <textarea
                  rows={5}
                  value={etsyDescription}
                  onChange={(e) => setEtsyDescription(e.target.value)}
                  placeholder="Enter draft Etsy description including What's Included, skills covered, grade level, and printing instructions…"
                  className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg leading-relaxed focus:outline-none focus:border-[#B8421B]"
                />
              </div>

              {/* Attributes & Image Sequence */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Attributes / Category (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={etsyAttributes}
                    onChange={(e) => setEtsyAttributes(e.target.value)}
                    placeholder="Digital PDF, Printable, K-1, 35 pages..."
                    className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Image Sequence Notes (Optional)
                  </label>
                  <textarea
                    rows={2}
                    value={etsyImageSeqInput}
                    onChange={(e) => setEtsyImageSeqInput(e.target.value)}
                    placeholder="1. Cover hero&#10;2. What's included..."
                    className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Upload Digital Product File to Sync Description & Cross-Check Audit */}
          <div className="pt-3 border-t border-[#E7E5E4] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#57534E]">
                Upload Digital Product File (PDF / Pages / Text · up to 15 MB)
              </label>
              <span className="text-xs text-[#78716C]">Syncs description with real product</span>
            </div>

            {productFile ? (
              <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#B8421B] shrink-0" />
                    <span className="font-medium text-[#1C1917] truncate">{productFile.name}</span>
                    <span className="font-mono text-[#78716C] shrink-0">
                      ({formatFileSize(productFile.sizeBytes)})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setProductFile(null);
                      setProductSyncInfo(null);
                    }}
                    className="p-0.5 text-[#78716C] hover:text-[#1C1917] cursor-pointer shrink-0"
                    aria-label="Remove product file"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Live Deterministic Etsy Digital File-Gate Pre-Check */}
                {liveProductFileGate && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono">
                    <span
                      className={
                        liveProductFileGate.filenameValid ? 'text-[#15803D]' : 'text-[#B91C1C] font-semibold'
                      }
                    >
                      Filename: {liveProductFileGate.filenameValid ? 'OK' : 'Invalid'}
                    </span>
                    <span
                      className={
                        liveProductFileGate.sizeValid ? 'text-[#15803D]' : 'text-[#B91C1C] font-semibold'
                      }
                    >
                      Size: {liveProductFileGate.sizeMb} MB {liveProductFileGate.sizeValid ? '(<=20MB)' : '(Over 20MB)'}
                    </span>
                    <span
                      className={
                        liveProductFileGate.extensionValid ? 'text-[#15803D]' : 'text-[#B91C1C] font-semibold'
                      }
                    >
                      Type: {liveProductFileGate.extension || 'none'}
                    </span>
                  </div>
                )}
                {liveProductFileGate?.filenameIssue && (
                  <p className="text-[11px] text-[#B91C1C]">{liveProductFileGate.filenameIssue}</p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSyncDescriptionFromProduct}
                    disabled={syncingFromProduct}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {syncingFromProduct ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Syncing Description…
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        Sync Description from Product
                      </>
                    )}
                  </button>
                  <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#57534E] bg-white border border-[#E7E5E4] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap">
                    Replace File
                    <input
                      type="file"
                      accept={PRODUCT_FILE_ACCEPT}
                      onChange={handleProductFileSelect}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setDrivePickerOpen(true)}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#57534E] bg-white border border-[#E7E5E4] hover:border-[#B8421B] hover:text-[#1C1917] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <HardDrive className="w-3.5 h-3.5 text-[#B8421B]" />
                    Pick from Drive
                  </button>
                </div>

                {productSyncInfo && (
                  <div className="pt-2 border-t border-[#E7E5E4] text-xs space-y-1">
                    <p className="font-medium text-[#15803D] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Description synced · {productSyncInfo.observedPageCount} · Answer Key:{' '}
                      {productSyncInfo.hasAnswerKey}
                    </p>
                    <p className="text-[#57534E] leading-relaxed">{productSyncInfo.fileSummary}</p>
                    {productSyncInfo.discrepancies.length > 0 && (
                      <p className="text-[#B8421B] font-medium">
                        Resolved {productSyncInfo.discrepancies.length} discrepancy(ies) between your
                        previous description and the uploaded product.
                      </p>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] bg-[#FAF8F5] border border-dashed border-[#D6D3D1] hover:border-[#B8421B] hover:text-[#1C1917] rounded-lg cursor-pointer transition-colors whitespace-nowrap">
                  <FileUp className="w-3.5 h-3.5 text-[#B8421B]" />
                  Upload Product File (PDF / Image / Text)
                  <input
                    type="file"
                    accept={PRODUCT_FILE_ACCEPT}
                    onChange={handleProductFileSelect}
                    className="hidden"
                  />
                </label>
                <button
                  type="button"
                  onClick={() => setDrivePickerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] bg-white border border-[#E7E5E4] hover:border-[#B8421B] hover:text-[#1C1917] rounded-lg cursor-pointer transition-colors whitespace-nowrap"
                >
                  <HardDrive className="w-3.5 h-3.5 text-[#B8421B]" />
                  Pick from Drive
                </button>
              </div>
            )}
          </div>

          {/* Multimodal Listing Screenshots Upload */}
          <div className="pt-2 border-t border-[#E7E5E4]">
            <div className="flex items-center justify-between mb-2">
              <label className="text-xs font-medium text-[#57534E]">
                Listing Thumbnails / Screenshots (Optional · up to 3)
              </label>
              <span className="text-xs text-[#78716C]">Visual CTR &amp; readability audit</span>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              {screenshots.map((shot, idx) => (
                <div
                  key={`${shot.name}-${idx}`}
                  className="relative w-20 h-20 border border-[#E7E5E4] rounded-lg overflow-hidden bg-[#FAF8F5]"
                >
                  <img
                    src={shot.previewUrl}
                    alt={shot.name}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => setScreenshots((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-1 right-1 p-0.5 bg-[#1C1917]/80 text-white rounded cursor-pointer"
                    aria-label="Remove screenshot"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              {screenshots.length < 3 && (
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] bg-[#FAF8F5] border border-dashed border-[#D6D3D1] hover:border-[#B8421B] hover:text-[#1C1917] rounded-lg cursor-pointer transition-colors">
                  <ImagePlus className="w-3.5 h-3.5" />
                  Attach Image
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    multiple
                    onChange={handleFileUpload}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Collapsible Policy & Digital Delivery Confirmations (v4.0) */}
          <div className="pt-2 border-t border-[#E7E5E4]">
            <button
              type="button"
              onClick={() => setShowPolicyDrawer((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              <span>Policy &amp; Digital Delivery Confirmations (Optional · defaults to Unknown)</span>
              {showPolicyDrawer ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {showPolicyDrawer && (
              <div className="mt-3 space-y-2.5 text-xs">
                {(
                  [
                    ['seller_original', 'Seller-authored original design'],
                    ['item_uses_ai', 'Product includes AI-generated elements'],
                    ['functional_instructions', 'Includes adult functional instructions/guide'],
                    ['instructions_generated_by_ai', 'Functional instructions generated by AI'],
                    ['individual_human_input', 'Direct human creative input (not bot-only)'],
                    ['actual_content_preview', 'Thumbnails show actual delivered pages'],
                    ['listing_photo_ai_edited', 'Listing preview photo edited with AI'],
                  ] as const
                ).map(([field, label]) => {
                  const val = policyChecks[field];
                  return (
                    <div key={field} className="flex items-center justify-between gap-2">
                      <span className="text-[#57534E]">{label}</span>
                      <select
                        value={val === true ? 'yes' : val === false ? 'no' : 'unknown'}
                        onChange={(e) => {
                          const next =
                            e.target.value === 'yes' ? true : e.target.value === 'no' ? false : null;
                          setPolicyChecks((prev) => ({
                            ...prev,
                            [field]: next,
                            ...(field === 'seller_original' && next === true
                              ? { ai_prompt_bundle: false, policy_scope_uncertain: false }
                              : {}),
                          }));
                        }}
                        className="px-2 py-1 text-xs bg-white border border-[#E7E5E4] rounded-md font-mono"
                      >
                        <option value="unknown">Unknown</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </div>
                  );
                })}

                {policyChecks.item_uses_ai === true && (
                  <input
                    type="text"
                    value={policyChecks.ai_disclosure_text || ''}
                    onChange={(e) =>
                      setPolicyChecks((prev) => ({ ...prev, ai_disclosure_text: e.target.value }))
                    }
                    placeholder="Exact AI disclosure text included in description…"
                    className="w-full px-2.5 py-1.5 text-xs border border-[#E7E5E4] rounded-lg"
                  />
                )}

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <select
                    value={deliveryMode}
                    onChange={(e) =>
                      setDeliveryMode(e.target.value as 'instant' | 'made_to_order' | '')
                    }
                    className="px-2 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                  >
                    <option value="">Delivery: Unknown</option>
                    <option value="instant">Instant Download</option>
                    <option value="made_to_order">Made-to-Order Digital</option>
                  </select>
                  <select
                    value={digitalVariations}
                    onChange={(e) =>
                      setDigitalVariations(e.target.value as 'unknown' | 'no' | 'yes')
                    }
                    className="px-2 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                  >
                    <option value="unknown">Variations: Unknown</option>
                    <option value="no">No Digital Variations</option>
                    <option value="yes">Uses Variations (Flag)</option>
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Collapsible Observed Performance Metrics + Two-Period Revenue Bridge */}
          <div className="pt-2 border-t border-[#E7E5E4]">
            <button
              type="button"
              onClick={() => setShowMetrics((v) => !v)}
              className="w-full flex items-center justify-between text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              <span>Add Observed Etsy Metrics &amp; Revenue Bridge (Optional)</span>
              {showMetrics ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </button>
            {showMetrics && (
              <div className="mt-3 space-y-3">
                <div className="grid grid-cols-3 gap-2.5">
                  <input
                    type="number"
                    min="0"
                    value={views}
                    onChange={(e) => setViews(e.target.value)}
                    placeholder="Impressions / Views"
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={clicks}
                    onChange={(e) => setClicks(e.target.value)}
                    placeholder="Clicks / Visits"
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={favorites}
                    onChange={(e) => setFavorites(e.target.value)}
                    placeholder="Favorites"
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={orders}
                    onChange={(e) => setOrders(e.target.value)}
                    placeholder="Orders"
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    value={reviewsCount}
                    onChange={(e) => setReviewsCount(e.target.value)}
                    placeholder="Reviews #"
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                  <input
                    type="number"
                    min="0"
                    max="5"
                    step="0.1"
                    value={avgRating}
                    onChange={(e) => setAvgRating(e.target.value)}
                    placeholder="Avg Rating"
                    className="px-2.5 py-1.5 text-xs font-mono border border-[#E7E5E4] rounded-lg"
                  />
                </div>

                <label className="flex items-center gap-2 text-xs text-[#1C1917] cursor-pointer pt-1">
                  <input
                    type="checkbox"
                    checked={compareTwoPeriods}
                    onChange={(e) => setCompareTwoPeriods(e.target.checked)}
                    className="accent-[#B8421B]"
                  />
                  Compare Two Periods (Sales-Decline Revenue Bridge)
                </label>

                {compareTwoPeriods && (
                  <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg space-y-2.5 text-xs">
                    <div className="grid grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={p0Label}
                        onChange={(e) => setP0Label(e.target.value)}
                        placeholder="Prior"
                        className="px-2 py-1 text-xs border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p0Visits}
                        onChange={(e) => setP0Visits(e.target.value)}
                        placeholder="Visits"
                        className="px-2 py-1 text-xs font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p0Orders}
                        onChange={(e) => setP0Orders(e.target.value)}
                        placeholder="Orders"
                        className="px-2 py-1 text-xs font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={p0Revenue}
                        onChange={(e) => setP0Revenue(e.target.value)}
                        placeholder="Rev $"
                        className="px-2 py-1 text-xs font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-4 gap-2">
                      <input
                        type="text"
                        value={p1Label}
                        onChange={(e) => setP1Label(e.target.value)}
                        placeholder="Recent"
                        className="px-2 py-1 text-xs border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p1Visits}
                        onChange={(e) => setP1Visits(e.target.value)}
                        placeholder="Visits"
                        className="px-2 py-1 text-xs font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p1Orders}
                        onChange={(e) => setP1Orders(e.target.value)}
                        placeholder="Orders"
                        className="px-2 py-1 text-xs font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={p1Revenue}
                        onChange={(e) => setP1Revenue(e.target.value)}
                        placeholder="Rev $"
                        className="px-2 py-1 text-xs font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="number"
                        min="0"
                        value={p0Impressions}
                        onChange={(e) => setP0Impressions(e.target.value)}
                        placeholder="Prior Impressions (opt)"
                        className="px-2 py-1 text-[11px] font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p1Impressions}
                        onChange={(e) => setP1Impressions(e.target.value)}
                        placeholder="Recent Impressions (opt)"
                        className="px-2 py-1 text-[11px] font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p0Clicks}
                        onChange={(e) => setP0Clicks(e.target.value)}
                        placeholder="Prior Search Clicks (opt)"
                        className="px-2 py-1 text-[11px] font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                      <input
                        type="number"
                        min="0"
                        value={p1Clicks}
                        onChange={(e) => setP1Clicks(e.target.value)}
                        placeholder="Recent Search Clicks (opt)"
                        className="px-2 py-1 text-[11px] font-mono border border-[#E7E5E4] rounded bg-white"
                      />
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {reviewError && (
            <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{reviewError}</span>
            </div>
          )}

          <button
            type="submit"
            disabled={running}
            className="w-full h-11 inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            {running ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Analyzing Listing…
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                Analyze Listing
              </>
            )}
          </button>
        </form>

        {/* RIGHT: Structured Review Output */}
        <div id="etsy-review-results" className="@[760px]:col-span-7 space-y-5 min-w-0">
          {running || loadingSavedReport ? (
            <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 space-y-4">
              <div className="flex items-center gap-3">
                <Loader2 className="w-5 h-5 text-[#B8421B] animate-spin" />
                <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
                  {running ? 'Analyzing your Etsy listing' : 'Loading saved listing review'}
                </h2>
              </div>
              <p className="text-sm text-[#57534E]">
                {running
                  ? 'Checking Etsy title & tag limits, buyer clarity, phonics accuracy, visual sequence, and actionable next steps…'
                  : 'Fetching the latest saved check for this product…'}
              </p>
              <div className="grid grid-cols-4 gap-3 pt-4">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-16 bg-[#F3EFEA] rounded-lg animate-pulse" />
                ))}
              </div>
            </div>
          ) : !activeReport ? (
            <div className="bg-white border border-[#E7E5E4] rounded-xl p-10">
              <FileSearch className="w-7 h-7 text-[#B8421B] mb-4" />
              <h2 className="font-editorial text-2xl font-semibold text-[#1C1917] mb-2">
                Ready to check your Etsy listing
              </h2>
              <p className="text-sm text-[#57534E] leading-relaxed max-w-xl mb-6">
                Paste a live or draft Phonics Planet Etsy listing on the left—including optional
                listing thumbnails and recent performance numbers—to generate a grounded audit
                report saved straight into your Product Master record.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-5 border-t border-[#E7E5E4] text-xs text-[#57534E]">
                <div>
                  <p className="font-semibold text-[#1C1917] mb-1">01. Evidence Discipline</p>
                  <p>
                    Every critique separates Observed Evidence, Inference, and Unknown—never
                    inventing fake Etsy search volume.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#1C1917] mb-1">02. Educational &amp; SEO Craft</p>
                  <p>
                    Checks decodability clarity, standards honesty, 140-char title structure, and 13
                    unique 20-char tags.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#1C1917] mb-1">03. Ready-to-Paste Rewrites</p>
                  <p>
                    Produces complete Etsy title, description, tags, FAQ, alt texts, and a 10-slot
                    listing image blueprint.
                  </p>
                </div>
                <div>
                  <p className="font-semibold text-[#1C1917] mb-1">04. Human Approval Gates</p>
                  <p>
                    Route individual changes or the full rewrite into your Approval Queue before
                    committing to the Product Master.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Scorecard Header (v4.0 or Backwards-Compatible Legacy) */}
              {activeReport.v4 ? (
                <V4ScorecardHeader
                  report={activeReport}
                  v4={activeReport.v4}
                  productCode={activeProductRef?.productCode || 'PRODUCT'}
                >
                  {/* Dedicated Scorecard & Deficiency Report PDF Export Bar */}
                  <div className="pt-4 border-t border-[#E7E5E4] flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#78716C]">
                      Includes v4.0 scorecard, 6-status compliance ledger, Policy &amp; File Readiness gate, AEO table, and Evidence-Based Improvement Plan.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={exportingPdf}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {exportingPdf ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Exporting PDF…
                          </>
                        ) : (
                          <>
                            <FileDown className="w-3.5 h-3.5" />
                            Export Scorecard &amp; Deficiency PDF
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDriveSaveError(null);
                          setSavePdfDialogOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <HardDrive className="w-3.5 h-3.5 text-[#B8421B]" />
                        Save to Drive
                      </button>
                    </div>
                  </div>
                </V4ScorecardHeader>
              ) : (
                <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b border-[#E7E5E4]">
                    <div>
                      <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5 mb-1">
                        <span className="font-mono text-[#1C1917]">
                          {activeProductRef?.productCode || 'PRODUCT'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            activeReport.verdict === 'PASS'
                              ? 'text-[#15803D] font-semibold'
                              : activeReport.verdict === 'CRITICAL_FAIL'
                                ? 'text-[#B91C1C] font-semibold'
                                : 'text-[#B45309] font-semibold'
                          }
                        >
                          STATUS: {activeReport.verdict.replace('_', ' ')}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono">
                          {activeReport.criticalCount} Critical / {activeReport.majorCount} Major /{' '}
                          {activeReport.minorCount} Minor
                        </span>
                      </div>
                      <h2 className="font-editorial text-2xl font-semibold text-[#1C1917]">
                        Etsy Listing Readiness Report
                      </h2>
                    </div>

                    <div className="text-left sm:text-right shrink-0">
                      <div className="text-xs text-[#78716C]">Overall Score</div>
                      <div className="font-mono tabular-nums text-3xl font-semibold text-[#1C1917]">
                        {activeReport.overallScore !== null ? (
                          <>
                            {activeReport.overallScore}
                            <span className="text-base text-[#78716C] font-normal">/100</span>
                          </>
                        ) : (
                          <span className="text-[#B45309]">Pending</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <p className="text-sm text-[#57534E] leading-relaxed">{activeReport.summary}</p>

                  {/* 4 Pillar Scores */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                    {(
                      [
                        ['Etsy SEO & Tags', activeReport.pillarScores.seo],
                        ['Education & Standards', activeReport.pillarScores.educational],
                        ['Buyer Conversion', activeReport.pillarScores.conversion],
                        ['Visual & Sequence', activeReport.pillarScores.visual],
                      ] as Array<[string, number]>
                    ).map(([label, score]) => (
                      <div
                        key={label}
                        className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg"
                      >
                        <div className="text-xs text-[#78716C]">{label}</div>
                        <div className="font-mono tabular-nums text-lg font-semibold text-[#1C1917] mt-1">
                          {score}/100
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Dedicated Scorecard & Deficiency Report PDF Export Bar */}
                  <div className="pt-4 border-t border-[#E7E5E4] flex flex-wrap items-center justify-between gap-3">
                    <p className="text-xs text-[#78716C]">
                      Includes overall &amp; pillar scorecard, evidence-backed findings, and improvement plan.
                    </p>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={exportingPdf}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {exportingPdf ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Exporting PDF…
                          </>
                        ) : (
                          <>
                            <FileDown className="w-3.5 h-3.5" />
                            Export Scorecard &amp; Deficiency PDF
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setDriveSaveError(null);
                          setSavePdfDialogOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <HardDrive className="w-3.5 h-3.5 text-[#B8421B]" />
                        Save to Drive
                      </button>
                    </div>
                  </div>
                </section>
              )}

              {/* 5 Clear Result Sub-Tabs */}
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg">
                  {(
                    [
                      ['summary', 'Summary'],
                      ['copy', 'Listing Copy'],
                      ['visuals', 'Images & Video'],
                      ['seo', 'SEO & AEO'],
                      ['evidence', `Evidence (${activeReport.findings.length})`],
                    ] as Array<['summary' | 'copy' | 'visuals' | 'seo' | 'evidence', string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setResultTab(key)}
                      className={`px-3 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                        resultTab === key
                          ? 'bg-white text-[#1C1917] shadow-xs'
                          : 'text-[#57534E] hover:text-[#1C1917]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => handleQueueFullRewrite(false)}
                  disabled={queuedFullRewrite}
                  className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#15803D] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  {queuedFullRewrite ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      Sent to Approvals
                    </>
                  ) : (
                    <>
                      <Send className="w-3.5 h-3.5" />
                      Send Full Rewrite to Approvals
                    </>
                  )}
                </button>
              </div>

              {/* TAB 1: SUMMARY — Answers: Is it ready? What's wrong? What to change first? */}
              {resultTab === 'summary' && (
                <div className="space-y-5">
                  {activeReport.v4?.revenueBridge && (
                    <V4RevenueBridgeCard bridge={activeReport.v4.revenueBridge} />
                  )}

                  {reconciledScoring && reconciledScoring.improvementPlan.length > 0 && (
                    <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-4">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#E7E5E4]">
                        <div>
                          <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                            What to change first
                          </h3>
                          <p className="text-xs text-[#78716C]">
                            Ordered by policy compliance, Etsy limits, and expected conversion lift
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setResultTab('copy')}
                          className="text-xs font-semibold text-[#B8421B] hover:underline cursor-pointer"
                        >
                          Edit copy side by side →
                        </button>
                      </div>
                      <ol className="space-y-3 text-sm text-[#57534E]">
                        {reconciledScoring.improvementPlan.slice(0, 6).map((step) => (
                          <li
                            key={`${step.stepOrder}-${step.actionTitle}`}
                            className="flex items-start justify-between gap-3"
                          >
                            <div>
                              <span className="font-mono font-semibold text-[#1C1917] mr-2">
                                {step.stepOrder}.
                              </span>
                              <span className="font-semibold text-[#1C1917]">
                                {step.actionTitle}
                              </span>
                              <span className="block text-xs text-[#57534E] mt-0.5 ml-5">
                                {step.exactSteps}
                              </span>
                            </div>
                            <span
                              className={`font-mono tabular-nums text-xs font-semibold whitespace-nowrap shrink-0 ${
                                step.category === 'POLICY_GATE'
                                  ? 'text-[#B91C1C]'
                                  : step.category === 'MISSING_EVIDENCE'
                                    ? 'text-[#B45309]'
                                    : 'text-[#15803D]'
                              }`}
                            >
                              {step.evidenceBasis}
                            </span>
                          </li>
                        ))}
                      </ol>
                    </section>
                  )}

                  {/* Prioritized Recommendations (Decision Cards) */}
                  {activeReport.recommendations.length > 0 && (
                    <div className="space-y-3">
                      <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                        Recommended Actions
                      </h3>
                      {activeReport.recommendations.map((rec, idx) => (
                        <div
                          key={`${rec.recommendation}-${idx}`}
                          className="bg-white border border-[#E7E5E4] rounded-xl p-5 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div>
                              <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5 mb-1">
                                <span>Confidence: {rec.confidence}</span>
                                <span aria-hidden="true">·</span>
                                <span>Impact: {rec.expectedImpact}</span>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{rec.evidenceType}</span>
                              </div>
                              <h4 className="text-base font-semibold text-[#1C1917]">
                                {rec.recommendation}
                              </h4>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleQueueRecommendation(rec, idx)}
                              disabled={queuedRecIndexes[idx]}
                              className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:bg-[#15803D] rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              {queuedRecIndexes[idx] ? (
                                <>
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  Sent to Approvals
                                </>
                              ) : (
                                <>
                                  <Send className="w-3.5 h-3.5" />
                                  Queue Change
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-sm text-[#57534E]">{rec.why}</p>
                          <p className="text-xs text-[#1C1917]">
                            <span className="font-semibold">Action: </span>
                            {rec.action}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {activeReport.experimentProposal && (
                    <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-xl p-5 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <FlaskConical className="w-4 h-4 text-[#B8421B]" />
                          <div>
                            <p className="text-xs text-[#78716C]">
                              Suggested Single-Variable Listing Test
                            </p>
                            <h4 className="text-sm font-semibold text-[#1C1917]">
                              {activeReport.experimentProposal.hypothesis}
                            </h4>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleSaveExperiment(activeReport.experimentProposal!)
                          }
                          disabled={savedExperiment}
                          className="h-9 inline-flex items-center gap-1.5 px-3 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] disabled:bg-[#15803D] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                        >
                          {savedExperiment ? 'Saved to Tests' : 'Save to Performance Tests'}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: SIDE-BY-SIDE LISTING COPY EDITOR */}
              {resultTab === 'copy' && (
                <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E7E5E4]">
                    <div>
                      <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                        Side-by-Side Listing Copy Editor
                      </h3>
                      <p className="text-xs text-[#57534E]">
                        Compare your current copy against the recommendation. Accept, edit, or skip
                        each field before sending to Approvals.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleQueueFullRewrite(true)}
                      className="h-10 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Queue Accepted Copy
                    </button>
                  </div>

                  {(
                    [
                      {
                        key: 'title' as const,
                        label: 'Listing Title',
                        current: etsyTitle || '—',
                        proposed: activeReport.rewrittenListing.etsyTitle,
                        meta: `${(editedCopy.title ?? activeReport.rewrittenListing.etsyTitle).length}/140 chars`,
                        multiline: false,
                      },
                      {
                        key: 'tags' as const,
                        label: '13 Etsy Tags',
                        current: parsedTags.length > 0 ? parsedTags.join(', ') : '—',
                        proposed: activeReport.rewrittenListing.etsyTags.join(', '),
                        meta: `${activeReport.rewrittenListing.etsyTags.length}/13 tags`,
                        multiline: false,
                      },
                      {
                        key: 'description' as const,
                        label: 'Description',
                        current: etsyDescription || '—',
                        proposed: activeReport.rewrittenListing.etsyDescription,
                        meta: `${(editedCopy.description ?? activeReport.rewrittenListing.etsyDescription).length} chars`,
                        multiline: true,
                      },
                      {
                        key: 'faq' as const,
                        label: 'Buyer FAQ',
                        current: etsyFaq || '—',
                        proposed: activeReport.rewrittenListing.etsyFaq || '—',
                        meta: 'Optional FAQ block',
                        multiline: true,
                      },
                      {
                        key: 'attributes' as const,
                        label: 'Etsy Attributes',
                        current: etsyAttributes || '—',
                        proposed: activeReport.rewrittenListing.etsyAttributes || '—',
                        meta: 'Category & attributes',
                        multiline: true,
                      },
                    ]
                  ).map((row) => {
                    const dec = copyDecisions[row.key];
                    const effectiveVal = editedCopy[row.key] ?? row.proposed;
                    return (
                      <div
                        key={row.key}
                        className={`border border-[#E7E5E4] rounded-xl p-4 space-y-3 ${
                          dec === 'skip' ? 'opacity-55 bg-[#FAF8F5]' : 'bg-white'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-[#1C1917]">
                              {row.label}
                            </span>
                            <span className="text-xs font-mono text-[#78716C]">{row.meta}</span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopy(`side-${row.key}`, effectiveVal)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-md cursor-pointer"
                            >
                              {copiedKey === `side-${row.key}` ? (
                                <Check className="w-3 h-3 text-[#15803D]" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                              {copiedKey === `side-${row.key}` ? 'Copied' : 'Copy'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCopyDecisions((p) => ({ ...p, [row.key]: 'accept' }))
                              }
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                dec === 'accept'
                                  ? 'bg-[#15803D] text-white border-[#15803D]'
                                  : 'bg-white text-[#57534E] border-[#E7E5E4]'
                              }`}
                            >
                              Accept
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (editedCopy[row.key] === undefined) {
                                  setEditedCopy((p) => ({ ...p, [row.key]: row.proposed }));
                                }
                                setCopyDecisions((p) => ({ ...p, [row.key]: 'edit' }));
                              }}
                              className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                dec === 'edit'
                                  ? 'bg-[#1C1917] text-white border-[#1C1917]'
                                  : 'bg-white text-[#57534E] border-[#E7E5E4]'
                              }`}
                            >
                              <Edit3 className="w-3 h-3" />
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setCopyDecisions((p) => ({ ...p, [row.key]: 'skip' }))
                              }
                              className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                dec === 'skip'
                                  ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                  : 'bg-white text-[#57534E] border-[#E7E5E4]'
                              }`}
                            >
                              Skip
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                          <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg">
                            <p className="text-xs font-medium text-[#78716C] mb-1">Current</p>
                            <p className="text-[#57534E] whitespace-pre-wrap break-words leading-relaxed max-h-52 overflow-y-auto">
                              {row.current}
                            </p>
                          </div>
                          <div className="p-3 bg-white border border-[#E7E5E4] rounded-lg">
                            <p className="text-xs font-medium text-[#15803D] mb-1">
                              {dec === 'edit' ? 'Your edited copy' : 'Recommended'}
                            </p>
                            {dec === 'edit' ? (
                              row.multiline ? (
                                <textarea
                                  rows={6}
                                  value={effectiveVal}
                                  onChange={(e) =>
                                    setEditedCopy((p) => ({ ...p, [row.key]: e.target.value }))
                                  }
                                  className="w-full px-2.5 py-2 text-sm border border-[#B8421B] rounded-lg focus:outline-none"
                                />
                              ) : (
                                <input
                                  type="text"
                                  value={effectiveVal}
                                  onChange={(e) =>
                                    setEditedCopy((p) => ({ ...p, [row.key]: e.target.value }))
                                  }
                                  className="w-full h-10 px-2.5 text-sm border border-[#B8421B] rounded-lg focus:outline-none"
                                />
                              )
                            ) : (
                              <p className="text-[#1C1917] whitespace-pre-wrap break-words leading-relaxed max-h-52 overflow-y-auto">
                                {effectiveVal}
                              </p>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </section>
              )}

              {/* TAB 3: IMAGES & VIDEO */}
              {resultTab === 'visuals' && (
                <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-6">
                  <div>
                    <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                      10-Slot Listing Image Plan &amp; Alt Texts
                    </h3>
                    <p className="text-xs text-[#57534E] mt-0.5">
                      Use this sequence for your Etsy gallery photos and accessibility alt text.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-[#1C1917]">
                          10-Slot Listing Image Sequence
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'img-seq',
                              activeReport.rewrittenListing.etsyImageSequence.join('\n')
                            )
                          }
                          className="text-xs text-[#B8421B] hover:underline cursor-pointer"
                        >
                          {copiedKey === 'img-seq' ? 'Copied' : 'Copy all'}
                        </button>
                      </div>
                      <ol className="p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-sm text-[#1C1917] space-y-2 list-decimal list-inside">
                        {activeReport.rewrittenListing.etsyImageSequence.map((slot, i) => (
                          <li key={i} className="leading-relaxed">
                            {slot}
                          </li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <div className="flex items-center justify-between mb-2">
                        <span className="text-xs font-semibold text-[#1C1917]">
                          Image Alt Text Pack
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopy(
                              'img-alt',
                              activeReport.rewrittenListing.etsyImageAltTexts.join('\n')
                            )
                          }
                          className="text-xs text-[#B8421B] hover:underline cursor-pointer"
                        >
                          {copiedKey === 'img-alt' ? 'Copied' : 'Copy all'}
                        </button>
                      </div>
                      <ol className="p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-sm text-[#1C1917] space-y-2 list-decimal list-inside">
                        {activeReport.rewrittenListing.etsyImageAltTexts.map((alt, i) => (
                          <li key={i} className="leading-relaxed">
                            {alt}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </section>
              )}

              {/* TAB 4: SEO & AEO */}
              {resultTab === 'seo' && (
                <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-6">
                  {activeReport.v4 ? (
                    <>
                      <V4FindingsExtras
                        v4={activeReport.v4}
                        cannibalizationOverlaps={cannibalizationOverlaps}
                      />
                      <V4AbHypothesesSection
                        v4={activeReport.v4}
                        onPromoteHypothesis={(h) =>
                          handleSaveExperiment({
                            hypothesis: `Positioning angle ${h.slot} (${h.angle}): "${h.title}" with hook "${h.firstImageHook}"`,
                            variable: `Title & first-image angle (${h.slot})`,
                            baselineMetric: 'Current 14-day CTR & CVR',
                            targetMetric: h.validatingMetric,
                          })
                        }
                      />
                    </>
                  ) : (
                    <p className="text-sm text-[#57534E]">
                      Run a fresh listing check to generate full SEO, buyer-question AEO, and
                      shop-overlap analysis.
                    </p>
                  )}
                </section>
              )}

              {/* TAB 5: EVIDENCE & FULL FINDINGS */}
              {resultTab === 'evidence' && (
                <section className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E7E5E4]">
                    <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                      Detailed Findings &amp; Evidence
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs">
                      {(['ALL', 'CRITICAL', 'MAJOR', 'MINOR'] as const).map((sev) => (
                        <button
                          key={sev}
                          type="button"
                          onClick={() => setFindingSeverityFilter(sev)}
                          className={`px-2.5 py-1 rounded cursor-pointer ${
                            findingSeverityFilter === sev
                              ? 'bg-[#1C1917] text-white'
                              : 'text-[#57534E] hover:bg-[#F3EFEA]'
                          }`}
                        >
                          {sev === 'ALL' ? 'All' : sev.charAt(0) + sev.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                  </div>

                  {filteredFindings.length === 0 ? (
                    <p className="text-sm text-[#57534E] py-4">
                      No findings in this severity filter.
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#E7E5E4]">
                      {filteredFindings.map((f: ReconciledFinding, idx: number) => (
                        <li key={`${f.title}-${idx}`} className="py-4 first:pt-1 last:pb-1">
                          <div className="text-xs flex flex-wrap items-center gap-1.5 mb-1">
                            <span
                              className={
                                f.severity === 'CRITICAL'
                                  ? 'text-[#B91C1C] font-semibold'
                                  : f.severity === 'MAJOR'
                                    ? 'text-[#B45309] font-semibold'
                                    : 'text-[#57534E] font-medium'
                              }
                            >
                              {f.severity}
                            </span>
                            <span aria-hidden="true" className="text-[#D6D3D1]">
                              ·
                            </span>
                            <span className="text-[#1C1917] font-medium">{f.pillar}</span>
                            <span aria-hidden="true" className="text-[#D6D3D1]">
                              ·
                            </span>
                            <span className="font-mono text-[#78716C]">
                              Evidence: {f.evidenceType}
                            </span>
                            {f.pointImpact > 0 && (
                              <>
                                <span aria-hidden="true" className="text-[#D6D3D1]">
                                  ·
                                </span>
                                <span className="font-mono tabular-nums font-semibold text-[#B91C1C]">
                                  -{f.pointImpact} pts
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-semibold text-[#1C1917]">{f.title}</p>
                          <p className="text-sm text-[#57534E] mt-1 leading-relaxed">{f.detail}</p>
                          <p className="text-xs text-[#1C1917] mt-2">
                            <span className="font-semibold text-[#B8421B]">Fix: </span>
                            {f.fixAction}
                          </p>
                          {f.howToReachPerfect && f.howToReachPerfect !== f.fixAction && (
                            <p className="text-xs text-[#57534E] mt-1">
                              <span className="font-semibold text-[#15803D]">Target standard: </span>
                              {f.howToReachPerfect}
                            </p>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              )}

              {(Object.keys(queuedRecIndexes).length > 0 || queuedFullRewrite) && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={onOpenApprovals}
                    className="text-xs font-semibold text-[#B8421B] hover:underline cursor-pointer"
                  >
                    Go to Approvals to compare &amp; apply →
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {drivePickerOpen && (
        <GoogleDrivePickerModal
          mode="product-sync"
          onClose={() => setDrivePickerOpen(false)}
          onSelectDownloadedFile={(file) => {
            setProductFile(file);
            setProductSyncInfo(null);
          }}
          onNotify={onNotify}
        />
      )}

      {/* Explicit Confirmation Modal before uploading PDF report to Google Drive */}
      {savePdfDialogOpen && activeReport && (
        <div className="fixed inset-0 z-50 bg-[#1C1917]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E5E4] flex items-center justify-between">
              <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Save Audit PDF to Google Drive
              </h3>
              <button
                type="button"
                onClick={() => !savingPdfToDrive && setSavePdfDialogOpen(false)}
                className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                aria-label="Close dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {!driveAuth.accessToken ? (
                <>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    Sign in with Google to save{' '}
                    <span className="font-mono text-[#1C1917]">{pendingPdfFilename}</span> to your
                    Google Drive.
                  </p>
                  {driveSaveError && (
                    <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{driveSaveError}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between pt-2">
                    <GoogleSignInButton onClick={handleDriveSignInForPdf} loading={signingInDrive} />
                    <button
                      type="button"
                      onClick={() => setSavePdfDialogOpen(false)}
                      className="px-3 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-[#57534E] leading-relaxed">
                    Confirm uploading{' '}
                    <strong className="font-mono text-[#1C1917]">{pendingPdfFilename}</strong> to
                    your Google Drive ({driveAuth.email || 'connected account'})?
                  </p>
                  {driveSaveError && (
                    <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{driveSaveError}</span>
                    </div>
                  )}
                  <div className="pt-3 border-t border-[#E7E5E4] flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setSavePdfDialogOpen(false)}
                      disabled={savingPdfToDrive}
                      className="px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleConfirmSavePdfToDrive}
                      disabled={savingPdfToDrive}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer"
                    >
                      {savingPdfToDrive && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                      {savingPdfToDrive ? 'Uploading…' : 'Confirm Save to Drive'}
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

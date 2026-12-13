import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Globe,
  KeyRound,
  Loader2,
  RefreshCw,
  Sparkles,
  Store,
  Upload,
  X,
} from 'lucide-react';
import {
  type ExtractedEtsyListing,
  parseEtsyExportCsv,
} from '../lib/etsyImporter';
import {
  getSavedEtsyShop,
  setSavedEtsyShop,
  upsertProductMastersFromEtsy,
} from '../lib/studioStore';

export type EtsyImportTab = 'api' | 'csv' | 'url' | 'raw';

interface EtsyImportModalProps {
  initialTab?: EtsyImportTab;
  initialUrl?: string;
  onClose: () => void;
  onLoadIntoReview?: (item: ExtractedEtsyListing) => void;
  onImportedProducts?: (count: number, firstProductId?: string) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

export function EtsyImportModal({
  initialTab = 'api',
  initialUrl = '',
  onClose,
  onLoadIntoReview,
  onImportedProducts,
  onNotify,
}: EtsyImportModalProps) {
  const [tab, setTab] = useState<EtsyImportTab>(initialTab);

  // Etsy Open API v3 server status
  const [apiStatus, setApiStatus] = useState<{
    loading: boolean;
    configured: boolean;
    hasSharedSecret: boolean;
  }>({ loading: true, configured: false, hasSharedSecret: false });

  // Tab 0: Etsy API v3 Shop Sync
  const [shopQuery, setShopQuery] = useState(() => getSavedEtsyShop());
  const [syncingShop, setSyncingShop] = useState(false);
  const [syncMode, setSyncMode] = useState<'direct' | 'preview' | null>(null);
  const [apiError, setApiError] = useState<string | null>(null);
  const [apiShopMeta, setApiShopMeta] = useState<{ shopName: string; totalActiveCount: number } | null>(
    null
  );
  const [apiRows, setApiRows] = useState<ExtractedEtsyListing[]>([]);
  const [selectedApiRows, setSelectedApiRows] = useState<Record<number, boolean>>({});
  const [importingApi, setImportingApi] = useState(false);

  // Tab 1: Etsy CSV Export
  const [csvFileName, setCsvFileName] = useState<string>('');
  const [csvRows, setCsvRows] = useState<ExtractedEtsyListing[]>([]);
  const [selectedRows, setSelectedRows] = useState<Record<number, boolean>>({});
  const [csvError, setCsvError] = useState<string | null>(null);
  const [importingCsv, setImportingCsv] = useState(false);

  // Tab 2: Live Etsy Web URL extraction
  const [etsyUrl, setEtsyUrl] = useState(initialUrl);
  const [extractingUrl, setExtractingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);
  const [urlResult, setUrlResult] = useState<ExtractedEtsyListing | null>(null);

  // Tab 3: Paste raw Etsy page / listing text
  const [rawText, setRawText] = useState('');
  const [rawUrl, setRawUrl] = useState('');
  const [parsingRaw, setParsingRaw] = useState(false);
  const [rawError, setRawError] = useState<string | null>(null);
  const [rawResult, setRawResult] = useState<ExtractedEtsyListing | null>(null);

  const checkApiStatus = async () => {
    setApiStatus((prev) => ({ ...prev, loading: true }));
    try {
      const res = await fetch('/api/etsy/status');
      const data = await res.json();
      setApiStatus({
        loading: false,
        configured: Boolean(data?.configured),
        hasSharedSecret: Boolean(data?.hasSharedSecret),
      });
    } catch {
      setApiStatus({ loading: false, configured: false, hasSharedSecret: false });
    }
  };

  useEffect(() => {
    checkApiStatus();
  }, []);

  const runShopFetch = async (autoImportToMaster: boolean) => {
    setApiError(null);
    setApiRows([]);
    setApiShopMeta(null);

    const trimmedShop = shopQuery.trim();
    if (!trimmedShop) {
      setApiError('Enter your Etsy Shop Name, numeric Shop ID, or Etsy Shop URL.');
      return;
    }

    setSavedEtsyShop(trimmedShop);
    setSyncingShop(true);
    setSyncMode(autoImportToMaster ? 'direct' : 'preview');
    try {
      const res = await fetch('/api/etsy/shop-sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ shopNameOrId: trimmedShop, syncAll: true }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not fetch listings from Etsy API.');
      }
      const list = Array.isArray(data.listings) ? (data.listings as ExtractedEtsyListing[]) : [];
      const resolvedShopName = String(data.shopName || trimmedShop);
      setSavedEtsyShop(resolvedShopName);

      if (list.length === 0) {
        setApiError('No active public listings were returned for this Etsy shop.');
        return;
      }

      if (autoImportToMaster) {
        const result = upsertProductMastersFromEtsy(list);
        onNotify(
          `Synced ${resolvedShopName}: ${result.createdCount} added, ${result.updatedCount} updated in Product Master DB.`
        );
        onImportedProducts?.(result.createdCount + result.updatedCount, result.firstProductId);
        onClose();
        return;
      }

      setApiRows(list);
      setApiShopMeta({
        shopName: resolvedShopName,
        totalActiveCount: Number(data.totalActiveCount || list.length),
      });
      const allSel: Record<number, boolean> = {};
      list.forEach((_, i) => {
        allSel[i] = true;
      });
      setSelectedApiRows(allSel);
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Etsy API shop sync failed.');
    } finally {
      setSyncingShop(false);
      setSyncMode(null);
    }
  };

  const handleShopSync = async (e: React.FormEvent) => {
    e.preventDefault();
    await runShopFetch(true);
  };

  const selectedApiCount = Object.values(selectedApiRows).filter(Boolean).length;

  const handleBulkImportApi = async () => {
    const chosen = apiRows.filter((_, idx) => selectedApiRows[idx]);
    if (chosen.length === 0) {
      setApiError('Select at least one listing to import.');
      return;
    }
    setImportingApi(true);
    try {
      const result = upsertProductMastersFromEtsy(chosen);
      onNotify(
        `Etsy store synced: ${result.createdCount} added, ${result.updatedCount} updated in Product Master DB.`
      );
      onImportedProducts?.(result.createdCount + result.updatedCount, result.firstProductId);
      onClose();
    } catch (err) {
      setApiError(err instanceof Error ? err.message : 'Failed to import selected listings.');
    } finally {
      setImportingApi(false);
    }
  };

  const handleCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setCsvError(null);
    setCsvFileName(file.name);

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseEtsyExportCsv(String(reader.result || ''));
        setCsvRows(parsed);
        const allSelected: Record<number, boolean> = {};
        parsed.forEach((_, idx) => {
          allSelected[idx] = true;
        });
        setSelectedRows(allSelected);
      } catch (err) {
        setCsvRows([]);
        setCsvError(err instanceof Error ? err.message : 'Unable to parse Etsy CSV file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const selectedCsvCount = Object.values(selectedRows).filter(Boolean).length;

  const handleBulkImportCsv = async () => {
    const chosen = csvRows.filter((_, idx) => selectedRows[idx]);
    if (chosen.length === 0) {
      setCsvError('Select at least one Etsy listing to import.');
      return;
    }
    setImportingCsv(true);
    try {
      const result = upsertProductMastersFromEtsy(chosen);
      onNotify(
        `Etsy CSV synced: ${result.createdCount} added, ${result.updatedCount} updated in Product Master DB.`
      );
      onImportedProducts?.(result.createdCount + result.updatedCount, result.firstProductId);
      onClose();
    } catch (err) {
      setCsvError(err instanceof Error ? err.message : 'Failed to import selected listings.');
    } finally {
      setImportingCsv(false);
    }
  };

  const handleExtractFromUrl = async (e: React.FormEvent) => {
    e.preventDefault();
    setUrlError(null);
    setUrlResult(null);

    if (!etsyUrl.trim()) {
      setUrlError('Paste a public Etsy listing URL (https://www.etsy.com/listing/...).');
      return;
    }

    setExtractingUrl(true);
    try {
      const res = await fetch('/api/etsy-extract-url', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: etsyUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not extract data from that Etsy URL.');
      }
      setUrlResult(data.extracted as ExtractedEtsyListing);
    } catch (err) {
      setUrlError(err instanceof Error ? err.message : 'Extraction failed.');
    } finally {
      setExtractingUrl(false);
    }
  };

  const handleParseRawText = async (e: React.FormEvent) => {
    e.preventDefault();
    setRawError(null);
    setRawResult(null);

    if (!rawText.trim()) {
      setRawError('Paste copied text or HTML from an Etsy listing page first.');
      return;
    }

    setParsingRaw(true);
    try {
      const res = await fetch('/api/etsy-parse-raw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText: rawText.trim(), etsyUrl: rawUrl.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not parse Etsy listing text.');
      }
      setRawResult(data.extracted as ExtractedEtsyListing);
    } catch (err) {
      setRawError(err instanceof Error ? err.message : 'Parsing failed.');
    } finally {
      setParsingRaw(false);
    }
  };

  const handleSaveSingleToMaster = async (item: ExtractedEtsyListing) => {
    try {
      const result = upsertProductMastersFromEtsy([item]);
      onNotify(
        result.updatedCount > 0
          ? `Updated ${item.productCode} in Product Master DB.`
          : `Saved ${item.productCode} to Product Master DB.`
      );
      onImportedProducts?.(1, result.firstProductId);
      onClose();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save listing.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1917]/40 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white border border-[#E7E5E4] rounded-xl overflow-hidden max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E7E5E4] flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#B8421B]">Etsy Data Extraction</p>
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              Extract &amp; Import from Etsy
            </h2>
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

        {/* Source Method Tabs */}
        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg w-fit max-w-full overflow-x-auto">
            <button
              type="button"
              onClick={() => setTab('api')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'api'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Store className="w-3.5 h-3.5" />
              Etsy API v3 Sync
            </button>
            <button
              type="button"
              onClick={() => setTab('csv')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'csv'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Etsy CSV Export
            </button>
            <button
              type="button"
              onClick={() => setTab('url')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'url'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              Single Listing URL
            </button>
            <button
              type="button"
              onClick={() => setTab('raw')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'raw'
                  ? 'bg-white text-[#1C1917] shadow-xs'
                  : 'text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Paste Listing Text
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-6 overflow-y-auto flex-1 space-y-5">
          {/* TAB 0: Official Etsy Open API v3 */}
          {tab === 'api' && (
            <div className="space-y-5">
              {apiStatus.loading ? (
                <div className="py-8 flex items-center justify-center gap-2 text-xs text-[#57534E]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#B8421B]" />
                  Checking Etsy API v3 server configuration…
                </div>
              ) : !apiStatus.configured ? (
                <div className="p-5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-xl space-y-4">
                  <div className="flex items-start gap-3">
                    <KeyRound className="w-5 h-5 text-[#B8421B] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="text-sm font-semibold text-[#1C1917]">
                        Connect your Etsy Open API v3 Key via Settings → Secrets
                      </h3>
                      <p className="text-xs text-[#57534E] mt-1 leading-relaxed">
                        For security, Etsy API credentials are kept exclusively on the server and
                        never entered in browser forms. Add your Etsy Developer Portal credentials
                        in the <span className="font-semibold text-[#1C1917]">Settings → Secrets</span>{' '}
                        panel:
                      </p>
                    </div>
                  </div>

                  <div className="bg-white border border-[#E7E5E4] rounded-lg divide-y divide-[#E7E5E4] text-xs">
                    <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="font-mono font-semibold text-[#1C1917]">ETSY_API_KEY</span>
                      <span className="text-[#57534E]">
                        Your Etsy App <span className="font-medium text-[#1C1917]">Keystring</span>{' '}
                        (from Etsy Developer Portal → Your Apps)
                      </span>
                    </div>
                    <div className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1">
                      <span className="font-mono font-semibold text-[#1C1917]">
                        ETSY_SHARED_SECRET
                      </span>
                      <span className="text-[#57534E]">
                        Your Etsy App{' '}
                        <span className="font-medium text-[#1C1917]">Shared Secret</span> (Etsy v3
                        sends <span className="font-mono">keystring:shared_secret</span>)
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className="text-xs text-[#78716C]">
                      Once saved in Settings → Secrets, the server automatically pulls full titles,
                      descriptions, all 13 tags, prices, views, favorites, and images directly from
                      Etsy with zero AI quota used.
                    </p>
                    <button
                      type="button"
                      onClick={checkApiStatus}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      Re-check Secrets
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="p-3.5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-[#15803D] font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Etsy Open API v3 key configured on server
                        {!apiStatus.hasSharedSecret && (
                          <span className="text-[#B45309] font-normal">
                            {' '}
                            (tip: also add ETSY_SHARED_SECRET in Settings → Secrets if Etsy returns
                            401/403)
                          </span>
                        )}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={checkApiStatus}
                      className="text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                    >
                      Refresh
                    </button>
                  </div>

                  <form onSubmit={handleShopSync} className="space-y-3">
                    <label className="block text-xs font-medium text-[#57534E]">
                      Etsy Shop Name, Shop ID, or Shop URL
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        type="text"
                        value={shopQuery}
                        onChange={(e) => setShopQuery(e.target.value)}
                        placeholder="e.g., PhonicsPlanet, phonicsplanet.etsy.com, or etsy.com/shop/PhonicsPlanet"
                        className="flex-1 px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                      />
                      <button
                        type="submit"
                        disabled={syncingShop}
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {syncingShop && syncMode === 'direct' ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Syncing Whole Store…
                          </>
                        ) : (
                          <>
                            <Store className="w-3.5 h-3.5" />
                            Sync Whole Store Now
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        disabled={syncingShop}
                        onClick={() => runShopFetch(false)}
                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        {syncingShop && syncMode === 'preview' ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Loading…
                          </>
                        ) : (
                          'Preview First'
                        )}
                      </button>
                    </div>
                    <p className="text-xs text-[#78716C]">
                      Paginates through every active listing in your Etsy shop (all 13 tags, full
                      descriptions, prices, views, favorites, and images). Re-syncing updates
                      existing records cleanly without duplicating or erasing your educational
                      standards.
                    </p>
                  </form>

                  {apiError && (
                    <div className="p-3.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                      <span>{apiError}</span>
                    </div>
                  )}

                  {apiRows.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs text-[#57534E]">
                          Shop <span className="font-semibold text-[#1C1917]">{apiShopMeta?.shopName}</span>
                          {' · '}
                          Loaded{' '}
                          <span className="font-mono font-semibold text-[#1C1917]">
                            {apiRows.length}
                          </span>
                          {apiShopMeta && apiShopMeta.totalActiveCount > apiRows.length
                            ? ` of ${apiShopMeta.totalActiveCount}`
                            : ''}{' '}
                          active listings ({selectedApiCount} selected)
                        </p>
                        <div className="flex items-center gap-3 text-xs">
                          <button
                            type="button"
                            onClick={() => {
                              const next: Record<number, boolean> = {};
                              apiRows.forEach((_, i) => (next[i] = true));
                              setSelectedApiRows(next);
                            }}
                            className="text-[#B8421B] hover:underline cursor-pointer"
                          >
                            Select all
                          </button>
                          <button
                            type="button"
                            onClick={() => setSelectedApiRows({})}
                            className="text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                          >
                            Deselect all
                          </button>
                        </div>
                      </div>

                      <div className="border border-[#E7E5E4] rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead className="bg-[#FAF8F5] border-b border-[#E7E5E4] text-[#78716C] sticky top-0">
                            <tr>
                              <th className="py-2 px-3 w-8"></th>
                              <th className="py-2 px-3">Listing Title &amp; Family</th>
                              <th className="py-2 px-3 text-right">Price</th>
                              <th className="py-2 px-3 text-right">Tags</th>
                              <th className="py-2 px-3 text-right">Views / Favs</th>
                              {onLoadIntoReview && <th className="py-2 px-3 text-right">Review</th>}
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#E7E5E4]">
                            {apiRows.map((item, idx) => (
                              <tr key={`${item.productCode}-${idx}`} className="hover:bg-[#FAF8F5]">
                                <td className="py-2.5 px-3">
                                  <input
                                    type="checkbox"
                                    checked={Boolean(selectedApiRows[idx])}
                                    onChange={(e) =>
                                      setSelectedApiRows((prev) => ({
                                        ...prev,
                                        [idx]: e.target.checked,
                                      }))
                                    }
                                    className="accent-[#B8421B] cursor-pointer"
                                  />
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-medium text-[#1C1917] line-clamp-1">
                                    {item.etsyTitle}
                                  </div>
                                  <div className="text-[11px] text-[#78716C] mt-0.5">
                                    <span className="font-mono">{item.productCode}</span> ·{' '}
                                    {item.family} · {item.imageUrls.length} imgs
                                  </div>
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  {item.etsyPrice || '—'}
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  {item.etsyTags.length}/13
                                </td>
                                <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap text-[#57534E]">
                                  {item.observedMetrics?.views ?? '—'} /{' '}
                                  {item.observedMetrics?.favorites ?? '—'}
                                </td>
                                {onLoadIntoReview && (
                                  <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onLoadIntoReview(item);
                                        onClose();
                                      }}
                                      className="text-[#B8421B] font-medium hover:underline cursor-pointer"
                                    >
                                      Load →
                                    </button>
                                  </td>
                                )}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      <div className="flex justify-end gap-2 pt-2">
                        <button
                          type="button"
                          onClick={handleBulkImportApi}
                          disabled={importingApi || selectedApiCount === 0}
                          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-50 rounded-lg cursor-pointer"
                        >
                          {importingApi ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          Import {selectedApiCount} to Product Master DB
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 1: Official Etsy Website CSV Export */}
          {tab === 'csv' && (
            <div className="space-y-5">
              <div className="p-4 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-xs text-[#57534E] space-y-1.5">
                <p className="font-semibold text-[#1C1917]">
                  How to export your catalog directly from the Etsy website (includes all 13 tags &amp; images):
                </p>
                <ol className="list-decimal list-inside space-y-1">
                  <li>
                    Open <span className="font-medium text-[#1C1917]">Etsy Shop Manager</span> on
                    etsy.com and go to <span className="font-medium text-[#1C1917]">Settings → Options → Download Data</span>.
                  </li>
                  <li>
                    Under <span className="font-medium text-[#1C1917]">Currently for Sale Listings</span>, click{' '}
                    <span className="font-medium text-[#1C1917]">Download CSV</span> (saves{' '}
                    <span className="font-mono text-[#1C1917]">EtsyListingsDownload.csv</span>).
                  </li>
                  <li>
                    Upload the CSV below to preview, bulk-import into Product Master DB, or send any
                    listing straight to AI Etsy Review.
                  </li>
                </ol>
              </div>

              <label className="flex flex-col items-center justify-center p-8 border border-dashed border-[#D6D3D1] hover:border-[#B8421B] bg-white rounded-xl cursor-pointer transition-colors text-center">
                <Upload className="w-6 h-6 text-[#B8421B] mb-2" />
                <span className="text-sm font-semibold text-[#1C1917]">
                  {csvFileName ? `Loaded: ${csvFileName}` : 'Choose EtsyListingsDownload.csv'}
                </span>
                <span className="text-xs text-[#78716C] mt-1">
                  Supports official Etsy CSV exports with multi-line descriptions, 13 tags, prices,
                  SKUs, and image URLs
                </span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  onChange={handleCsvFile}
                  className="hidden"
                />
              </label>

              {csvError && (
                <div className="p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{csvError}</span>
                </div>
              )}

              {csvRows.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#57534E]">
                      Extracted{' '}
                      <span className="font-mono font-semibold text-[#1C1917]">
                        {csvRows.length}
                      </span>{' '}
                      Etsy listing{csvRows.length === 1 ? '' : 's'} ({selectedCsvCount} selected)
                    </p>
                    <div className="flex items-center gap-3 text-xs">
                      <button
                        type="button"
                        onClick={() => {
                          const next: Record<number, boolean> = {};
                          csvRows.forEach((_, i) => (next[i] = true));
                          setSelectedRows(next);
                        }}
                        className="text-[#B8421B] hover:underline cursor-pointer"
                      >
                        Select all
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedRows({})}
                        className="text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                      >
                        Deselect all
                      </button>
                    </div>
                  </div>

                  <div className="border border-[#E7E5E4] rounded-xl overflow-hidden max-h-72 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="bg-[#FAF8F5] border-b border-[#E7E5E4] text-[#78716C] sticky top-0">
                        <tr>
                          <th className="py-2 px-3 w-8"></th>
                          <th className="py-2 px-3">Listing Title &amp; Family</th>
                          <th className="py-2 px-3 text-right">Price</th>
                          <th className="py-2 px-3 text-right">Tags</th>
                          {onLoadIntoReview && <th className="py-2 px-3 text-right">Review</th>}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E5E4]">
                        {csvRows.map((item, idx) => (
                          <tr key={`${item.productCode}-${idx}`} className="hover:bg-[#FAF8F5]">
                            <td className="py-2.5 px-3">
                              <input
                                type="checkbox"
                                checked={Boolean(selectedRows[idx])}
                                onChange={(e) =>
                                  setSelectedRows((prev) => ({ ...prev, [idx]: e.target.checked }))
                                }
                                className="accent-[#B8421B] cursor-pointer"
                              />
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-medium text-[#1C1917] line-clamp-1">
                                {item.etsyTitle}
                              </div>
                              <div className="text-[11px] text-[#78716C] mt-0.5">
                                <span className="font-mono">{item.productCode}</span> ·{' '}
                                {item.family} · {item.etsyTitle.length}/140 chars
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {item.etsyPrice || '—'}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                              {item.etsyTags.length}/13
                            </td>
                            {onLoadIntoReview && (
                              <td className="py-2.5 px-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    onLoadIntoReview(item);
                                    onClose();
                                  }}
                                  className="text-[#B8421B] font-medium hover:underline cursor-pointer"
                                >
                                  Load →
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={handleBulkImportCsv}
                      disabled={importingCsv || selectedCsvCount === 0}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-50 rounded-lg cursor-pointer"
                    >
                      {importingCsv ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      Import {selectedCsvCount} to Product Master DB
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: Live Etsy Listing URL Extraction */}
          {tab === 'url' && (
            <div className="space-y-4">
              {apiStatus.configured && (
                <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg flex items-center gap-2 text-xs text-[#15803D] font-medium">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Etsy API v3 active — extracts full description, all 13 tags, images, and metrics
                    directly from Etsy.
                  </span>
                </div>
              )}

              <form onSubmit={handleExtractFromUrl} className="space-y-3">
                <label className="block text-xs font-medium text-[#57534E]">
                  Public Etsy Listing URL
                </label>
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <input
                    type="text"
                    value={etsyUrl}
                    onChange={(e) => setEtsyUrl(e.target.value)}
                    placeholder="https://www.etsy.com/listing/1234567890/... or www.etsy.com/listing/..."
                    className="flex-1 px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                  />
                  <button
                    type="submit"
                    disabled={extractingUrl}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    {extractingUrl ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        Extracting…
                      </>
                    ) : (
                      <>
                        <Globe className="w-3.5 h-3.5" />
                        {apiStatus.configured ? 'Fetch via Etsy API' : 'Extract from Web'}
                      </>
                    )}
                  </button>
                </div>
                <p className="text-xs text-[#78716C]">
                  {apiStatus.configured
                    ? 'Uses your configured Etsy API v3 credentials to pull the complete active listing without bot blocks or AI quota.'
                    : 'Configure ETSY_API_KEY in Settings → Secrets (Etsy API v3 Sync tab) for full 13-tag extraction, or use the Etsy CSV Export tab.'}
                </p>
              </form>

              {urlError && (
                <div className="p-3.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{urlError}</span>
                  </div>
                  <div className="pl-6 flex flex-wrap items-center gap-3">
                    {!apiStatus.configured && (
                      <button
                        type="button"
                        onClick={() => setTab('api')}
                        className="font-semibold text-[#1C1917] underline hover:text-[#B8421B] cursor-pointer"
                      >
                        Set up Etsy API v3 Key →
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setTab('csv')}
                      className="font-semibold text-[#1C1917] underline hover:text-[#B8421B] cursor-pointer"
                    >
                      Use Etsy CSV Export (instant, no AI quota) →
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('raw')}
                      className="font-medium text-[#57534E] underline hover:text-[#1C1917] cursor-pointer"
                    >
                      Paste Listing Text →
                    </button>
                  </div>
                </div>
              )}

              {urlResult && (
                <ExtractedPreviewCard
                  item={urlResult}
                  onLoadIntoReview={
                    onLoadIntoReview
                      ? () => {
                          onLoadIntoReview(urlResult);
                          onClose();
                        }
                      : undefined
                  }
                  onSaveToMaster={() => handleSaveSingleToMaster(urlResult)}
                />
              )}
            </div>
          )}

          {/* TAB 3: Paste Raw Listing Text / HTML */}
          {tab === 'raw' && (
            <div className="space-y-4">
              <form onSubmit={handleParseRawText} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Etsy Listing URL (Optional)
                  </label>
                  <input
                    type="text"
                    value={rawUrl}
                    onChange={(e) => setRawUrl(e.target.value)}
                    placeholder="https://www.etsy.com/listing/..."
                    className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Copy &amp; Paste from Etsy Listing Page or Shop Manager Draft
                  </label>
                  <textarea
                    rows={7}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    placeholder="Select all and copy text from your live Etsy listing or Shop Manager editor, then paste it here to extract clean structured fields…"
                    className="w-full px-3 py-2 text-xs border border-[#E7E5E4] rounded-lg"
                  />
                </div>
                <button
                  type="submit"
                  disabled={parsingRaw}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {parsingRaw ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Extracting Fields…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-3.5 h-3.5" />
                      Extract Structured Listing
                    </>
                  )}
                </button>
              </form>

              {rawError && (
                <div className="p-3.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg space-y-2">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{rawError}</span>
                  </div>
                  <div className="pl-6 flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setTab('api')}
                      className="font-semibold text-[#1C1917] underline hover:text-[#B8421B] cursor-pointer"
                    >
                      Use Etsy API v3 Sync →
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab('csv')}
                      className="font-medium text-[#57534E] underline hover:text-[#1C1917] cursor-pointer"
                    >
                      Use Etsy CSV Export →
                    </button>
                  </div>
                </div>
              )}

              {rawResult && (
                <ExtractedPreviewCard
                  item={rawResult}
                  onLoadIntoReview={
                    onLoadIntoReview
                      ? () => {
                          onLoadIntoReview(rawResult);
                          onClose();
                        }
                      : undefined
                  }
                  onSaveToMaster={() => handleSaveSingleToMaster(rawResult)}
                />
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ExtractedPreviewCard({
  item,
  onLoadIntoReview,
  onSaveToMaster,
}: {
  item: ExtractedEtsyListing;
  onLoadIntoReview?: () => void;
  onSaveToMaster: () => void;
}) {
  return (
    <div className="p-5 bg-[#FAF8F5] border border-[#E7E5E4] rounded-xl space-y-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[#1C1917] font-semibold">{item.productCode}</span>
            <span aria-hidden="true">·</span>
            <span>{item.family}</span>
            <span aria-hidden="true">·</span>
            <span>{item.productType}</span>
            {item.etsyPrice && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[#1C1917]">{item.etsyPrice}</span>
              </>
            )}
            {typeof item.observedMetrics?.views === 'number' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{item.observedMetrics.views} views</span>
              </>
            )}
            {typeof item.observedMetrics?.favorites === 'number' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{item.observedMetrics.favorites} favs</span>
              </>
            )}
          </div>
          <h3 className="text-sm font-semibold text-[#1C1917] mt-1">
            {item.etsyTitle || item.name}
          </h3>
        </div>
      </div>

      {item.warnings && item.warnings.length > 0 && (
        <div className="text-xs text-[#B45309] space-y-1">
          {item.warnings.map((w, idx) => (
            <p key={idx}>Note: {w}</p>
          ))}
        </div>
      )}

      {item.etsyTags.length > 0 && (
        <p className="text-xs text-[#57534E]">
          <span className="font-semibold text-[#1C1917]">Tags ({item.etsyTags.length}/13): </span>
          <span className="font-mono">{item.etsyTags.join(', ')}</span>
        </p>
      )}

      {item.etsyDescription && (
        <p className="text-xs text-[#57534E] line-clamp-4 whitespace-pre-wrap leading-relaxed">
          {item.etsyDescription}
        </p>
      )}

      {item.groundingUrls && item.groundingUrls.length > 0 && (
        <div className="text-[11px] text-[#78716C] flex flex-wrap items-center gap-2 pt-1">
          <span>Sources:</span>
          {item.groundingUrls.slice(0, 3).map((g, idx) => (
            <a
              key={idx}
              href={g.uri}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[#B8421B] hover:underline"
            >
              {g.title || 'Etsy Source'}
              <ExternalLink className="w-3 h-3" />
            </a>
          ))}
        </div>
      )}

      <div className="pt-3 border-t border-[#E7E5E4] flex flex-wrap items-center justify-end gap-2">
        <button
          type="button"
          onClick={onSaveToMaster}
          className="px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg cursor-pointer"
        >
          Save to Product Master DB
        </button>
        {onLoadIntoReview && (
          <button
            type="button"
            onClick={onLoadIntoReview}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
          >
            Load into AI Etsy Review →
          </button>
        )}
      </div>
    </div>
  );
}

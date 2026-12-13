import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  CloudUpload,
  FileImage,
  FileSearch,
  FileText,
  Folder,
  FolderPlus,
  Link2,
  Loader2,
  LogOut,
  Pencil,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { type ProductMaster } from '../types/phonics';
import {
  googleSignIn,
  signOutUser,
  subscribeGoogleDriveAuth,
} from '../lib/firebase';
import {
  createDriveFolder,
  downloadDriveFileForProductSync,
  type DriveFileItem,
  type DriveMimeFilter,
  FOLDER_MIME,
  formatDriveMimeLabel,
  isProductSyncSupportedDriveFile,
  listDriveFiles,
  renameDriveFile,
  trashDriveFile,
  uploadBlobToDrive,
} from '../lib/googleDriveService';
import { formatFileSize, type UploadedProductFile } from '../lib/productFileUpload';
import { getStudioState, updateProductMaster } from '../lib/studioStore';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDriveViewProps {
  products: ProductMaster[];
  onLoadIntoEtsyReview: (file: UploadedProductFile, driveItem: DriveFileItem) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface FolderCrumb {
  id: string | null;
  name: string;
}

type AssetFieldKey =
  | 'pdfUrl'
  | 'answerKeyUrl'
  | 'previewPdfUrl'
  | 'teacherGuideUrl'
  | 'zipUrl'
  | 'canvaUrl';

type PendingDriveMutation =
  | { type: 'create-folder'; folderName: string; parentName: string }
  | { type: 'backup-workspace'; fileName: string; parentName: string }
  | { type: 'rename'; item: DriveFileItem; newName: string }
  | { type: 'trash'; item: DriveFileItem };

export function GoogleDriveView({
  products,
  onLoadIntoEtsyReview,
  onNotify,
}: GoogleDriveViewProps) {
  const [authState, setAuthState] = useState<{
    email: string | null;
    displayName: string | null;
    accessToken: string | null;
  }>({ email: null, displayName: null, accessToken: null });
  const [signingIn, setSigningIn] = useState(false);

  const [folderStack, setFolderStack] = useState<FolderCrumb[]>([
    { id: null, name: 'My Drive' },
  ]);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filter, setFilter] = useState<DriveMimeFilter>('all');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyFileId, setBusyFileId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Explicit confirmation modal for ALL mutating/destructive Drive API calls
  const [pendingMutation, setPendingMutation] = useState<PendingDriveMutation | null>(null);
  const [executingMutation, setExecutingMutation] = useState(false);

  // Link to Product Master modal state
  const [linkingFile, setLinkingFile] = useState<DriveFileItem | null>(null);
  const [linkProductId, setLinkProductId] = useState<string>(products[0]?.id || '');
  const [linkAssetField, setLinkAssetField] = useState<AssetFieldKey>('pdfUrl');
  const [savingLink, setSavingLink] = useState(false);

  useEffect(() => {
    return subscribeGoogleDriveAuth(({ user, accessToken }) => {
      setAuthState({
        email: user?.email ?? null,
        displayName: user?.displayName ?? null,
        accessToken,
      });
    });
  }, []);

  useEffect(() => {
    if (!linkProductId && products.length > 0) {
      setLinkProductId(products[0].id);
    }
  }, [products, linkProductId]);

  const currentFolder = folderStack[folderStack.length - 1] ?? { id: null, name: 'My Drive' };

  const loadFiles = useCallback(async () => {
    if (!authState.accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const items = await listDriveFiles({
        search: appliedSearch,
        folderId: appliedSearch ? null : currentFolder.id,
        filter,
        pageSize: 60,
      });
      setFiles(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
    } finally {
      setLoading(false);
    }
  }, [authState.accessToken, appliedSearch, currentFolder.id, filter]);

  useEffect(() => {
    if (authState.accessToken) {
      loadFiles();
    } else {
      setFiles([]);
    }
  }, [authState.accessToken, loadFiles]);

  const handleSignIn = async () => {
    setSigningIn(true);
    setError(null);
    try {
      await googleSignIn();
      onNotify('Connected to Google Drive.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in was cancelled.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setSigningIn(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutUser();
      setFolderStack([{ id: null, name: 'My Drive' }]);
      setFiles([]);
      onNotify('Disconnected Google Drive.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to disconnect Google Drive.', 'error');
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  const handleSyncInReview = async (item: DriveFileItem) => {
    setBusyFileId(item.id);
    setError(null);
    try {
      const downloaded = await downloadDriveFileForProductSync(item);
      onLoadIntoEtsyReview(downloaded, item);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load file from Google Drive.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setBusyFileId(null);
    }
  };

  const handleConfirmMutation = async () => {
    if (!pendingMutation) return;
    setExecutingMutation(true);
    setError(null);
    try {
      if (pendingMutation.type === 'create-folder') {
        const cleanName = pendingMutation.folderName.trim();
        if (!cleanName) {
          throw new Error('Please enter a folder name.');
        }
        await createDriveFolder(cleanName, currentFolder.id);
        onNotify(`Created folder "${cleanName}" in Google Drive.`);
      } else if (pendingMutation.type === 'backup-workspace') {
        const studioState = getStudioState();
        const blob = new Blob([JSON.stringify(studioState, null, 2)], {
          type: 'application/json',
        });
        await uploadBlobToDrive({
          name: pendingMutation.fileName,
          mimeType: 'application/json',
          blob,
          parentId: currentFolder.id,
        });
        onNotify(`Saved "${pendingMutation.fileName}" to Google Drive.`);
      } else if (pendingMutation.type === 'rename') {
        const cleanName = pendingMutation.newName.trim();
        if (!cleanName) {
          throw new Error('Please enter a valid file name.');
        }
        await renameDriveFile(pendingMutation.item.id, cleanName);
        onNotify(`Renamed "${pendingMutation.item.name}" to "${cleanName}".`);
      } else if (pendingMutation.type === 'trash') {
        await trashDriveFile(pendingMutation.item.id);
        onNotify(`Moved "${pendingMutation.item.name}" to Google Drive Trash.`);
      }
      setPendingMutation(null);
      await loadFiles();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google Drive operation failed.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setExecutingMutation(false);
    }
  };

  const handleSaveLinkToProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkingFile || !linkProductId) return;
    const product = products.find((p) => p.id === linkProductId);
    if (!product) {
      onNotify('Select a valid Product Master record.', 'error');
      return;
    }

    const driveUrl =
      linkingFile.webViewLink || `https://drive.google.com/file/d/${linkingFile.id}/view`;

    setSavingLink(true);
    try {
      await updateProductMaster(product.id, {
        productCode: product.productCode,
        name: product.name,
        family: product.family,
        series: product.series,
        productType: product.productType,
        version: product.version,
        targetAge: product.targetAge,
        grade: product.grade,
        audience: product.audience,
        education: product.education,
        standards: product.standards,
        listing: product.listing,
        assets: {
          ...product.assets,
          [linkAssetField]: driveUrl,
        },
      });
      onNotify(`Linked "${linkingFile.name}" to ${product.productCode}.`);
      setLinkingFile(null);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not link Drive file.', 'error');
    } finally {
      setSavingLink(false);
    }
  };

  const defaultBackupFileName = `phonics-planet-os-backup-${new Date()
    .toISOString()
    .slice(0, 10)}.json`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <p className="text-xs font-medium text-[#B8421B] mb-1">Workspace File Sync</p>
          <h1 className="font-editorial text-3xl font-semibold text-[#1C1917] tracking-tight">
            Google Drive
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Browse your printable phonics PDFs, Google Docs, and slides—sync them straight into
            Etsy listing reviews, link files to Product Master records, or back up your studio.
          </p>
        </div>

        {authState.accessToken && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                setPendingMutation({
                  type: 'create-folder',
                  folderName: '',
                  parentName: currentFolder.name,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <FolderPlus className="w-3.5 h-3.5 text-[#B8421B]" />
              New Folder
            </button>
            <button
              type="button"
              onClick={() =>
                setPendingMutation({
                  type: 'backup-workspace',
                  fileName: defaultBackupFileName,
                  parentName: currentFolder.name,
                })
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1C1917] hover:bg-[#292524] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              Save Workspace Backup
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] bg-white border border-[#E7E5E4] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" />
              Disconnect
            </button>
          </div>
        )}
      </div>

      {/* Disconnected State */}
      {!authState.accessToken ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-10 max-w-2xl">
          <h2 className="font-editorial text-2xl font-semibold text-[#1C1917] mb-2">
            Connect Google Drive to Phonics Planet OS
          </h2>
          <p className="text-sm text-[#57534E] leading-relaxed mb-6">
            Sign in with your Google account to browse Drive folders, pull PDF or Google Doc
            worksheets directly into Etsy description sync, attach Drive links to Product Master
            records, and save audit PDF reports or studio backups to Drive.
          </p>

          {error && (
            <div className="mb-5 p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <GoogleSignInButton onClick={handleSignIn} loading={signingIn} />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 mt-6 border-t border-[#E7E5E4] text-xs text-[#57534E]">
            <div>
              <p className="font-semibold text-[#1C1917] mb-1">Sync Product Files</p>
              <p>Open PDF packs, Google Docs, or Slides directly in Etsy Review Studio.</p>
            </div>
            <div>
              <p className="font-semibold text-[#1C1917] mb-1">Link Asset URLs</p>
              <p>Attach canonical Drive links to any Product Master record in one click.</p>
            </div>
            <div>
              <p className="font-semibold text-[#1C1917] mb-1">Save Reports &amp; Backups</p>
              <p>Store visual audit PDFs and full JSON studio backups safely in your Drive.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Toolbar */}
          <div className="bg-white border border-[#E7E5E4] rounded-xl p-4 space-y-3">
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-3">
              <form onSubmit={handleSearchSubmit} className="flex items-center gap-2 flex-1">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Search Google Drive files by name…"
                    className="w-full pl-9 pr-3.5 py-2 text-sm bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                  />
                </div>
                <button
                  type="submit"
                  className="px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  Search
                </button>
              </form>

              <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg overflow-x-auto">
                {(
                  [
                    ['all', 'All'],
                    ['pdf', 'PDFs'],
                    ['docs', 'Docs'],
                    ['images', 'Images'],
                    ['folders', 'Folders'],
                  ] as Array<[DriveMimeFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setFilter(key)}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      filter === key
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
                onClick={loadFiles}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#57534E] bg-white border border-[#E7E5E4] hover:text-[#1C1917] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>

            {/* Folder Breadcrumb & Connected Account */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#E7E5E4] text-xs">
              <div className="flex items-center gap-1 flex-wrap text-[#78716C]">
                {appliedSearch ? (
                  <div className="flex items-center gap-2">
                    <span>
                      Showing Drive search results for{' '}
                      <strong className="text-[#1C1917]">"{appliedSearch}"</strong>
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchInput('');
                        setAppliedSearch('');
                      }}
                      className="text-[#B8421B] hover:underline cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                ) : (
                  folderStack.map((crumb, idx) => (
                    <React.Fragment key={`${crumb.id ?? 'root'}-${idx}`}>
                      {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#A8A29E]" />}
                      <button
                        type="button"
                        onClick={() => setFolderStack((prev) => prev.slice(0, idx + 1))}
                        className={`hover:text-[#1C1917] cursor-pointer ${
                          idx === folderStack.length - 1
                            ? 'font-semibold text-[#1C1917]'
                            : 'text-[#78716C]'
                        }`}
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  ))
                )}
              </div>

              {authState.email && (
                <span className="font-mono text-[#78716C]">
                  Connected: <span className="text-[#1C1917]">{authState.email}</span>
                </span>
              )}
            </div>
          </div>

          {error && (
            <div className="p-3.5 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-xl flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Drive Files Table */}
          <div className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
            {loading ? (
              <div className="py-14 flex items-center justify-center gap-2 text-xs text-[#78716C]">
                <Loader2 className="w-4 h-4 animate-spin text-[#B8421B]" />
                Loading Google Drive files…
              </div>
            ) : files.length === 0 ? (
              <div className="py-14 text-center space-y-2">
                <p className="text-sm font-medium text-[#1C1917]">No files in this view</p>
                <p className="text-xs text-[#78716C]">
                  Try clearing your search or switching to another file type filter.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#E7E5E4] bg-[#FAF8F5] text-xs font-medium text-[#78716C]">
                      <th className="py-3 px-5">File Name</th>
                      <th className="py-3 px-4">Type</th>
                      <th className="py-3 px-4 text-right">Size</th>
                      <th className="py-3 px-4">Modified</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E4] text-sm">
                    {files.map((item) => {
                      const isFolder = item.mimeType === FOLDER_MIME;
                      const canSync = isProductSyncSupportedDriveFile(item);
                      const sizeNum = Number(item.size || 0);
                      const isBusy = busyFileId === item.id;

                      return (
                        <tr key={item.id} className="hover:bg-[#FAF8F5] transition-colors">
                          <td className="py-3 px-5 max-w-[340px]">
                            <div className="flex items-center gap-2.5 min-w-0">
                              {isFolder ? (
                                <Folder className="w-4 h-4 text-[#B8421B] shrink-0" />
                              ) : item.mimeType.startsWith('image/') ? (
                                <FileImage className="w-4 h-4 text-[#57534E] shrink-0" />
                              ) : (
                                <FileText className="w-4 h-4 text-[#57534E] shrink-0" />
                              )}
                              {isFolder ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAppliedSearch('');
                                    setSearchInput('');
                                    setFolderStack((prev) => [
                                      ...prev,
                                      { id: item.id, name: item.name },
                                    ]);
                                  }}
                                  className="font-medium text-[#1C1917] hover:text-[#B8421B] truncate text-left cursor-pointer"
                                >
                                  {item.name}
                                </button>
                              ) : (
                                <span className="font-medium text-[#1C1917] truncate">
                                  {item.name}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs text-[#57534E] whitespace-nowrap">
                            {formatDriveMimeLabel(item.mimeType)}
                          </td>
                          <td className="py-3 px-4 text-xs font-mono tabular-nums text-[#78716C] text-right whitespace-nowrap">
                            {sizeNum > 0 ? formatFileSize(sizeNum) : '—'}
                          </td>
                          <td className="py-3 px-4 text-xs text-[#78716C] whitespace-nowrap">
                            {item.modifiedTime
                              ? new Date(item.modifiedTime).toLocaleDateString()
                              : '—'}
                          </td>
                          <td className="py-3 px-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-3 text-xs">
                              {isFolder ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAppliedSearch('');
                                    setSearchInput('');
                                    setFolderStack((prev) => [
                                      ...prev,
                                      { id: item.id, name: item.name },
                                    ]);
                                  }}
                                  className="font-medium text-[#B8421B] hover:text-[#9A3412] cursor-pointer"
                                >
                                  Open
                                </button>
                              ) : (
                                <>
                                  {canSync && (
                                    <button
                                      type="button"
                                      onClick={() => handleSyncInReview(item)}
                                      disabled={Boolean(busyFileId)}
                                      className="inline-flex items-center gap-1 font-medium text-[#B8421B] hover:text-[#9A3412] disabled:opacity-40 cursor-pointer"
                                    >
                                      {isBusy ? (
                                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                      ) : (
                                        <FileSearch className="w-3.5 h-3.5" />
                                      )}
                                      {isBusy ? 'Loading…' : 'Sync in Review'}
                                    </button>
                                  )}
                                  {products.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setLinkingFile(item);
                                        setLinkProductId(products[0]?.id || '');
                                        setLinkAssetField('pdfUrl');
                                      }}
                                      className="inline-flex items-center gap-1 font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                                    >
                                      <Link2 className="w-3.5 h-3.5" />
                                      Link to Product
                                    </button>
                                  )}
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingMutation({
                                    type: 'rename',
                                    item,
                                    newName: item.name,
                                  })
                                }
                                title="Rename in Google Drive"
                                className="text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                                aria-label={`Rename ${item.name}`}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setPendingMutation({
                                    type: 'trash',
                                    item,
                                  })
                                }
                                title="Move to Google Drive Trash"
                                className="text-[#78716C] hover:text-[#B91C1C] cursor-pointer"
                                aria-label={`Move ${item.name} to trash`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Link Drive File to Product Master Modal */}
      {linkingFile && (
        <div className="fixed inset-0 z-50 bg-[#1C1917]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E5E4] flex items-center justify-between">
              <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                Link File to Product Master
              </h3>
              <button
                type="button"
                onClick={() => setLinkingFile(null)}
                className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                aria-label="Close link dialog"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveLinkToProduct} className="p-5 space-y-4">
              <div className="p-3 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg text-xs">
                <span className="text-[#78716C] block">Google Drive File</span>
                <span className="font-medium text-[#1C1917] break-all">{linkingFile.name}</span>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Product Master Record
                </label>
                <select
                  value={linkProductId}
                  onChange={(e) => setLinkProductId(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                >
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.productCode} — {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">
                  Asset Link Field
                </label>
                <select
                  value={linkAssetField}
                  onChange={(e) => setLinkAssetField(e.target.value as AssetFieldKey)}
                  className="w-full px-3 py-2 text-xs bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                >
                  <option value="pdfUrl">Final Printable PDF Link</option>
                  <option value="answerKeyUrl">Answer Key Link</option>
                  <option value="previewPdfUrl">Product Preview PDF Link</option>
                  <option value="teacherGuideUrl">Teacher / Parent Guide Link</option>
                  <option value="zipUrl">Etsy / TPT ZIP Package Link</option>
                  <option value="canvaUrl">Canva Master Design URL</option>
                </select>
              </div>
              <div className="pt-2 border-t border-[#E7E5E4] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLinkingFile(null)}
                  className="px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingLink}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg cursor-pointer"
                >
                  {savingLink ? 'Saving…' : 'Save Link'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Mandatory Explicit Confirmation Dialog for Mutating/Destructive Drive Operations */}
      {pendingMutation && (
        <div className="fixed inset-0 z-50 bg-[#1C1917]/40 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E5E4] flex items-center justify-between">
              <h3 className="font-editorial text-lg font-semibold text-[#1C1917]">
                {pendingMutation.type === 'create-folder' && 'Confirm New Google Drive Folder'}
                {pendingMutation.type === 'backup-workspace' && 'Confirm Workspace Backup Upload'}
                {pendingMutation.type === 'rename' && 'Confirm Google Drive Rename'}
                {pendingMutation.type === 'trash' && 'Confirm Move to Google Drive Trash'}
              </h3>
              <button
                type="button"
                onClick={() => !executingMutation && setPendingMutation(null)}
                className="p-1 text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                aria-label="Cancel action"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-sm text-[#57534E]">
              {pendingMutation.type === 'create-folder' && (
                <>
                  <p className="text-xs leading-relaxed">
                    This will create a new folder inside{' '}
                    <strong className="text-[#1C1917]">{pendingMutation.parentName}</strong> in your
                    Google Drive.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-[#57534E] mb-1">
                      Folder Name
                    </label>
                    <input
                      type="text"
                      value={pendingMutation.folderName}
                      onChange={(e) =>
                        setPendingMutation({ ...pendingMutation, folderName: e.target.value })
                      }
                      placeholder="e.g., Phonics Planet Etsy Packs"
                      className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                      autoFocus
                    />
                  </div>
                </>
              )}

              {pendingMutation.type === 'backup-workspace' && (
                <>
                  <p className="text-xs leading-relaxed">
                    Confirm saving a full JSON backup of your Phonics Planet OS workspace into{' '}
                    <strong className="text-[#1C1917]">{pendingMutation.parentName}</strong> in
                    Google Drive.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-[#57534E] mb-1">
                      Backup File Name
                    </label>
                    <input
                      type="text"
                      value={pendingMutation.fileName}
                      onChange={(e) =>
                        setPendingMutation({ ...pendingMutation, fileName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-mono border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                    />
                  </div>
                </>
              )}

              {pendingMutation.type === 'rename' && (
                <>
                  <p className="text-xs leading-relaxed">
                    Confirm renaming{' '}
                    <strong className="text-[#1C1917]">"{pendingMutation.item.name}"</strong> in
                    your Google Drive.
                  </p>
                  <div>
                    <label className="block text-xs font-medium text-[#57534E] mb-1">
                      New Name
                    </label>
                    <input
                      type="text"
                      value={pendingMutation.newName}
                      onChange={(e) =>
                        setPendingMutation({ ...pendingMutation, newName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                      autoFocus
                    />
                  </div>
                </>
              )}

              {pendingMutation.type === 'trash' && (
                <p className="text-xs leading-relaxed">
                  Are you sure you want to move{' '}
                  <strong className="text-[#1C1917]">"{pendingMutation.item.name}"</strong> to your
                  Google Drive Trash? You can still restore it from Google Drive Trash if needed.
                </p>
              )}

              <div className="pt-3 border-t border-[#E7E5E4] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPendingMutation(null)}
                  disabled={executingMutation}
                  className="px-3.5 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmMutation}
                  disabled={
                    executingMutation ||
                    (pendingMutation.type === 'create-folder' &&
                      !pendingMutation.folderName.trim()) ||
                    (pendingMutation.type === 'backup-workspace' &&
                      !pendingMutation.fileName.trim()) ||
                    (pendingMutation.type === 'rename' && !pendingMutation.newName.trim())
                  }
                  className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white rounded-lg disabled:opacity-50 cursor-pointer ${
                    pendingMutation.type === 'trash'
                      ? 'bg-[#B91C1C] hover:bg-[#991B1B]'
                      : 'bg-[#B8421B] hover:bg-[#9A3412]'
                  }`}
                >
                  {executingMutation && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {pendingMutation.type === 'create-folder' && 'Confirm Create Folder'}
                  {pendingMutation.type === 'backup-workspace' && 'Confirm Save to Drive'}
                  {pendingMutation.type === 'rename' && 'Confirm Rename'}
                  {pendingMutation.type === 'trash' && 'Confirm Move to Trash'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

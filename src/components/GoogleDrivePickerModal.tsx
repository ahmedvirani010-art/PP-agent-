import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ChevronRight,
  FileImage,
  FileText,
  Folder,
  Loader2,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  googleSignIn,
  subscribeGoogleDriveAuth,
} from '../lib/firebase';
import {
  downloadDriveFileForProductSync,
  type DriveFileItem,
  type DriveMimeFilter,
  FOLDER_MIME,
  formatDriveMimeLabel,
  isProductSyncSupportedDriveFile,
  listDriveFiles,
} from '../lib/googleDriveService';
import { formatFileSize, type UploadedProductFile } from '../lib/productFileUpload';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleDrivePickerModalProps {
  mode: 'product-sync' | 'link-only';
  title?: string;
  onClose: () => void;
  onSelectDownloadedFile?: (file: UploadedProductFile, driveItem: DriveFileItem) => void;
  onSelectDriveItem?: (driveItem: DriveFileItem) => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

interface FolderCrumb {
  id: string | null;
  name: string;
}

export function GoogleDrivePickerModal({
  mode,
  title,
  onClose,
  onSelectDownloadedFile,
  onSelectDriveItem,
  onNotify,
}: GoogleDrivePickerModalProps) {
  const [authState, setAuthState] = useState<{
    email: string | null;
    accessToken: string | null;
  }>({ email: null, accessToken: null });
  const [signingIn, setSigningIn] = useState(false);

  const [folderStack, setFolderStack] = useState<FolderCrumb[]>([
    { id: null, name: 'My Drive' },
  ]);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [filter, setFilter] = useState<DriveMimeFilter>('all');
  const [files, setFiles] = useState<DriveFileItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return subscribeGoogleDriveAuth(({ user, accessToken }) => {
      setAuthState({ email: user?.email ?? null, accessToken });
    });
  }, []);

  const currentFolderId = folderStack[folderStack.length - 1]?.id ?? null;

  const fetchFiles = useCallback(async () => {
    if (!authState.accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const items = await listDriveFiles({
        search: appliedSearch,
        folderId: appliedSearch ? null : currentFolderId,
        filter,
        pageSize: 50,
      });
      setFiles(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load Google Drive files.');
    } finally {
      setLoading(false);
    }
  }, [authState.accessToken, appliedSearch, currentFolderId, filter]);

  useEffect(() => {
    if (authState.accessToken) {
      fetchFiles();
    }
  }, [authState.accessToken, fetchFiles]);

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

  const handlePickFile = async (item: DriveFileItem) => {
    if (item.mimeType === FOLDER_MIME) {
      setAppliedSearch('');
      setSearchInput('');
      setFolderStack((prev) => [...prev, { id: item.id, name: item.name }]);
      return;
    }

    if (mode === 'link-only') {
      onSelectDriveItem?.(item);
      onClose();
      return;
    }

    if (!isProductSyncSupportedDriveFile(item)) {
      const msg =
        'Select a PDF, Google Doc, Google Slides, PNG/JPEG/WebP image, or TXT/MD file for product sync.';
      setError(msg);
      onNotify(msg, 'error');
      return;
    }

    setDownloadingId(item.id);
    setError(null);
    try {
      const downloaded = await downloadDriveFileForProductSync(item);
      onSelectDownloadedFile?.(downloaded, item);
      onNotify(`Loaded "${item.name}" from Google Drive.`);
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to download file from Google Drive.';
      setError(msg);
      onNotify(msg, 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setAppliedSearch(searchInput.trim());
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1C1917]/40 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-white border border-[#E7E5E4] rounded-xl overflow-hidden max-h-[88vh] flex flex-col">
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#E7E5E4] flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917] truncate">
              {title ||
                (mode === 'product-sync'
                  ? 'Select Product File from Google Drive'
                  : 'Link File from Google Drive')}
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              {mode === 'product-sync'
                ? 'Choose a PDF, Google Doc, Google Slides, image, or text file (up to 15 MB) to inspect and sync.'
                : 'Choose any Google Drive file to link its Drive URL to your Product Master record.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#78716C] hover:text-[#1C1917] rounded-lg cursor-pointer shrink-0"
            aria-label="Close Google Drive picker"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {!authState.accessToken ? (
          <div className="p-10 text-center space-y-4">
            <p className="font-editorial text-lg font-semibold text-[#1C1917]">
              Connect your Google Drive
            </p>
            <p className="text-sm text-[#57534E] max-w-md mx-auto">
              Sign in with Google to browse your printable phonics PDFs, Google Docs, and slides
              without leaving Phonics Planet OS.
            </p>
            {error && (
              <div className="max-w-md mx-auto p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg text-left flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}
            <div className="pt-1">
              <GoogleSignInButton onClick={handleSignIn} loading={signingIn} />
            </div>
          </div>
        ) : (
          <>
            {/* Search & Filter Toolbar */}
            <div className="px-6 py-3.5 bg-[#FAF8F5] border-b border-[#E7E5E4] space-y-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                <form onSubmit={handleSearchSubmit} className="relative flex-1 flex gap-2">
                  <div className="relative flex-1">
                    <Search className="w-3.5 h-3.5 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={searchInput}
                      onChange={(e) => setSearchInput(e.target.value)}
                      placeholder="Search Google Drive by file name…"
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-3 py-1.5 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:border-[#B8421B] rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    Search
                  </button>
                </form>

                <div className="flex items-center gap-1 overflow-x-auto">
                  {(
                    [
                      ['all', 'All'],
                      ['pdf', 'PDFs'],
                      ['docs', 'Docs'],
                      ['images', 'Images'],
                    ] as Array<[DriveMimeFilter, string]>
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setFilter(key)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                        filter === key
                          ? 'bg-[#1C1917] text-white'
                          : 'text-[#57534E] hover:bg-[#E7E5E4]/60'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={fetchFiles}
                    disabled={loading}
                    title="Refresh file list"
                    className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {/* Breadcrumbs */}
              <div className="flex items-center justify-between gap-2 text-xs text-[#78716C]">
                <div className="flex items-center gap-1 flex-wrap">
                  {appliedSearch ? (
                    <div className="flex items-center gap-2">
                      <span>
                        Search results for <strong className="text-[#1C1917]">"{appliedSearch}"</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput('');
                          setAppliedSearch('');
                        }}
                        className="text-[#B8421B] hover:underline cursor-pointer"
                      >
                        Clear
                      </button>
                    </div>
                  ) : (
                    folderStack.map((crumb, idx) => (
                      <React.Fragment key={`${crumb.id ?? 'root'}-${idx}`}>
                        {idx > 0 && <ChevronRight className="w-3 h-3 text-[#A8A29E]" />}
                        <button
                          type="button"
                          onClick={() => setFolderStack((prev) => prev.slice(0, idx + 1))}
                          className={`hover:text-[#1C1917] cursor-pointer ${
                            idx === folderStack.length - 1
                              ? 'font-medium text-[#1C1917]'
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
                  <span className="font-mono text-[11px] truncate max-w-[200px]">
                    {authState.email}
                  </span>
                )}
              </div>
            </div>

            {error && (
              <div className="mx-6 mt-3 p-3 text-xs text-[#B91C1C] bg-[#FEF2F2] border border-[#FECACA] rounded-lg flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {/* File List */}
            <div className="flex-1 overflow-y-auto divide-y divide-[#E7E5E4]">
              {loading ? (
                <div className="py-12 flex items-center justify-center gap-2 text-xs text-[#78716C]">
                  <Loader2 className="w-4 h-4 animate-spin text-[#B8421B]" />
                  Loading files from Google Drive…
                </div>
              ) : files.length === 0 ? (
                <div className="py-12 text-center text-xs text-[#78716C]">
                  No files found in this folder or filter.
                </div>
              ) : (
                files.map((item) => {
                  const isFolder = item.mimeType === FOLDER_MIME;
                  const supported = isFolder || mode === 'link-only' || isProductSyncSupportedDriveFile(item);
                  const isDownloading = downloadingId === item.id;
                  const sizeNum = Number(item.size || 0);

                  return (
                    <div
                      key={item.id}
                      className="px-6 py-3 flex items-center justify-between gap-4 hover:bg-[#FAF8F5] transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => handlePickFile(item)}
                        disabled={!supported || Boolean(downloadingId)}
                        className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isFolder ? (
                          <Folder className="w-4 h-4 text-[#B8421B] shrink-0" />
                        ) : item.mimeType.startsWith('image/') ? (
                          <FileImage className="w-4 h-4 text-[#57534E] shrink-0" />
                        ) : (
                          <FileText className="w-4 h-4 text-[#57534E] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-[#1C1917] truncate">
                            {item.name}
                          </div>
                          <div className="text-xs text-[#78716C] flex items-center gap-2">
                            <span>{formatDriveMimeLabel(item.mimeType)}</span>
                            {sizeNum > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono">{formatFileSize(sizeNum)}</span>
                              </>
                            )}
                            {item.modifiedTime && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>
                                  {new Date(item.modifiedTime).toLocaleDateString()}
                                </span>
                              </>
                            )}
                          </div>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => handlePickFile(item)}
                        disabled={!supported || Boolean(downloadingId)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                          isFolder
                            ? 'text-[#57534E] bg-[#FAF8F5] border border-[#E7E5E4] hover:text-[#1C1917]'
                            : 'text-white bg-[#B8421B] hover:bg-[#9A3412]'
                        }`}
                      >
                        {isDownloading ? (
                          <span className="inline-flex items-center gap-1.5">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Loading…
                          </span>
                        ) : isFolder ? (
                          'Open'
                        ) : mode === 'product-sync' ? (
                          'Select File'
                        ) : (
                          'Link URL'
                        )}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

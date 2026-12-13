import { clearDriveAccessToken, getAccessToken } from './firebase';
import {
  formatFileSize,
  MAX_PRODUCT_FILE_BYTES,
  type UploadedProductFile,
} from './productFileUpload';

export interface DriveFileItem {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  parents?: string[];
}

export type DriveMimeFilter = 'all' | 'pdf' | 'docs' | 'images' | 'folders';

const DRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

export const FOLDER_MIME = 'application/vnd.google-apps.folder';
const GOOGLE_DOC_MIME = 'application/vnd.google-apps.document';
const GOOGLE_SLIDES_MIME = 'application/vnd.google-apps.presentation';

function requireToken(): string {
  const token = getAccessToken();
  if (!token) {
    throw new Error('Please sign in with Google to access your Google Drive files.');
  }
  return token;
}

async function driveFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = requireToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      ...(init?.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
  });

  if (res.status === 401) {
    clearDriveAccessToken();
    throw new Error('Your Google Drive session expired. Please sign in with Google again.');
  }

  if (!res.ok) {
    let detail = `Google Drive request failed (${res.status}).`;
    try {
      const errBody = await res.json();
      if (errBody?.error?.message) {
        detail = String(errBody.error.message);
      }
    } catch {
      // Ignore parse failure
    }
    throw new Error(detail);
  }

  return res;
}

function escapeDriveQueryLiteral(raw: string): string {
  return raw.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

export async function listDriveFiles(options?: {
  search?: string;
  folderId?: string | null;
  filter?: DriveMimeFilter;
  pageSize?: number;
}): Promise<DriveFileItem[]> {
  const clauses: string[] = ['trashed = false'];

  if (options?.folderId) {
    clauses.push(`'${escapeDriveQueryLiteral(options.folderId)}' in parents`);
  }

  const trimmedSearch = options?.search?.trim() || '';
  if (trimmedSearch) {
    clauses.push(`name contains '${escapeDriveQueryLiteral(trimmedSearch)}'`);
  }

  switch (options?.filter) {
    case 'pdf':
      clauses.push(`mimeType = 'application/pdf'`);
      break;
    case 'docs':
      clauses.push(
        `(mimeType = '${GOOGLE_DOC_MIME}' or mimeType = '${GOOGLE_SLIDES_MIME}' or mimeType = 'text/plain' or mimeType = 'text/markdown')`
      );
      break;
    case 'images':
      clauses.push(
        `(mimeType = 'image/png' or mimeType = 'image/jpeg' or mimeType = 'image/webp')`
      );
      break;
    case 'folders':
      clauses.push(`mimeType = '${FOLDER_MIME}'`);
      break;
    default:
      break;
  }

  const params = new URLSearchParams({
    q: clauses.join(' and '),
    fields: 'files(id,name,mimeType,size,modifiedTime,webViewLink,iconLink,parents)',
    orderBy: 'folder,modifiedTime desc',
    pageSize: String(Math.min(100, Math.max(10, options?.pageSize ?? 50))),
    includeItemsFromAllDrives: 'true',
    supportsAllDrives: 'true',
  });

  const res = await driveFetch(`${DRIVE_API_BASE}/files?${params.toString()}`);
  const data = (await res.json()) as { files?: DriveFileItem[] };
  return Array.isArray(data.files) ? data.files : [];
}

export function isProductSyncSupportedDriveFile(file: DriveFileItem): boolean {
  return (
    file.mimeType === 'application/pdf' ||
    file.mimeType === 'image/png' ||
    file.mimeType === 'image/jpeg' ||
    file.mimeType === 'image/webp' ||
    file.mimeType === 'text/plain' ||
    file.mimeType === 'text/markdown' ||
    file.mimeType === GOOGLE_DOC_MIME ||
    file.mimeType === GOOGLE_SLIDES_MIME
  );
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const str = String(reader.result || '');
      const idx = str.indexOf(',');
      resolve(idx >= 0 ? str.slice(idx + 1) : '');
    };
    reader.onerror = () => reject(new Error('Failed to decode downloaded Google Drive file.'));
    reader.readAsDataURL(blob);
  });
}

/**
 * Downloads a Google Drive file in memory (exporting Google Docs to text/plain or
 * Google Slides to PDF) so it can be sent straight to Phonics Planet product-to-description sync.
 */
export async function downloadDriveFileForProductSync(
  file: DriveFileItem
): Promise<UploadedProductFile> {
  if (!isProductSyncSupportedDriveFile(file)) {
    throw new Error(
      `Unsupported file type for product sync. Select a PDF, Google Doc, Google Slides, PNG/JPEG/WebP image, or TXT/MD file.`
    );
  }

  const declaredSize = Number(file.size || 0);
  if (declaredSize > MAX_PRODUCT_FILE_BYTES) {
    throw new Error(
      `${file.name} (${formatFileSize(declaredSize)}) exceeds the 15 MB product inspection limit.`
    );
  }

  let fetchUrl = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}?alt=media&supportsAllDrives=true`;
  let targetMime = file.mimeType;
  let targetName = file.name;

  if (file.mimeType === GOOGLE_DOC_MIME) {
    fetchUrl = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=text/plain`;
    targetMime = 'text/plain';
    targetName = file.name.endsWith('.txt') ? file.name : `${file.name}.txt`;
  } else if (file.mimeType === GOOGLE_SLIDES_MIME) {
    fetchUrl = `${DRIVE_API_BASE}/files/${encodeURIComponent(file.id)}/export?mimeType=application/pdf`;
    targetMime = 'application/pdf';
    targetName = file.name.endsWith('.pdf') ? file.name : `${file.name}.pdf`;
  }

  const res = await driveFetch(fetchUrl);
  const blob = await res.blob();

  if (blob.size <= 0) {
    throw new Error(`"${file.name}" appears to be empty.`);
  }
  if (blob.size > MAX_PRODUCT_FILE_BYTES) {
    throw new Error(
      `"${file.name}" (${formatFileSize(blob.size)}) exceeds the 15 MB inspection limit.`
    );
  }

  const data = await blobToBase64(blob);
  if (!data) {
    throw new Error(`Could not read data for "${file.name}".`);
  }

  return {
    name: targetName.slice(0, 240),
    mimeType: targetMime,
    sizeBytes: blob.size,
    data,
  };
}

export async function createDriveFolder(
  name: string,
  parentId?: string | null
): Promise<DriveFileItem> {
  const cleanName = name.trim().slice(0, 120);
  if (!cleanName) throw new Error('Please enter a folder name.');

  const metadata: Record<string, unknown> = {
    name: cleanName,
    mimeType: FOLDER_MIME,
  };
  if (parentId) {
    metadata.parents = [parentId];
  }

  const res = await driveFetch(`${DRIVE_API_BASE}/files?fields=id,name,mimeType,webViewLink,modifiedTime`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(metadata),
  });
  return (await res.json()) as DriveFileItem;
}

export async function uploadBlobToDrive(options: {
  name: string;
  mimeType: string;
  blob: Blob;
  parentId?: string | null;
}): Promise<DriveFileItem> {
  const metadata: Record<string, unknown> = {
    name: options.name.trim().slice(0, 200),
    mimeType: options.mimeType,
  };
  if (options.parentId) {
    metadata.parents = [options.parentId];
  }

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', options.blob);

  const res = await driveFetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,modifiedTime,webViewLink`,
    {
      method: 'POST',
      body: form,
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function renameDriveFile(fileId: string, newName: string): Promise<DriveFileItem> {
  const cleanName = newName.trim().slice(0, 200);
  if (!cleanName) throw new Error('Please provide a new file name.');

  const res = await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?fields=id,name,mimeType,size,modifiedTime,webViewLink&supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: cleanName }),
    }
  );
  return (await res.json()) as DriveFileItem;
}

export async function trashDriveFile(fileId: string): Promise<void> {
  await driveFetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?supportsAllDrives=true`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true }),
    }
  );
}

export function formatDriveMimeLabel(mimeType: string): string {
  if (mimeType === FOLDER_MIME) return 'Folder';
  if (mimeType === 'application/pdf') return 'PDF';
  if (mimeType === GOOGLE_DOC_MIME) return 'Google Doc';
  if (mimeType === GOOGLE_SLIDES_MIME) return 'Google Slides';
  if (mimeType === 'application/vnd.google-apps.spreadsheet') return 'Google Sheet';
  if (mimeType.startsWith('image/')) return mimeType.replace('image/', '').toUpperCase();
  if (mimeType === 'application/json') return 'JSON';
  if (mimeType === 'text/plain' || mimeType === 'text/markdown') return 'Text';
  return 'File';
}

export interface UploadedProductFile {
  name: string;
  mimeType: string;
  sizeBytes: number;
  data: string; // base64 payload (never persisted to localStorage)
}

export const MAX_PRODUCT_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown',
]);

export const PRODUCT_FILE_ACCEPT =
  '.pdf,application/pdf,image/png,image/jpeg,image/webp,.txt,.md,text/plain,text/markdown';

function inferMimeType(file: File): string {
  const rawType = (file.type || '').toLowerCase().trim();
  if (ALLOWED_MIME_TYPES.has(rawType)) return rawType;

  const lowerName = file.name.toLowerCase();
  if (lowerName.endsWith('.pdf')) return 'application/pdf';
  if (lowerName.endsWith('.png')) return 'image/png';
  if (lowerName.endsWith('.jpg') || lowerName.endsWith('.jpeg')) return 'image/jpeg';
  if (lowerName.endsWith('.webp')) return 'image/webp';
  if (lowerName.endsWith('.md') || lowerName.endsWith('.markdown')) return 'text/markdown';
  if (lowerName.endsWith('.txt')) return 'text/plain';
  return rawType;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readProductFileAsBase64(file: File): Promise<UploadedProductFile> {
  return new Promise((resolve, reject) => {
    const mimeType = inferMimeType(file);
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      reject(
        new Error(
          'Unsupported product file format. Please upload a PDF, PNG/JPEG/WebP page image, or TXT/MD file.'
        )
      );
      return;
    }

    if (file.size <= 0) {
      reject(new Error('The selected file is empty. Please choose a valid product file.'));
      return;
    }

    if (file.size > MAX_PRODUCT_FILE_BYTES) {
      reject(
        new Error(
          `${file.name} (${formatFileSize(file.size)}) exceeds the 15 MB upload limit. Please compress the PDF or upload a smaller file.`
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : '';
      if (!base64) {
        reject(new Error('Could not read file contents. Please try again.'));
        return;
      }
      resolve({
        name: file.name.slice(0, 240),
        mimeType,
        sizeBytes: file.size,
        data: base64,
      });
    };
    reader.onerror = () => {
      reject(new Error('Failed to read the selected product file.'));
    };
    reader.readAsDataURL(file);
  });
}

import {
  PHONICS_FAMILIES,
  PRODUCT_TYPES,
  type ProductMaster,
} from '../types/phonics';
import { sanitizeProductCode } from './studioStore';

export interface ExtractedEtsyListing {
  source: 'ETSY_API' | 'ETSY_CSV' | 'ETSY_URL' | 'RAW_TEXT';
  productCode: string;
  name: string;
  family: string;
  productType: string;
  grade: string;
  targetAge: string;
  phonicsSkill: string;
  etsyTitle: string;
  etsyDescription: string;
  etsyTags: string[];
  etsyPrice: string;
  etsyAttributes: string;
  etsyFaq: string;
  etsyImageSequence: string[];
  etsyImageAltTexts: string[];
  etsyUrl: string;
  imageUrls: string[];
  observedMetrics?: {
    views?: number;
    favorites?: number;
  };
  warnings?: string[];
  groundingUrls?: Array<{ uri: string; title: string }>;
}

/**
 * RFC-4180 compliant CSV parser supporting multi-line quoted fields,
 * escaped quotes (""), and CRLF/LF line endings (matches EtsyListingsDownload.csv).
 */
export function parseCsvMatrix(csvText: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  // Strip UTF-8 BOM if present
  const input = csvText.charCodeAt(0) === 0xfeff ? csvText.slice(1) : csvText;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    const next = input[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field);
        field = '';
      } else if (ch === '\r' && next === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
        i++;
      } else if (ch === '\n' || ch === '\r') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }

  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }

  return rows.filter((r) => r.some((cell) => cell.trim().length > 0));
}

export function inferPhonicsFamily(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('bundle') || lower.includes('starter kit') || lower.includes('mega pack')) {
    return 'Bundles & Starter Kits';
  }
  if (lower.includes('cvce') || lower.includes('silent e') || lower.includes('magic e')) {
    return 'CVCe / Silent E';
  }
  if (lower.includes('digraph') || /\b(sh|ch|th|wh|ck)\b/.test(lower)) {
    return 'Digraphs';
  }
  if (lower.includes('blend') || lower.includes('ccvc') || lower.includes('cvcc')) {
    return 'Consonant Blends';
  }
  if (lower.includes('vowel team') || lower.includes('long vowel')) {
    return 'Vowel Teams';
  }
  if (lower.includes('r-controlled') || lower.includes('bossy r')) {
    return 'R-Controlled Vowels';
  }
  if (lower.includes('sight word') || lower.includes('heart word') || lower.includes('high frequency')) {
    return 'Heart / Sight Words';
  }
  if (lower.includes('decodable') || lower.includes('mini book') || lower.includes('reader')) {
    return 'Decodable Readers';
  }
  if (lower.includes('alphabet') || lower.includes('letter sound') || lower.includes('abc')) {
    return 'Alphabet & Letter Sounds';
  }
  if (lower.includes('cvc') || lower.includes('short vowel') || lower.includes('short a') || lower.includes('short e') || lower.includes('short i') || lower.includes('short o') || lower.includes('short u')) {
    return 'CVC Short Vowels';
  }
  return PHONICS_FAMILIES[0];
}

export function inferProductType(text: string): string {
  const lower = text.toLowerCase();
  if (lower.includes('bundle')) return 'Bundle';
  if (lower.includes('flashcard') || lower.includes('flash card')) return 'Flashcards';
  if (lower.includes('word mat') || lower.includes('playdough mat')) return 'Word Mats';
  if (lower.includes('assessment') || lower.includes('tracker')) return 'Assessment Pack';
  if (lower.includes('intervention')) return 'Intervention Pack';
  if (lower.includes('homework')) return 'Homework Pack';
  if (lower.includes('center')) return 'Literacy Centers';
  if (lower.includes('mini book') || lower.includes('decodable book')) return 'Mini Book';
  if (lower.includes('game') || lower.includes('bingo') || lower.includes('board')) return 'Phonics Game';
  if (lower.includes('freebie') || lower.includes('sample') || lower.includes('starter kit')) {
    return 'Free Sample / Lead Magnet';
  }
  return PRODUCT_TYPES[0];
}

function formatPrice(rawPrice: string, currencyCode: string): string {
  const p = rawPrice.trim();
  if (!p) return '';
  if (p.startsWith('$') || p.startsWith('£') || p.startsWith('€')) return p;
  const code = currencyCode.trim().toUpperCase();
  if (!code || code === 'USD') return `$${p}`;
  if (code === 'GBP') return `£${p}`;
  if (code === 'EUR') return `€${p}`;
  return `${code} ${p}`;
}

function deriveProductCode(sku: string, title: string, index: number): string {
  if (sku.trim()) {
    return sanitizeProductCode(sku.trim());
  }
  const tokens = title
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !['THE', 'AND', 'FOR', 'WITH', 'PDF', 'PRINTABLE'].includes(w))
    .slice(0, 3);
  const stem = tokens.length > 0 ? tokens.join('-') : 'ETSY';
  return sanitizeProductCode(`PP-${stem}-${String(index + 1).padStart(3, '0')}`);
}

/**
 * Parses an official Etsy website Shop Manager CSV export (EtsyListingsDownload.csv)
 * or compatible listing CSV into ExtractedEtsyListing items.
 */
export function parseEtsyExportCsv(csvText: string): ExtractedEtsyListing[] {
  const matrix = parseCsvMatrix(csvText);
  if (matrix.length < 2) {
    throw new Error('The CSV file does not contain any listing rows.');
  }

  const headers = matrix[0].map((h) => h.trim().toUpperCase());
  const colIndex = (candidates: string[]): number => {
    for (const c of candidates) {
      const idx = headers.indexOf(c);
      if (idx !== -1) return idx;
    }
    return -1;
  };

  const titleIdx = colIndex(['TITLE', 'ETSY_TITLE', 'LISTING TITLE', 'NAME']);
  const descIdx = colIndex(['DESCRIPTION', 'ETSY_DESCRIPTION', 'LISTING DESCRIPTION']);
  const priceIdx = colIndex(['PRICE', 'ETSY_PRICE']);
  const currIdx = colIndex(['CURRENCY_CODE', 'CURRENCY']);
  const tagsIdx = colIndex(['TAGS', 'ETSY_TAGS']);
  const materialsIdx = colIndex(['MATERIALS', 'ATTRIBUTES', 'ETSY_ATTRIBUTES']);
  const skuIdx = colIndex(['SKU', 'PRODUCT_ID', 'PRODUCT_CODE']);
  const urlIdx = colIndex(['URL', 'ETSY_URL', 'LISTING_URL']);
  const sectionIdx = colIndex(['SECTION', 'SHOP_SECTION']);
  const var1NameIdx = colIndex(['VARIATION 1 NAME']);
  const var1ValIdx = colIndex(['VARIATION 1 VALUES']);

  if (titleIdx === -1 && descIdx === -1) {
    throw new Error(
      'Could not find Etsy CSV columns (expected TITLE / DESCRIPTION). Please export from Etsy Shop Manager → Settings → Options → Download Data.'
    );
  }

  const imageColIndexes: number[] = [];
  for (let n = 1; n <= 10; n++) {
    const idx = colIndex([`IMAGE${n}`, `IMAGE ${n}`]);
    if (idx !== -1) imageColIndexes.push(idx);
  }

  const results: ExtractedEtsyListing[] = [];

  for (let r = 1; r < matrix.length; r++) {
    const cells = matrix[r];
    const get = (idx: number) => (idx >= 0 && idx < cells.length ? cells[idx].trim() : '');

    const title = get(titleIdx);
    const description = get(descIdx);
    if (!title && !description) continue;

    const rawTags = get(tagsIdx);
    const tags = rawTags
      .split(',')
      .map((t) => t.trim().slice(0, 20))
      .filter(Boolean)
      .slice(0, 13);

    const materials = get(materialsIdx);
    const section = get(sectionIdx);
    const var1 =
      get(var1NameIdx) && get(var1ValIdx)
        ? `${get(var1NameIdx)}: ${get(var1ValIdx)}`
        : '';

    const attributesParts = [
      section ? `Shop Section: ${section}` : '',
      materials ? `Materials: ${materials}` : '',
      var1 ? `Variation: ${var1}` : '',
    ].filter(Boolean);

    const imageUrls = imageColIndexes
      .map((idx) => get(idx))
      .filter((u) => u.startsWith('http'));

    const combinedText = `${title} ${tags.join(' ')} ${section}`;
    const family = inferPhonicsFamily(combinedText);
    const productType = inferProductType(combinedText);
    const sku = get(skuIdx);

    results.push({
      source: 'ETSY_CSV',
      productCode: deriveProductCode(sku, title, results.length),
      name: title.split(/[|,–—-]/)[0]?.trim().slice(0, 120) || title.slice(0, 120),
      family,
      productType,
      grade: combinedText.toLowerCase().includes('preschool')
        ? 'Pre-K – Kindergarten'
        : 'Kindergarten – 1st Grade',
      targetAge: '4–7 years',
      phonicsSkill: section || family,
      etsyTitle: title.slice(0, 200),
      etsyDescription: description.slice(0, 12000),
      etsyTags: tags,
      etsyPrice: formatPrice(get(priceIdx), get(currIdx)),
      etsyAttributes: attributesParts.join(' · ').slice(0, 1000),
      etsyFaq: '',
      etsyImageSequence: imageUrls.map((u, idx) => `Image ${idx + 1}: ${u}`).slice(0, 10),
      etsyImageAltTexts: [],
      etsyUrl: get(urlIdx),
      imageUrls,
    });
  }

  if (results.length === 0) {
    throw new Error('No valid Etsy listing rows were found in the uploaded CSV.');
  }

  return results;
}

export function buildProductInputFromExtracted(item: ExtractedEtsyListing): Parameters<
  (input: {
    productCode: string;
    name: string;
    family: string;
    productType: string;
    grade: string;
    targetAge: string;
    status: ProductMaster['status'];
    education: { phonicsSkill: string };
    listing: Partial<ProductMaster['listing']>;
  }) => unknown
>[0] {
  return {
    productCode: sanitizeProductCode(item.productCode),
    name: item.name || item.etsyTitle.slice(0, 120) || 'Imported Etsy Listing',
    family: item.family || PHONICS_FAMILIES[0],
    productType: item.productType || PRODUCT_TYPES[0],
    grade: item.grade || 'Kindergarten – 1st Grade',
    targetAge: item.targetAge || '5–7 years',
    status: 'PUBLISHED',
    education: {
      phonicsSkill: item.phonicsSkill || '',
    },
    listing: {
      etsyTitle: item.etsyTitle,
      etsyDescription: item.etsyDescription,
      etsyTags: item.etsyTags,
      etsyPrice: item.etsyPrice,
      etsyAttributes: item.etsyAttributes,
      etsyFaq: item.etsyFaq,
      etsyImageSequence: item.etsyImageSequence,
      etsyImageAltTexts: item.etsyImageAltTexts,
      etsyUrl: item.etsyUrl,
    },
  };
}

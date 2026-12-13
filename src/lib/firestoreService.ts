import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  type ApprovalGateType,
  type ApprovalItem,
  type ApprovalStatus,
  type AssetsData,
  type ConfidenceLevel,
  createEmptyAssets,
  createEmptyEducation,
  createEmptyListing,
  type EducationProfile,
  type EtsyReviewReport,
  type EvidenceType,
  type ExperimentProposal,
  type ExperimentRecord,
  type ExperimentStatus,
  type ListingData,
  type MetricSnapshot,
  type ProductMaster,
  type ProductStatus,
  type ProposedPatch,
  type RefreshCadence,
  type ResearchEntry,
  type ResearchEntryType,
  type ReviewFinding,
  type ReviewRecommendation,
  type ReviewVerdict,
  type RewrittenEtsyListing,
  type StandardAlignment,
  type VersionHistoryEntry,
} from '../types/phonics';

function makeSafeId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 14);
  return `${prefix}_${Date.now().toString(36)}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

function clampString(val: unknown, maxLen: number): string {
  return String(val ?? '').trim().slice(0, maxLen);
}

export function sanitizeProductCode(raw: string): string {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 64);
  return cleaned.length >= 3 ? cleaned : `PP-${cleaned || 'PROD-001'}`;
}

export function sanitizeEducation(ed?: Partial<EducationProfile>): EducationProfile {
  const base = createEmptyEducation();
  return {
    learningObjective: clampString(ed?.learningObjective ?? base.learningObjective, 800),
    phonicsSkill: clampString(ed?.phonicsSkill ?? base.phonicsSkill, 200),
    prerequisites: clampString(ed?.prerequisites ?? base.prerequisites, 500),
    scope: clampString(ed?.scope ?? base.scope, 500),
    sequencePosition: clampString(ed?.sequencePosition ?? base.sequencePosition, 120),
    decodingSkills: clampString(ed?.decodingSkills ?? base.decodingSkills, 400),
    encodingSkills: clampString(ed?.encodingSkills ?? base.encodingSkills, 400),
    vocabularyConstraints: clampString(ed?.vocabularyConstraints ?? base.vocabularyConstraints, 500),
    heartWords: clampString(ed?.heartWords ?? base.heartWords, 400),
    difficultyLevel: clampString(ed?.difficultyLevel ?? base.difficultyLevel, 60),
  };
}

export function sanitizeListing(l?: Partial<ListingData>): ListingData {
  const base = createEmptyListing();
  const tags = Array.isArray(l?.etsyTags)
    ? l.etsyTags.map((t) => clampString(t, 20)).filter(Boolean).slice(0, 13)
    : [];
  const altTexts = Array.isArray(l?.etsyImageAltTexts)
    ? l.etsyImageAltTexts.map((t) => clampString(t, 250)).filter(Boolean).slice(0, 10)
    : [];
  const imgSeq = Array.isArray(l?.etsyImageSequence)
    ? l.etsyImageSequence.map((t) => clampString(t, 250)).filter(Boolean).slice(0, 10)
    : [];
  const keywords = Array.isArray(l?.keywords)
    ? l.keywords.map((t) => clampString(t, 80)).filter(Boolean).slice(0, 30)
    : [];

  return {
    etsyTitle: clampString(l?.etsyTitle ?? base.etsyTitle, 200),
    etsyDescription: clampString(l?.etsyDescription ?? base.etsyDescription, 12000),
    etsyTags: tags,
    etsyPrice: clampString(l?.etsyPrice ?? base.etsyPrice, 32),
    etsyAttributes: clampString(l?.etsyAttributes ?? base.etsyAttributes, 1000),
    etsyFaq: clampString(l?.etsyFaq ?? base.etsyFaq, 4000),
    etsyImageAltTexts: altTexts,
    etsyImageSequence: imgSeq,
    etsyUrl: clampString(l?.etsyUrl ?? base.etsyUrl, 500),
    tptTitle: clampString(l?.tptTitle ?? base.tptTitle, 200),
    websiteTitle: clampString(l?.websiteTitle ?? base.websiteTitle, 200),
    keywords,
    positioning: clampString(l?.positioning ?? base.positioning, 1500),
  };
}

export function sanitizeAssets(a?: Partial<AssetsData>): AssetsData {
  const base = createEmptyAssets();
  return {
    canvaUrl: clampString(a?.canvaUrl ?? base.canvaUrl, 500),
    pdfUrl: clampString(a?.pdfUrl ?? base.pdfUrl, 500),
    answerKeyUrl: clampString(a?.answerKeyUrl ?? base.answerKeyUrl, 500),
    previewPdfUrl: clampString(a?.previewPdfUrl ?? base.previewPdfUrl, 500),
    pinterestUrl: clampString(a?.pinterestUrl ?? base.pinterestUrl, 500),
    videoUrl: clampString(a?.videoUrl ?? base.videoUrl, 500),
    zipUrl: clampString(a?.zipUrl ?? base.zipUrl, 500),
    teacherGuideUrl: clampString(a?.teacherGuideUrl ?? base.teacherGuideUrl, 500),
  };
}

export function sanitizeStandards(items?: StandardAlignment[]): StandardAlignment[] {
  if (!Array.isArray(items)) return [];
  return items.slice(0, 25).map((s) => ({
    jurisdiction: clampString(s.jurisdiction, 80),
    framework: clampString(s.framework, 100),
    grade: clampString(s.grade, 40),
    standardCode: clampString(s.standardCode, 80),
    standardText: clampString(s.standardText, 500),
    alignmentStrength:
      s.alignmentStrength === 'Direct' ||
      s.alignmentStrength === 'Supporting' ||
      s.alignmentStrength === 'Prerequisite'
        ? s.alignmentStrength
        : 'Direct',
    evidence: clampString(s.evidence, 500),
    verificationDate: clampString(s.verificationDate, 40),
  }));
}

export async function ensureWorkspaceProfile(uid: string): Promise<void> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    await setDoc(
      ref,
      {
        ownerId: uid,
        studioName: 'Phonics Planet Studio',
        defaultChannel: 'Etsy',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: false }
    );
  } catch {
    // Profile may already exist; ignore duplicate create rejection.
  }
}

export async function createProductMaster(
  uid: string,
  input: {
    productCode: string;
    name: string;
    family: string;
    series?: string;
    productType: string;
    version?: string;
    status?: ProductStatus;
    targetAge?: string;
    grade?: string;
    audience?: string;
    education?: Partial<EducationProfile>;
    standards?: StandardAlignment[];
    listing?: Partial<ListingData>;
    assets?: Partial<AssetsData>;
  }
): Promise<ProductMaster> {
  const productId = makeSafeId('prod');
  const path = `users/${uid}/products/${productId}`;
  const status: ProductStatus = input.status ?? 'LISTING_ASSETS_READY';
  const version = clampString(input.version || '1.0', 32) || '1.0';
  const payload = {
    ownerId: uid,
    productCode: sanitizeProductCode(input.productCode),
    name: clampString(input.name, 200) || 'Untitled Phonics Resource',
    family: clampString(input.family, 80) || 'CVC Short Vowels',
    series: clampString(input.series, 120),
    productType: clampString(input.productType, 80) || 'Worksheets',
    version,
    status,
    targetAge: clampString(input.targetAge, 40),
    grade: clampString(input.grade, 40),
    audience: clampString(input.audience || 'Teachers & Parents', 80),
    education: sanitizeEducation(input.education),
    standards: sanitizeStandards(input.standards),
    listing: sanitizeListing(input.listing),
    assets: sanitizeAssets(input.assets),
    latestReviewScore: null,
    latestReviewStatus: 'UNREVIEWED' as ReviewVerdict,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'products', productId), payload);
    await appendVersionHistory(uid, productId, {
      action: 'PRODUCT_CREATED',
      summary: `Created canonical Product Master record ${payload.productCode} (${payload.name}).`,
      fromStatus: '',
      toStatus: status,
      version,
      actorNote: 'Initialized in Phonics Planet OS.',
    });
    return { id: productId, ...payload };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateProductMaster(
  uid: string,
  productId: string,
  updates: {
    productCode: string;
    name: string;
    family: string;
    series: string;
    productType: string;
    version: string;
    targetAge: string;
    grade: string;
    audience: string;
    education: EducationProfile;
    standards: StandardAlignment[];
    listing: ListingData;
    assets: AssetsData;
  }
): Promise<void> {
  const path = `users/${uid}/products/${productId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'products', productId), {
      productCode: sanitizeProductCode(updates.productCode),
      name: clampString(updates.name, 200),
      family: clampString(updates.family, 80),
      series: clampString(updates.series, 120),
      productType: clampString(updates.productType, 80),
      version: clampString(updates.version, 32) || '1.0',
      targetAge: clampString(updates.targetAge, 40),
      grade: clampString(updates.grade, 40),
      audience: clampString(updates.audience, 80),
      education: sanitizeEducation(updates.education),
      standards: sanitizeStandards(updates.standards),
      listing: sanitizeListing(updates.listing),
      assets: sanitizeAssets(updates.assets),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function transitionProductStatus(
  uid: string,
  product: ProductMaster,
  nextStatus: ProductStatus,
  note: string,
  nextVersion?: string
): Promise<void> {
  const path = `users/${uid}/products/${product.id}`;
  const version = clampString(nextVersion || product.version, 32) || product.version;
  try {
    await updateDoc(doc(db, 'users', uid, 'products', product.id), {
      status: nextStatus,
      version,
      updatedAt: serverTimestamp(),
    });
    await appendVersionHistory(uid, product.id, {
      action: 'STATUS_TRANSITION',
      summary: `State changed from ${product.status} to ${nextStatus}.`,
      fromStatus: product.status,
      toStatus: nextStatus,
      version,
      actorNote: clampString(note, 1000),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteProductMaster(uid: string, productId: string): Promise<void> {
  const path = `users/${uid}/products/${productId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'products', productId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function appendVersionHistory(
  uid: string,
  productId: string,
  entry: {
    action: string;
    summary: string;
    fromStatus: string;
    toStatus: string;
    version: string;
    actorNote: string;
  }
): Promise<void> {
  const entryId = makeSafeId('ver');
  const path = `users/${uid}/products/${productId}/versionHistory/${entryId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'products', productId, 'versionHistory', entryId), {
      ownerId: uid,
      productId,
      action: clampString(entry.action, 120),
      summary: clampString(entry.summary, 1000),
      fromStatus: clampString(entry.fromStatus, 40),
      toStatus: clampString(entry.toStatus, 40),
      version: clampString(entry.version, 32),
      actorNote: clampString(entry.actorNote, 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function saveEtsyReviewReport(
  uid: string,
  product: ProductMaster,
  syncedListing: ListingData,
  report: {
    overallScore: number | null;
    verdict: Exclude<ReviewVerdict, 'UNREVIEWED'>;
    criticalCount: number;
    majorCount: number;
    minorCount: number;
    pillarScores: { seo: number; educational: number; conversion: number; visual: number };
    summary: string;
    findings: ReviewFinding[];
    rewrittenListing: RewrittenEtsyListing;
    recommendations: ReviewRecommendation[];
    experimentProposal?: ExperimentProposal | null;
    hadScreenshots: boolean;
  }
): Promise<EtsyReviewReport> {
  const reviewId = makeSafeId('rev');
  const reviewPath = `users/${uid}/products/${product.id}/reviews/${reviewId}`;
  const cleanListing = sanitizeListing(syncedListing);
  const safeOverallScore =
    typeof report.overallScore === 'number' && Number.isFinite(report.overallScore)
      ? Math.max(0, Math.min(100, Math.round(report.overallScore)))
      : null;

  const reviewDoc: Record<string, unknown> = {
    ownerId: uid,
    productId: product.id,
    overallScore: safeOverallScore,
    verdict: report.verdict,
    criticalCount: Math.max(0, Math.min(100, report.criticalCount)),
    majorCount: Math.max(0, Math.min(100, report.majorCount)),
    minorCount: Math.max(0, Math.min(100, report.minorCount)),
    pillarScores: report.pillarScores,
    summary: clampString(report.summary, 2500) || 'AI Etsy Listing Review completed.',
    findings: report.findings.slice(0, 40),
    rewrittenListing: report.rewrittenListing,
    recommendations: report.recommendations.slice(0, 15),
    inputSnapshot: {
      etsyTitle: cleanListing.etsyTitle,
      etsyPrice: cleanListing.etsyPrice,
      tagCount: cleanListing.etsyTags.length,
      hadScreenshots: report.hadScreenshots,
    },
    createdAt: serverTimestamp(),
  };

  if (report.experimentProposal) {
    reviewDoc.experimentProposal = report.experimentProposal;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'products', product.id, 'reviews', reviewId), reviewDoc);

    const productUpdate: Record<string, unknown> = {
      latestReviewScore: reviewDoc.overallScore,
      latestReviewStatus: report.verdict,
      listing: cleanListing,
      updatedAt: serverTimestamp(),
    };
    if (report.verdict === 'CRITICAL_FAIL' && product.status === 'PUBLISHED') {
      productUpdate.status = 'OPTIMIZATION_REQUIRED';
    }
    await updateDoc(doc(db, 'users', uid, 'products', product.id), productUpdate);

    await appendVersionHistory(uid, product.id, {
      action: 'AI_ETSY_REVIEW',
      summary: `AI Etsy Listing Review (${safeOverallScore !== null ? `${safeOverallScore}/100` : 'Pending'}, ${report.verdict}: ${report.criticalCount} critical, ${report.majorCount} major, ${report.minorCount} minor).`,
      fromStatus: product.status,
      toStatus: (productUpdate.status as string) || product.status,
      version: product.version,
      actorNote: report.hadScreenshots ? 'Included listing screenshot visual audit.' : 'Copy, tags & standards audit.',
    });

    return {
      id: reviewId,
      ownerId: uid,
      productId: product.id,
      overallScore: safeOverallScore,
      verdict: report.verdict,
      criticalCount: report.criticalCount,
      majorCount: report.majorCount,
      minorCount: report.minorCount,
      pillarScores: report.pillarScores,
      summary: reviewDoc.summary as string,
      findings: report.findings,
      rewrittenListing: report.rewrittenListing,
      recommendations: report.recommendations,
      experimentProposal: report.experimentProposal ?? null,
      inputSnapshot: reviewDoc.inputSnapshot as EtsyReviewReport['inputSnapshot'],
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, reviewPath);
  }
}

function toMs(ts: unknown): number {
  if (!ts) return 0;
  if (typeof ts === 'string') return Date.parse(ts) || 0;
  if (typeof ts === 'object' && ts !== null && 'toMillis' in ts && typeof (ts as { toMillis: () => number }).toMillis === 'function') {
    return (ts as { toMillis: () => number }).toMillis();
  }
  return 0;
}

export async function listProductSubcollections(uid: string, productId: string): Promise<{
  reviews: EtsyReviewReport[];
  metrics: MetricSnapshot[];
  history: VersionHistoryEntry[];
}> {
  const basePath = `users/${uid}/products/${productId}`;
  try {
    const [revSnap, metSnap, hisSnap] = await Promise.all([
      getDocs(
        query(
          collection(db, 'users', uid, 'products', productId, 'reviews'),
          where('ownerId', '==', uid),
          limit(25)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'products', productId, 'metricSnapshots'),
          where('ownerId', '==', uid),
          limit(30)
        )
      ),
      getDocs(
        query(
          collection(db, 'users', uid, 'products', productId, 'versionHistory'),
          where('ownerId', '==', uid),
          limit(40)
        )
      ),
    ]);

    return {
      reviews: revSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<EtsyReviewReport, 'id'>) }))
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)),
      metrics: metSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<MetricSnapshot, 'id'>) }))
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)),
      history: hisSnap.docs
        .map((d) => ({ id: d.id, ...(d.data() as Omit<VersionHistoryEntry, 'id'>) }))
        .sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt)),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, basePath);
  }
}

export async function addMetricSnapshot(
  uid: string,
  productId: string,
  data: Omit<MetricSnapshot, 'id' | 'ownerId' | 'productId' | 'createdAt'>
): Promise<MetricSnapshot> {
  const snapshotId = makeSafeId('met');
  const path = `users/${uid}/products/${productId}/metricSnapshots/${snapshotId}`;
  const payload = {
    ownerId: uid,
    productId,
    channel: data.channel,
    periodLabel: clampString(data.periodLabel, 80) || 'Last 30 Days',
    views: Math.max(0, Number(data.views) || 0),
    clicks: Math.max(0, Number(data.clicks) || 0),
    ctr: Math.max(0, Math.min(100, Number(data.ctr) || 0)),
    favorites: Math.max(0, Number(data.favorites) || 0),
    orders: Math.max(0, Number(data.orders) || 0),
    conversionRate: Math.max(0, Math.min(100, Number(data.conversionRate) || 0)),
    revenue: Math.max(0, Number(data.revenue) || 0),
    reviewsCount: Math.max(0, Number(data.reviewsCount) || 0),
    avgRating: Math.max(0, Math.min(5, Number(data.avgRating) || 0)),
    notes: clampString(data.notes, 1000),
    createdAt: serverTimestamp(),
  };

  try {
    await setDoc(doc(db, 'users', uid, 'products', productId, 'metricSnapshots', snapshotId), payload);
    return { id: snapshotId, ...payload, createdAt: new Date().toISOString() };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function createApprovalItem(
  uid: string,
  input: {
    productId: string;
    productCode: string;
    productName: string;
    gateType: ApprovalGateType;
    recommendation: string;
    why: string;
    evidence: string;
    evidenceType: EvidenceType;
    confidence: ConfidenceLevel;
    expectedImpact: string;
    action: string;
    proposedPatch?: ProposedPatch;
  }
): Promise<string> {
  const approvalId = makeSafeId('app');
  const path = `users/${uid}/approvals/${approvalId}`;
  const docData: Record<string, unknown> = {
    ownerId: uid,
    productId: input.productId,
    productCode: clampString(input.productCode, 64),
    productName: clampString(input.productName, 200),
    gateType: input.gateType,
    recommendation: clampString(input.recommendation, 500),
    why: clampString(input.why, 1200),
    evidence: clampString(input.evidence, 1500),
    evidenceType: input.evidenceType,
    confidence: input.confidence,
    expectedImpact: clampString(input.expectedImpact, 200),
    action: clampString(input.action, 500),
    status: 'PENDING' as ApprovalStatus,
    operatorNotes: '',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  if (input.proposedPatch && Object.keys(input.proposedPatch).length > 0) {
    docData.proposedPatch = input.proposedPatch;
  }

  try {
    await setDoc(doc(db, 'users', uid, 'approvals', approvalId), docData);
    return approvalId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function resolveApprovalItem(
  uid: string,
  item: ApprovalItem,
  targetProduct: ProductMaster | undefined,
  decision: Exclude<ApprovalStatus, 'PENDING'>,
  operatorNotes: string
): Promise<void> {
  const path = `users/${uid}/approvals/${item.id}`;
  const cleanNotes = clampString(operatorNotes, 1500);

  try {
    await updateDoc(doc(db, 'users', uid, 'approvals', item.id), {
      status: decision,
      operatorNotes: cleanNotes,
      updatedAt: serverTimestamp(),
    });

    if (decision === 'APPROVED' && targetProduct) {
      const patch = item.proposedPatch;
      const hasListingChanges =
        patch &&
        (patch.etsyTitle !== undefined ||
          patch.etsyDescription !== undefined ||
          patch.etsyTags !== undefined ||
          patch.etsyAttributes !== undefined ||
          patch.etsyFaq !== undefined ||
          patch.etsyImageAltTexts !== undefined ||
          patch.etsyImageSequence !== undefined ||
          patch.etsyPrice !== undefined);

      let nextStatus: ProductStatus = targetProduct.status;
      if (patch?.targetStatus) {
        nextStatus = patch.targetStatus;
      } else if (item.gateType === 'GATE_1_PRODUCT') {
        nextStatus = 'APPROVED';
      } else if (item.gateType === 'GATE_2_PUBLISH') {
        nextStatus = 'PUBLISHED';
      }

      const nextListing = hasListingChanges
        ? sanitizeListing({
            ...targetProduct.listing,
            ...(patch?.etsyTitle !== undefined ? { etsyTitle: patch.etsyTitle } : {}),
            ...(patch?.etsyDescription !== undefined ? { etsyDescription: patch.etsyDescription } : {}),
            ...(patch?.etsyTags !== undefined ? { etsyTags: patch.etsyTags } : {}),
            ...(patch?.etsyAttributes !== undefined ? { etsyAttributes: patch.etsyAttributes } : {}),
            ...(patch?.etsyFaq !== undefined ? { etsyFaq: patch.etsyFaq } : {}),
            ...(patch?.etsyImageAltTexts !== undefined ? { etsyImageAltTexts: patch.etsyImageAltTexts } : {}),
            ...(patch?.etsyImageSequence !== undefined ? { etsyImageSequence: patch.etsyImageSequence } : {}),
            ...(patch?.etsyPrice !== undefined ? { etsyPrice: patch.etsyPrice } : {}),
          })
        : targetProduct.listing;

      if (hasListingChanges || nextStatus !== targetProduct.status) {
        await updateDoc(doc(db, 'users', uid, 'products', targetProduct.id), {
          listing: nextListing,
          status: nextStatus,
          updatedAt: serverTimestamp(),
        });
      }

      await appendVersionHistory(uid, targetProduct.id, {
        action: `HUMAN_APPROVED_${item.gateType}`,
        summary: `Approved: ${item.recommendation}`,
        fromStatus: targetProduct.status,
        toStatus: nextStatus,
        version: targetProduct.version,
        actorNote: cleanNotes || 'Approved in Human Approval Queue.',
      });
    } else if (targetProduct) {
      await appendVersionHistory(uid, targetProduct.id, {
        action: `HUMAN_${decision}`,
        summary: `${decision === 'REJECTED' ? 'Rejected' : 'Revision requested'}: ${item.recommendation}`,
        fromStatus: targetProduct.status,
        toStatus: targetProduct.status,
        version: targetProduct.version,
        actorNote: cleanNotes || `Marked ${decision} by operator.`,
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function createResearchEntry(
  uid: string,
  input: {
    entryType: ResearchEntryType;
    family: string;
    title: string;
    source: string;
    evidenceType: EvidenceType;
    summary: string;
    structuredData?: Record<string, string | number | string[]>;
    refreshCadence: RefreshCadence;
    lastVerifiedDate: string;
  }
): Promise<string> {
  const researchId = makeSafeId('res');
  const path = `users/${uid}/research/${researchId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'research', researchId), {
      ownerId: uid,
      entryType: input.entryType,
      family: clampString(input.family, 80) || 'CVC Short Vowels',
      title: clampString(input.title, 200),
      source: clampString(input.source, 120),
      evidenceType: input.evidenceType,
      summary: clampString(input.summary, 3000),
      structuredData: input.structuredData ?? {},
      refreshCadence: input.refreshCadence,
      lastVerifiedDate: clampString(input.lastVerifiedDate, 40),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return researchId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteResearchEntry(uid: string, researchId: string): Promise<void> {
  const path = `users/${uid}/research/${researchId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'research', researchId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createExperimentRecord(
  uid: string,
  input: {
    experimentCode: string;
    productId: string;
    productName: string;
    hypothesis: string;
    variable: string;
    baselineMetric: string;
    targetMetric: string;
    status?: 'PROPOSED' | 'RUNNING';
  }
): Promise<string> {
  const expId = makeSafeId('exp');
  const path = `users/${uid}/experiments/${expId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'experiments', expId), {
      ownerId: uid,
      experimentCode: sanitizeProductCode(input.experimentCode),
      productId: input.productId,
      productName: clampString(input.productName, 200),
      hypothesis: clampString(input.hypothesis, 600),
      variable: clampString(input.variable, 120),
      baselineMetric: clampString(input.baselineMetric, 120),
      targetMetric: clampString(input.targetMetric, 120),
      resultSummary: '',
      status: input.status ?? 'PROPOSED',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return expId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateExperimentRecord(
  uid: string,
  experimentId: string,
  status: ExperimentStatus,
  resultSummary: string
): Promise<void> {
  const path = `users/${uid}/experiments/${experimentId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'experiments', experimentId), {
      status,
      resultSummary: clampString(resultSummary, 1000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

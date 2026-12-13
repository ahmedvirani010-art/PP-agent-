import React, { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Edit3,
  ExternalLink,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  type ApprovalItem,
  type ApprovalStatus,
  formatFirestoreDate,
  getStateMeta,
  type ProductMaster,
  type ProposedPatch,
} from '../types/phonics';
import { markApprovalUpdatedOnEtsy, resolveApprovalItem } from '../lib/studioStore';

interface ApprovalQueueViewProps {
  approvals: ApprovalItem[];
  products: ProductMaster[];
  onOpenProduct: (productId: string) => void;
  onOpenReview: () => void;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const GATE_LABELS: Record<ApprovalItem['gateType'], string> = {
  GATE_1_PRODUCT: 'Product Brief Sign-off',
  GATE_2_PUBLISH: 'Ready to Publish Check',
  LISTING_OPTIMIZATION: 'Etsy Listing Update',
  PRICING_CHANGE: 'Pricing Update',
  EXPERIMENT_APPROVAL: 'Listing Test Approval',
};

type PatchFieldKey = keyof ProposedPatch;

const PATCH_FIELD_LABELS: Record<PatchFieldKey, string> = {
  etsyTitle: 'Title',
  etsyDescription: 'Description',
  etsyTags: 'Tags',
  etsyPrice: 'Price',
  etsyFaq: 'FAQ',
  etsyAttributes: 'Attributes',
  etsyImageSequence: 'Image Sequence',
  etsyImageAltTexts: 'Image Alt Text',
  targetStatus: 'Product Stage',
  specRevisionId: 'VA Brief Revision',
  qaRunId: 'QA Audit Run',
  opportunityId: 'Linked Product Idea',
};

type FieldDecision = 'accept' | 'edit' | 'reject';

function readCurrentFieldValue(product: ProductMaster | undefined, key: PatchFieldKey): string {
  if (!product) return '—';
  switch (key) {
    case 'etsyTitle':
      return product.listing.etsyTitle || '—';
    case 'etsyDescription':
      return product.listing.etsyDescription || '—';
    case 'etsyTags':
      return product.listing.etsyTags.length > 0 ? product.listing.etsyTags.join(', ') : '—';
    case 'etsyPrice':
      return product.listing.etsyPrice || '—';
    case 'etsyFaq':
      return product.listing.etsyFaq || '—';
    case 'etsyAttributes':
      return product.listing.etsyAttributes || '—';
    case 'etsyImageSequence':
      return product.listing.etsyImageSequence.length > 0
        ? product.listing.etsyImageSequence.join('\n')
        : '—';
    case 'etsyImageAltTexts':
      return product.listing.etsyImageAltTexts.length > 0
        ? product.listing.etsyImageAltTexts.join('\n')
        : '—';
    case 'targetStatus':
      return getStateMeta(product.status).label;
    default:
      return '—';
  }
}

function readProposedFieldValue(patch: ProposedPatch, key: PatchFieldKey): string {
  const val = patch[key];
  if (val === undefined || val === null) return '—';
  if (Array.isArray(val)) {
    return key === 'etsyTags' ? val.join(', ') : val.join('\n');
  }
  if (key === 'targetStatus') {
    return getStateMeta(val as ProductMaster['status']).label;
  }
  return String(val);
}

export function ApprovalQueueView({
  approvals,
  products,
  onOpenProduct,
  onOpenReview,
  onNotify,
}: ApprovalQueueViewProps) {
  const [filter, setFilter] = useState<'PENDING' | 'HISTORY'>('PENDING');
  const [notesById, setNotesById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // UX-05: Per-item, per-field Accept / Edit / Reject controls and edited draft text
  const [fieldDecisions, setFieldDecisions] = useState<
    Record<string, Partial<Record<PatchFieldKey, FieldDecision>>>
  >({});
  const [editedValues, setEditedValues] = useState<
    Record<string, Partial<Record<PatchFieldKey, string>>>
  >({});

  const pendingItems = useMemo(
    () => approvals.filter((a) => a.status === 'PENDING' || a.status === 'REVISION_REQUESTED'),
    [approvals]
  );
  const historyItems = useMemo(
    () => approvals.filter((a) => a.status === 'APPROVED' || a.status === 'REJECTED'),
    [approvals]
  );

  const visibleItems = filter === 'PENDING' ? pendingItems : historyItems;

  const getFieldDecision = (itemId: string, key: PatchFieldKey): FieldDecision =>
    fieldDecisions[itemId]?.[key] ?? 'accept';

  const setFieldDecision = (itemId: string, key: PatchFieldKey, decision: FieldDecision) => {
    setFieldDecisions((prev) => ({
      ...prev,
      [itemId]: { ...(prev[itemId] || {}), [key]: decision },
    }));
  };

  const setFieldEditValue = (itemId: string, key: PatchFieldKey, value: string) => {
    setEditedValues((prev) => ({
      ...prev,
      [itemId]: { ...(prev[itemId] || {}), [key]: value },
    }));
  };

  const buildSelectivePatch = (item: ApprovalItem): ProposedPatch | undefined => {
    if (!item.proposedPatch) return undefined;
    const keys = Object.keys(item.proposedPatch) as PatchFieldKey[];
    if (keys.length === 0) return undefined;

    const out: ProposedPatch = {};
    for (const key of keys) {
      const dec = getFieldDecision(item.id, key);
      if (dec === 'reject') continue;
      if (dec === 'edit') {
        const edited = editedValues[item.id]?.[key];
        if (edited !== undefined) {
          if (key === 'etsyTags') {
            out.etsyTags = edited
              .split(/[\n,]/)
              .map((t) => t.trim())
              .filter(Boolean);
          } else if (key === 'etsyImageSequence') {
            out.etsyImageSequence = edited
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
          } else if (key === 'etsyImageAltTexts') {
            out.etsyImageAltTexts = edited
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean);
          } else if (
            key !== 'targetStatus' &&
            key !== 'specRevisionId' &&
            key !== 'qaRunId' &&
            key !== 'opportunityId'
          ) {
            (out as Record<string, unknown>)[key] = edited;
          } else {
            (out as Record<string, unknown>)[key] = item.proposedPatch[key];
          }
          continue;
        }
      }
      (out as Record<string, unknown>)[key] = item.proposedPatch[key];
    }
    return out;
  };

  const handleDecision = async (
    item: ApprovalItem,
    decision: Exclude<ApprovalStatus, 'PENDING'>
  ) => {
    setBusyId(item.id);
    try {
      const targetProduct = products.find((p) => p.id === item.productId);
      const selectivePatch = decision === 'APPROVED' ? buildSelectivePatch(item) : undefined;
      if (
        decision === 'APPROVED' &&
        item.proposedPatch &&
        Object.keys(item.proposedPatch).length > 0 &&
        (!selectivePatch || Object.keys(selectivePatch).length === 0)
      ) {
        onNotify(
          'At least one field must be Accepted or Edited before approving, or choose Reject.',
          'error'
        );
        setBusyId(null);
        return;
      }

      await resolveApprovalItem(
        item,
        targetProduct,
        decision,
        notesById[item.id] ?? '',
        selectivePatch
      );
      if (decision === 'APPROVED') {
        onNotify(
          `Saved approved changes internally for ${item.productName}. Next step: update Etsy and mark it live.`
        );
      } else if (decision === 'REVISION_REQUESTED') {
        onNotify(`Marked ${item.productName} for revision.`);
      } else {
        onNotify(`Rejected suggestion for ${item.productName}.`);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to save decision.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleMarkUpdatedOnEtsy = async (item: ApprovalItem) => {
    setBusyId(item.id);
    try {
      await markApprovalUpdatedOnEtsy(item.id);
      onNotify(
        `Marked "${item.productName}" as Updated on Etsy. A 14-day performance check is scheduled.`
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to update Etsy sync status.', 'error');
    } finally {
      setBusyId(null);
    }
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      onNotify('Copy failed — please select and copy the text manually.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <h1 className="font-editorial text-2xl sm:text-3xl font-semibold text-[#1C1917] tracking-tight">
            Approvals
          </h1>
          <p className="text-sm text-[#57534E] mt-1 max-w-2xl">
            Compare exact current vs. proposed copy field by field before applying changes to your
            catalog, then track when updates go live on Etsy.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#F3EFEA] rounded-lg shrink-0 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setFilter('PENDING')}
            className={`px-3.5 py-2 text-xs sm:text-[13px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              filter === 'PENDING'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Waiting for you ({pendingItems.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('HISTORY')}
            className={`px-3.5 py-2 text-xs sm:text-[13px] font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              filter === 'HISTORY'
                ? 'bg-white text-[#1C1917] shadow-xs'
                : 'text-[#57534E] hover:text-[#1C1917]'
            }`}
          >
            Decided ({historyItems.length})
          </button>
        </div>
      </div>

      {visibleItems.length === 0 ? (
        <div className="bg-white border border-[#E7E5E4] rounded-xl p-12 text-center">
          <ClipboardCheck className="w-7 h-7 text-[#78716C] mx-auto mb-3" />
          <h2 className="font-editorial text-xl font-semibold text-[#1C1917] mb-1.5">
            {filter === 'PENDING' ? 'No pending decisions' : 'No completed decisions yet'}
          </h2>
          <p className="text-sm text-[#57534E] max-w-md mx-auto mb-5">
            {filter === 'PENDING'
              ? 'Queue improvements from an Etsy Listing Review or submit a VA brief for final sign-off.'
              : 'Every approved and rejected decision stays logged here with its Etsy publish status.'}
          </p>
          {filter === 'PENDING' && (
            <button
              type="button"
              onClick={onOpenReview}
              className="h-10 px-4 text-sm font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg cursor-pointer"
            >
              Review an Etsy Listing
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-5">
          {visibleItems.map((item) => {
            const isTerminal = item.status === 'APPROVED' || item.status === 'REJECTED';
            const targetProduct = products.find((p) => p.id === item.productId);
            const patchKeys = (
              item.proposedPatch ? Object.keys(item.proposedPatch) : []
            ).filter((k) => item.proposedPatch?.[k as PatchFieldKey] !== undefined) as PatchFieldKey[];

            const acceptedCount = patchKeys.filter(
              (k) => getFieldDecision(item.id, k) !== 'reject'
            ).length;

            // Explicit lifecycle status text separating internal apply vs Etsy live sync
            const lifecycleLabel =
              item.status === 'APPROVED'
                ? item.etsyLiveSyncedAt
                  ? 'Updated on Etsy'
                  : 'Approved · Applied internally (not yet updated on Etsy)'
                : item.status === 'REJECTED'
                  ? 'Rejected'
                  : item.status === 'REVISION_REQUESTED'
                    ? 'Needs revision'
                    : 'Suggested · Waiting for review';

            const lifecycleColor =
              item.status === 'APPROVED'
                ? item.etsyLiveSyncedAt
                  ? 'text-[#15803D]'
                  : 'text-[#B45309]'
                : item.status === 'REJECTED'
                  ? 'text-[#B91C1C]'
                  : 'text-[#B8421B]';

            return (
              <article
                key={item.id}
                className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5"
              >
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#78716C] flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="font-medium text-[#B8421B]">
                        {GATE_LABELS[item.gateType]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => onOpenProduct(item.productId)}
                        className="font-medium text-[#1C1917] hover:text-[#B8421B] underline cursor-pointer"
                      >
                        {item.productName}
                      </button>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{item.productCode}</span>
                      <span aria-hidden="true">·</span>
                      <span>Queued {formatFirestoreDate(item.createdAt)}</span>
                    </div>
                    <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
                      {item.recommendation}
                    </h2>
                  </div>

                  <span className={`text-xs font-semibold shrink-0 ${lifecycleColor}`}>
                    {lifecycleLabel}
                  </span>
                </div>

                {/* Why / Evidence / Expected Impact */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-[#E7E5E4] text-sm">
                  <div>
                    <span className="block text-xs font-semibold text-[#78716C] mb-1">
                      Why this change helps
                    </span>
                    <p className="text-[#1C1917] leading-relaxed">{item.why}</p>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-[#78716C] mb-1">
                      Evidence ({item.confidence} confidence)
                    </span>
                    <p className="text-[#57534E] leading-relaxed">{item.evidence}</p>
                  </div>
                  <div>
                    <span className="block text-xs font-semibold text-[#78716C] mb-1">
                      Next step &amp; expected impact
                    </span>
                    <p className="text-[#57534E] leading-relaxed">{item.action}</p>
                    {item.expectedImpact && (
                      <p className="text-[#1C1917] font-medium mt-1">{item.expectedImpact}</p>
                    )}
                  </div>
                </div>

                {/* UX-05: Side-by-Side Field Diff Table */}
                {patchKeys.length > 0 && item.proposedPatch && (
                  <div className="border border-[#E7E5E4] rounded-xl overflow-hidden">
                    <div className="px-4 py-3 bg-[#FAF8F5] border-b border-[#E7E5E4] flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-[#1C1917]">
                        Side-by-Side Comparison ({patchKeys.length} field
                        {patchKeys.length === 1 ? '' : 's'})
                      </p>
                      {!isTerminal && (
                        <p className="text-xs text-[#57534E]">
                          {acceptedCount} of {patchKeys.length} field
                          {patchKeys.length === 1 ? '' : 's'} selected to apply
                        </p>
                      )}
                    </div>

                    <div className="divide-y divide-[#E7E5E4]">
                      {patchKeys.map((key) => {
                        const currentText = readCurrentFieldValue(targetProduct, key);
                        const proposedText = readProposedFieldValue(item.proposedPatch!, key);
                        const dec = getFieldDecision(item.id, key);
                        const editVal = editedValues[item.id]?.[key] ?? proposedText;
                        const isTagField = key === 'etsyTags';
                        const currentTagList = targetProduct?.listing.etsyTags ?? [];
                        const proposedTagList = Array.isArray(item.proposedPatch?.etsyTags)
                          ? item.proposedPatch.etsyTags
                          : [];

                        const currentLower = new Set(currentTagList.map((t) => t.toLowerCase()));
                        const proposedLower = new Set(proposedTagList.map((t) => t.toLowerCase()));
                        const copyKey = `${item.id}-${key}`;

                        return (
                          <div
                            key={key}
                            className={`p-4 space-y-3 ${
                              !isTerminal && dec === 'reject' ? 'opacity-55 bg-[#FAF8F5]' : 'bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-[#1C1917]">
                                {PATCH_FIELD_LABELS[key]}
                              </span>

                              <div className="flex items-center gap-1.5">
                                {isTerminal && item.status === 'APPROVED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(copyKey, proposedText)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1C1917] bg-[#FAF8F5] border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-md cursor-pointer"
                                  >
                                    {copiedId === copyKey ? (
                                      <>
                                        <Check className="w-3 h-3 text-[#15803D]" />
                                        Copied
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        Copy for Etsy
                                      </>
                                    )}
                                  </button>
                                )}

                                {!isTerminal && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => setFieldDecision(item.id, key, 'accept')}
                                      className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                        dec === 'accept'
                                          ? 'bg-[#15803D] text-white border-[#15803D]'
                                          : 'bg-white text-[#57534E] border-[#E7E5E4] hover:bg-[#FAF8F5]'
                                      }`}
                                    >
                                      Accept
                                    </button>
                                    {key !== 'targetStatus' &&
                                      key !== 'specRevisionId' &&
                                      key !== 'qaRunId' &&
                                      key !== 'opportunityId' && (
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (editedValues[item.id]?.[key] === undefined) {
                                            setFieldEditValue(item.id, key, proposedText);
                                          }
                                          setFieldDecision(item.id, key, 'edit');
                                        }}
                                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                          dec === 'edit'
                                            ? 'bg-[#1C1917] text-white border-[#1C1917]'
                                            : 'bg-white text-[#57534E] border-[#E7E5E4] hover:bg-[#FAF8F5]'
                                        }`}
                                      >
                                        <Edit3 className="w-3 h-3" />
                                        Edit
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => setFieldDecision(item.id, key, 'reject')}
                                      className={`px-2.5 py-1 text-xs font-medium rounded-md border cursor-pointer ${
                                        dec === 'reject'
                                          ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                                          : 'bg-white text-[#57534E] border-[#E7E5E4] hover:bg-[#FAF8F5]'
                                      }`}
                                    >
                                      Skip
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                              <div className="p-3 rounded-lg bg-[#FAF8F5] border border-[#E7E5E4]">
                                <p className="text-xs font-medium text-[#78716C] mb-1.5">
                                  Current value
                                </p>
                                {isTagField && currentTagList.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5 text-xs">
                                    {currentTagList.map((tag, idx) => {
                                      const removed = !proposedLower.has(tag.toLowerCase());
                                      return (
                                        <span
                                          key={`${tag}-${idx}`}
                                          className={`px-2 py-0.5 rounded border ${
                                            removed
                                              ? 'bg-[#FEF2F2] border-[#FECACA] text-[#B91C1C] line-through'
                                              : 'bg-white border-[#E7E5E4] text-[#57534E]'
                                          }`}
                                        >
                                          {tag}
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-[#57534E] whitespace-pre-wrap break-words leading-relaxed max-h-48 overflow-y-auto">
                                    {currentText}
                                  </p>
                                )}
                              </div>

                              <div className="p-3 rounded-lg bg-white border border-[#E7E5E4]">
                                <p className="text-xs font-medium text-[#15803D] mb-1.5">
                                  {dec === 'edit' && !isTerminal
                                    ? 'Your edited value'
                                    : 'Proposed value'}
                                </p>
                                {!isTerminal && dec === 'edit' ? (
                                  key === 'etsyDescription' ||
                                  key === 'etsyFaq' ||
                                  key === 'etsyImageSequence' ||
                                  key === 'etsyImageAltTexts' ? (
                                    <textarea
                                      rows={5}
                                      value={editVal}
                                      onChange={(e) =>
                                        setFieldEditValue(item.id, key, e.target.value)
                                      }
                                      className="w-full px-3 py-2 text-sm border border-[#B8421B] rounded-lg focus:outline-none"
                                    />
                                  ) : (
                                    <input
                                      type="text"
                                      value={editVal}
                                      onChange={(e) =>
                                        setFieldEditValue(item.id, key, e.target.value)
                                      }
                                      className="w-full h-10 px-3 text-sm border border-[#B8421B] rounded-lg focus:outline-none"
                                    />
                                  )
                                ) : isTagField && proposedTagList.length > 0 ? (
                                  <div className="flex flex-wrap gap-1.5 text-xs">
                                    {proposedTagList.map((tag, idx) => {
                                      const added = !currentLower.has(tag.toLowerCase());
                                      return (
                                        <span
                                          key={`${tag}-${idx}`}
                                          className={`px-2 py-0.5 rounded border ${
                                            added
                                              ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D] font-medium'
                                              : 'bg-[#FAF8F5] border-[#E7E5E4] text-[#1C1917]'
                                          }`}
                                        >
                                          {tag}
                                        </span>
                                      );
                                    })}
                                  </div>
                                ) : (
                                  <p className="text-[#1C1917] whitespace-pre-wrap break-words leading-relaxed max-h-48 overflow-y-auto">
                                    {proposedText}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Decision Bar OR Post-Approval Etsy Publish Bar */}
                {!isTerminal ? (
                  <div className="pt-3 border-t border-[#E7E5E4] flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <input
                      type="text"
                      value={notesById[item.id] ?? item.operatorNotes ?? ''}
                      onChange={(e) =>
                        setNotesById((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Optional note for your history log…"
                      className="flex-1 h-10 px-3 text-sm border border-[#E7E5E4] rounded-lg focus:outline-none focus:border-[#B8421B]"
                    />
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDecision(item, 'APPROVED')}
                        className="h-10 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        {patchKeys.length > 0
                          ? `Approve Selected (${acceptedCount}/${patchKeys.length})`
                          : 'Approve'}
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDecision(item, 'REVISION_REQUESTED')}
                        className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#B45309] bg-white border border-[#E7E5E4] hover:bg-[#FAF8F5] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Revise
                      </button>
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleDecision(item, 'REJECTED')}
                        className="h-10 inline-flex items-center gap-1.5 px-3.5 text-xs font-medium text-[#B91C1C] bg-white border border-[#E7E5E4] hover:bg-[#FEF2F2] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Reject
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[#E7E5E4] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                    <div className="space-y-1 text-[#57534E]">
                      {item.operatorNotes && (
                        <p>
                          <span className="font-semibold text-[#1C1917]">Note: </span>
                          {item.operatorNotes}
                        </p>
                      )}
                      {item.status === 'APPROVED' && (
                        <p>
                          {item.etsyLiveSyncedAt
                            ? `Marked live on Etsy (${formatFirestoreDate(item.etsyLiveSyncedAt)})${
                                item.performanceReviewDueAt
                                  ? ` · 14-day review due ${item.performanceReviewDueAt}`
                                  : ''
                              }`
                            : 'Applied to your Phonics Planet record only — copy these updates into Etsy Seller Manager, then mark live.'}
                        </p>
                      )}
                    </div>

                    {item.status === 'APPROVED' && !item.etsyLiveSyncedAt && (
                      <button
                        type="button"
                        disabled={busyId === item.id}
                        onClick={() => handleMarkUpdatedOnEtsy(item)}
                        className="h-10 inline-flex items-center gap-1.5 px-4 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-50 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        Mark as Updated on Etsy
                      </button>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}

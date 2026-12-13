import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Loader2,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  type PolicyWatchCheckRecord,
  type PolicyWatchState,
} from '../types/phonics';
import { ETSY_POLICY_SOURCES } from '../lib/etsyV4Engine';

interface PolicyWatchBarProps {
  policyWatch: PolicyWatchState;
  checking: boolean;
  onRunCheck: () => Promise<void>;
  onAcknowledge: (checkId: string, notes?: string) => void;
}

function isDueNow(nextCheckDueAt: string): boolean {
  const dueTs = Date.parse(nextCheckDueAt);
  if (Number.isNaN(dueTs)) return false;
  return Date.now() >= dueTs;
}

function formatDateShort(isoOrDate?: string | null): string {
  if (!isoOrDate) return 'Never';
  const raw = String(isoOrDate).slice(0, 10);
  return raw;
}

export function PolicyWatchBar({
  policyWatch,
  checking,
  onRunCheck,
  onAcknowledge,
}: PolicyWatchBarProps) {
  const [expanded, setExpanded] = useState(false);
  const [ackNotes, setAckNotes] = useState('');

  const pendingCheck: PolicyWatchCheckRecord | undefined = policyWatch.pendingCheckId
    ? policyWatch.history.find((h) => h.id === policyWatch.pendingCheckId)
    : undefined;
  const due = isDueNow(policyWatch.nextCheckDueAt);

  return (
    <div className="bg-white border border-[#E7E5E4] rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0 text-xs">
          {pendingCheck ? (
            <AlertTriangle className="w-3.5 h-3.5 text-[#B45309] shrink-0" />
          ) : due ? (
            <ShieldCheck className="w-3.5 h-3.5 text-[#B8421B] shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] shrink-0" />
          )}

          <div className="min-w-0">
            {pendingCheck ? (
              <span className="text-[#1C1917] font-medium">
                Etsy Policy Watch:{' '}
                <span className="text-[#B45309] font-semibold">
                  {pendingCheck.changes.length} official policy update(s) pending confirmation
                </span>{' '}
                <span className="text-[#78716C] font-mono">
                  (Active baseline {policyWatch.baselineVerifiedDate})
                </span>
              </span>
            ) : due ? (
              <span className="text-[#1C1917] font-medium">
                Monthly Etsy Policy Watch due{' '}
                <span className="text-[#78716C] font-mono">
                  · Baseline verified {policyWatch.baselineVerifiedDate}
                </span>
              </span>
            ) : (
              <span className="text-[#57534E]">
                Etsy Policy Baseline verified{' '}
                <span className="font-mono font-medium text-[#1C1917]">
                  {policyWatch.baselineVerifiedDate}
                </span>{' '}
                <span className="text-[#78716C]">
                  · Next monthly review{' '}
                  <span className="font-mono">{formatDateShort(policyWatch.nextCheckDueAt)}</span>
                </span>
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {pendingCheck && (
            <button
              type="button"
              onClick={() => setExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#B45309] border border-[#E7E5E4] hover:border-[#B45309] rounded-lg transition-colors cursor-pointer"
            >
              {expanded ? 'Hide Changes' : 'Review Changes'}
              {expanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            </button>
          )}
          <button
            type="button"
            disabled={checking}
            onClick={onRunCheck}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#57534E] hover:text-[#1C1917] border border-[#E7E5E4] hover:border-[#1C1917]/30 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
          >
            {checking ? (
              <>
                <Loader2 className="w-3 h-3 animate-spin" />
                Checking Etsy…
              </>
            ) : (
              <>
                <RefreshCw className="w-3 h-3" />
                Check Policies
              </>
            )}
          </button>
        </div>
      </div>

      {pendingCheck && expanded && (
        <div className="border-t border-[#E7E5E4] bg-[#FAF8F5] px-4 py-4 space-y-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xs font-semibold text-[#1C1917]">
              Official Etsy Policy Changes Detected ({formatDateShort(pendingCheck.checkedAt)})
            </p>
            <span className="text-[11px] font-mono text-[#78716C]">
              Compared vs. baseline {pendingCheck.baselineComparedAgainst}
            </span>
          </div>

          <p className="text-xs text-[#57534E] leading-relaxed">{pendingCheck.summary}</p>

          {pendingCheck.changes.length > 0 && (
            <div className="space-y-2">
              {pendingCheck.changes.map((chg, idx) => (
                <div
                  key={`${chg.topic}-${idx}`}
                  className="bg-white border border-[#E7E5E4] rounded-lg p-3 space-y-1"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#1C1917]">{chg.topic}</span>
                    <span
                      className={`font-mono text-[11px] font-semibold ${
                        chg.severity === 'HIGH'
                          ? 'text-[#B91C1C]'
                          : chg.severity === 'MEDIUM'
                            ? 'text-[#B45309]'
                            : 'text-[#57534E]'
                      }`}
                    >
                      {chg.severity} · Gate: {chg.affectedGate}
                    </span>
                  </div>
                  <p className="text-xs text-[#57534E] leading-relaxed">{chg.summary}</p>
                  {chg.sourceUrl && (
                    <a
                      href={chg.sourceUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-[#B8421B] hover:underline break-all"
                    >
                      {chg.sourceUrl}
                      <ExternalLink className="w-3 h-3 shrink-0" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {pendingCheck.citedSources.length > 0 && (
            <div className="text-[11px] text-[#78716C] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="font-medium text-[#57534E]">Official citations:</span>
              {pendingCheck.citedSources.slice(0, 5).map((src, i) => (
                <a
                  key={`${src.uri}-${i}`}
                  href={src.uri}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#B8421B] hover:underline inline-flex items-center gap-0.5"
                >
                  {src.title || src.uri}
                  <ExternalLink className="w-2.5 h-2.5" />
                </a>
              ))}
            </div>
          )}

          <div className="pt-2 border-t border-[#E7E5E4] flex flex-col sm:flex-row sm:items-center gap-2">
            <input
              type="text"
              value={ackNotes}
              onChange={(e) => setAckNotes(e.target.value)}
              placeholder="Optional baseline adoption note before confirming…"
              className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
            />
            <button
              type="button"
              onClick={() => {
                onAcknowledge(pendingCheck.id, ackNotes);
                setAckNotes('');
                setExpanded(false);
              }}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              Acknowledge &amp; Update Baseline
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

interface PolicyWatchPanelProps {
  policyWatch: PolicyWatchState;
  checking: boolean;
  onRunCheck: () => Promise<void>;
  onAcknowledge: (checkId: string, notes?: string) => void;
}

export function PolicyWatchPanel({
  policyWatch,
  checking,
  onRunCheck,
  onAcknowledge,
}: PolicyWatchPanelProps) {
  const [ackNotes, setAckNotes] = useState<Record<string, string>>({});
  const due = isDueNow(policyWatch.nextCheckDueAt);

  return (
    <div className="space-y-6">
      {/* Summary Header Card */}
      <div className="bg-white border border-[#E7E5E4] rounded-xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#B8421B] mb-1">
              Monthly Governance · Official Etsy Policy &amp; Seller Handbook Watch
            </p>
            <h2 className="font-editorial text-xl font-semibold text-[#1C1917]">
              Etsy Policy Baseline &amp; 30-Day Change Monitor
            </h2>
            <p className="text-xs text-[#57534E] mt-1 max-w-2xl leading-relaxed">
              Checks official etsy.com policies (AI disclosures, prohibited functional instructions,
              AI photo editing, Creativity Standards, digital delivery limits, and 2026 title
              guidance) every 30 days. Active policy gates only update after your explicit
              confirmation.
            </p>
          </div>

          <button
            type="button"
            disabled={checking}
            onClick={onRunCheck}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] disabled:opacity-60 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
          >
            {checking ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Checking Official Etsy Sources…
              </>
            ) : (
              <>
                <RefreshCw className="w-3.5 h-3.5" />
                Check Etsy Policies Now
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-2 border-t border-[#E7E5E4]">
          <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg p-3">
            <p className="text-[11px] text-[#78716C]">Verified Baseline</p>
            <p className="text-sm font-mono font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              {policyWatch.baselineVerifiedDate}
            </p>
          </div>
          <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg p-3">
            <p className="text-[11px] text-[#78716C]">Review Cadence</p>
            <p className="text-sm font-mono font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              Every {policyWatch.intervalDays || 30} days
            </p>
          </div>
          <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg p-3">
            <p className="text-[11px] text-[#78716C]">Last Live Check</p>
            <p className="text-sm font-mono font-semibold text-[#1C1917] mt-0.5 tabular-nums">
              {formatDateShort(policyWatch.lastCheckedAt)}
            </p>
          </div>
          <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg p-3">
            <p className="text-[11px] text-[#78716C]">Next Monthly Review</p>
            <p
              className={`text-sm font-mono font-semibold mt-0.5 tabular-nums ${
                due ? 'text-[#B8421B]' : 'text-[#15803D]'
              }`}
            >
              {formatDateShort(policyWatch.nextCheckDueAt)} {due ? '(Due)' : ''}
            </p>
          </div>
        </div>

        {policyWatch.baselineNotes && (
          <p className="text-xs text-[#57534E] bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-3.5 py-2.5">
            <span className="font-semibold text-[#1C1917]">Active Baseline Note: </span>
            {policyWatch.baselineNotes}
          </p>
        )}
      </div>

      {/* Monitored Official Etsy Sources + Check History */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-6">
          <h3 className="font-editorial text-lg font-semibold text-[#1C1917] mb-1">
            8 Monitored Official Etsy Pages
          </h3>
          <p className="text-xs text-[#78716C] mb-4">
            Every monthly check verifies these official etsy.com legal and Seller Handbook sources.
          </p>
          <ul className="divide-y divide-[#E7E5E4]">
            {ETSY_POLICY_SOURCES.map((src) => (
              <li key={src.id} className="py-2.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#1C1917]">{src.topic}</p>
                    <p className="text-[11px] font-mono text-[#78716C] mt-0.5">
                      Baseline page date: {src.baselinePageDate}
                    </p>
                  </div>
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-[#B8421B] hover:underline shrink-0 mt-0.5"
                  >
                    Open
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-7 bg-white border border-[#E7E5E4] rounded-xl p-6">
          <h3 className="font-editorial text-lg font-semibold text-[#1C1917] mb-1">
            Monthly Policy Check Log
          </h3>
          <p className="text-xs text-[#78716C] mb-4">
            Each run is also archived as a MONTHLY Standards Note in your Shared Research Store.
          </p>

          {policyWatch.history.length === 0 ? (
            <div className="py-8 text-center border border-dashed border-[#E7E5E4] rounded-lg px-4">
              <p className="text-sm text-[#57534E]">No live policy checks run yet.</p>
              <p className="text-xs text-[#78716C] mt-1">
                Your seeded v4.0 baseline ({policyWatch.baselineVerifiedDate}) is active. Click
                &ldquo;Check Etsy Policies Now&rdquo; to verify against live official etsy.com pages.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#E7E5E4]">
              {policyWatch.history.map((rec) => {
                const isPending =
                  rec.status === 'CHANGES_DETECTED' && !rec.acknowledgedAt;
                return (
                  <div key={rec.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#1C1917]">
                          {formatDateShort(rec.checkedAt)}
                        </span>
                        <span className="text-[#78716C]">·</span>
                        <span
                          className={`font-mono font-semibold ${
                            rec.status === 'CHANGES_DETECTED'
                              ? isPending
                                ? 'text-[#B45309]'
                                : 'text-[#15803D]'
                              : 'text-[#15803D]'
                          }`}
                        >
                          {rec.status === 'CHANGES_DETECTED'
                            ? isPending
                              ? `CHANGES DETECTED (${rec.changes.length}) — PENDING REVIEW`
                              : `CHANGES ACKNOWLEDGED (${formatDateShort(rec.acknowledgedAt)})`
                            : 'UP TO DATE'}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-[#78716C]">
                        vs. {rec.baselineComparedAgainst}
                      </span>
                    </div>

                    <p className="text-xs text-[#57534E] leading-relaxed">{rec.summary}</p>

                    {rec.changes.length > 0 && (
                      <div className="space-y-1.5">
                        {rec.changes.map((chg, idx) => (
                          <div
                            key={`${rec.id}-chg-${idx}`}
                            className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-3 py-2 text-xs space-y-0.5"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="font-semibold text-[#1C1917]">{chg.topic}</span>
                              <span className="font-mono text-[11px] text-[#78716C]">
                                {chg.severity} · {chg.affectedGate}
                              </span>
                            </div>
                            <p className="text-[#57534E]">{chg.summary}</p>
                            {chg.sourceUrl && (
                              <a
                                href={chg.sourceUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] text-[#B8421B] hover:underline break-all"
                              >
                                {chg.sourceUrl}
                                <ExternalLink className="w-2.5 h-2.5 shrink-0" />
                              </a>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    {rec.citedSources.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#78716C]">
                        <span className="font-medium text-[#57534E]">Sources:</span>
                        {rec.citedSources.slice(0, 6).map((s, idx) => (
                          <a
                            key={`${rec.id}-src-${idx}`}
                            href={s.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[#B8421B] hover:underline inline-flex items-center gap-0.5"
                          >
                            {s.title || s.uri}
                            <ExternalLink className="w-2.5 h-2.5" />
                          </a>
                        ))}
                      </div>
                    )}

                    {isPending && (
                      <div className="pt-2 flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={ackNotes[rec.id] || ''}
                          onChange={(e) =>
                            setAckNotes((prev) => ({ ...prev, [rec.id]: e.target.value }))
                          }
                          placeholder="Optional note before confirming new baseline…"
                          className="flex-1 px-3 py-1.5 text-xs bg-white border border-[#E7E5E4] rounded-lg"
                        />
                        <button
                          type="button"
                          onClick={() => onAcknowledge(rec.id, ackNotes[rec.id])}
                          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Acknowledge &amp; Update Baseline
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

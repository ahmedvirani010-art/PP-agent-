import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, RotateCcw, Save } from 'lucide-react';
import type { AssumptionProvenance, StudioEconomicsProfile } from '../types/phonics';
import {
  buildV2EconomicsFromStudioProfile,
  computeV2Economics,
  computeV2Sensitivity,
  evaluateCombinedBudgetCompliance,
} from '../lib/v2AnalyzerEngine';
import { resetStudioEconomicsProfile, saveStudioEconomicsProfile } from '../lib/studioStore';

interface StudioEconomicsViewProps {
  profile: StudioEconomicsProfile;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
}

const PROVENANCE_OPTIONS: Array<{ value: AssumptionProvenance; label: string }> = [
  { value: 'verified', label: 'Verified' },
  { value: 'owner-supplied', label: 'Owner-Supplied' },
  { value: 'calculated', label: 'Calculated' },
  { value: 'hypothetical', label: 'Hypothetical' },
];

const PROVENANCE_TEXT_TONE: Record<AssumptionProvenance, string> = {
  verified: 'text-emerald-700',
  'owner-supplied': 'text-[#1C1917]',
  calculated: 'text-sky-700',
  hypothetical: 'text-amber-700',
};

interface NumberFieldProps {
  label: string;
  fieldKey: keyof StudioEconomicsProfile;
  value: number;
  step?: string;
  min?: number;
  max?: number;
  suffix?: string;
  prefix?: string;
  asPercent?: boolean;
  hint?: string;
  provenance: AssumptionProvenance;
  onChange: (val: number) => void;
  onProvenanceChange: (prov: AssumptionProvenance) => void;
}

function EconomicsNumberField({
  label,
  value,
  step = '0.01',
  min = 0,
  max,
  suffix,
  prefix,
  asPercent = false,
  hint,
  provenance,
  onChange,
  onProvenanceChange,
}: NumberFieldProps) {
  const displayVal = asPercent ? Number((value * 100).toFixed(3)) : value;

  return (
    <div className="py-3 border-b border-[#E7E5E4] last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
      <div className="min-w-0">
        <p className="text-sm font-medium text-[#1C1917]">{label}</p>
        {hint && <p className="text-xs text-[#78716C] mt-0.5">{hint}</p>}
      </div>
      <div className="flex items-center gap-2.5 shrink-0">
        <div className="relative flex items-center">
          {prefix && (
            <span className="absolute left-2.5 text-xs font-mono text-[#78716C] pointer-events-none">
              {prefix}
            </span>
          )}
          <input
            type="number"
            step={step}
            min={min}
            max={max}
            value={Number.isFinite(displayVal) ? displayVal : 0}
            onChange={(e) => {
              const parsed = parseFloat(e.target.value);
              const safe = Number.isFinite(parsed) ? parsed : 0;
              onChange(asPercent ? Math.max(0, Math.min(1, safe / 100)) : Math.max(0, safe));
            }}
            className={`w-28 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg py-1.5 text-sm font-mono tabular-nums text-[#1C1917] focus:outline-none focus:border-[#B8421B] ${
              prefix ? 'pl-6 pr-2.5' : suffix ? 'pl-2.5 pr-7' : 'px-2.5'
            }`}
          />
          {suffix && (
            <span className="absolute right-2.5 text-xs font-mono text-[#78716C] pointer-events-none">
              {suffix}
            </span>
          )}
        </div>
        <select
          aria-label={`${label} provenance`}
          value={provenance}
          onChange={(e) => onProvenanceChange(e.target.value as AssumptionProvenance)}
          className={`bg-white border border-[#E7E5E4] rounded-lg px-2 py-1.5 text-xs font-medium focus:outline-none focus:border-[#B8421B] cursor-pointer ${PROVENANCE_TEXT_TONE[provenance]}`}
        >
          {PROVENANCE_OPTIONS.map((opt) => (
            <option key={opt.value} value={opt.value} className="text-[#1C1917]">
              {opt.label}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function StudioEconomicsView({ profile, onNotify }: StudioEconomicsViewProps) {
  const [draft, setDraft] = useState<StudioEconomicsProfile>(profile);
  const [samplePrice, setSamplePrice] = useState<number>(profile.defaultPrice || 4.99);
  const [sampleVisits, setSampleVisits] = useState<number>(120);
  const [sampleConvPct, setSampleConvPct] = useState<number>(3.0);
  const [sampleOwnerH, setSampleOwnerH] = useState<number>(2.5);
  const [sampleVaH, setSampleVaH] = useState<number>(2.5);
  const [sampleQaH, setSampleQaH] = useState<number>(1.0);

  const isDirty = JSON.stringify(draft) !== JSON.stringify(profile);

  const updateField = <K extends keyof StudioEconomicsProfile>(
    key: K,
    value: StudioEconomicsProfile[K]
  ) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateProvenance = (key: string, prov: AssumptionProvenance) => {
    setDraft((prev) => ({
      ...prev,
      provenance: {
        ...prev.provenance,
        [key]: prov,
      },
    }));
  };

  const provOf = (key: string): AssumptionProvenance => draft.provenance?.[key] ?? 'owner-supplied';

  const hypotheticalEntries = useMemo(
    () =>
      Object.entries(draft.provenance || {})
        .filter(([, p]) => p === 'hypothetical')
        .map(([k]) => k),
    [draft.provenance]
  );

  const preview = useMemo(() => {
    try {
      const { economics } = buildV2EconomicsFromStudioProfile(draft, {
        basePrice: samplePrice,
        baseVisits: sampleVisits,
        baseConversion: sampleConvPct / 100,
        ownerHours: sampleOwnerH,
        vaHours: sampleVaH,
        qaHours: sampleQaH,
        maxCashBudget: draft.defaultMaxCashBudget,
        maxHoursBudget: draft.defaultMaxHoursBudget,
      });
      const result = computeV2Economics(economics);
      const stress = computeV2Sensitivity(economics);
      const budget = evaluateCombinedBudgetCompliance({
        ownerHours: sampleOwnerH,
        vaHours: sampleVaH,
        qaHours: sampleQaH,
        totalCashSetup: result.cash_setup,
        maxHoursBudget: draft.defaultMaxHoursBudget,
        maxCashBudget: draft.defaultMaxCashBudget,
      });
      return { result, stress, budget, error: null as string | null };
    } catch (err) {
      return {
        result: null,
        stress: null,
        budget: null,
        error: err instanceof Error ? err.message : 'Invalid economics parameters.',
      };
    }
  }, [draft, samplePrice, sampleVisits, sampleConvPct, sampleOwnerH, sampleVaH, sampleQaH]);

  const handleSave = () => {
    const saved = saveStudioEconomicsProfile(draft);
    setDraft(saved);
    onNotify('Studio Economics profile saved. All live Phase 6 discovery runs now use these assumptions.');
  };

  const handleReset = () => {
    const reset = resetStudioEconomicsProfile();
    setDraft(reset);
    setSamplePrice(reset.defaultPrice);
    onNotify('Studio Economics reset to Phonics Planet baseline.');
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-[#E7E5E4]">
        <div>
          <p className="text-xs font-medium text-[#B8421B] mb-1.5">Commercial Governance</p>
          <h1 className="font-editorial text-3xl font-semibold text-[#1C1917] tracking-tight text-balance">
            Studio Economics Profile
          </h1>
          <p className="text-sm text-[#57534E] mt-1.5 max-w-2xl">
            Canonical seller fee, labor rate, monthly contribution target, and budget ceiling
            assumptions used by every live Phase 6 discovery and manual v2 evaluation. Training
            fixtures are isolated and never inherited here.
          </p>
        </div>
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#1C1917] bg-white border border-[#E7E5E4] hover:bg-[#F3EFEA] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Baseline
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#B8421B] hover:bg-[#9A3412] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" />
            {isDirty ? 'Save Economics Profile' : 'Profile Saved'}
          </button>
        </div>
      </div>

      {/* Provenance Notice */}
      {hypotheticalEntries.length > 0 ? (
        <div className="bg-amber-50/70 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div className="text-xs text-amber-900 leading-relaxed">
            <span className="font-semibold">
              {hypotheticalEntries.length} assumption(s) currently tagged Hypothetical:
            </span>{' '}
            {hypotheticalEntries.join(', ')}. Confirm your actual Etsy fee statements and shop
            averages and update each field’s provenance to <span className="font-semibold">Verified</span> or{' '}
            <span className="font-semibold">Owner-Supplied</span> before committing capital.
          </div>
        </div>
      ) : (
        <div className="bg-emerald-50/70 border border-emerald-200 rounded-xl p-4 flex items-center gap-2.5 text-xs text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          All seller economics assumptions are tagged Verified, Owner-Supplied, or Calculated.
        </div>
      )}

      {/* 2-Column Layout: Editable Settings + Live Rational Preview */}
      <div className="grid grid-cols-1 @[760px]:grid-cols-12 gap-6 items-start">
        <div className="@[760px]:col-span-7 space-y-6 min-w-0">
          {/* Section 1: Jurisdiction, Target & Budget Caps */}
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-1">
              01. Jurisdiction, Targets &amp; Combined Budget Ceilings
            </h2>
            <p className="text-xs text-[#78716C] mb-4">
              Combined hours (Owner + VA + QA) and total cash setup are checked strictly against these caps.
            </p>

            <div className="py-3 border-b border-[#E7E5E4] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0">
                <p className="text-sm font-medium text-[#1C1917]">Seller Fee Jurisdiction</p>
                <p className="text-xs text-[#78716C] mt-0.5">
                  Country/region determining Etsy Payments &amp; regulatory fee schedule
                </p>
              </div>
              <div className="flex items-center gap-2.5 shrink-0">
                <input
                  type="text"
                  value={draft.sellerJurisdiction}
                  onChange={(e) => updateField('sellerJurisdiction', e.target.value)}
                  className="w-56 bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2.5 py-1.5 text-sm text-[#1C1917] focus:outline-none focus:border-[#B8421B]"
                />
                <select
                  aria-label="Seller Fee Jurisdiction provenance"
                  value={provOf('sellerJurisdiction')}
                  onChange={(e) =>
                    updateProvenance('sellerJurisdiction', e.target.value as AssumptionProvenance)
                  }
                  className={`bg-white border border-[#E7E5E4] rounded-lg px-2 py-1.5 text-xs font-medium cursor-pointer ${PROVENANCE_TEXT_TONE[provOf('sellerJurisdiction')]}`}
                >
                  {PROVENANCE_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value} className="text-[#1C1917]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <EconomicsNumberField
              label="Monthly Profit Target"
              fieldKey="monthlyContributionTarget"
              value={draft.monthlyContributionTarget}
              step="10"
              prefix="$"
              hint="Target monthly contribution used to calculate required order volume (default $300/mo)"
              provenance={provOf('monthlyContributionTarget')}
              onChange={(v) => updateField('monthlyContributionTarget', v)}
              onProvenanceChange={(p) => updateProvenance('monthlyContributionTarget', p)}
            />
            <EconomicsNumberField
              label="Decision Horizon (Months)"
              fieldKey="decisionHorizonMonths"
              value={draft.decisionHorizonMonths}
              step="1"
              min={1}
              max={36}
              suffix="mo"
              hint="Payback and horizon profit window for v2 scoring"
              provenance={provOf('decisionHorizonMonths')}
              onChange={(v) => updateField('decisionHorizonMonths', Math.max(1, Math.round(v)))}
              onProvenanceChange={(p) => updateProvenance('decisionHorizonMonths', p)}
            />
            <EconomicsNumberField
              label="Default Max Cash Setup Budget"
              fieldKey="defaultMaxCashBudget"
              value={draft.defaultMaxCashBudget}
              step="5"
              prefix="$"
              hint="Hard cash setup ceiling (listing fees + paid VA + paid QA)"
              provenance={provOf('defaultMaxCashBudget')}
              onChange={(v) => updateField('defaultMaxCashBudget', v)}
              onProvenanceChange={(p) => updateProvenance('defaultMaxCashBudget', p)}
            />
            <EconomicsNumberField
              label="Default Max Combined Hours Budget"
              fieldKey="defaultMaxHoursBudget"
              value={draft.defaultMaxHoursBudget}
              step="0.5"
              min={1}
              suffix="h"
              hint="Hard cap on Owner + VA + QA hours combined (prevents BUILD NOW if exceeded)"
              provenance={provOf('defaultMaxHoursBudget')}
              onChange={(v) => updateField('defaultMaxHoursBudget', Math.max(0.5, v))}
              onProvenanceChange={(p) => updateProvenance('defaultMaxHoursBudget', p)}
            />
          </section>

          {/* Section 2: Etsy Fees */}
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-1">
              02. Etsy Marketplace &amp; Payment Fees
            </h2>
            <p className="text-xs text-[#78716C] mb-4">
              Exact per-order percentage drag and fixed renewal/processing costs.
            </p>
            <EconomicsNumberField
              label="Listing / Renewal Fee"
              fieldKey="etsyListingFee"
              value={draft.etsyListingFee}
              step="0.05"
              prefix="$"
              provenance={provOf('etsyListingFee')}
              onChange={(v) => updateField('etsyListingFee', v)}
              onProvenanceChange={(p) => updateProvenance('etsyListingFee', p)}
            />
            <EconomicsNumberField
              label="Etsy Transaction Fee"
              fieldKey="etsyTransactionRate"
              value={draft.etsyTransactionRate}
              step="0.1"
              asPercent
              suffix="%"
              provenance={provOf('etsyTransactionRate')}
              onChange={(v) => updateField('etsyTransactionRate', v)}
              onProvenanceChange={(p) => updateProvenance('etsyTransactionRate', p)}
            />
            <EconomicsNumberField
              label="Payment Processing Rate"
              fieldKey="etsyPaymentRate"
              value={draft.etsyPaymentRate}
              step="0.1"
              asPercent
              suffix="%"
              hint="3.0% for US Etsy Payments; adjust to your country's Etsy Payments rate"
              provenance={provOf('etsyPaymentRate')}
              onChange={(v) => updateField('etsyPaymentRate', v)}
              onProvenanceChange={(p) => updateProvenance('etsyPaymentRate', p)}
            />
            <EconomicsNumberField
              label="Payment Fixed Fee"
              fieldKey="etsyPaymentFixed"
              value={draft.etsyPaymentFixed}
              step="0.05"
              prefix="$"
              provenance={provOf('etsyPaymentFixed')}
              onChange={(v) => updateField('etsyPaymentFixed', v)}
              onProvenanceChange={(p) => updateProvenance('etsyPaymentFixed', p)}
            />
            <EconomicsNumberField
              label="Regulatory Operating Fee"
              fieldKey="etsyRegulatoryRate"
              value={draft.etsyRegulatoryRate}
              step="0.1"
              asPercent
              suffix="%"
              provenance={provOf('etsyRegulatoryRate')}
              onChange={(v) => updateField('etsyRegulatoryRate', v)}
              onProvenanceChange={(p) => updateProvenance('etsyRegulatoryRate', p)}
            />
            <EconomicsNumberField
              label="Currency Conversion (FX) Fee"
              fieldKey="etsyFxRate"
              value={draft.etsyFxRate}
              step="0.1"
              asPercent
              suffix="%"
              provenance={provOf('etsyFxRate')}
              onChange={(v) => updateField('etsyFxRate', v)}
              onProvenanceChange={(p) => updateProvenance('etsyFxRate', p)}
            />
            <EconomicsNumberField
              label="Offsite Ads Order Share"
              fieldKey="offsiteAdsShare"
              value={draft.offsiteAdsShare}
              step="1"
              asPercent
              suffix="%"
              provenance={provOf('offsiteAdsShare')}
              onChange={(v) => updateField('offsiteAdsShare', v)}
              onProvenanceChange={(p) => updateProvenance('offsiteAdsShare', p)}
            />
            <EconomicsNumberField
              label="Offsite Ads Fee Rate"
              fieldKey="offsiteAdsRate"
              value={draft.offsiteAdsRate}
              step="1"
              asPercent
              suffix="%"
              hint="15% under $10k annual Etsy revenue; 12% above $10k"
              provenance={provOf('offsiteAdsRate')}
              onChange={(v) => updateField('offsiteAdsRate', v)}
              onProvenanceChange={(p) => updateProvenance('offsiteAdsRate', p)}
            />
          </section>

          {/* Section 3: Pricing, Reserves & Labor */}
          <section className="bg-white border border-[#E7E5E4] rounded-xl p-6">
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917] mb-1">
              03. Pricing, Reserves, Cannibalization &amp; Studio Labor Rates
            </h2>
            <p className="text-xs text-[#78716C] mb-4">
              Used to compute true unit contribution, owner opportunity cost, and paid build cash.
            </p>
            <EconomicsNumberField
              label="Default List Price"
              fieldKey="defaultPrice"
              value={draft.defaultPrice}
              step="0.25"
              prefix="$"
              provenance={provOf('defaultPrice')}
              onChange={(v) => updateField('defaultPrice', v)}
              onProvenanceChange={(p) => updateProvenance('defaultPrice', p)}
            />
            <EconomicsNumberField
              label="Average Promotional Discount"
              fieldKey="defaultDiscountRate"
              value={draft.defaultDiscountRate}
              step="1"
              asPercent
              suffix="%"
              provenance={provOf('defaultDiscountRate')}
              onChange={(v) => updateField('defaultDiscountRate', v)}
              onProvenanceChange={(p) => updateProvenance('defaultDiscountRate', p)}
            />
            <EconomicsNumberField
              label="Refund / Chargeback Loss Rate"
              fieldKey="refundLossRate"
              value={draft.refundLossRate}
              step="0.5"
              asPercent
              suffix="%"
              provenance={provOf('refundLossRate')}
              onChange={(v) => updateField('refundLossRate', v)}
              onProvenanceChange={(p) => updateProvenance('refundLossRate', p)}
            />
            <EconomicsNumberField
              label="Tax / Withholding Reserve Rate"
              fieldKey="taxReserveRate"
              value={draft.taxReserveRate}
              step="0.5"
              asPercent
              suffix="%"
              provenance={provOf('taxReserveRate')}
              onChange={(v) => updateField('taxReserveRate', v)}
              onProvenanceChange={(p) => updateProvenance('taxReserveRate', p)}
            />
            <EconomicsNumberField
              label="Cannibalization Displaced Share"
              fieldKey="cannibalizationShare"
              value={draft.cannibalizationShare}
              step="1"
              asPercent
              suffix="%"
              provenance={provOf('cannibalizationShare')}
              onChange={(v) => updateField('cannibalizationShare', v)}
              onProvenanceChange={(p) => updateProvenance('cannibalizationShare', p)}
            />
            <EconomicsNumberField
              label="Displaced Catalog Unit Margin"
              fieldKey="displacedLostMargin"
              value={draft.displacedLostMargin}
              step="0.25"
              prefix="$"
              provenance={provOf('displacedLostMargin')}
              onChange={(v) => updateField('displacedLostMargin', v)}
              onProvenanceChange={(p) => updateProvenance('displacedLostMargin', p)}
            />
            <EconomicsNumberField
              label="Owner Hourly Opportunity Rate"
              fieldKey="ownerHourlyRate"
              value={draft.ownerHourlyRate}
              step="1"
              prefix="$"
              provenance={provOf('ownerHourlyRate')}
              onChange={(v) => updateField('ownerHourlyRate', v)}
              onProvenanceChange={(p) => updateProvenance('ownerHourlyRate', p)}
            />
            <EconomicsNumberField
              label="VA Hourly Paid Rate"
              fieldKey="vaHourlyRate"
              value={draft.vaHourlyRate}
              step="0.5"
              prefix="$"
              provenance={provOf('vaHourlyRate')}
              onChange={(v) => updateField('vaHourlyRate', v)}
              onProvenanceChange={(p) => updateProvenance('vaHourlyRate', p)}
            />
            <EconomicsNumberField
              label="Independent QA Hourly Paid Rate"
              fieldKey="qaHourlyRate"
              value={draft.qaHourlyRate}
              step="0.5"
              prefix="$"
              provenance={provOf('qaHourlyRate')}
              onChange={(v) => updateField('qaHourlyRate', v)}
              onProvenanceChange={(p) => updateProvenance('qaHourlyRate', p)}
            />
          </section>
        </div>

        {/* Right Column: Live Deterministic Simulator */}
        <aside className="@[760px]:col-span-5 bg-white border border-[#E7E5E4] rounded-xl p-6 @[760px]:sticky @[760px]:top-20 space-y-5 min-w-0">
          <div>
            <p className="text-xs font-medium text-[#B8421B] mb-1">Live Rational Preview</p>
            <h2 className="font-editorial text-lg font-semibold text-[#1C1917]">
              Unit Economics &amp; Budget Check
            </h2>
            <p className="text-xs text-[#78716C] mt-0.5">
              Adjust test volume and hours below to preview how your Studio Economics profile scores a new listing.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-[#E7E5E4]">
            <label className="text-xs text-[#57534E]">
              List Price ($)
              <input
                type="number"
                step="0.25"
                min={0.5}
                value={samplePrice}
                onChange={(e) => setSamplePrice(Math.max(0.5, parseFloat(e.target.value) || 0.5))}
                className="mt-1 w-full bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2 py-1.5 font-mono tabular-nums text-sm text-[#1C1917]"
              />
            </label>
            <label className="text-xs text-[#57534E]">
              Visits / Mo
              <input
                type="number"
                step="10"
                min={10}
                value={sampleVisits}
                onChange={(e) => setSampleVisits(Math.max(10, parseInt(e.target.value, 10) || 10))}
                className="mt-1 w-full bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2 py-1.5 font-mono tabular-nums text-sm text-[#1C1917]"
              />
            </label>
            <label className="text-xs text-[#57534E]">
              Conv. (%)
              <input
                type="number"
                step="0.25"
                min={0.2}
                value={sampleConvPct}
                onChange={(e) => setSampleConvPct(Math.max(0.2, parseFloat(e.target.value) || 0.2))}
                className="mt-1 w-full bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2 py-1.5 font-mono tabular-nums text-sm text-[#1C1917]"
              />
            </label>
            <label className="text-xs text-[#57534E]">
              Owner Hrs
              <input
                type="number"
                step="0.5"
                min={0}
                value={sampleOwnerH}
                onChange={(e) => setSampleOwnerH(Math.max(0, parseFloat(e.target.value) || 0))}
                className="mt-1 w-full bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2 py-1.5 font-mono tabular-nums text-sm text-[#1C1917]"
              />
            </label>
            <label className="text-xs text-[#57534E]">
              VA Hrs
              <input
                type="number"
                step="0.5"
                min={0}
                value={sampleVaH}
                onChange={(e) => setSampleVaH(Math.max(0, parseFloat(e.target.value) || 0))}
                className="mt-1 w-full bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2 py-1.5 font-mono tabular-nums text-sm text-[#1C1917]"
              />
            </label>
            <label className="text-xs text-[#57534E]">
              QA Hrs
              <input
                type="number"
                step="0.5"
                min={0}
                value={sampleQaH}
                onChange={(e) => setSampleQaH(Math.max(0, parseFloat(e.target.value) || 0))}
                className="mt-1 w-full bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg px-2 py-1.5 font-mono tabular-nums text-sm text-[#1C1917]"
              />
            </label>
          </div>

          {preview.error || !preview.result || !preview.stress || !preview.budget ? (
            <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
              {preview.error || 'Unable to compute preview.'}
            </p>
          ) : (
            <div className="space-y-4 pt-2 border-t border-[#E7E5E4]">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg p-3">
                  <p className="text-xs text-[#78716C]">Unit Contribution</p>
                  <p
                    className={`font-mono tabular-nums text-xl font-semibold mt-0.5 ${
                      preview.result.scenarios.base.viable_unit ? 'text-[#1C1917]' : 'text-red-700'
                    }`}
                  >
                    ${preview.result.scenarios.base.unit_contribution.toFixed(2)}
                  </p>
                  <p className="text-xs text-[#57534E] font-mono tabular-nums">
                    {preview.result.scenarios.base.margin_pct !== null
                      ? `${preview.result.scenarios.base.margin_pct}% margin`
                      : '—'}
                  </p>
                </div>
                <div className="bg-[#FAF8F5] border border-[#E7E5E4] rounded-lg p-3">
                  <p className="text-xs text-[#78716C]">
                    {draft.decisionHorizonMonths}-Mo Base Profit
                  </p>
                  <p
                    className={`font-mono tabular-nums text-xl font-semibold mt-0.5 ${
                      preview.result.scenarios.base.horizon_profit >= 0
                        ? 'text-emerald-700'
                        : 'text-red-700'
                    }`}
                  >
                    {preview.result.scenarios.base.horizon_profit >= 0 ? '+' : '-'}$
                    {Math.abs(preview.result.scenarios.base.horizon_profit).toFixed(2)}
                  </p>
                  <p className="text-xs text-[#57534E] font-mono tabular-nums">
                    Break-even: {preview.result.scenarios.base.break_even_orders ?? '∞'} orders
                  </p>
                </div>
              </div>

              <div className="text-xs space-y-2 divide-y divide-[#E7E5E4]">
                <div className="flex justify-between pt-1">
                  <span className="text-[#57534E]">Realized Price (after discount)</span>
                  <span className="font-mono tabular-nums font-medium text-[#1C1917]">
                    ${preview.result.scenarios.base.realized_price.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">Percentage Drag / Fixed Per-Order</span>
                  <span className="font-mono tabular-nums text-[#1C1917]">
                    {(preview.result.scenarios.base.percentage_drag * 100).toFixed(2)}% · $
                    {preview.result.scenarios.base.fixed_per_order.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">
                    Orders / Mo for ${draft.monthlyContributionTarget}/mo Target
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-[#1C1917]">
                    {preview.result.scenarios.base.monthly_orders_for_target ?? '—'} orders/mo
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">Minimum Viable List Price</span>
                  <span className="font-mono tabular-nums text-[#1C1917]">
                    {preview.result.scenarios.base.minimum_list_price !== null
                      ? `$${preview.result.scenarios.base.minimum_list_price.toFixed(2)}`
                      : '—'}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">Combined Build Hours vs. Cap</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      preview.budget.hoursExceeded ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    {preview.budget.combinedHours}h / {preview.budget.maxHoursBudget}h
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">Cash Setup (Listing + Paid VA/QA)</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      preview.budget.cashExceeded ? 'text-red-700' : 'text-emerald-700'
                    }`}
                  >
                    ${preview.result.cash_setup.toFixed(2)} / ${preview.budget.maxCashBudget.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">Owner Opportunity Time Cost</span>
                  <span className="font-mono tabular-nums text-[#1C1917]">
                    ${preview.result.owner_time_cost.toFixed(2)} (Total build $
                    {preview.result.scenarios.base.build_cost.toFixed(2)})
                  </span>
                </div>
                <div className="flex justify-between pt-2">
                  <span className="text-[#57534E]">Stress: Conversion Cut in Half</span>
                  <span
                    className={`font-mono tabular-nums font-medium ${
                      preview.stress.conversion_half.horizon_profit >= 0
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {preview.stress.conversion_half.horizon_profit >= 0 ? '+' : '-'}$
                    {Math.abs(preview.stress.conversion_half.horizon_profit).toFixed(2)}
                  </span>
                </div>
              </div>

              {!preview.budget.withinBudget && (
                <div className="bg-red-50 border border-red-200 rounded-lg p-3 text-xs text-red-800 space-y-1">
                  <p className="font-semibold">Combined Budget Cap Exceeded</p>
                  {preview.budget.breachReasons.map((r, i) => (
                    <p key={i}>{r}</p>
                  ))}
                </div>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

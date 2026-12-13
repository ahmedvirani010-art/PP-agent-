import {
  type EtsyReviewReport,
  type PerfectScoreStep,
  type ReviewFinding,
  type V4ImprovementStep,
} from '../types/phonics';
import { buildEvidenceBasedImprovementPlan, getReportScoreDisplay } from './etsyV4Engine';

export interface ReconciledFinding extends ReviewFinding {
  pointImpact: number;
  howToReachPerfect: string;
}

export interface ReconciledRoadmapStep extends PerfectScoreStep {
  cumulativeScoreAfter: number;
}

export interface ReconciledScoring {
  isComplete: boolean;
  overallScore: number | null;
  primaryScoreLabel: string;
  secondaryScoreLabel: string;
  pointsToPerfect: number | null;
  findings: ReconciledFinding[];
  roadmap: ReconciledRoadmapStep[];
  improvementPlan: V4ImprovementStep[];
  deductionsByPillar: Record<'SEO' | 'EDUCATIONAL' | 'CONVERSION' | 'VISUAL', number>;
}

const SEVERITY_ORDER: Record<'CRITICAL' | 'MAJOR' | 'MINOR', number> = {
  CRITICAL: 0,
  MAJOR: 1,
  MINOR: 2,
};

/**
 * Reconciles findings and builds an evidence-based improvement plan without
 * extrapolating incomplete v4 audits to 100/100 or synthesizing fake point deductions.
 */
export function reconcileReportScoring(report: EtsyReviewReport): ReconciledScoring {
  const display = getReportScoreDisplay(report);
  const overallScore = display.numericScore100;
  const pointsToPerfect = overallScore !== null ? Math.max(0, 100 - overallScore) : null;

  const rawFindings = Array.isArray(report.findings) ? report.findings : [];
  const findings: ReconciledFinding[] = [...rawFindings]
    .sort((a, b) => (SEVERITY_ORDER[a.severity] ?? 2) - (SEVERITY_ORDER[b.severity] ?? 2))
    .map((f) => ({
      ...f,
      pointImpact:
        typeof f.pointImpact === 'number' && Number.isFinite(f.pointImpact) && f.pointImpact >= 0
          ? Math.round(f.pointImpact)
          : 0,
      howToReachPerfect:
        (typeof f.howToReachPerfect === 'string' && f.howToReachPerfect.trim()) ||
        f.fixAction ||
        'Resolve this finding using the evidence-grounded listing recommendations.',
    }));

  const deductionsByPillar: Record<'SEO' | 'EDUCATIONAL' | 'CONVERSION' | 'VISUAL', number> = {
    SEO: 0,
    EDUCATIONAL: 0,
    CONVERSION: 0,
    VISUAL: 0,
  };
  for (const f of findings) {
    if (f.pillar in deductionsByPillar) {
      deductionsByPillar[f.pillar] += f.pointImpact;
    }
  }

  // Prefer v4 evidence-based improvement plan; build deterministically if missing
  const improvementPlan: V4ImprovementStep[] =
    Array.isArray(report.v4?.improvementPlan) && report.v4!.improvementPlan!.length > 0
      ? report.v4!.improvementPlan!
      : buildEvidenceBasedImprovementPlan({
          findings,
          criteria: report.v4?.rubricScores?.criteria ?? [],
          policyIssues: report.v4?.policyReadiness?.issues ?? [],
          policyUnresolved: report.v4?.policyReadiness?.unresolved ?? [],
          rawViolations: report.v4?.rawValidationViolations ?? [],
        });

  // Backwards-compatible legacy roadmap array only when report is complete and legacy steps exist
  const roadmap: ReconciledRoadmapStep[] =
    display.isComplete &&
    overallScore !== null &&
    Array.isArray(report.perfectScoreRoadmap) &&
    report.perfectScoreRoadmap.length > 0
      ? report.perfectScoreRoadmap.map((s, idx) => ({
          stepOrder: idx + 1,
          pillar: s.pillar,
          actionTitle: s.actionTitle,
          pointsRecovered: Math.max(0, Math.round(Number(s.pointsRecovered) || 0)),
          exactSteps: s.exactSteps,
          cumulativeScoreAfter: Math.min(100, overallScore),
        }))
      : [];

  return {
    isComplete: display.isComplete,
    overallScore,
    primaryScoreLabel: display.primaryLabel,
    secondaryScoreLabel: display.secondaryLabel,
    pointsToPerfect,
    findings,
    roadmap,
    improvementPlan,
    deductionsByPillar,
  };
}

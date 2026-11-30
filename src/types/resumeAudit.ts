export type AuditProcessingStatus =
  | 'uploaded'
  | 'processing'
  | 'analysing'
  | 'generating_report'
  | 'completed'
  | 'failed';

export type ExperienceLevelOption =
  | 'auto'
  | 'fresher'
  | 'student'
  | 'intern'
  | 'entry'
  | 'mid'
  | 'senior'
  | 'experienced';

export interface ReadinessThresholds {
  highlyCompetitiveMin: number;
  competitiveMin: number;
  developingMin: number;
}

export const DEFAULT_READINESS_THRESHOLDS: ReadinessThresholds = {
  highlyCompetitiveMin: 85,
  competitiveMin: 70,
  developingMin: 50,
};

export type ReadinessTier =
  | 'Highly Competitive'
  | 'Competitive'
  | 'Developing'
  | 'Needs Significant Improvement';

export const EXPERIENCE_LEVEL_OPTIONS: {
  value: ExperienceLevelOption;
  label: string;
}[] = [
  { value: 'auto', label: 'Auto-detect from resume' },
  { value: 'student', label: 'Student' },
  { value: 'fresher', label: 'Fresher / Recent Graduate' },
  { value: 'intern', label: 'Intern' },
  { value: 'entry', label: 'Entry-level (0–2 yrs)' },
  { value: 'mid', label: 'Mid-level (2–5 yrs)' },
  { value: 'senior', label: 'Senior (5–9 yrs)' },
  { value: 'experienced', label: 'Lead / Principal / Experienced (9+ yrs)' },
];

export interface AuditUserTargets {
  targetRole: string;
  targetIndustry: string;
  targetExperienceLevel: ExperienceLevelOption;
  targetCountry: string;
  portfolioUrl: string;
}

export interface ExtractedEmploymentEntry {
  role: string;
  company: string;
  duration: string;
  location: string;
  highlights: string[];
}

export interface ExtractedProjectEntry {
  title: string;
  role: string;
  duration: string;
  summary: string;
  outcomes: string[];
}

export interface ExtractedEducationEntry {
  degree: string;
  institution: string;
  year: string;
  details: string;
}

export interface ExtractedResumeProfile {
  fullName: string;
  email: string;
  phoneNumber: string;
  location: string;
  linkedinProfile: string;
  portfolioUrl: string;
  professionalHeadline: string;
  professionalSummary: string;
  totalExperience: string;
  inferredExperienceLevel: string;
  inferredProfession: string;
  employmentHistory: ExtractedEmploymentEntry[];
  previousCompanies: string[];
  jobTitles: string[];
  responsibilities: string[];
  projects: ExtractedProjectEntry[];
  skills: string[];
  toolsAndTechnologies: string[];
  educationalQualifications: ExtractedEducationEntry[];
  certifications: string[];
  achievements: string[];
  measurableResults: string[];
  extractionNotes: {
    isScannedPdf: boolean;
    detectedLanguage: string;
    extractionConfidence: 'High' | 'Moderate' | 'Partial';
    limitations: string[];
  };
}

export type ScoringDimensionKey =
  | 'positioning'
  | 'experienceOwnership'
  | 'impactMetrics'
  | 'uxProductEvidence'
  | 'atsKeywords'
  | 'writingQuality'
  | 'structurePresentation';

export interface DimensionDefinition {
  key: ScoringDimensionKey;
  label: string;
  maxScore: number;
  description: string;
}

export const SCORING_DIMENSION_RUBRIC: DimensionDefinition[] = [
  {
    key: 'positioning',
    label: 'Professional Positioning',
    maxScore: 15,
    description: 'Clear role focus, career narrative, and domain identity.',
  },
  {
    key: 'experienceOwnership',
    label: 'Experience & Ownership',
    maxScore: 20,
    description: 'Scope of work, autonomy, and demonstrated project ownership.',
  },
  {
    key: 'impactMetrics',
    label: 'Impact & Metrics',
    maxScore: 20,
    description: 'Measurable outcomes, KPIs, and verified work results.',
  },
  {
    key: 'uxProductEvidence',
    label: 'UX/Product Evidence',
    maxScore: 15,
    description: 'Proof of craft, process, workflows, and domain execution.',
  },
  {
    key: 'atsKeywords',
    label: 'ATS & Keywords',
    maxScore: 10,
    description: 'Readability, standard section parsing, and keyword placement.',
  },
  {
    key: 'writingQuality',
    label: 'Writing Quality',
    maxScore: 10,
    description: 'Clarity, action verbs, specificity, and bullet sentence structure.',
  },
  {
    key: 'structurePresentation',
    label: 'Structure & Presentation',
    maxScore: 10,
    description: 'Layout order, scannability, hierarchy, and visual flow.',
  },
];

export interface DimensionScoreItem {
  key: ScoringDimensionKey;
  label: string;
  score: number;
  maxScore: number;
  summaryLine: string;
  explanation: string;
  supportingEvidence: string[];
  identifiedWeaknesses: string[];
  recommendations: string[];
}

export type StrengthRating = 'STRONG' | 'MODERATE' | 'LIMITED' | 'WEAK';
export type MetricPresence = 'Found in Resume' | 'Qualitatively Described' | 'Not Mentioned';
export type DiagnosticStatus = 'GOOD' | 'NEEDS WORK' | 'GAP';
export type TierFitLevel = 'VERY STRONG' | 'STRONG' | 'MODERATE' | 'STRETCH';
export type ReadinessGapStatus = 'Ready' | 'Minor' | 'Gap';

export interface AuditReportContent {
  page1Overview: {
    topStrengths: string[];
    topAreasToImprove: string[];
    keyTakeaway: string;
  };
  page2RecruiterView: {
    whatIsClear: string[];
    needsExplanation: string[];
    whatIsMissing: string[];
    firstImpression: {
      profile: string;
      strength: string;
      mainQuestion: string;
    };
    recruiterPerspective: string;
  };
  page3Positioning: {
    currentPositioning: string;
    recommendedPositioning: string;
    recommendedRoleBanner: string;
    bannerHighlightSkills: string[];
    positioningGap: string;
    skillCategories: {
      coreSkills: string[];
      tools: string[];
      softSkills: string[];
      industryKeywords: string[];
    };
    recommendedHeadlines: string[];
    positioningImprovementAdvice: string;
  };
  page4ExperienceImpact: {
    experienceTable: Array<{
      roleCompany: string;
      responsibility: StrengthRating;
      ownership: StrengthRating;
      scale: StrengthRating;
      result: StrengthRating;
      metric: StrengthRating;
      evidenceNote: string;
    }>;
    whatExperienceShows: string[];
    whatIsNotClear: string[];
    impactCheck: Array<{
      area: 'UX Impact' | 'Product Impact' | 'Business Impact' | 'Scale & Reach';
      status: MetricPresence;
      indicator: string;
      detail: string;
    }>;
  };
  page5BulletAudit: {
    examples: Array<{
      currentBullet: string;
      problem: string;
      betterVersion: string;
      whyItIsBetter: string;
    }>;
    insufficientBulletsNote: string;
  };
  page6ResultsBehindWork: {
    uxResults: string[];
    productResults: string[];
    businessResults: string[];
    scaleIndicators: string[];
    whereToFindInfo: Array<{
      source: string;
      guidance: string;
    }>;
    reminderNote: string;
  };
  page7AtsKeywords: {
    checks: Array<{
      criterion: string;
      status: DiagnosticStatus;
      detail: string;
    }>;
    missingKeywordsCritical: string[];
    mustHaveKeywords: Array<{
      keyword: string;
      status: 'Found' | 'Missing';
    }>;
    foundKeywords: string[];
    integrationRuleAndExample: string;
  };
  page8WritingQuality: {
    checks: Array<{
      dimension: string;
      status: DiagnosticStatus;
      detail: string;
    }>;
    spellingAudit: {
      statusLabel: string;
      cleanLexiconPass: boolean;
      lexiconSummary: string;
      taxonomySummary: string;
      typoRiskText: string;
      defectsFound: Array<{
        original: string;
        correction: string;
        context: string;
      }>;
    };
    actionVerbUpgrades: Array<{
      weakVerb: string;
      strongerAlternatives: string;
    }>;
    beforeAfterExamples: Array<{
      before: string;
      after: string;
    }>;
    writingRule: string;
  };
  page9CareerMap: {
    disclaimer: string;
    candidateSkillset: {
      primarySkillsLabel: string;
      primarySkills: string[];
      domainToolsLabel: string;
      domainTools: string[];
    };
    companyTiers: Array<{
      tier: string;
      companyType: string;
      fitLevel: TierFitLevel;
      mainRequirement: string;
      reason: string;
    }>;
    targetRoles: {
      priorityTargets: string[];
      stretchTargets: string[];
      experimentalTargets: string[];
    };
  };
  page10MarketReadiness: {
    subtitle: string;
    readinessTable: Array<{
      area: string;
      companiesLookFor: string;
      currentProfile: string;
      gapStatus: ReadinessGapStatus;
    }>;
    readyNow: string[];
    needsMoreWork: string[];
    mostSuitableRoles: string[];
  };
  page11ActionPlan: {
    stages: Array<{
      stageNumber: number;
      title: 'POSITIONING' | 'EXPERIENCE' | 'RESULTS' | 'FINAL REVIEW';
      actionText: string;
      bullets: string[];
    }>;
    top5Actions: Array<{
      rank: number;
      title: string;
      actionDetail: string;
    }>;
    finalTakeaway: string;
  };
}

export interface AuditLogEntry {
  at: string;
  event: string;
  detail: string;
}

export interface ResumeAuditRecord {
  id: string;
  ownerUid: string;
  reportId: string;
  candidateName: string;
  fileName: string;
  fileSizeBytes: number;
  filePageCount: number;
  status: AuditProcessingStatus;
  errorMessage?: string;
  targets: AuditUserTargets;
  resolvedTargetRole: string;
  isTargetRoleAiInferred: boolean;
  thresholds: ReadinessThresholds;
  overallScore: number;
  readinessTier: ReadinessTier;
  dimensions: DimensionScoreItem[];
  extractedProfile: ExtractedResumeProfile;
  report: AuditReportContent;
  downloadCount: number;
  retentionDays: number;
  auditLog: AuditLogEntry[];
  createdAt: string;
  updatedAt: string;
}

export function normalizeThresholds(
  input?: Partial<ReadinessThresholds> | null
): ReadinessThresholds {
  const developing = Math.max(
    10,
    Math.min(75, Math.round(Number(input?.developingMin ?? 50)))
  );
  const competitive = Math.max(
    developing + 5,
    Math.min(90, Math.round(Number(input?.competitiveMin ?? 70)))
  );
  const highlyCompetitive = Math.max(
    competitive + 5,
    Math.min(98, Math.round(Number(input?.highlyCompetitiveMin ?? 85)))
  );
  return {
    highlyCompetitiveMin: highlyCompetitive,
    competitiveMin: competitive,
    developingMin: developing,
  };
}

export function computeOverallScore(dimensions: DimensionScoreItem[]): number {
  const total = dimensions.reduce((sum, d) => {
    const clamped = Math.max(0, Math.min(d.maxScore, Math.round(d.score)));
    return sum + clamped;
  }, 0);
  return Math.max(0, Math.min(100, total));
}

export function classifyReadinessTier(
  overallScore: number,
  thresholds: ReadinessThresholds = DEFAULT_READINESS_THRESHOLDS
): ReadinessTier {
  if (overallScore >= thresholds.highlyCompetitiveMin) return 'Highly Competitive';
  if (overallScore >= thresholds.competitiveMin) return 'Competitive';
  if (overallScore >= thresholds.developingMin) return 'Developing';
  return 'Needs Significant Improvement';
}

export function generateAuditReportId(date = new Date()): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 8; i += 1) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `UXD-${y}${m}${d}-${suffix}`;
}

import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FileText,
  History,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import {
  DiagnosticStatus,
  MetricPresence,
  ReadinessGapStatus,
  ResumeAuditRecord,
  StrengthRating,
  TierFitLevel,
} from '../../types/resumeAudit';

interface ResumeAuditReportViewerProps {
  audit: ResumeAuditRecord;
  onBack: () => void;
  onPreviewPdf: (audit: ResumeAuditRecord) => void;
  onDownloadPdf: (audit: ResumeAuditRecord) => void;
  onEditAndRegenerate: (audit: ResumeAuditRecord) => void;
  onChangeRetention: (audit: ResumeAuditRecord, retentionDays: number) => void;
}

const PAGE_NAV = [
  { id: 'audit-page-1', num: '01', label: 'Audit Overview' },
  { id: 'audit-page-2', num: '02', label: 'Recruiter View' },
  { id: 'audit-page-3', num: '03', label: 'Positioning' },
  { id: 'audit-page-4', num: '04', label: 'Experience & Impact' },
  { id: 'audit-page-5', num: '05', label: 'Bullet Audit' },
  { id: 'audit-page-6', num: '06', label: 'Find Results' },
  { id: 'audit-page-7', num: '07', label: 'ATS & Keywords' },
  { id: 'audit-page-8', num: '08', label: 'Writing Quality' },
  { id: 'audit-page-9', num: '09', label: 'Career Map' },
  { id: 'audit-page-10', num: '10', label: 'Market Readiness' },
  { id: 'audit-page-11', num: '11', label: 'Action Plan' },
];

function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function strengthTextClass(r: StrengthRating): string {
  if (r === 'STRONG') return 'text-[#15803D] dark:text-[#4ADE80]';
  if (r === 'MODERATE') return 'text-[#EA5A29]';
  if (r === 'LIMITED') return 'text-[#B45309] dark:text-[#FCD34D]';
  return 'text-[#DC2626] dark:text-[#F87171]';
}

function diagnosticTextClass(s: DiagnosticStatus): string {
  if (s === 'GOOD') return 'text-[#15803D] dark:text-[#4ADE80]';
  if (s === 'NEEDS WORK') return 'text-[#B45309] dark:text-[#FCD34D]';
  return 'text-[#DC2626] dark:text-[#F87171]';
}

function metricTextClass(s: MetricPresence): string {
  if (s === 'Found in Resume') return 'text-[#15803D] dark:text-[#4ADE80]';
  if (s === 'Qualitatively Described') return 'text-[#B45309] dark:text-[#FCD34D]';
  return 'text-[#DC2626] dark:text-[#F87171]';
}

function fitTextClass(s: TierFitLevel): string {
  if (s === 'VERY STRONG' || s === 'STRONG') return 'text-[#15803D] dark:text-[#4ADE80]';
  if (s === 'MODERATE') return 'text-[#EA5A29]';
  return 'text-[#B45309] dark:text-[#FCD34D]';
}

function gapTextClass(s: ReadinessGapStatus): string {
  if (s === 'Ready') return 'text-[#15803D] dark:text-[#4ADE80]';
  if (s === 'Minor') return 'text-[#B45309] dark:text-[#FCD34D]';
  return 'text-[#DC2626] dark:text-[#F87171]';
}

function PageCardHeader({
  pageNumber,
  title,
  subtitle,
}: {
  pageNumber: string;
  title: string;
  subtitle?: string;
}) {
  return (
    <div className="pb-4 mb-5 border-b border-[#E7E5E2] dark:border-[#2E2C29] flex items-start justify-between gap-4">
      <div className="flex items-start gap-3.5">
        <span className="w-8 h-8 rounded-[8px] bg-[#EA5A29] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
          {pageNumber}
        </span>
        <div>
          <h3 className="text-[16px] sm:text-[18px] font-semibold tracking-[-0.015em] text-[#191819] dark:text-[#F5F4F2]">
            {title}
          </h3>
          {subtitle && (
            <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-0.5 leading-relaxed">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      <span className="text-[11px] font-mono font-medium text-[#A09E9B] whitespace-nowrap shrink-0 tabular-nums">
        PAGE {Number(pageNumber)} OF 11
      </span>
    </div>
  );
}

export function ResumeAuditReportViewer({
  audit,
  onBack,
  onPreviewPdf,
  onDownloadPdf,
  onEditAndRegenerate,
  onChangeRetention,
}: ResumeAuditReportViewerProps) {
  const [expandedDimKey, setExpandedDimKey] = useState<string | null>(
    audit.dimensions[0]?.key ?? null
  );
  const [showAuditTrail, setShowAuditTrail] = useState(false);

  const { report, dimensions, extractedProfile } = audit;
  const posDim = dimensions.find((d) => d.key === 'positioning');
  const impDim = dimensions.find((d) => d.key === 'impactMetrics');

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Top Sticky Action Bar */}
      <div className="px-4 sm:px-6 py-3 bg-white dark:bg-[#1F1E1C] border-b border-[#E7E5E2] dark:border-[#2E2C29] flex flex-wrap items-center justify-between gap-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Audits</span>
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2] truncate">
                {audit.candidateName}
              </h2>
              <span className="text-xs font-mono font-semibold text-[#EA5A29] tabular-nums shrink-0">
                {audit.overallScore}/100
              </span>
            </div>
            <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] truncate font-mono tabular-nums">
              {audit.reportId} · {audit.readinessTier} · {audit.resolvedTargetRole}
              {audit.isTargetRoleAiInferred ? ' (AI-recommended)' : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="hidden xl:flex items-center gap-1.5 text-xs text-[#6B6B6B] dark:text-[#A8A49E] mr-1">
            <Clock className="w-3.5 h-3.5" />
            <span>Retention:</span>
            <select
              value={String(audit.retentionDays)}
              onChange={(e) => onChangeRetention(audit, Number(e.target.value))}
              aria-label="Report retention period"
              className="h-8 px-2 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
            >
              <option value="30">30 days</option>
              <option value="90">90 days</option>
              <option value="180">180 days</option>
              <option value="365">365 days</option>
              <option value="0">Keep until deleted</option>
            </select>
          </div>

          <button
            type="button"
            onClick={() => setShowAuditTrail((v) => !v)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs font-medium text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-[#6B6B6B] dark:text-[#A8A49E]" />
            <span className="hidden sm:inline">Activity ({audit.downloadCount} downloads)</span>
            <span className="sm:hidden">Log</span>
          </button>

          <button
            type="button"
            onClick={() => onEditAndRegenerate(audit)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs font-medium text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5 text-[#6B6B6B] dark:text-[#A8A49E]" />
            <span>Edit &amp; Regenerate</span>
          </button>

          <button
            type="button"
            onClick={() => onPreviewPdf(audit)}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-[#EA5A29]" />
            <span>Preview PDF</span>
          </button>

          <button
            type="button"
            onClick={() => onDownloadPdf(audit)}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download 11-Page PDF</span>
          </button>
        </div>
      </div>

      {showAuditTrail && (
        <div className="px-4 sm:px-6 py-3 bg-[#F8F7F5] dark:bg-[#1B1A18] border-b border-[#E7E5E2] dark:border-[#2E2C29] shrink-0">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#EA5A29]" />
              <span>Audit Activity &amp; Privacy Controls</span>
            </div>
            <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] font-mono tabular-nums">
              File: {audit.fileName} ({audit.filePageCount} pages) · Downloads: {audit.downloadCount}
            </div>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
            {(audit.auditLog ?? []).slice(-6).reverse().map((entry, idx) => (
              <div key={`${entry.at}-${idx}`} className="flex items-center gap-1.5">
                <span className="font-mono text-[11px] text-[#A09E9B] tabular-nums">
                  {formatDateTime(entry.at)}
                </span>
                <span className="font-medium text-[#191819] dark:text-[#F5F4F2]">
                  {entry.event}:
                </span>
                <span>{entry.detail}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Body: Left Page Rail + Scrollable 11-Page Document */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        <nav
          aria-label="Audit report pages"
          className="hidden lg:flex flex-col w-56 shrink-0 border-r border-[#E7E5E2] dark:border-[#2E2C29] bg-[#EEECE9] dark:bg-[#1B1A18] p-3 overflow-y-auto gap-0.5"
        >
          <div className="px-2.5 py-1.5 text-[11px] font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
            11-Page Report Sections
          </div>
          {PAGE_NAV.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => scrollToSection(p.id)}
              className="w-full px-2.5 py-2 rounded-[8px] text-left flex items-center gap-2.5 text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-white dark:hover:bg-[#1F1E1C] hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors"
            >
              <span className="font-mono text-[11px] text-[#EA5A29] font-semibold tabular-nums">
                {p.num}
              </span>
              <span className="truncate">{p.label}</span>
            </button>
          ))}
        </nav>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 bg-[#F8F7F5] dark:bg-[#141312]">
          <div className="max-w-5xl mx-auto space-y-6 pb-8">
            {/* PAGE 01 — RESUME AUDIT OVERVIEW */}
            <section
              id="audit-page-1"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 pb-5 border-b-2 border-[#191819] dark:border-[#3A3733]">
                <div>
                  <h1 className="text-[28px] sm:text-[30px] font-bold tracking-[-0.025em] leading-tight text-[#191819] dark:text-[#F5F4F2]">
                    {audit.candidateName}
                  </h1>
                  <div className="text-xs font-semibold tracking-wide text-[#EA5A29] mt-1">
                    RESUME AUDIT REPORT · UXD VAULT
                  </div>
                  <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1.5 font-mono tabular-nums">
                    {audit.reportId} · Generated {formatDate(audit.createdAt)} · Target:{' '}
                    {audit.resolvedTargetRole}
                    {audit.isTargetRoleAiInferred ? ' (AI-recommended positioning)' : ''}
                  </div>
                </div>

                <div className="flex items-center gap-3 shrink-0">
                  <div className="rounded-xl border border-[#DC2626]/25 bg-[#FEF2F2] dark:bg-[#DC2626]/10 px-4 py-2.5 text-center shrink-0">
                    <div className="text-[11px] font-bold tracking-wider text-[#DC2626] dark:text-[#F87171]">
                      CONFIDENTIAL
                    </div>
                    <div className="text-[10px] font-semibold text-[#DC2626]/85 dark:text-[#F87171]/85 mt-0.5">
                      STRICTLY PRIVATE &amp; PROPRIETARY
                    </div>
                    <div className="text-[10px] text-[#6B6B6B] dark:text-[#A8A49E]">
                      FOR CANDIDATE USE ONLY
                    </div>
                  </div>
                  <img
                    src="/assets/aistudio/image_9e6b3606.png"
                    alt="UXD Vault logo"
                    referrerPolicy="no-referrer"
                    className="w-14 h-14 rounded-xl object-cover border border-[#E7E5E2] dark:border-[#3A3733] shrink-0"
                  />
                </div>
              </div>

              {/* Executive KPIs */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 mt-5">
                <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-[11px] font-medium text-[#A09E9B] uppercase tracking-wide">
                    Overall Score
                  </div>
                  <div className="text-2xl font-bold text-[#EA5A29] mt-1 font-mono tabular-nums">
                    {audit.overallScore}
                    <span className="text-sm font-normal text-[#A09E9B]">/100</span>
                  </div>
                </div>
                <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-[11px] font-medium text-[#A09E9B] uppercase tracking-wide">
                    Readiness Tier
                  </div>
                  <div className="text-sm font-semibold text-[#191819] dark:text-[#F5F4F2] mt-2">
                    {audit.readinessTier}
                  </div>
                </div>
                <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-[11px] font-medium text-[#A09E9B] uppercase tracking-wide">
                    Positioning Score
                  </div>
                  <div className="text-2xl font-bold text-[#191819] dark:text-[#F5F4F2] mt-1 font-mono tabular-nums">
                    {posDim?.score ?? 0}
                    <span className="text-sm font-normal text-[#A09E9B]">
                      /{posDim?.maxScore ?? 15}
                    </span>
                  </div>
                </div>
                <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-[11px] font-medium text-[#A09E9B] uppercase tracking-wide">
                    Impact &amp; Metrics
                  </div>
                  <div className="text-2xl font-bold text-[#191819] dark:text-[#F5F4F2] mt-1 font-mono tabular-nums">
                    {impDim?.score ?? 0}
                    <span className="text-sm font-normal text-[#A09E9B]">
                      /{impDim?.maxScore ?? 20}
                    </span>
                  </div>
                </div>
              </div>

              {/* 7 Assessment Dimensions with interactive detailed evidence */}
              <div className="mt-6 rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] overflow-hidden">
                <div className="px-4 py-3 bg-[#F8F7F5] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29] flex items-center justify-between gap-3">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2]">
                    Seven-Dimension Scoring Breakdown (Click any dimension for evidence)
                  </span>
                  <span className="text-[11px] text-[#6B6B6B] dark:text-[#A8A49E]">
                    Evaluates resume quality &amp; presentation
                  </span>
                </div>

                <div className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29]">
                  {dimensions.map((dim) => {
                    const isOpen = expandedDimKey === dim.key;
                    const pct = dim.maxScore > 0 ? Math.round((dim.score / dim.maxScore) * 100) : 0;
                    const barColor =
                      pct >= 80
                        ? 'bg-[#15803D] dark:bg-[#4ADE80]'
                        : pct >= 60
                          ? 'bg-[#EA5A29]'
                          : pct >= 40
                            ? 'bg-[#B45309] dark:bg-[#FCD34D]'
                            : 'bg-[#DC2626] dark:bg-[#F87171]';

                    return (
                      <div key={dim.key} className="bg-white dark:bg-[#1F1E1C]">
                        <button
                          type="button"
                          onClick={() => setExpandedDimKey(isOpen ? null : dim.key)}
                          className="w-full px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-left hover:bg-[#FAF9F7] dark:hover:bg-[#282623]/60 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-[#A09E9B] shrink-0" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-[#A09E9B] shrink-0" />
                            )}
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                                {dim.label}
                              </div>
                              <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] truncate">
                                {dim.summaryLine}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0 pl-6 sm:pl-0">
                            <div className="w-32 h-2 rounded-full bg-[#EEECE9] dark:bg-[#282623] overflow-hidden">
                              <div
                                className={`h-full rounded-full ${barColor}`}
                                style={{ width: `${Math.max(4, pct)}%` }}
                              />
                            </div>
                            <span className="w-14 text-right font-mono text-xs font-bold text-[#191819] dark:text-[#F5F4F2] tabular-nums">
                              {dim.score} / {dim.maxScore}
                            </span>
                          </div>
                        </button>

                        {isOpen && (
                          <div className="px-4 pb-4 pt-1 sm:pl-10 space-y-3 border-t border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623]/50">
                            <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                              {dim.explanation}
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                              <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-1">
                                  Supporting Evidence
                                </div>
                                <ul className="space-y-1 text-xs text-[#6B6B6B] dark:text-[#A8A49E] list-disc pl-4">
                                  {(dim.supportingEvidence.length > 0
                                    ? dim.supportingEvidence
                                    : ['Insufficient explicit evidence in resume']
                                  ).map((item, i) => (
                                    <li key={i}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-1">
                                  Identified Weaknesses
                                </div>
                                <ul className="space-y-1 text-xs text-[#6B6B6B] dark:text-[#A8A49E] list-disc pl-4">
                                  {(dim.identifiedWeaknesses.length > 0
                                    ? dim.identifiedWeaknesses
                                    : ['No major weaknesses flagged']
                                  ).map((item, i) => (
                                    <li key={i}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                              <div>
                                <div className="text-[11px] font-semibold uppercase tracking-wide text-[#EA5A29] mb-1">
                                  Recommendations
                                </div>
                                <ul className="space-y-1 text-xs text-[#6B6B6B] dark:text-[#A8A49E] list-disc pl-4">
                                  {dim.recommendations.map((item, i) => (
                                    <li key={i}>{item}</li>
                                  ))}
                                </ul>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-5">
                <div className="rounded-xl border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-2">
                    Top Strengths
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4 leading-relaxed">
                    {report.page1Overview.topStrengths.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-2">
                    Top Areas to Improve
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4 leading-relaxed">
                    {report.page1Overview.topAreasToImprove.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1.5">
                  Key Takeaway
                </div>
                <p className="text-sm text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                  {report.page1Overview.keyTakeaway}
                </p>
              </div>
            </section>

            {/* PAGE 02 — HOW A RECRUITER MAY SEE THIS PROFILE */}
            <section
              id="audit-page-2"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="02"
                title="HOW A RECRUITER MAY SEE THIS PROFILE"
                subtitle="How hiring managers and technical recruiters interpret this profile during initial resume screening."
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-xl border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-2">
                    1. What Is Clear
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4 leading-relaxed">
                    {report.page2RecruiterView.whatIsClear.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-[#B45309]/20 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-2">
                    2. Needs Explanation
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4 leading-relaxed">
                    {report.page2RecruiterView.needsExplanation.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-xl border border-[#DC2626]/20 bg-[#FEF2F2] dark:bg-[#DC2626]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#DC2626] dark:text-[#F87171] mb-2">
                    3. What Is Missing
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4 leading-relaxed">
                    {report.page2RecruiterView.whatIsMissing.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-3">
                  First Impression
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] p-3">
                    <div className="text-[11px] font-semibold uppercase text-[#A09E9B] mb-1">
                      Profile
                    </div>
                    <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                      {report.page2RecruiterView.firstImpression.profile}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] p-3">
                    <div className="text-[11px] font-semibold uppercase text-[#A09E9B] mb-1">
                      Strength
                    </div>
                    <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                      {report.page2RecruiterView.firstImpression.strength}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] p-3">
                    <div className="text-[11px] font-semibold uppercase text-[#A09E9B] mb-1">
                      Main Question
                    </div>
                    <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                      {report.page2RecruiterView.firstImpression.mainQuestion}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-xl border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1.5">
                  Recruiter Perspective
                </div>
                <p className="text-sm text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                  {report.page2RecruiterView.recruiterPerspective}
                </p>
              </div>
            </section>

            {/* PAGE 03 — PROFESSIONAL POSITIONING */}
            <section
              id="audit-page-3"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="03"
                title="PROFESSIONAL POSITIONING"
                subtitle="Current vs recommended positioning, verified skill groupings, and grounded headline options."
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#A09E9B] mb-1.5">
                    Current Positioning
                  </div>
                  <p className="text-xs sm:text-sm text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                    {report.page3Positioning.currentPositioning}
                  </p>
                </div>

                <div className="rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1.5">
                    Recommended Positioning
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                    {report.page3Positioning.recommendedPositioning}
                  </p>
                  {report.page3Positioning.bannerHighlightSkills.length > 0 && (
                    <div className="mt-2.5 text-xs text-[#EA5A29]">
                      Focus pillars: {report.page3Positioning.bannerHighlightSkills.join(' · ')}
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-1">
                  Positioning Gap
                </div>
                <p className="text-xs sm:text-sm text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                  {report.page3Positioning.positioningGap}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
                {[
                  { title: 'Core Skills', list: report.page3Positioning.skillCategories.coreSkills },
                  { title: 'Tools', list: report.page3Positioning.skillCategories.tools },
                  { title: 'Soft Skills', list: report.page3Positioning.skillCategories.softSkills },
                  { title: 'Industry Keywords', list: report.page3Positioning.skillCategories.industryKeywords },
                ].map((grp) => (
                  <div
                    key={grp.title}
                    className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1.5">
                      {grp.title}
                    </div>
                    <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                      {grp.list.length > 0 ? grp.list.join(' · ') : 'Not Mentioned'}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-4 space-y-2.5">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2]">
                  Recommended Professional Headlines (Based on Actual Experience)
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {report.page3Positioning.recommendedHeadlines.map((hl, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-3.5"
                    >
                      <div className="text-[11px] font-mono font-semibold text-[#EA5A29] mb-1">
                        OPTION 0{i + 1}
                      </div>
                      <div className="text-xs sm:text-sm font-medium text-[#191819] dark:text-[#F5F4F2]">
                        {hl}
                      </div>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] leading-relaxed pt-1">
                  {report.page3Positioning.positioningImprovementAdvice}
                </p>
              </div>
            </section>

            {/* PAGE 04 — EXPERIENCE & IMPACT */}
            <section
              id="audit-page-4"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="04"
                title="EXPERIENCE & IMPACT"
                subtitle="Evidence ratings across every role and measurable impact signals without fabricated metrics."
              />

              <div className="overflow-x-auto rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F7F5] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29] text-[11px] font-semibold uppercase tracking-wide text-[#6B6B6B] dark:text-[#A8A49E]">
                      <th className="py-2.5 px-3">Role / Company</th>
                      <th className="py-2.5 px-3">Responsibility</th>
                      <th className="py-2.5 px-3">Ownership</th>
                      <th className="py-2.5 px-3">Scale</th>
                      <th className="py-2.5 px-3">Result</th>
                      <th className="py-2.5 px-3">Metric</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] text-xs">
                    {report.page4ExperienceImpact.experienceTable.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-3 align-top">
                          <div className="font-semibold text-[#191819] dark:text-[#F5F4F2]">
                            {row.roleCompany}
                          </div>
                          {row.evidenceNote && (
                            <div className="text-[11px] text-[#6B6B6B] dark:text-[#A8A49E] mt-0.5">
                              {row.evidenceNote}
                            </div>
                          )}
                        </td>
                        <td className={`py-3 px-3 font-mono font-semibold ${strengthTextClass(row.responsibility)}`}>
                          {row.responsibility}
                        </td>
                        <td className={`py-3 px-3 font-mono font-semibold ${strengthTextClass(row.ownership)}`}>
                          {row.ownership}
                        </td>
                        <td className={`py-3 px-3 font-mono font-semibold ${strengthTextClass(row.scale)}`}>
                          {row.scale}
                        </td>
                        <td className={`py-3 px-3 font-mono font-semibold ${strengthTextClass(row.result)}`}>
                          {row.result}
                        </td>
                        <td className={`py-3 px-3 font-mono font-semibold ${strengthTextClass(row.metric)}`}>
                          {row.metric}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="rounded-lg border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-2">
                    What the Experience Shows
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page4ExperienceImpact.whatExperienceShows.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-2">
                    What Is Not Clear
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page4ExperienceImpact.whatIsNotClear.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-2.5">
                  Impact Check (Verified Resume Evidence Only)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {report.page4ExperienceImpact.impactCheck.map((chk) => (
                    <div
                      key={chk.area}
                      className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                          {chk.area}
                        </span>
                        <span className={`text-[11px] font-mono font-semibold ${metricTextClass(chk.status)}`}>
                          {chk.status}
                        </span>
                      </div>
                      <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1 leading-relaxed">
                        {chk.detail || chk.indicator}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* PAGE 05 — BULLET QUALITY AUDIT */}
            <section
              id="audit-page-5"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="05"
                title="BULLET QUALITY AUDIT"
                subtitle="Rewriting weak resume bullets using Action + Context + Responsibility + Outcome (placeholders mark missing facts)."
              />

              <div className="space-y-4">
                {report.page5BulletAudit.examples.map((ex, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] p-4 space-y-3 bg-[#F8F7F5] dark:bg-[#282623]"
                  >
                    <div className="text-xs font-mono font-semibold text-[#EA5A29]">
                      EXAMPLE 0{idx + 1}
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="rounded-lg border border-[#DC2626]/20 bg-[#FEF2F2] dark:bg-[#DC2626]/10 p-3">
                        <div className="text-[11px] font-semibold uppercase text-[#DC2626] dark:text-[#F87171] mb-1">
                          Current Bullet
                        </div>
                        <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                          {ex.currentBullet}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-3">
                        <div className="text-[11px] font-semibold uppercase text-[#B45309] dark:text-[#FCD34D] mb-1">
                          Problem
                        </div>
                        <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                          {ex.problem}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-3">
                        <div className="text-[11px] font-semibold uppercase text-[#15803D] dark:text-[#4ADE80] mb-1">
                          Better Version
                        </div>
                        <p className="text-xs font-medium text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                          {ex.betterVersion}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-3">
                        <div className="text-[11px] font-semibold uppercase text-[#EA5A29] mb-1">
                          Why It Is Better
                        </div>
                        <p className="text-xs text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                          {ex.whyItIsBetter}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}

                {report.page5BulletAudit.insufficientBulletsNote && (
                  <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] italic">
                    {report.page5BulletAudit.insufficientBulletsNote}
                  </p>
                )}
              </div>
            </section>

            {/* PAGE 06 — FIND THE RESULTS BEHIND YOUR WORK */}
            <section
              id="audit-page-6"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="06"
                title="FIND THE RESULTS BEHIND YOUR WORK"
                subtitle="Profession-adapted outcome signals and legitimate internal sources to uncover verifiable metrics."
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {[
                  { title: '1. UX / Craft Results', items: report.page6ResultsBehindWork.uxResults },
                  { title: '2. Product Results', items: report.page6ResultsBehindWork.productResults },
                  { title: '3. Business Results', items: report.page6ResultsBehindWork.businessResults },
                  { title: '4. Scale Indicators', items: report.page6ResultsBehindWork.scaleIndicators },
                ].map((grp) => (
                  <div
                    key={grp.title}
                    className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4"
                  >
                    <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-2">
                      {grp.title}
                    </div>
                    <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                      {grp.items.map((item, i) => (
                        <li key={i}>{item}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="mt-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2] mb-2.5">
                  Where to Find This Information
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {report.page6ResultsBehindWork.whereToFindInfo.map((src, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] p-3.5"
                    >
                      <div className="text-xs font-semibold text-[#EA5A29]">
                        {src.source}
                      </div>
                      <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1 leading-relaxed">
                        {src.guidance}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#DC2626]/20 bg-[#FEF2F2] dark:bg-[#DC2626]/10 p-4 flex items-start gap-3">
                <AlertTriangle className="w-4 h-4 text-[#DC2626] dark:text-[#F87171] shrink-0 mt-0.5" />
                <div>
                  <div className="text-xs font-bold uppercase tracking-wide text-[#DC2626] dark:text-[#F87171]">
                    NEVER MAKE UP A NUMBER
                  </div>
                  <p className="text-xs sm:text-sm text-[#191819] dark:text-[#F5F4F2] mt-1 leading-relaxed">
                    {report.page6ResultsBehindWork.reminderNote}
                  </p>
                </div>
              </div>
            </section>

            {/* PAGE 07 — ATS & KEYWORD READINESS */}
            <section
              id="audit-page-7"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="07"
                title="ATS & KEYWORD READINESS"
                subtitle="Structure, heading readability, date consistency, and missing keyword gaps."
              />

              <div className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] overflow-hidden">
                {report.page7AtsKeywords.checks.map((chk, idx) => (
                  <div
                    key={idx}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-[#1F1E1C]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] w-48 shrink-0">
                        {chk.criterion}
                      </span>
                      <span className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                        {chk.detail}
                      </span>
                    </div>
                    <span className={`text-[11px] font-mono font-bold shrink-0 ${diagnosticTextClass(chk.status)}`}>
                      {chk.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="rounded-lg border border-[#DC2626]/20 bg-[#FEF2F2] dark:bg-[#DC2626]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#DC2626] dark:text-[#F87171] mb-2">
                    Missing Keywords – Critical ATS Gaps
                  </div>
                  <ul className="space-y-1 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page7AtsKeywords.missingKeywordsCritical.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-2">
                    Found Keywords Already in Resume
                  </div>
                  <ul className="space-y-1 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page7AtsKeywords.foundKeywords.map((k, i) => (
                      <li key={i}>{k}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-2.5">
                  Must-Have Keywords Check
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {report.page7AtsKeywords.mustHaveKeywords.map((kw, i) => (
                    <div
                      key={i}
                      className="rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate text-[#191819] dark:text-[#F5F4F2]">
                        {kw.keyword}
                      </span>
                      <span
                        className={`font-mono text-[11px] font-semibold shrink-0 ${
                          kw.status === 'Found'
                            ? 'text-[#15803D] dark:text-[#4ADE80]'
                            : 'text-[#DC2626] dark:text-[#F87171]'
                        }`}
                      >
                        {kw.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1">
                  Keyword Integration Rule &amp; Example
                </div>
                <p className="text-xs sm:text-sm text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                  {report.page7AtsKeywords.integrationRuleAndExample}
                </p>
              </div>
            </section>

            {/* PAGE 08 — WRITING & CONTENT QUALITY */}
            <section
              id="audit-page-8"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="08"
                title="WRITING & CONTENT QUALITY"
                subtitle="Grammar, spelling audit, action verb strength, specificity, tone, and consistency."
              />

              <div className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] overflow-hidden">
                {report.page8WritingQuality.checks.map((chk, idx) => (
                  <div
                    key={idx}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 bg-white dark:bg-[#1F1E1C]"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] w-44 shrink-0">
                        {chk.dimension}
                      </span>
                      <span className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                        {chk.detail}
                      </span>
                    </div>
                    <span className={`text-[11px] font-mono font-bold shrink-0 ${diagnosticTextClass(chk.status)}`}>
                      {chk.status}
                    </span>
                  </div>
                ))}
              </div>

              <div
                className={`mt-4 rounded-lg border p-4 ${
                  report.page8WritingQuality.spellingAudit.cleanLexiconPass
                    ? 'border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10'
                    : 'border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2] flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" />
                    <span>Spelling &amp; Terminology Verification</span>
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#6B6B6B] dark:text-[#A8A49E]">
                    {report.page8WritingQuality.spellingAudit.statusLabel}
                  </span>
                </div>
                <p className="text-xs text-[#191819] dark:text-[#F5F4F2] mt-1.5">
                  {report.page8WritingQuality.spellingAudit.lexiconSummary} ·{' '}
                  {report.page8WritingQuality.spellingAudit.taxonomySummary} ·{' '}
                  {report.page8WritingQuality.spellingAudit.typoRiskText}
                </p>
                {report.page8WritingQuality.spellingAudit.defectsFound.length > 0 && (
                  <div className="mt-2.5 space-y-1 text-xs">
                    {report.page8WritingQuality.spellingAudit.defectsFound.map((d, i) => (
                      <div key={i} className="text-[#DC2626] dark:text-[#F87171]">
                        <span className="font-mono">"{d.original}"</span> →{' '}
                        <span className="font-mono font-semibold text-[#15803D] dark:text-[#4ADE80]">
                          "{d.correction}"
                        </span>{' '}
                        <span className="text-[#6B6B6B] dark:text-[#A8A49E]">({d.context})</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-2">
                    Action Verb Upgrades
                  </div>
                  <div className="space-y-2 text-xs">
                    {report.page8WritingQuality.actionVerbUpgrades.map((v, i) => (
                      <div key={i} className="flex flex-col">
                        <span className="text-[#DC2626] dark:text-[#F87171] line-through">
                          {v.weakVerb}
                        </span>
                        <span className="text-[#15803D] dark:text-[#4ADE80] font-medium">
                          → {v.strongerAlternatives}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2] mb-2">
                    Before &amp; After Examples
                  </div>
                  <div className="space-y-3 text-xs">
                    {report.page8WritingQuality.beforeAfterExamples.map((ex, i) => (
                      <div key={i} className="space-y-1">
                        <div className="text-[#6B6B6B] dark:text-[#A8A49E]">
                          <strong className="text-[#DC2626] dark:text-[#F87171]">Before:</strong>{' '}
                          {ex.before}
                        </div>
                        <div className="text-[#191819] dark:text-[#F5F4F2]">
                          <strong className="text-[#15803D] dark:text-[#4ADE80]">After:</strong>{' '}
                          {ex.after}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1">
                  Core Writing Rule
                </div>
                <p className="text-sm text-[#191819] dark:text-[#F5F4F2]">
                  {report.page8WritingQuality.writingRule}
                </p>
              </div>
            </section>

            {/* PAGE 09 — CAREER OPPORTUNITY MAP */}
            <section
              id="audit-page-9"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="09"
                title="CAREER OPPORTUNITY MAP"
                subtitle="Personalized market tiers and target role pathways grounded strictly in your verified skills."
              />

              <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#B45309] dark:text-[#FCD34D] mb-4">
                <strong>Note:</strong> {report.page9CareerMap.disclaimer}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1.5">
                    {report.page9CareerMap.candidateSkillset.primarySkillsLabel}
                  </div>
                  <p className="text-xs text-[#191819] dark:text-[#F5F4F2]">
                    {report.page9CareerMap.candidateSkillset.primarySkills.join(' · ')}
                  </p>
                </div>
                <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2] mb-1.5">
                    {report.page9CareerMap.candidateSkillset.domainToolsLabel}
                  </div>
                  <p className="text-xs text-[#191819] dark:text-[#F5F4F2]">
                    {report.page9CareerMap.candidateSkillset.domainTools.join(' · ')}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F7F5] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29] text-[11px] font-semibold uppercase tracking-wide text-[#6B6B6B] dark:text-[#A8A49E]">
                      <th className="py-2.5 px-3">Tier &amp; Company Type</th>
                      <th className="py-2.5 px-3">Current Fit</th>
                      <th className="py-2.5 px-3">Main Requirement</th>
                      <th className="py-2.5 px-3">Rationale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] text-xs">
                    {report.page9CareerMap.companyTiers.map((t, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-3 align-top">
                          <div className="font-semibold text-[#191819] dark:text-[#F5F4F2]">
                            {t.tier}
                          </div>
                          <div className="text-[11px] text-[#6B6B6B] dark:text-[#A8A49E]">
                            {t.companyType}
                          </div>
                        </td>
                        <td className={`py-3 px-3 font-mono font-bold align-top whitespace-nowrap ${fitTextClass(t.fitLevel)}`}>
                          {t.fitLevel}
                        </td>
                        <td className="py-3 px-3 align-top text-[#191819] dark:text-[#F5F4F2]">
                          {t.mainRequirement}
                        </td>
                        <td className="py-3 px-3 align-top text-[#6B6B6B] dark:text-[#A8A49E]">
                          {t.reason}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-4">
                <div className="rounded-lg border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-2">
                    Priority Targets
                  </div>
                  <ul className="space-y-1 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page9CareerMap.targetRoles.priorityTargets.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-2">
                    Stretch Targets
                  </div>
                  <ul className="space-y-1 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page9CareerMap.targetRoles.stretchTargets.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-2">
                    Experimental Targets
                  </div>
                  <ul className="space-y-1 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page9CareerMap.targetRoles.experimentalTargets.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </section>

            {/* PAGE 10 — MARKET & ROLE READINESS */}
            <section
              id="audit-page-10"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="10"
                title="MARKET & ROLE READINESS"
                subtitle={report.page10MarketReadiness.subtitle}
              />

              <div className="overflow-x-auto rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29]">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-[#F8F7F5] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29] text-[11px] font-semibold uppercase tracking-wide text-[#6B6B6B] dark:text-[#A8A49E]">
                      <th className="py-2.5 px-3">Evaluation Area</th>
                      <th className="py-2.5 px-3">What Companies Look For</th>
                      <th className="py-2.5 px-3">Current Profile</th>
                      <th className="py-2.5 px-3">Gap Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] text-xs">
                    {report.page10MarketReadiness.readinessTable.map((row, idx) => (
                      <tr key={idx}>
                        <td className="py-3 px-3 font-semibold text-[#191819] dark:text-[#F5F4F2]">
                          {row.area}
                        </td>
                        <td className="py-3 px-3 text-[#6B6B6B] dark:text-[#A8A49E]">
                          {row.companiesLookFor}
                        </td>
                        <td className="py-3 px-3 text-[#191819] dark:text-[#F5F4F2]">
                          {row.currentProfile}
                        </td>
                        <td className={`py-3 px-3 font-mono font-bold ${gapTextClass(row.gapStatus)}`}>
                          {row.gapStatus}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                <div className="rounded-lg border border-[#15803D]/20 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#15803D] dark:text-[#4ADE80] mb-2">
                    Ready Now
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page10MarketReadiness.readyNow.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 p-4">
                  <div className="text-xs font-semibold uppercase tracking-wide text-[#B45309] dark:text-[#FCD34D] mb-2">
                    Needs More Work
                  </div>
                  <ul className="space-y-1.5 text-xs text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                    {report.page10MarketReadiness.needsMoreWork.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-2">
                  Most Suitable Roles Right Now
                </div>
                <ul className="space-y-1 text-xs sm:text-sm text-[#191819] dark:text-[#F5F4F2] list-disc pl-4">
                  {report.page10MarketReadiness.mostSuitableRoles.map((role, i) => (
                    <li key={i}>{role}</li>
                  ))}
                </ul>
              </div>
            </section>

            {/* PAGE 11 — YOUR NEXT ACTION PLAN */}
            <section
              id="audit-page-11"
              className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-7"
            >
              <PageCardHeader
                pageNumber="11"
                title="YOUR NEXT ACTION PLAN"
                subtitle="Structured 4-stage roadmap and top 5 ranked improvements to elevate resume effectiveness."
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {report.page11ActionPlan.stages.map((st) => (
                  <div
                    key={st.stageNumber}
                    className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4"
                  >
                    <div className="text-xs font-mono font-bold text-[#EA5A29]">
                      STAGE 0{st.stageNumber} · {st.title}
                    </div>
                    <p className="text-xs sm:text-sm font-medium text-[#191819] dark:text-[#F5F4F2] mt-1">
                      {st.actionText}
                    </p>
                    <ul className="mt-2 space-y-1 text-xs text-[#6B6B6B] dark:text-[#A8A49E] list-disc pl-4">
                      {st.bullets.map((b, i) => (
                        <li key={i}>{b}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>

              <div className="mt-5 rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] overflow-hidden">
                <div className="px-4 py-3 bg-[#F8F7F5] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29] text-xs font-semibold uppercase tracking-wide text-[#191819] dark:text-[#F5F4F2]">
                  Top 5 Actions
                </div>
                <div className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29]">
                  {report.page11ActionPlan.top5Actions.map((act) => (
                    <div key={act.rank} className="px-4 py-3 flex items-start gap-3">
                      <span className="w-6 h-6 rounded-[6px] bg-[#EA5A29] text-white font-mono text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums">
                        {act.rank}
                      </span>
                      <div>
                        <div className="text-xs sm:text-sm font-semibold text-[#191819] dark:text-[#F5F4F2]">
                          {act.title}
                        </div>
                        <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-0.5 leading-relaxed">
                          {act.actionDetail}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-4 rounded-lg border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 p-4">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#EA5A29] mb-1">
                  Final Takeaway
                </div>
                <p className="text-sm text-[#191819] dark:text-[#F5F4F2] leading-relaxed">
                  {report.page11ActionPlan.finalTakeaway}
                </p>
              </div>
            </section>

            {/* Verified Extracted Profile Reference */}
            <section className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-6">
              <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#6B6B6B] dark:text-[#A8A49E] mb-3">
                <FileText className="w-3.5 h-3.5" />
                <span>Confirmed Candidate Profile Used for This Audit</span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <div className="text-[#A09E9B]">Email</div>
                  <div className="text-[#191819] dark:text-[#F5F4F2] truncate">
                    {extractedProfile.email || 'Not Mentioned'}
                  </div>
                </div>
                <div>
                  <div className="text-[#A09E9B]">Location</div>
                  <div className="text-[#191819] dark:text-[#F5F4F2] truncate">
                    {extractedProfile.location || 'Not Mentioned'}
                  </div>
                </div>
                <div>
                  <div className="text-[#A09E9B]">Total Experience</div>
                  <div className="text-[#191819] dark:text-[#F5F4F2] truncate">
                    {extractedProfile.totalExperience || 'Not Mentioned'}
                  </div>
                </div>
                <div>
                  <div className="text-[#A09E9B]">Extraction Source</div>
                  <div className="text-[#191819] dark:text-[#F5F4F2] truncate">
                    {extractedProfile.extractionNotes?.isScannedPdf ? 'PDF + OCR' : 'PDF Text'} (
                    {extractedProfile.extractionNotes?.extractionConfidence || 'High'})
                  </div>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}

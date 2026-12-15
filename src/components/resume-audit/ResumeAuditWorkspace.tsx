import { ChangeEvent, DragEvent, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowUpDown,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileCheck2,
  FileText,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import {
  AuditProcessingStatus,
  AuditUserTargets,
  DEFAULT_READINESS_THRESHOLDS,
  EXPERIENCE_LEVEL_OPTIONS,
  ExperienceLevelOption,
  ExtractedEducationEntry,
  ExtractedEmploymentEntry,
  ExtractedProjectEntry,
  ExtractedResumeProfile,
  ReadinessThresholds,
  ReadinessTier,
  ResumeAuditRecord,
  classifyReadinessTier,
  generateAuditReportId,
  normalizeThresholds,
} from '../../types/resumeAudit';
import { extractResumePdfApi, fileToBase64, generateResumeAuditApi } from '../../services/resumeAuditApi';
import { downloadResumeAuditPdf, preloadPdfAssets } from '../../utils/resumeAuditPdf';
import { ResumeAuditPdfModal } from './ResumeAuditPdfModal';
import { ResumeAuditReportViewer } from './ResumeAuditReportViewer';

interface ResumeAuditWorkspaceProps {
  userUid: string;
  audits: ResumeAuditRecord[];
  onSaveAudit: (record: ResumeAuditRecord) => Promise<void>;
  onUpdateAudit: (record: ResumeAuditRecord) => Promise<void>;
  onTrackDownload: (record: ResumeAuditRecord) => Promise<void>;
  onUpdateRetention: (record: ResumeAuditRecord, retentionDays: number) => Promise<void>;
  onDeleteAudit: (auditId: string) => Promise<void>;
}

const MAX_PDF_BYTES = 15 * 1024 * 1024;
const PAGE_SIZE = 10;
const THRESHOLD_STORAGE_KEY_PREFIX = 'uxd-vault-audit-thresholds-';
const RETENTION_STORAGE_KEY_PREFIX = 'uxd-vault-audit-retention-';

type WorkspaceMode = 'dashboard' | 'new_audit' | 'viewing_report';
type SortOption = 'newest' | 'score_desc' | 'score_asc' | 'name_asc';

function createEmptyTargets(): AuditUserTargets {
  return {
    targetRole: '',
    targetIndustry: '',
    targetExperienceLevel: 'auto',
    targetCountry: '',
    portfolioUrl: '',
  };
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function tierTextColor(tier: ReadinessTier): string {
  switch (tier) {
    case 'Highly Competitive':
      return 'text-[#15803D] dark:text-[#4ADE80]';
    case 'Competitive':
      return 'text-[#EA5A29]';
    case 'Developing':
      return 'text-[#B45309] dark:text-[#FCD34D]';
    default:
      return 'text-[#DC2626] dark:text-[#F87171]';
  }
}

function listToLines(arr: string[] | undefined): string {
  return (arr ?? []).join('\n');
}

function linesToList(raw: string): string[] {
  return raw
    .split(/\r?\n|,/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

const PROCESSING_STEPS: { key: AuditProcessingStatus; label: string }[] = [
  { key: 'uploaded', label: 'Uploaded' },
  { key: 'processing', label: 'Processing & OCR' },
  { key: 'analysing', label: 'Analysing' },
  { key: 'generating_report', label: 'Generating Report' },
  { key: 'completed', label: 'Completed' },
];

export function ResumeAuditWorkspace({
  userUid,
  audits,
  onSaveAudit,
  onUpdateAudit,
  onTrackDownload,
  onUpdateRetention,
  onDeleteAudit,
}: ResumeAuditWorkspaceProps) {
  const [mode, setMode] = useState<WorkspaceMode>('dashboard');
  const [selectedAuditId, setSelectedAuditId] = useState<string | null>(null);
  const [pdfPreviewAudit, setPdfPreviewAudit] = useState<ResumeAuditRecord | null>(null);

  // Configurable thresholds + retention defaults
  const [thresholds, setThresholds] = useState<ReadinessThresholds>(() => {
    try {
      const saved = localStorage.getItem(`${THRESHOLD_STORAGE_KEY_PREFIX}${userUid}`);
      if (saved) return normalizeThresholds(JSON.parse(saved) as Partial<ReadinessThresholds>);
    } catch {
      // Ignore storage error
    }
    return DEFAULT_READINESS_THRESHOLDS;
  });
  const [defaultRetentionDays, setDefaultRetentionDays] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`${RETENTION_STORAGE_KEY_PREFIX}${userUid}`);
      const num = saved !== null ? Number(saved) : 90;
      if (Number.isFinite(num) && num >= 0 && num <= 3650) return Math.floor(num);
    } catch {
      // Ignore storage error
    }
    return 90;
  });
  const [settingsOpen, setSettingsOpen] = useState(false);

  // History table filters/sort/pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [tierFilter, setTierFilter] = useState<ReadinessTier | 'all'>('all');
  const [sortBy, setSortBy] = useState<SortOption>('newest');
  const [page, setPage] = useState(1);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // New / Regenerate Audit Flow state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sessionPdfCacheRef = useRef<Map<string, string>>(new Map());

  const [regeneratingAudit, setRegeneratingAudit] = useState<ResumeAuditRecord | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [selectedPdfPreviewUrl, setSelectedPdfPreviewUrl] = useState<string | null>(null);
  const [showLocalPdfPreview, setShowLocalPdfPreview] = useState(false);
  const [pdfBase64, setPdfBase64] = useState<string>('');
  const [pdfMeta, setPdfMeta] = useState<{
    fileName: string;
    byteLength: number;
    pageCount: number;
  }>({ fileName: '', byteLength: 0, pageCount: 1 });

  const [targets, setTargets] = useState<AuditUserTargets>(createEmptyTargets);
  const [processingStatus, setProcessingStatus] = useState<AuditProcessingStatus | 'idle'>('idle');
  const [uploadProgressPct, setUploadProgressPct] = useState(0);
  const [workflowError, setWorkflowError] = useState<string | null>(null);
  const [isDragOverZone, setIsDragOverZone] = useState(false);

  const [extractedProfile, setExtractedProfile] = useState<ExtractedResumeProfile | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(`${THRESHOLD_STORAGE_KEY_PREFIX}${userUid}`, JSON.stringify(thresholds));
    } catch {
      // Ignore storage error
    }
  }, [thresholds, userUid]);

  useEffect(() => {
    try {
      localStorage.setItem(`${RETENTION_STORAGE_KEY_PREFIX}${userUid}`, String(defaultRetentionDays));
    } catch {
      // Ignore storage error
    }
  }, [defaultRetentionDays, userUid]);

  useEffect(() => {
    void preloadPdfAssets();
  }, []);

  useEffect(() => {
    return () => {
      if (selectedPdfPreviewUrl) {
        URL.revokeObjectURL(selectedPdfPreviewUrl);
      }
    };
  }, [selectedPdfPreviewUrl]);

  const selectedAudit = useMemo(
    () => audits.find((a) => a.id === selectedAuditId) ?? null,
    [audits, selectedAuditId]
  );

  // KPI Metrics
  const dashboardMetrics = useMemo(() => {
    const totalAudits = audits.length;
    const avgScore =
      totalAudits > 0
        ? Math.round(audits.reduce((sum, a) => sum + a.overallScore, 0) / totalAudits)
        : 0;
    const highlyCompetitiveCount = audits.filter(
      (a) => classifyReadinessTier(a.overallScore, thresholds) === 'Highly Competitive'
    ).length;
    const totalDownloads = audits.reduce((sum, a) => sum + (a.downloadCount || 0), 0);
    return { totalAudits, avgScore, highlyCompetitiveCount, totalDownloads };
  }, [audits, thresholds]);

  // Filtered + Sorted History
  const filteredAudits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = audits.filter((a) => {
      const effectiveTier = classifyReadinessTier(a.overallScore, thresholds);
      if (tierFilter !== 'all' && effectiveTier !== tierFilter) return false;
      if (q) {
        const hay = `${a.candidateName} ${a.reportId} ${a.resolvedTargetRole} ${a.fileName} ${effectiveTier}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      if (sortBy === 'score_desc') return b.overallScore - a.overallScore;
      if (sortBy === 'score_asc') return a.overallScore - b.overallScore;
      if (sortBy === 'name_asc') return a.candidateName.localeCompare(b.candidateName);
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    return list;
  }, [audits, searchQuery, tierFilter, sortBy, thresholds]);

  const totalPages = Math.max(1, Math.ceil(filteredAudits.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const paginatedAudits = filteredAudits.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const resetNewAuditFlow = () => {
    if (selectedPdfPreviewUrl) {
      URL.revokeObjectURL(selectedPdfPreviewUrl);
    }
    setRegeneratingAudit(null);
    setSelectedFile(null);
    setSelectedPdfPreviewUrl(null);
    setShowLocalPdfPreview(false);
    setPdfBase64('');
    setPdfMeta({ fileName: '', byteLength: 0, pageCount: 1 });
    setTargets(createEmptyTargets());
    setProcessingStatus('idle');
    setUploadProgressPct(0);
    setWorkflowError(null);
    setExtractedProfile(null);
  };

  const handleStartNewAudit = () => {
    resetNewAuditFlow();
    setMode('new_audit');
  };

  const handleOpenRegenerate = (audit: ResumeAuditRecord) => {
    resetNewAuditFlow();
    setRegeneratingAudit(audit);
    setTargets({
      targetRole: audit.isTargetRoleAiInferred ? '' : audit.resolvedTargetRole,
      targetIndustry: audit.targets?.targetIndustry ?? '',
      targetExperienceLevel: audit.targets?.targetExperienceLevel ?? 'auto',
      targetCountry: audit.targets?.targetCountry ?? '',
      portfolioUrl: audit.targets?.portfolioUrl ?? '',
    });
    setPdfMeta({
      fileName: audit.fileName,
      byteLength: audit.fileSizeBytes,
      pageCount: audit.filePageCount,
    });
    const cachedBase64 = sessionPdfCacheRef.current.get(audit.id) || '';
    setPdfBase64(cachedBase64);
    setExtractedProfile(structuredClone(audit.extractedProfile));
    setProcessingStatus('uploaded');
    setMode('new_audit');
  };

  const validateAndLoadPdfFile = async (file: File) => {
    setWorkflowError(null);
    const lowerName = file.name.toLowerCase();
    if (!lowerName.endsWith('.pdf') && file.type !== 'application/pdf') {
      setWorkflowError('Unsupported file format. Please upload a valid PDF (.pdf) resume.');
      return;
    }
    if (file.size === 0) {
      setWorkflowError('The selected PDF file is empty. Please choose another file.');
      return;
    }
    if (file.size > MAX_PDF_BYTES) {
      setWorkflowError('PDF exceeds the 15 MB size limit. Please upload a smaller file.');
      return;
    }

    if (selectedPdfPreviewUrl) {
      URL.revokeObjectURL(selectedPdfPreviewUrl);
    }
    const previewUrl = URL.createObjectURL(file);
    setSelectedFile(file);
    setSelectedPdfPreviewUrl(previewUrl);
    setShowLocalPdfPreview(false);
    setExtractedProfile(null);
    setProcessingStatus('uploaded');
    setUploadProgressPct(35);

    try {
      const b64 = await fileToBase64(file);
      setPdfBase64(b64);
      setPdfMeta({
        fileName: file.name,
        byteLength: file.size,
        pageCount: 1,
      });
      setUploadProgressPct(100);
    } catch (err) {
      setProcessingStatus('failed');
      setWorkflowError(
        err instanceof Error ? err.message : 'Unable to read the selected PDF.'
      );
    }
  };

  const handleFileInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (file) {
      void validateAndLoadPdfFile(file);
    }
  };

  const handleDropZoneDragEnter = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverZone(true);
  };

  const handleDropZoneDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverZone(true);
  };

  const handleDropZoneDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverZone(false);
  };

  const handleDropZoneDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragOverZone(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void validateAndLoadPdfFile(file);
    }
  };

  const handleRunExtraction = async () => {
    if (!pdfBase64) {
      setWorkflowError('Please upload a PDF resume before starting extraction.');
      return;
    }
    setWorkflowError(null);
    setProcessingStatus('processing');

    try {
      const result = await extractResumePdfApi({
        pdfBase64,
        fileName: pdfMeta.fileName || selectedFile?.name || 'resume.pdf',
        targets,
      });

      setPdfMeta((prev) => ({
        ...prev,
        pageCount: result.pageCount,
        byteLength: result.byteLength || prev.byteLength,
      }));
      setExtractedProfile(result.extractedProfile);
      setProcessingStatus('uploaded');
    } catch (err) {
      setProcessingStatus('failed');
      setWorkflowError(
        err instanceof Error
          ? err.message
          : 'Resume extraction failed. Check the PDF and try again.'
      );
    }
  };

  const handleGenerateAuditReport = async () => {
    if (!extractedProfile) {
      setWorkflowError('Extract resume information first before generating the report.');
      return;
    }

    setWorkflowError(null);
    setProcessingStatus('analysing');

    const stepTimer = window.setTimeout(() => {
      setProcessingStatus((curr) => (curr === 'analysing' ? 'generating_report' : curr));
    }, 1800);

    try {
      const normalizedThresholdCfg = normalizeThresholds(thresholds);
      const effectiveTargets: AuditUserTargets = {
        ...targets,
        portfolioUrl:
          targets.portfolioUrl.trim() ||
          (extractedProfile.portfolioUrl !== 'Not Mentioned'
            ? extractedProfile.portfolioUrl
            : ''),
      };

      const generated = await generateResumeAuditApi({
        extractedProfile,
        targets: effectiveTargets,
        thresholds: normalizedThresholdCfg,
        pdfBase64: pdfBase64 || undefined,
      });

      window.clearTimeout(stepTimer);
      setProcessingStatus('generating_report');

      const nowIso = new Date().toISOString();
      const candidateName =
        extractedProfile.fullName && extractedProfile.fullName !== 'Not Mentioned'
          ? extractedProfile.fullName
          : regeneratingAudit?.candidateName || 'Candidate';

      if (regeneratingAudit) {
        const updatedRecord: ResumeAuditRecord = {
          ...regeneratingAudit,
          candidateName,
          status: 'completed',
          errorMessage: '',
          targets: effectiveTargets,
          resolvedTargetRole: generated.resolvedTargetRole,
          isTargetRoleAiInferred: generated.isTargetRoleAiInferred,
          thresholds: generated.thresholds,
          overallScore: generated.overallScore,
          readinessTier: generated.readinessTier,
          dimensions: generated.dimensions,
          extractedProfile,
          report: generated.report,
          auditLog: [
            ...(regeneratingAudit.auditLog ?? []),
            {
              at: nowIso,
              event: 'Report Regenerated',
              detail: `Score ${generated.overallScore}/100 (${generated.readinessTier}) · Role: ${generated.resolvedTargetRole}`,
            },
          ].slice(-40),
          updatedAt: nowIso,
        };

        await onUpdateAudit(updatedRecord);
        if (pdfBase64) {
          sessionPdfCacheRef.current.set(updatedRecord.id, pdfBase64);
        }
        setProcessingStatus('completed');
        setSelectedAuditId(updatedRecord.id);
        setMode('viewing_report');
      } else {
        const newId = `audit-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        const reportId = generateAuditReportId();

        const newRecord: ResumeAuditRecord = {
          id: newId,
          ownerUid: userUid,
          reportId,
          candidateName,
          fileName: pdfMeta.fileName || selectedFile?.name || 'resume.pdf',
          fileSizeBytes: pdfMeta.byteLength || selectedFile?.size || 0,
          filePageCount: pdfMeta.pageCount || 1,
          status: 'completed',
          errorMessage: '',
          targets: effectiveTargets,
          resolvedTargetRole: generated.resolvedTargetRole,
          isTargetRoleAiInferred: generated.isTargetRoleAiInferred,
          thresholds: generated.thresholds,
          overallScore: generated.overallScore,
          readinessTier: generated.readinessTier,
          dimensions: generated.dimensions,
          extractedProfile,
          report: generated.report,
          downloadCount: 0,
          retentionDays: defaultRetentionDays,
          auditLog: [
            {
              at: nowIso,
              event: 'Audit Generated',
              detail: `Score ${generated.overallScore}/100 (${generated.readinessTier}) · ${reportId}`,
            },
          ],
          createdAt: nowIso,
          updatedAt: nowIso,
        };

        await onSaveAudit(newRecord);
        if (pdfBase64) {
          sessionPdfCacheRef.current.set(newRecord.id, pdfBase64);
        }
        setProcessingStatus('completed');
        setSelectedAuditId(newRecord.id);
        setMode('viewing_report');
      }
    } catch (err) {
      window.clearTimeout(stepTimer);
      setProcessingStatus('failed');
      setWorkflowError(
        err instanceof Error
          ? err.message
          : 'Failed to generate AI resume audit report.'
      );
    }
  };

  const handleDownloadPdfAction = async (audit: ResumeAuditRecord) => {
    await downloadResumeAuditPdf(audit);
    void onTrackDownload(audit);
  };

  // Profile field editor helpers
  const updateProfileField = <K extends keyof ExtractedResumeProfile>(
    key: K,
    value: ExtractedResumeProfile[K]
  ) => {
    setExtractedProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
  };

  const updateEmploymentEntry = (
    idx: number,
    patch: Partial<ExtractedEmploymentEntry>
  ) => {
    setExtractedProfile((prev) => {
      if (!prev) return prev;
      const next = [...prev.employmentHistory];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, employmentHistory: next };
    });
  };

  const updateProjectEntry = (idx: number, patch: Partial<ExtractedProjectEntry>) => {
    setExtractedProfile((prev) => {
      if (!prev) return prev;
      const next = [...prev.projects];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, projects: next };
    });
  };

  const updateEducationEntry = (
    idx: number,
    patch: Partial<ExtractedEducationEntry>
  ) => {
    setExtractedProfile((prev) => {
      if (!prev) return prev;
      const next = [...prev.educationalQualifications];
      next[idx] = { ...next[idx], ...patch };
      return { ...prev, educationalQualifications: next };
    });
  };

  if (mode === 'viewing_report' && selectedAudit) {
    return (
      <>
        <ResumeAuditReportViewer
          audit={selectedAudit}
          onBack={() => setMode('dashboard')}
          onPreviewPdf={(a) => setPdfPreviewAudit(a)}
          onDownloadPdf={(a) => void handleDownloadPdfAction(a)}
          onEditAndRegenerate={handleOpenRegenerate}
          onChangeRetention={(a, days) => void onUpdateRetention(a, days)}
        />
        <ResumeAuditPdfModal
          audit={pdfPreviewAudit}
          onClose={() => setPdfPreviewAudit(null)}
          onTrackDownload={(a) => void onTrackDownload(a)}
        />
      </>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-[#F8F7F5] dark:bg-[#141312]">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Header Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-[28px] sm:text-[30px] font-bold tracking-[-0.025em] leading-tight text-[#191819] dark:text-[#F5F4F2]">
              UXD Vault – AI Resume Audit &amp; Career Intelligence
            </h1>
            <p className="text-[13px] text-[#6B6B6B] dark:text-[#A8A49E] mt-1">
              Upload any PDF resume for a weighted 100-point audit, career opportunity mapping, and downloadable 11-page report.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSettingsOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#6B6B6B] dark:text-[#A8A49E]" />
              <span>Scoring &amp; Retention</span>
            </button>

            {mode === 'new_audit' ? (
              <button
                type="button"
                onClick={() => setMode('dashboard')}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                <span>Audit History</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStartNewAudit}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Resume Audit</span>
              </button>
            )}
          </div>
        </div>

        {/* Configurable Readiness Thresholds & Retention Drawer */}
        {settingsOpen && (
          <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                  Configurable Readiness Thresholds &amp; Data Retention
                </h2>
                <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                  Scores evaluate resume quality and presentation clarity across seven dimensions totaling 100 points.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setThresholds(DEFAULT_READINESS_THRESHOLDS);
                  setDefaultRetentionDays(90);
                }}
                className="text-xs font-semibold text-[#EA5A29] hover:underline"
              >
                Reset to Defaults (85 / 70 / 50)
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Highly Competitive Min (/100)
                </span>
                <input
                  type="number"
                  min={55}
                  max={98}
                  value={thresholds.highlyCompetitiveMin}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      normalizeThresholds({
                        ...prev,
                        highlyCompetitiveMin: Number(e.target.value),
                      })
                    )
                  }
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs font-mono text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Competitive Min (/100)
                </span>
                <input
                  type="number"
                  min={35}
                  max={90}
                  value={thresholds.competitiveMin}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      normalizeThresholds({
                        ...prev,
                        competitiveMin: Number(e.target.value),
                      })
                    )
                  }
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs font-mono text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Developing Min (/100)
                </span>
                <input
                  type="number"
                  min={10}
                  max={75}
                  value={thresholds.developingMin}
                  onChange={(e) =>
                    setThresholds((prev) =>
                      normalizeThresholds({
                        ...prev,
                        developingMin: Number(e.target.value),
                      })
                    )
                  }
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs font-mono text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Default Audit Retention
                </span>
                <select
                  value={String(defaultRetentionDays)}
                  onChange={(e) => setDefaultRetentionDays(Number(e.target.value))}
                  className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                >
                  <option value="30">30 days</option>
                  <option value="90">90 days</option>
                  <option value="180">180 days</option>
                  <option value="365">365 days</option>
                  <option value="0">Keep until deleted</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {mode === 'dashboard' ? (
          <>
            {/* KPI Metric Strip */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-4">
                <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Total Audits
                </div>
                <div className="text-2xl font-bold text-[#191819] dark:text-[#F5F4F2] mt-1.5 font-mono tabular-nums">
                  {dashboardMetrics.totalAudits}
                </div>
                <div className="text-xs text-[#A09E9B] mt-1">
                  Saved in cloud audit history
                </div>
              </div>

              <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-4">
                <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Average Resume Score
                </div>
                <div className="text-2xl font-bold text-[#EA5A29] mt-1.5 font-mono tabular-nums">
                  {dashboardMetrics.avgScore}
                  <span className="text-sm font-normal text-[#A09E9B]">/100</span>
                </div>
                <div className="text-xs text-[#A09E9B] mt-1">
                  Weighted 7-dimension average
                </div>
              </div>

              <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-4">
                <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  Highly Competitive Profiles
                </div>
                <div className="text-2xl font-bold text-[#15803D] dark:text-[#4ADE80] mt-1.5 font-mono tabular-nums">
                  {dashboardMetrics.highlyCompetitiveCount}
                </div>
                <div className="text-xs text-[#A09E9B] mt-1 font-mono tabular-nums">
                  Score ≥ {thresholds.highlyCompetitiveMin}/100
                </div>
              </div>

              <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-4">
                <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                  11-Page PDFs Exported
                </div>
                <div className="text-2xl font-bold text-[#191819] dark:text-[#F5F4F2] mt-1.5 font-mono tabular-nums">
                  {dashboardMetrics.totalDownloads}
                </div>
                <div className="text-xs text-[#A09E9B] mt-1">
                  Tracked report downloads
                </div>
              </div>
            </div>

            {/* Audit History Table Card */}
            <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] overflow-hidden">
              <div className="px-5 py-4 border-b border-[#E7E5E2] dark:border-[#2E2C29] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                    Resume Audit History
                  </h2>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                    Open any generated audit to inspect all 11 report sections, preview the PDF, or regenerate.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative w-full sm:w-56">
                    <Search className="w-3.5 h-3.5 text-[#A09E9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => {
                        setSearchQuery(e.target.value);
                        setPage(1);
                      }}
                      placeholder="Search candidate, ID, role..."
                      className="w-full h-9 pl-8 pr-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </div>

                  <select
                    value={tierFilter}
                    onChange={(e) => {
                      setTierFilter(e.target.value as ReadinessTier | 'all');
                      setPage(1);
                    }}
                    aria-label="Filter by readiness tier"
                    className="h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                  >
                    <option value="all">All Readiness Tiers</option>
                    <option value="Highly Competitive">Highly Competitive</option>
                    <option value="Competitive">Competitive</option>
                    <option value="Developing">Developing</option>
                    <option value="Needs Significant Improvement">
                      Needs Significant Improvement
                    </option>
                  </select>

                  <div className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs">
                    <ArrowUpDown className="w-3.5 h-3.5 text-[#A09E9B]" />
                    <select
                      value={sortBy}
                      onChange={(e) => setSortBy(e.target.value as SortOption)}
                      aria-label="Sort audit history"
                      className="bg-transparent text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none"
                    >
                      <option value="newest">Newest First</option>
                      <option value="score_desc">Highest Score</option>
                      <option value="score_asc">Lowest Score</option>
                      <option value="name_asc">Candidate A–Z</option>
                    </select>
                  </div>
                </div>
              </div>

              {filteredAudits.length === 0 ? (
                <div className="p-10 text-center space-y-3">
                  <FileCheck2 className="w-10 h-10 text-[#EA5A29] mx-auto" />
                  <div className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                    {audits.length === 0
                      ? 'No Resume Audits Generated Yet'
                      : 'No Matching Audit Reports'}
                  </div>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] max-w-md mx-auto">
                    {audits.length === 0
                      ? 'Upload a candidate PDF resume to run the 7-dimension scoring engine and generate your first branded 11-page UXD Vault report.'
                      : 'Try clearing your search query or switching the readiness tier filter.'}
                  </p>
                  {audits.length === 0 && (
                    <button
                      type="button"
                      onClick={handleStartNewAudit}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold transition-colors cursor-pointer"
                    >
                      <UploadCloud className="w-3.5 h-3.5" />
                      <span>Upload First Resume PDF</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-[#F8F7F5] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29] text-[11px] font-medium uppercase tracking-wide text-[#6B6B6B] dark:text-[#A8A49E]">
                          <th className="py-3 px-5">Candidate</th>
                          <th className="py-3 px-4">Report ID</th>
                          <th className="py-3 px-4">Score</th>
                          <th className="py-3 px-4">Readiness Tier</th>
                          <th className="py-3 px-4">Generated Date</th>
                          <th className="py-3 px-5 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] text-xs">
                        {paginatedAudits.map((audit) => {
                          const effectiveTier = classifyReadinessTier(
                            audit.overallScore,
                            thresholds
                          );
                          const isDeleting = confirmDeleteId === audit.id;

                          return (
                            <tr
                              key={audit.id}
                              className="hover:bg-[#FAF9F7] dark:hover:bg-[#282623]/60 transition-colors"
                            >
                              <td className="py-3.5 px-5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedAuditId(audit.id);
                                    setMode('viewing_report');
                                  }}
                                  className="text-left group"
                                >
                                  <div className="font-semibold text-[#191819] dark:text-[#F5F4F2] group-hover:text-[#EA5A29] transition-colors">
                                    {audit.candidateName}
                                  </div>
                                  <div className="text-[11px] text-[#6B6B6B] dark:text-[#A8A49E] truncate max-w-[260px]">
                                    {audit.resolvedTargetRole} · {audit.fileName}
                                  </div>
                                </button>
                              </td>
                              <td className="py-3.5 px-4 font-mono text-[11px] text-[#6B6B6B] dark:text-[#A8A49E] whitespace-nowrap tabular-nums">
                                {audit.reportId}
                              </td>
                              <td className="py-3.5 px-4 font-mono font-bold text-[#191819] dark:text-[#F5F4F2] whitespace-nowrap tabular-nums">
                                {audit.overallScore}
                                <span className="text-[#A09E9B] font-normal">/100</span>
                              </td>
                              <td className={`py-3.5 px-4 font-semibold whitespace-nowrap ${tierTextColor(effectiveTier)}`}>
                                {effectiveTier}
                              </td>
                              <td className="py-3.5 px-4 text-[#6B6B6B] dark:text-[#A8A49E] whitespace-nowrap font-mono text-[11px] tabular-nums">
                                {formatShortDate(audit.createdAt)}
                              </td>
                              <td className="py-3.5 px-5 text-right whitespace-nowrap">
                                <div className="inline-flex items-center justify-end gap-1">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSelectedAuditId(audit.id);
                                      setMode('viewing_report');
                                    }}
                                    className="h-8 px-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] text-xs font-medium text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors"
                                  >
                                    View
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setPdfPreviewAudit(audit)}
                                    title="Preview 11-Page PDF"
                                    aria-label={`Preview PDF for ${audit.candidateName}`}
                                    className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#EA5A29] hover:bg-[#FFF0E9] dark:hover:bg-[#EA5A29]/15 transition-colors"
                                  >
                                    <Eye className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => void handleDownloadPdfAction(audit)}
                                    title="Download 11-Page PDF"
                                    aria-label={`Download PDF for ${audit.candidateName}`}
                                    className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#EA5A29] hover:bg-[#FFF0E9] dark:hover:bg-[#EA5A29]/15 transition-colors"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenRegenerate(audit)}
                                    title="Edit profile & regenerate"
                                    aria-label={`Regenerate audit for ${audit.candidateName}`}
                                    className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors"
                                  >
                                    <RefreshCw className="w-3.5 h-3.5" />
                                  </button>

                                  {isDeleting ? (
                                    <div className="inline-flex items-center gap-1 ml-1">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void onDeleteAudit(audit.id);
                                          setConfirmDeleteId(null);
                                        }}
                                        className="h-8 px-2.5 rounded-[8px] bg-[#DC2626] hover:bg-[#B91C1C] text-white text-[11px] font-semibold transition-colors"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmDeleteId(null)}
                                        className="h-8 px-2 rounded-[8px] text-[11px] text-[#6B6B6B] hover:text-[#191819] dark:text-[#A8A49E] dark:hover:text-[#F5F4F2]"
                                      >
                                        Cancel
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteId(audit.id)}
                                      title="Delete audit"
                                      aria-label={`Delete audit for ${audit.candidateName}`}
                                      className="h-8 w-8 rounded-[8px] inline-flex items-center justify-center text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#DC2626]/10 transition-colors"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  )}
                                </div>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination Footer */}
                  <div className="px-5 py-3 border-t border-[#E7E5E2] dark:border-[#2E2C29] flex flex-wrap items-center justify-between gap-3 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                    <span className="font-mono tabular-nums">
                      Showing {(safePage - 1) * PAGE_SIZE + 1}–
                      {Math.min(safePage * PAGE_SIZE, filteredAudits.length)} of{' '}
                      {filteredAudits.length} audits · Raw PDFs are processed transiently and not retained in cloud storage
                    </span>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="h-8 px-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] disabled:opacity-40 inline-flex items-center gap-1 hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" />
                        <span>Prev</span>
                      </button>
                      <span className="px-2 font-mono tabular-nums">
                        {safePage} / {totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                        className="h-8 px-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] disabled:opacity-40 inline-flex items-center gap-1 hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors"
                      >
                        <span>Next</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </div>
          </>
        ) : (
          /* NEW AUDIT / EXTRACTION REVIEW & GENERATION WORKFLOW */
          <div className="space-y-5">
            {/* Processing Status Stepper */}
            <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="text-xs font-semibold uppercase tracking-wide text-[#6B6B6B] dark:text-[#A8A49E]">
                  {regeneratingAudit
                    ? `Regenerating Report · ${regeneratingAudit.reportId}`
                    : 'Audit Processing Status'}
                </div>
                <span className="text-xs font-mono font-semibold text-[#EA5A29] uppercase">
                  {processingStatus === 'idle' ? 'Ready for PDF upload' : processingStatus.replace('_', ' ')}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {PROCESSING_STEPS.map((st, idx) => {
                  const statusOrder: Record<AuditProcessingStatus, number> = {
                    uploaded: 0,
                    processing: 1,
                    analysing: 2,
                    generating_report: 3,
                    completed: 4,
                    failed: -1,
                  };
                  const currentIdx =
                    processingStatus === 'idle' ? -1 : statusOrder[processingStatus];
                  const isDone = currentIdx > idx || processingStatus === 'completed';
                  const isActive = currentIdx === idx;

                  return (
                    <div
                      key={st.key}
                      className={`rounded-lg border px-3 py-2 flex items-center gap-2 text-xs ${
                        isActive
                          ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29] font-semibold'
                          : isDone
                            ? 'border-[#15803D]/25 bg-[#ECFDF5] dark:bg-[#4ADE80]/10 text-[#15803D] dark:text-[#4ADE80]'
                            : 'border-[#E7E5E2] dark:border-[#2E2C29] text-[#A09E9B]'
                      }`}
                    >
                      {isDone ? (
                        <Check className="w-3.5 h-3.5 shrink-0" />
                      ) : isActive && processingStatus !== 'uploaded' ? (
                        <Loader2 className="w-3.5 h-3.5 shrink-0 animate-spin" />
                      ) : (
                        <span className="font-mono text-[11px] tabular-nums">0{idx + 1}</span>
                      )}
                      <span className="truncate">{st.label}</span>
                    </div>
                  );
                })}
              </div>

              {workflowError && (
                <div className="mt-3 rounded-lg border border-[#DC2626]/20 bg-[#FEF2F2] dark:bg-[#DC2626]/10 px-4 py-3 flex items-start gap-2.5 text-xs text-[#DC2626] dark:text-[#F87171]">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{workflowError}</span>
                </div>
              )}
            </div>

            {/* Step 1: Upload PDF + Optional Targets */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              {/* PDF Dropzone & Local Preview */}
              <div className="lg:col-span-7 rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                      1. Upload Resume PDF
                    </h2>
                    <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                      Supports text-based and scanned image PDFs (OCR enabled) up to 15 MB.
                    </p>
                  </div>
                  {selectedPdfPreviewUrl && (
                    <button
                      type="button"
                      onClick={() => setShowLocalPdfPreview((v) => !v)}
                      className="inline-flex items-center gap-1.5 h-8 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F8F7F5] dark:hover:bg-[#282623] transition-colors"
                    >
                      <Eye className="w-3.5 h-3.5 text-[#EA5A29]" />
                      <span>{showLocalPdfPreview ? 'Hide Preview' : 'Preview PDF'}</span>
                    </button>
                  )}
                </div>

                <div
                  data-resume-pdf-dropzone="true"
                  onDragEnter={handleDropZoneDragEnter}
                  onDragOver={handleDropZoneDragOver}
                  onDragLeave={handleDropZoneDragLeave}
                  onDrop={handleDropZoneDrop}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`rounded-xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                    isDragOverZone
                      ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15'
                      : 'border-[#E7E5E2] dark:border-[#3A3733] hover:border-[#EA5A29] bg-[#F8F7F5] dark:bg-[#141312]'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/pdf,.pdf"
                    onChange={handleFileInputChange}
                    className="hidden"
                  />
                  <UploadCloud className="w-8 h-8 text-[#EA5A29] mx-auto" />
                  <div className="text-sm font-medium text-[#191819] dark:text-[#F5F4F2] mt-2">
                    {pdfMeta.fileName
                      ? `Selected: ${pdfMeta.fileName}`
                      : 'Drag and drop resume PDF here, or click to browse'}
                  </div>
                  <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1 font-mono tabular-nums">
                    {pdfMeta.fileName
                      ? `${formatBytes(pdfMeta.byteLength)} · ${pdfMeta.pageCount} ${
                          pdfMeta.pageCount === 1 ? 'page' : 'pages'
                        }`
                      : 'PDF only (.pdf) · Max 15 MB · Up to 25 pages'}
                  </div>

                  {uploadProgressPct > 0 && uploadProgressPct <= 100 && (
                    <div className="max-w-xs mx-auto mt-3 h-1.5 rounded-full bg-[#EEECE9] dark:bg-[#2E2C29] overflow-hidden">
                      <div
                        className="h-full bg-[#EA5A29] transition-all duration-300"
                        style={{ width: `${uploadProgressPct}%` }}
                      />
                    </div>
                  )}
                </div>

                {showLocalPdfPreview && selectedPdfPreviewUrl && (
                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] overflow-hidden h-80 bg-white">
                    <iframe
                      src={selectedPdfPreviewUrl}
                      title="Uploaded Resume PDF Preview"
                      className="w-full h-full"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <span className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                    {regeneratingAudit && !selectedFile
                      ? 'Using confirmed profile from existing audit (upload a new PDF only if replacing the document).'
                      : 'Next: extract resume details so you can verify accuracy before generating your 11-page report.'}
                  </span>
                  <button
                    type="button"
                    disabled={
                      !pdfBase64 ||
                      processingStatus === 'processing' ||
                      processingStatus === 'analysing' ||
                      processingStatus === 'generating_report'
                    }
                    onClick={() => void handleRunExtraction()}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors"
                  >
                    {processingStatus === 'processing' ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileText className="w-3.5 h-3.5" />
                    )}
                    <span>
                      {extractedProfile ? 'Re-Extract PDF' : 'Extract Resume Information'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Optional Target Inputs */}
              <div className="lg:col-span-5 rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 space-y-3.5">
                <div>
                  <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                    2. Optional Target Positioning
                  </h2>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                    Leave Target Role blank if you want the AI consultant to recommend the most suitable positioning from the resume.
                  </p>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                    Target Job Role (Optional)
                  </span>
                  <input
                    type="text"
                    value={targets.targetRole}
                    onChange={(e) =>
                      setTargets((prev) => ({ ...prev, targetRole: e.target.value }))
                    }
                    placeholder="e.g. Product Designer, UX Researcher, Frontend Engineer"
                    className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                  />
                </label>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Target Industry (Optional)
                    </span>
                    <input
                      type="text"
                      value={targets.targetIndustry}
                      onChange={(e) =>
                        setTargets((prev) => ({ ...prev, targetIndustry: e.target.value }))
                      }
                      placeholder="e.g. B2B SaaS, Fintech, AI"
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Experience Level (Optional)
                    </span>
                    <select
                      value={targets.targetExperienceLevel}
                      onChange={(e) =>
                        setTargets((prev) => ({
                          ...prev,
                          targetExperienceLevel: e.target.value as ExperienceLevelOption,
                        }))
                      }
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    >
                      {EXPERIENCE_LEVEL_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Target Country / Market (Optional)
                    </span>
                    <input
                      type="text"
                      value={targets.targetCountry}
                      onChange={(e) =>
                        setTargets((prev) => ({ ...prev, targetCountry: e.target.value }))
                      }
                      placeholder="e.g. India, United States, UK, Remote"
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>

                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Portfolio URL Override (Optional)
                    </span>
                    <input
                      type="url"
                      value={targets.portfolioUrl}
                      onChange={(e) =>
                        setTargets((prev) => ({ ...prev, portfolioUrl: e.target.value }))
                      }
                      placeholder="https://..."
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                </div>
              </div>
            </div>

            {/* Step 3: Review & Confirm All 20 Extracted Resume Fields */}
            {extractedProfile && (
              <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-5 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E7E5E2] dark:border-[#2E2C29]">
                  <div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
                      <h2 className="text-[16px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                        3. Confirm or Correct Extracted Resume Details
                      </h2>
                    </div>
                    <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-0.5 font-mono">
                      Mode: {extractedProfile.extractionNotes?.isScannedPdf ? 'OCR (Scanned PDF)' : 'Direct PDF Text'} · Confidence: {extractedProfile.extractionNotes?.extractionConfidence || 'High'} · Detected: {extractedProfile.inferredExperienceLevel} ({extractedProfile.inferredProfession})
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={
                      processingStatus === 'analysing' ||
                      processingStatus === 'generating_report' ||
                      processingStatus === 'processing'
                    }
                    onClick={() => void handleGenerateAuditReport()}
                    className="inline-flex items-center gap-2 h-10 px-5 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors shrink-0"
                  >
                    {processingStatus === 'analysing' ||
                    processingStatus === 'generating_report' ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {processingStatus === 'analysing'
                        ? 'Analysing Resume...'
                        : processingStatus === 'generating_report'
                          ? 'Generating 11-Page Report...'
                          : regeneratingAudit
                            ? 'Confirm & Regenerate 11-Page Report'
                            : 'Confirm & Generate 11-Page Audit Report'}
                    </span>
                  </button>
                </div>

                {extractedProfile.extractionNotes?.limitations?.length > 0 && (
                  <div className="rounded-lg border border-[#B45309]/25 bg-[#FFFBEB] dark:bg-[#F59E0B]/10 px-4 py-2.5 text-xs text-[#B45309] dark:text-[#FCD34D]">
                    <strong>Extraction Notes:</strong>{' '}
                    {extractedProfile.extractionNotes.limitations.join(' · ')}
                  </div>
                )}

                {/* Core Contact & Positioning Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Full Name
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.fullName}
                      onChange={(e) => updateProfileField('fullName', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Email
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.email}
                      onChange={(e) => updateProfileField('email', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Phone Number
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.phoneNumber}
                      onChange={(e) => updateProfileField('phoneNumber', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Location
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.location}
                      onChange={(e) => updateProfileField('location', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      LinkedIn Profile
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.linkedinProfile}
                      onChange={(e) => updateProfileField('linkedinProfile', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Portfolio URL
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.portfolioUrl}
                      onChange={(e) => updateProfileField('portfolioUrl', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Total Experience
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.totalExperience}
                      onChange={(e) => updateProfileField('totalExperience', e.target.value)}
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Professional Headline
                    </span>
                    <input
                      type="text"
                      value={extractedProfile.professionalHeadline}
                      onChange={(e) =>
                        updateProfileField('professionalHeadline', e.target.value)
                      }
                      className="w-full h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                    Professional Summary
                  </span>
                  <textarea
                    rows={2}
                    value={extractedProfile.professionalSummary}
                    onChange={(e) => updateProfileField('professionalSummary', e.target.value)}
                    className="w-full p-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                  />
                </label>

                {/* Lists Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3.5">
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Previous Companies
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.previousCompanies)}
                      onChange={(e) =>
                        updateProfileField('previousCompanies', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Job Titles
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.jobTitles)}
                      onChange={(e) =>
                        updateProfileField('jobTitles', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Skills
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.skills)}
                      onChange={(e) =>
                        updateProfileField('skills', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Tools &amp; Technologies
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.toolsAndTechnologies)}
                      onChange={(e) =>
                        updateProfileField('toolsAndTechnologies', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Responsibilities
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.responsibilities)}
                      onChange={(e) =>
                        updateProfileField('responsibilities', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Certifications
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.certifications)}
                      onChange={(e) =>
                        updateProfileField('certifications', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Achievements
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.achievements)}
                      onChange={(e) =>
                        updateProfileField('achievements', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                      Measurable Results Found
                    </span>
                    <textarea
                      rows={3}
                      value={listToLines(extractedProfile.measurableResults)}
                      onChange={(e) =>
                        updateProfileField('measurableResults', linesToList(e.target.value))
                      }
                      className="w-full p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#141312] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]/30 focus:border-[#EA5A29]"
                    />
                  </label>
                </div>

                {/* Structured Employment, Projects & Education */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 pt-1">
                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                        Employment History ({extractedProfile.employmentHistory.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateProfileField('employmentHistory', [
                            ...extractedProfile.employmentHistory,
                            { role: '', company: '', duration: '', location: '', highlights: [] },
                          ])
                        }
                        className="text-xs font-semibold text-[#EA5A29] hover:underline"
                      >
                        + Add Role
                      </button>
                    </div>
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {extractedProfile.employmentHistory.map((emp, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg bg-[#F8F7F5] dark:bg-[#282623] p-2.5 space-y-1.5"
                        >
                          <input
                            type="text"
                            placeholder="Job Title"
                            value={emp.role}
                            onChange={(e) => updateEmploymentEntry(idx, { role: e.target.value })}
                            className="w-full h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              placeholder="Company"
                              value={emp.company}
                              onChange={(e) =>
                                updateEmploymentEntry(idx, { company: e.target.value })
                              }
                              className="h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                            />
                            <input
                              type="text"
                              placeholder="Duration"
                              value={emp.duration}
                              onChange={(e) =>
                                updateEmploymentEntry(idx, { duration: e.target.value })
                              }
                              className="h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                            />
                          </div>
                          <textarea
                            rows={2}
                            placeholder="Key highlights (one per line)"
                            value={emp.highlights.join('\n')}
                            onChange={(e) =>
                              updateEmploymentEntry(idx, {
                                highlights: e.target.value
                                  .split(/\r?\n/)
                                  .map((s) => s.trim())
                                  .filter(Boolean),
                              })
                            }
                            className="w-full p-2 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-[11px] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                        Projects ({extractedProfile.projects.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateProfileField('projects', [
                            ...extractedProfile.projects,
                            { title: '', role: '', duration: '', summary: '', outcomes: [] },
                          ])
                        }
                        className="text-xs font-semibold text-[#EA5A29] hover:underline"
                      >
                        + Add Project
                      </button>
                    </div>
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {extractedProfile.projects.map((proj, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg bg-[#F8F7F5] dark:bg-[#282623] p-2.5 space-y-1.5"
                        >
                          <input
                            type="text"
                            placeholder="Project Title"
                            value={proj.title}
                            onChange={(e) => updateProjectEntry(idx, { title: e.target.value })}
                            className="w-full h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                          />
                          <textarea
                            rows={2}
                            placeholder="Summary"
                            value={proj.summary}
                            onChange={(e) => updateProjectEntry(idx, { summary: e.target.value })}
                            className="w-full p-2 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-[11px] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="rounded-lg border border-[#E7E5E2] dark:border-[#2E2C29] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                        Educational Qualifications ({extractedProfile.educationalQualifications.length})
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          updateProfileField('educationalQualifications', [
                            ...extractedProfile.educationalQualifications,
                            { degree: '', institution: '', year: '', details: '' },
                          ])
                        }
                        className="text-xs font-semibold text-[#EA5A29] hover:underline"
                      >
                        + Add Degree
                      </button>
                    </div>
                    <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
                      {extractedProfile.educationalQualifications.map((edu, idx) => (
                        <div
                          key={idx}
                          className="rounded-lg bg-[#F8F7F5] dark:bg-[#282623] p-2.5 space-y-1.5"
                        >
                          <input
                            type="text"
                            placeholder="Degree / Program"
                            value={edu.degree}
                            onChange={(e) => updateEducationEntry(idx, { degree: e.target.value })}
                            className="w-full h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                          />
                          <div className="grid grid-cols-2 gap-1.5">
                            <input
                              type="text"
                              placeholder="Institution"
                              value={edu.institution}
                              onChange={(e) =>
                                updateEducationEntry(idx, { institution: e.target.value })
                              }
                              className="h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                            />
                            <input
                              type="text"
                              placeholder="Year"
                              value={edu.year}
                              onChange={(e) => updateEducationEntry(idx, { year: e.target.value })}
                              className="h-8 px-2.5 rounded-[6px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] text-xs text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:border-[#EA5A29]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <ResumeAuditPdfModal
        audit={pdfPreviewAudit}
        onClose={() => setPdfPreviewAudit(null)}
        onTrackDownload={(a) => void onTrackDownload(a)}
      />
    </div>
  );
}

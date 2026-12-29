import { useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Link2,
  Moon,
  RotateCcw,
  Send,
  Sun,
} from 'lucide-react';
import {
  PriorityLevel,
  Project,
  StatusDefinition,
  TaskItem,
  TeamMember,
  ViewMode,
} from '../types';
import {
  PRIORITY_LABELS,
  extractExternalUrl,
  isExternalUrlValue,
} from '../utils/statusStyles';
import { buildStandaloneLeadFormHtml } from '../utils/standaloneFormHtml';
import { PUBLIC_FORM_PATH, submitPublicLeadForm } from '../services/firestoreWorkspace';
import { CandidateAvatar } from './CandidateAvatar';
import { ResumePreviewModal } from './ResumePreviewModal';

const EXPERIENCE_OPTIONS = [
  '0-2 years',
  '3–5 years',
  '6–8 years',
  '9–10 years',
  '11+ years',
] as const;

const AI_EXPERIENCE_OPTIONS = [
  {
    value: 'Yes, launched',
    hint: 'Shipped AI-powered product or feature in production',
  },
  {
    value: 'Yes, designed but not launched',
    hint: 'Completed end-to-end UX/UI design awaiting release',
  },
  {
    value: 'Only prototypes or concepts',
    hint: 'Explorations, concepts, or interactive prototypes',
  },
  {
    value: 'No',
    hint: 'No AI-specific product work yet',
  },
] as const;

const NOTICE_OPTIONS = [
  'Immediate',
  '15 days',
  '30 days',
  '60 days',
  '90 days or more',
] as const;

const RELOCATION_OPTIONS = [
  'Any Indian Cities',
  'Dubai',
  'Other Gulf Countries',
  'Remote',
] as const;

const LOCATION_SUGGESTIONS = [
  'Bengaluru, India',
  'Mumbai, India',
  'Delhi NCR, India',
  'Hyderabad, India',
  'Pune, India',
  'Chennai, India',
  'Dubai, UAE',
  'Abu Dhabi, UAE',
  'Remote',
];

const PRIORITIES: PriorityLevel[] = ['urgent', 'high', 'medium', 'low'];

export function inferTrackFromExperience(
  yearsOfExperience: string,
  projects: Project[]
): string {
  const exp = yearsOfExperience.trim();
  let preferredId = 'proj-early';
  if (exp.startsWith('11+') || exp.startsWith('9')) {
    preferredId = 'proj-lead-staff';
  } else if (exp.startsWith('6')) {
    preferredId = 'proj-senior';
  } else if (exp.startsWith('3')) {
    preferredId = 'proj-mid';
  }
  if (projects.some((p) => p.id === preferredId)) return preferredId;
  return projects[0]?.id ?? '';
}

export function inferPriorityFromLead(
  yearsOfExperience: string,
  designedAiProduct: string,
  noticePeriod: string
): PriorityLevel {
  const ai = designedAiProduct.trim();
  const exp = yearsOfExperience.trim();
  const notice = noticePeriod.trim();
  const isSenior =
    exp.startsWith('6') || exp.startsWith('9') || exp.startsWith('11+');
  if (ai === 'Yes, launched' && isSenior && notice === 'Immediate') {
    return 'urgent';
  }
  if (ai === 'Yes, launched') return 'high';
  if (ai === 'No') return 'low';
  return 'medium';
}

interface WorkspaceLeadFormProps {
  mode: 'workspace';
  userUid: string;
  statuses: StatusDefinition[];
  projects: Project[];
  members: TeamMember[];
  nextCodeNumber: number;
  defaultProjectId: string;
  onCreateLead: (payload: {
    projectId: string;
    statusId: string;
    priority: PriorityLevel;
    assigneeId: string;
    fullName: string;
    email: string;
    contactNo: string;
    portfolioUrl: string;
    currentLocation: string;
    yearsOfExperience: string;
    designedAiProduct: string;
    noticePeriod: string;
    resumeUrl: string;
    message: string;
    expectedSalary: string;
    readyToRelocateIn: string;
  }) => void;
  onNavigateView: (view: ViewMode) => void;
}

interface PublicLeadFormProps {
  mode: 'public';
  targetUid: string;
  isDark: boolean;
  onToggleTheme: () => void;
  onExitPublicMode?: () => void;
}

type LeadFormViewProps = WorkspaceLeadFormProps | PublicLeadFormProps;

export function LeadFormView(props: LeadFormViewProps) {
  const isWorkspace = props.mode === 'workspace';
  const [previewingPublic, setPreviewingPublic] = useState(false);

  const sortedStatuses = useMemo(() => {
    if (!isWorkspace) return [];
    return [...props.statuses].sort((a, b) => a.order - b.order);
  }, [isWorkspace, props]);

  // Form fields (12 lead columns)
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [contactNo, setContactNo] = useState('');
  const [currentLocation, setCurrentLocation] = useState('');
  const [portfolioUrl, setPortfolioUrl] = useState('');
  const [resumeUrl, setResumeUrl] = useState('');
  const [yearsOfExperience, setYearsOfExperience] = useState<string>('3–5 years');
  const [designedAiProduct, setDesignedAiProduct] = useState<string>('Yes, launched');
  const [noticePeriod, setNoticePeriod] = useState<string>('30 days');
  const [expectedSalary, setExpectedSalary] = useState('');
  const [selectedRelocations, setSelectedRelocations] = useState<string[]>(['Dubai']);
  const [customRelocation, setCustomRelocation] = useState('');
  const [message, setMessage] = useState('');

  // Workspace routing state
  const [manualProjectId, setManualProjectId] = useState<string | null>(
    isWorkspace && props.defaultProjectId !== 'all' ? props.defaultProjectId : null
  );
  const [statusId, setStatusId] = useState<string>(
    isWorkspace ? sortedStatuses[0]?.id ?? '' : ''
  );
  const [manualPriority, setManualPriority] = useState<PriorityLevel | null>(null);
  const [assigneeId, setAssigneeId] = useState<string>(
    isWorkspace ? props.members[0]?.id ?? '' : ''
  );

  // Submission & UI feedback state
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<{
    name: string;
    code: string;
    statusName: string;
  } | null>(null);
  const [publicSubmittedName, setPublicSubmittedName] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [resumePreviewOpen, setResumePreviewOpen] = useState(false);

  const [publishedOriginInput, setPublishedOriginInput] = useState<string>(() => {
    try {
      return localStorage.getItem('uxd-vault-published-origin-v1') || '';
    } catch {
      return '';
    }
  });
  const [linkSourceMode, setLinkSourceMode] = useState<'published' | 'preview' | 'shared'>(() => {
    try {
      const savedOrigin = localStorage.getItem('uxd-vault-published-origin-v1') || '';
      if (savedOrigin.trim()) return 'published';
    } catch {
      // Ignore storage failures
    }
    if (typeof window !== 'undefined' && !window.location.hostname.startsWith('ais-dev-')) {
      return 'shared';
    }
    return 'published';
  });

  const handlePublishedOriginChange = (val: string) => {
    setPublishedOriginInput(val);
    try {
      if (val.trim()) {
        localStorage.setItem('uxd-vault-published-origin-v1', val.trim());
      } else {
        localStorage.removeItem('uxd-vault-published-origin-v1');
      }
    } catch {
      // Ignore storage failures
    }
  };

  const effectiveRelocationString = useMemo(() => {
    const parts = [...selectedRelocations];
    const custom = customRelocation.trim();
    if (custom) parts.push(custom);
    return parts.join(', ');
  }, [selectedRelocations, customRelocation]);

  const resolvedStatusId = useMemo(() => {
    if (!isWorkspace) return '';
    return sortedStatuses.some((s) => s.id === statusId)
      ? statusId
      : sortedStatuses[0]?.id ?? '';
  }, [isWorkspace, sortedStatuses, statusId]);

  const resolvedProjectId = useMemo(() => {
    if (!isWorkspace) return '';
    if (manualProjectId && props.projects.some((p) => p.id === manualProjectId)) {
      return manualProjectId;
    }
    return inferTrackFromExperience(yearsOfExperience, props.projects);
  }, [isWorkspace, manualProjectId, props, yearsOfExperience]);

  const resolvedPriority = useMemo(() => {
    if (manualPriority) return manualPriority;
    return inferPriorityFromLead(yearsOfExperience, designedAiProduct, noticePeriod);
  }, [manualPriority, yearsOfExperience, designedAiProduct, noticePeriod]);

  const { publicShareUrl, isDevOrigin, publishedUrlValid } = useMemo(() => {
    if (!isWorkspace || typeof window === 'undefined') {
      return { publicShareUrl: '', isDevOrigin: false, publishedUrlValid: false };
    }
    const currentUrl = new URL(window.location.href);
    const devHost = currentUrl.hostname.startsWith('ais-dev-');

    if (linkSourceMode === 'published' && publishedOriginInput.trim()) {
      const raw = publishedOriginInput.trim();
      const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      try {
        const parsed = new URL(withScheme);
        parsed.pathname = PUBLIC_FORM_PATH;
        parsed.search = '';
        parsed.hash = '';
        return { publicShareUrl: parsed.toString(), isDevOrigin: devHost, publishedUrlValid: true };
      } catch {
        return { publicShareUrl: '', isDevOrigin: devHost, publishedUrlValid: false };
      }
    }

    const url = new URL(window.location.href);
    if (linkSourceMode === 'shared' && devHost) {
      url.hostname = url.hostname.replace(/^ais-dev-/, 'ais-pre-');
    }
    url.pathname = PUBLIC_FORM_PATH;
    url.search = '';
    url.hash = '';
    return { publicShareUrl: url.toString(), isDevOrigin: devHost, publishedUrlValid: true };
  }, [isWorkspace, props, linkSourceMode, publishedOriginInput]);

  const resetFormFields = () => {
    setFullName('');
    setEmail('');
    setContactNo('');
    setCurrentLocation('');
    setPortfolioUrl('');
    setResumeUrl('');
    setYearsOfExperience('3–5 years');
    setDesignedAiProduct('Yes, launched');
    setNoticePeriod('30 days');
    setExpectedSalary('');
    setSelectedRelocations(['Dubai']);
    setCustomRelocation('');
    setMessage('');
    setManualProjectId(
      isWorkspace && props.defaultProjectId !== 'all' ? props.defaultProjectId : null
    );
    setManualPriority(null);
    setSubmitError(null);
  };

  const toggleRelocation = (option: string) => {
    setSelectedRelocations((prev) =>
      prev.includes(option) ? prev.filter((item) => item !== option) : [...prev, option]
    );
  };

  const handleCopyShareLink = async () => {
    if (!publicShareUrl) return;
    try {
      await navigator.clipboard.writeText(publicShareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2400);
    } catch {
      setCopiedLink(false);
    }
  };

  const handleDownloadStandaloneHtml = () => {
    if (!isWorkspace) return;
    const html = buildStandaloneLeadFormHtml(props.userUid);
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'uxd-vault-lead-form.html';
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSubmit = async (e: React.FormEvent, goToTableAfter = false) => {
    e.preventDefault();
    setSubmitError(null);

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setSubmitError('Please enter the candidate or lead full name.');
      return;
    }

    if (isWorkspace && !previewingPublic) {
      const assignedCode = `CND-${props.nextCodeNumber}`;
      const chosenStatus = sortedStatuses.find((s) => s.id === resolvedStatusId);
      props.onCreateLead({
        projectId: resolvedProjectId,
        statusId: resolvedStatusId,
        priority: resolvedPriority,
        assigneeId: assigneeId || props.members[0]?.id || 'member-priya',
        fullName: trimmedName,
        email: email.trim(),
        contactNo: contactNo.trim(),
        portfolioUrl: portfolioUrl.trim(),
        currentLocation: currentLocation.trim(),
        yearsOfExperience,
        designedAiProduct,
        noticePeriod,
        resumeUrl: resumeUrl.trim(),
        message: message.trim(),
        expectedSalary: expectedSalary.trim(),
        readyToRelocateIn: effectiveRelocationString,
      });

      setSavedNotice({
        name: trimmedName,
        code: assignedCode,
        statusName: chosenStatus?.name ?? 'New Submissions',
      });
      resetFormFields();

      if (goToTableAfter) {
        props.onNavigateView('list');
      }
      return;
    }

    // Public Lead Form Submission (or workspace public preview test)
    const targetUid = isWorkspace ? props.userUid : props.targetUid;
    setSubmitting(true);
    try {
      await submitPublicLeadForm(targetUid, {
        fullName: trimmedName,
        email: email.trim(),
        contactNo: contactNo.trim(),
        portfolioUrl: portfolioUrl.trim(),
        currentLocation: currentLocation.trim(),
        yearsOfExperience,
        designedAiProduct,
        noticePeriod,
        resumeUrl: resumeUrl.trim(),
        message: message.trim(),
        expectedSalary: expectedSalary.trim(),
        readyToRelocateIn: effectiveRelocationString,
      });
      setPublicSubmittedName(trimmedName);
      resetFormFields();
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Could not submit the form right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const validPortfolioHref = extractExternalUrl(portfolioUrl);
  const validResumeHref = extractExternalUrl(resumeUrl);

  const previewTaskForResumeModal: TaskItem | null = resumePreviewOpen && validResumeHref
    ? {
        id: 'preview-resume',
        code: isWorkspace ? `CND-${props.nextCodeNumber}` : 'LEAD',
        projectId: resolvedProjectId,
        statusId: resolvedStatusId,
        order: 0,
        priority: resolvedPriority,
        assigneeId: assigneeId,
        updatedAt: new Date().toISOString(),
        statusHistory: [],
        timestamp: '',
        fullName: fullName.trim() || 'Candidate',
        email: email.trim(),
        contactNo: contactNo.trim(),
        portfolioUrl: portfolioUrl.trim(),
        currentLocation: currentLocation.trim(),
        yearsOfExperience,
        designedAiProduct,
        noticePeriod,
        resumeUrl: resumeUrl.trim(),
        message: message.trim(),
        expectedSalary: expectedSalary.trim(),
        readyToRelocateIn: effectiveRelocationString,
      }
    : null;

  const inputClass =
    'w-full h-10 px-3.5 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29] focus:bg-[#FFFFFF] dark:focus:bg-[#1F1E1C] transition-colors';

  const labelClass = 'block text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]';

  const showPublicLayout = !isWorkspace || previewingPublic;

  // Confirmation Screen for Public Lead Submission
  if (showPublicLayout && publicSubmittedName) {
    return (
      <div className="min-h-screen h-full overflow-y-auto bg-[#FAF9F7] dark:bg-[#141312] px-4 sm:px-6 py-10 flex flex-col items-center justify-center">
        <div className="w-full max-w-lg rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-8 text-center">
          <div className="w-12 h-12 rounded-full bg-[#15803D]/15 text-[#15803D] dark:text-[#4ADE80] mx-auto flex items-center justify-center mb-4">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <h1 className="text-[20px] font-bold tracking-[-0.02em] text-[#191819] dark:text-[#F5F4F2]">
            Application Submitted
          </h1>
          <p className="mt-2 text-[14px] text-[#6B6B6B] dark:text-[#A8A49E] leading-relaxed">
            Thank you, <span className="font-semibold text-[#191819] dark:text-[#F5F4F2]">{publicSubmittedName}</span>. Your profile, portfolio, and resume details have been added directly to the hiring pipeline.
          </p>

          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setPublicSubmittedName(null)}
              className="h-10 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold transition-colors cursor-pointer"
            >
              Submit Another Response
            </button>
            {isWorkspace && previewingPublic && (
              <button
                type="button"
                onClick={() => {
                  setPublicSubmittedName(null);
                  setPreviewingPublic(false);
                }}
                className="h-10 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
              >
                Back to Workspace Form
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`h-full overflow-y-auto ${
        showPublicLayout ? 'min-h-screen bg-[#FAF9F7] dark:bg-[#141312]' : ''
      } px-4 sm:px-8 py-7`}
    >
      <div className={`${showPublicLayout ? 'max-w-3xl' : 'max-w-6xl'} mx-auto space-y-6 pb-12`}>
        {/* Public Top Bar when opened externally or previewing */}
        {showPublicLayout && (
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-[#E7E5E2] dark:border-[#2E2C29]">
            <div className="flex items-center gap-2.5">
              <img
                src="/assets/aistudio/image_9e6b3606.png"
                alt="UXD Vault official logo"
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-[8px] object-cover bg-[#191819] shrink-0"
              />
              <span className="font-semibold text-[16px] tracking-[-0.02em] text-[#191819] dark:text-[#F5F4F2]">
                UXD Vault
              </span>
            </div>

            <div className="flex items-center gap-2">
              {isWorkspace && previewingPublic ? (
                <button
                  type="button"
                  onClick={() => setPreviewingPublic(false)}
                  className="h-9 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
                >
                  Exit Public Preview
                </button>
              ) : (
                !isWorkspace && (
                  <>
                    <button
                      type="button"
                      onClick={props.onToggleTheme}
                      aria-label={props.isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                      className="h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {props.isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
                      <span>{props.isDark ? 'Light' : 'Dark'}</span>
                    </button>
                    {props.onExitPublicMode && (
                      <button
                        type="button"
                        onClick={props.onExitPublicMode}
                        className="h-9 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] cursor-pointer"
                      >
                        Workspace Sign In
                      </button>
                    )}
                  </>
                )
              )}
            </div>
          </div>
        )}

        {/* Page Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-[#E7E5E2] dark:border-[#2E2C29] pb-5">
          <div>
            <h1 className="text-[28px] sm:text-[30px] font-bold tracking-[-0.025em] leading-tight text-[#191819] dark:text-[#F5F4F2]">
              {showPublicLayout ? 'Candidate & Lead Intake Form' : 'Lead Intake Form'}
            </h1>
            <p className="mt-1 text-[14px] text-[#6B6B6B] dark:text-[#A8A49E] max-w-2xl">
              {showPublicLayout
                ? 'Share your contact details, portfolio, resume, AI product work, notice period, and relocation preferences.'
                : 'Collect every lead detail in one structured form or copy the shareable link so candidates can submit directly into New Submissions.'}
            </p>
          </div>
        </div>

        {/* Shareable Public Link Bar (Workspace Mode) */}
        {isWorkspace && !previewingPublic && (
          <section className="rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-4 sm:p-5 space-y-3.5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                <Link2 className="w-4 h-4 text-[#EA5A29] shrink-0" />
                <span>Public Lead Intake Link</span>
              </div>

              {isDevOrigin && (
                <div
                  role="tablist"
                  aria-label="Share link target"
                  className="inline-flex items-center p-0.5 rounded-[8px] bg-[#F4F2EF] dark:bg-[#282623] border border-[#E7E5E2] dark:border-[#3A3733] self-start lg:self-auto"
                >
                  <button
                    type="button"
                    role="tab"
                    aria-selected={linkSourceMode === 'published'}
                    onClick={() => setLinkSourceMode('published')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[6px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      linkSourceMode === 'published'
                        ? 'bg-[#FFFFFF] dark:bg-[#1F1E1C] text-[#191819] dark:text-[#F5F4F2]'
                        : 'text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                    }`}
                  >
                    Published URL
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={linkSourceMode === 'preview'}
                    onClick={() => setLinkSourceMode('preview')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[6px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      linkSourceMode === 'preview'
                        ? 'bg-[#FFFFFF] dark:bg-[#1F1E1C] text-[#191819] dark:text-[#F5F4F2]'
                        : 'text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                    }`}
                  >
                    Dev Test Link
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={linkSourceMode === 'shared'}
                    onClick={() => setLinkSourceMode('shared')}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-[6px] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      linkSourceMode === 'shared'
                        ? 'bg-[#FFFFFF] dark:bg-[#1F1E1C] text-[#191819] dark:text-[#F5F4F2]'
                        : 'text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                    }`}
                  >
                    Shared App URL
                  </button>
                </div>
              )}
            </div>

            {isDevOrigin && linkSourceMode === 'published' && (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="published-origin-input"
                  className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] whitespace-nowrap shrink-0"
                >
                  Published Base URL
                </label>
                <input
                  id="published-origin-input"
                  type="url"
                  value={publishedOriginInput}
                  onChange={(e) => handlePublishedOriginChange(e.target.value)}
                  placeholder="Click Publish (top-right) and paste your https://...run.app URL here"
                  className="flex-1 h-9 px-3 text-xs font-mono rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
                />
              </div>
            )}

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <input
                type="text"
                readOnly
                value={
                  publicShareUrl ||
                  (linkSourceMode === 'published'
                    ? 'Paste your Published URL above (or use Download Form HTML below)'
                    : '')
                }
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Shareable public lead intake URL"
                className="flex-1 h-10 px-3.5 text-xs font-mono rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
              />
              <button
                type="button"
                disabled={!publicShareUrl}
                onClick={() => void handleCopyShareLink()}
                className="h-10 px-4 rounded-[8px] bg-[#191819] hover:bg-[#2C2A2B] dark:bg-[#F5F4F2] dark:hover:bg-[#E7E5E2] disabled:opacity-50 text-white dark:text-[#191819] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedLink ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Copied Link</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Public Link</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSubmitError(null);
                  setPublicSubmittedName(null);
                  setPreviewingPublic(true);
                }}
                className="h-10 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-[#6B6B6B] dark:text-[#A8A49E]" />
                <span>Preview Public Form</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadStandaloneHtml}
                className="h-10 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-[#6B6B6B] dark:text-[#A8A49E]" />
                <span>Download Form (.html)</span>
              </button>
            </div>

            {isDevOrigin ? (
              <p className="text-[11px] leading-relaxed text-[#6B6B6B] dark:text-[#A8A49E]">
                {linkSourceMode === 'published' && (
                  <>
                    {publishedUrlValid && publicShareUrl ? (
                      'Anyone with this Published URL can submit the form without signing in — entries sync straight to New Submissions.'
                    ) : (
                      <>
                        AI Studio&apos;s <span className="font-mono">ais-pre-...</span> preview is not a public web link until deployed. Either click <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">Publish</strong> in the top-right bar and paste your live <span className="font-mono">*.run.app</span> URL above, or click <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">Download Form (.html)</strong> to host a standalone public form on Netlify Drop, Vercel, GitHub Pages, or Firebase Hosting.
                      </>
                    )}
                  </>
                )}
                {linkSourceMode === 'preview' && (
                  <>
                    This <span className="font-mono">ais-dev-...</span> test link opens the standalone form immediately in your signed-in browser session; for external candidates, use a <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">Published URL</strong> or host the downloaded <span className="font-mono">.html</span> file.
                  </>
                )}
                {linkSourceMode === 'shared' && (
                  <>
                    Note: <span className="font-mono">ais-pre-...</span> returns <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">404 Page not found</strong> unless your workspace has an active shared runtime. Use <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">Published URL</strong> or <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">Download Form (.html)</strong> for a guaranteed public link.
                  </>
                )}
              </p>
            ) : (
              <p className="text-[11px] text-[#6B6B6B] dark:text-[#A8A49E]">
                Anyone with this link can submit their details without signing in — entries sync straight to <strong className="font-medium text-[#191819] dark:text-[#F5F4F2]">New Submissions</strong>.
              </p>
            )}
          </section>
        )}

        {/* Workspace Save Confirmation Banner */}
        {isWorkspace && !previewingPublic && savedNotice && (
          <div className="rounded-[12px] border border-[#15803D]/30 bg-[#15803D]/[0.08] dark:bg-[#4ADE80]/[0.12] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-[13px] text-[#15803D] dark:text-[#4ADE80]">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                Saved <strong className="font-semibold">{savedNotice.name}</strong> ({savedNotice.code}) into{' '}
                <strong className="font-semibold">{savedNotice.statusName}</strong>.
              </span>
            </div>
            <button
              type="button"
              onClick={() => props.onNavigateView('list')}
              className="text-xs font-semibold text-[#EA5A29] hover:underline whitespace-nowrap cursor-pointer"
            >
              <span>View in Leads</span>
            </button>
          </div>
        )}

        {submitError && (
          <div
            role="alert"
            className="rounded-[12px] border border-[#DC2626]/30 bg-[#DC2626]/[0.08] px-4 py-3 text-[13px] text-[#DC2626] dark:text-[#F87171]"
          >
            {submitError}
          </div>
        )}

        {/* Form Body */}
        <form
          onSubmit={(e) => void handleSubmit(e, false)}
          className={`grid grid-cols-1 ${
            showPublicLayout ? '' : 'lg:grid-cols-12'
          } gap-6 items-start`}
        >
          {/* Left Column: All 12 Lead Information Fields */}
          <div className={`${showPublicLayout ? '' : 'lg:col-span-8'} space-y-5`}>
            {/* Section 1: Identity & Contact */}
            <section className="rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-5 sm:p-6 space-y-4">
              <div>
                <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                  01. Candidate Identity &amp; Contact
                </h2>
                <p className="text-xs text-[#A09E9B] mt-0.5">
                  Core contact details and current city.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="lead-fullname" className={labelClass}>
                    Full Name <span className="text-[#DC2626] dark:text-[#F87171]">*</span>
                  </label>
                  <input
                    id="lead-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="e.g. Ananya Kulkarni"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-email" className={labelClass}>
                    Email ID {showPublicLayout && <span className="text-[#DC2626] dark:text-[#F87171]">*</span>}
                  </label>
                  <input
                    id="lead-email"
                    type="email"
                    required={showPublicLayout}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@domain.com"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-contact" className={labelClass}>
                    Contact No / WhatsApp
                  </label>
                  <input
                    id="lead-contact"
                    type="tel"
                    value={contactNo}
                    onChange={(e) => setContactNo(e.target.value)}
                    placeholder="+91 98204 51290 or +971 50 123 4567"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-location" className={labelClass}>
                    Current Location
                  </label>
                  <input
                    id="lead-location"
                    type="text"
                    list="lead-location-suggestions"
                    value={currentLocation}
                    onChange={(e) => setCurrentLocation(e.target.value)}
                    placeholder="e.g. Bengaluru, India or Dubai, UAE"
                    className={inputClass}
                  />
                  <datalist id="lead-location-suggestions">
                    {LOCATION_SUGGESTIONS.map((city) => (
                      <option key={city} value={city} />
                    ))}
                  </datalist>
                </div>
              </div>
            </section>

            {/* Section 2: Portfolio, Resume & Experience */}
            <section className="rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                  02. Portfolio, Resume &amp; AI Product Background
                </h2>
                <p className="text-xs text-[#A09E9B] mt-0.5">
                  Work links, design seniority, and AI product experience.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="lead-portfolio" className={labelClass}>
                      Portfolio URL
                    </label>
                    {validPortfolioHref && (
                      <a
                        href={validPortfolioHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] font-semibold text-[#EA5A29] hover:underline inline-flex items-center gap-1"
                      >
                        <span>Test link</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                  <input
                    id="lead-portfolio"
                    type="text"
                    value={portfolioUrl}
                    onChange={(e) => setPortfolioUrl(e.target.value)}
                    placeholder="https://behance.net/... or https://framer.website"
                    className={inputClass}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="lead-resume" className={labelClass}>
                      Resume Link (Google Drive / Docs / PDF)
                    </label>
                    {validResumeHref && (
                      <button
                        type="button"
                        onClick={() => setResumePreviewOpen(true)}
                        className="text-[11px] font-semibold text-[#EA5A29] hover:underline inline-flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3" />
                        <span>Preview</span>
                      </button>
                    )}
                  </div>
                  <input
                    id="lead-resume"
                    type="text"
                    value={resumeUrl}
                    onChange={(e) => setResumeUrl(e.target.value)}
                    placeholder="https://drive.google.com/file/d/... or PDF link"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Years of Experience */}
              <div className="space-y-2">
                <span className={labelClass}>Years of Experience</span>
                <div
                  role="radiogroup"
                  aria-label="Years of Experience"
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2"
                >
                  {EXPERIENCE_OPTIONS.map((opt) => {
                    const active = yearsOfExperience === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setYearsOfExperience(opt)}
                        className={`h-10 px-3 rounded-[8px] border text-xs font-medium font-mono tabular-nums transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29]'
                            : 'border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* AI-Powered Product Experience */}
              <div className="space-y-2">
                <span className={labelClass}>
                  Have you designed an AI-powered product or feature?
                </span>
                <div
                  role="radiogroup"
                  aria-label="AI product design experience"
                  className="grid grid-cols-1 sm:grid-cols-2 gap-2.5"
                >
                  {AI_EXPERIENCE_OPTIONS.map((opt) => {
                    const active = designedAiProduct === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setDesignedAiProduct(opt.value)}
                        className={`p-3 rounded-[10px] border text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15'
                            : 'border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C]'
                        }`}
                      >
                        <div
                          className={`text-xs font-semibold ${
                            active
                              ? 'text-[#EA5A29]'
                              : 'text-[#191819] dark:text-[#F5F4F2]'
                          }`}
                        >
                          {opt.value}
                        </div>
                        <div className="text-[11px] text-[#A09E9B] mt-0.5 leading-snug">
                          {opt.hint}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            {/* Section 3: Availability, Compensation & Relocation */}
            <section className="rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                  03. Availability, Salary &amp; Relocation
                </h2>
                <p className="text-xs text-[#A09E9B] mt-0.5">
                  Notice period, expected compensation, relocation options, and message.
                </p>
              </div>

              {/* Notice Period */}
              <div className="space-y-2">
                <span className={labelClass}>What is your notice period?</span>
                <div
                  role="radiogroup"
                  aria-label="Notice period"
                  className="grid grid-cols-2 sm:grid-cols-5 gap-2"
                >
                  {NOTICE_OPTIONS.map((opt) => {
                    const active = noticePeriod === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setNoticePeriod(opt)}
                        className={`h-10 px-2.5 rounded-[8px] border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          active
                            ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29]'
                            : 'border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="lead-salary" className={labelClass}>
                    Expected Salary
                  </label>
                  <input
                    id="lead-salary"
                    type="text"
                    value={expectedSalary}
                    onChange={(e) => setExpectedSalary(e.target.value)}
                    placeholder="e.g. ₹24 LPA or AED 18,000 / mo"
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-relocate-custom" className={labelClass}>
                    Other Relocation Location (optional)
                  </label>
                  <input
                    id="lead-relocate-custom"
                    type="text"
                    value={customRelocation}
                    onChange={(e) => setCustomRelocation(e.target.value)}
                    placeholder="e.g. Abu Dhabi, Singapore, London"
                    className={inputClass}
                  />
                </div>
              </div>

              {/* Relocation Multi-Select */}
              <div className="space-y-2">
                <span className={labelClass}>Ready to relocate in</span>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {RELOCATION_OPTIONS.map((opt) => {
                    const checked = selectedRelocations.includes(opt);
                    return (
                      <label
                        key={opt}
                        className={`min-h-10 px-3 py-2 rounded-[8px] border flex items-center gap-2 text-xs font-medium cursor-pointer transition-colors ${
                          checked
                            ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29]'
                            : 'border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2]'
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleRelocation(opt)}
                          className="rounded border-[#E7E5E2] dark:border-[#3A3733] accent-[#EA5A29] focus:ring-[#EA5A29]"
                        />
                        <span className="truncate">{opt}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Any Message */}
              <div className="space-y-1.5">
                <label htmlFor="lead-message" className={labelClass}>
                  Any Message / Cover Note
                </label>
                <textarea
                  id="lead-message"
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  placeholder="Share highlights of key design systems, AI features, case studies, or interview notes..."
                  className="w-full px-3.5 py-2.5 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29] focus:bg-[#FFFFFF] dark:focus:bg-[#1F1E1C] transition-colors"
                />
              </div>
            </section>

            {/* Public Submit Footer */}
            {showPublicLayout && (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={resetFormFields}
                  className="h-10 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-xs font-semibold text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Clear Form</span>
                </button>

                <button
                  type="submit"
                  disabled={submitting}
                  className="h-10 px-6 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] disabled:opacity-60 text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Submitting...' : 'Submit Lead Details'}</span>
                </button>
              </div>
            )}
          </div>

          {/* Right Column (Workspace Mode Only): Live Preview & Pipeline Routing */}
          {isWorkspace && !previewingPublic && (
            <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-6">
              {/* Live Candidate Snapshot Preview */}
              <div className="rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-5 space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-[#A09E9B]">
                    Live Record Preview
                  </span>
                  <span className="text-xs font-mono tabular-nums text-[#A09E9B]">
                    CND-{props.nextCodeNumber}
                  </span>
                </div>

                <div className="flex items-center gap-3">
                  <CandidateAvatar name={fullName || 'New Lead'} size="lg" />
                  <div className="min-w-0">
                    <div className="text-[14px] font-semibold text-[#191819] dark:text-[#F5F4F2] truncate">
                      {fullName.trim() || 'Candidate Name'}
                    </div>
                    <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] truncate">
                      {email.trim() || 'email@domain.com'}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-[#E7E5E2] dark:border-[#2E2C29] grid grid-cols-2 gap-y-2.5 gap-x-3 text-xs">
                  <div>
                    <div className="text-[#A09E9B]">Experience</div>
                    <div className="font-mono tabular-nums font-medium text-[#191819] dark:text-[#F5F4F2] mt-0.5">
                      {yearsOfExperience}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#A09E9B]">Notice</div>
                    <div className="font-mono tabular-nums font-medium text-[#191819] dark:text-[#F5F4F2] mt-0.5">
                      {noticePeriod}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#A09E9B]">Location</div>
                    <div className="font-medium text-[#191819] dark:text-[#F5F4F2] truncate mt-0.5">
                      {currentLocation.trim() || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#A09E9B]">Links</div>
                    <div className="font-medium text-[#191819] dark:text-[#F5F4F2] mt-0.5">
                      {isExternalUrlValue(portfolioUrl) ? 'Portfolio' : 'No portfolio'} ·{' '}
                      {isExternalUrlValue(resumeUrl) ? 'Resume' : 'No resume'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Pipeline & Triage Routing */}
              <div className="rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-5 space-y-4">
                <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                  Pipeline Routing
                </h2>

                <div className="space-y-1.5">
                  <label htmlFor="lead-route-status" className={labelClass}>
                    Initial Status
                  </label>
                  <select
                    id="lead-route-status"
                    value={resolvedStatusId}
                    onChange={(e) => setStatusId(e.target.value)}
                    className={inputClass}
                  >
                    {sortedStatuses.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-route-project" className={labelClass}>
                    Role / Track
                  </label>
                  <select
                    id="lead-route-project"
                    value={resolvedProjectId}
                    onChange={(e) => setManualProjectId(e.target.value)}
                    className={inputClass}
                  >
                    {props.projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <span className={labelClass}>Priority</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {PRIORITIES.map((p) => {
                      const active = resolvedPriority === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          onClick={() => setManualPriority(p)}
                          className={`h-8 px-2 rounded-[8px] border text-xs font-medium transition-colors cursor-pointer ${
                            active
                              ? 'border-[#EA5A29] bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29]'
                              : 'border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] text-[#6B6B6B] dark:text-[#A8A49E]'
                          }`}
                        >
                          {PRIORITY_LABELS[p]}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="lead-route-owner" className={labelClass}>
                    Assigned Reviewer
                  </label>
                  <select
                    id="lead-route-owner"
                    value={assigneeId}
                    onChange={(e) => setAssigneeId(e.target.value)}
                    className={inputClass}
                  >
                    {props.members.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="pt-2 space-y-2">
                  <button
                    type="submit"
                    className="w-full h-10 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span>Save Lead to Pipeline</span>
                  </button>

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={(e) => void handleSubmit(e, true)}
                      className="h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Save &amp; View Table
                    </button>
                    <button
                      type="button"
                      onClick={resetFormFields}
                      className="h-9 px-3 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#1F1E1C] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Clear Form</span>
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          )}
        </form>
      </div>

      <ResumePreviewModal
        task={previewTaskForResumeModal}
        onClose={() => setResumePreviewOpen(false)}
      />
    </div>
  );
}

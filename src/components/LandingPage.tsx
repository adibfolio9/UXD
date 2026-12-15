import { useState } from 'react';
import {
  ArrowRight,
  Check,
  FileSpreadsheet,
  Kanban,
  Layers,
  Moon,
  Send,
  ShieldCheck,
  Sun,
} from 'lucide-react';
import heroWorkspaceImg from '../assets/images/uxd_hero_workspace_1795166653193.jpg';
import sheetSyncImg from '../assets/images/uxd_sheet_sync_1795166652457.jpg';
import intakeStudioImg from '../assets/images/uxd_intake_studio_1795166653255.jpg';

interface LandingPageProps {
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenSignUp: () => void;
  onOpenSignIn: () => void;
}

const PIPELINE_STAGES = [
  {
    id: 'applied',
    label: 'Applied',
    count: 412,
    summary:
      'Every Form Response, CSV row, and public intake submission lands here deduplicated by email, phone number, and portfolio link.',
    sampleCandidate: {
      name: 'Aryan Sharma',
      code: 'CND-689',
      experience: '6–8 years',
      aiWork: 'Yes, launched',
      location: 'Bengaluru, India',
      notice: '30 days',
    },
  },
  {
    id: 'review',
    label: 'Portfolio Review',
    count: 96,
    summary:
      'Review live portfolio URLs, AI product launches, and PDF resumes side-by-side without leaving the candidate drawer.',
    sampleCandidate: {
      name: 'Meera Krishnan',
      code: 'CND-542',
      experience: '9–10 years',
      aiWork: 'Yes, launched',
      location: 'Mumbai, India',
      notice: '15 days',
    },
  },
  {
    id: 'challenge',
    label: 'Design Challenge',
    count: 54,
    summary:
      'Track active take-home reviews and structured panel evaluations with configurable WIP limits per column.',
    sampleCandidate: {
      name: 'Rohan Kulkarni',
      code: 'CND-418',
      experience: '3–5 years',
      aiWork: 'Yes, designed but not launched',
      location: 'Dubai, UAE',
      notice: 'Immediate',
    },
  },
  {
    id: 'final',
    label: 'Final Panel',
    count: 27,
    summary:
      'Compare expected compensation, notice period, and relocation readiness cleanly before extending an offer.',
    sampleCandidate: {
      name: 'Ananya Deshmukh',
      code: 'CND-209',
      experience: '11+ years',
      aiWork: 'Yes, launched',
      location: 'Hyderabad, India',
      notice: '60 days',
    },
  },
] as const;

export function LandingPage({
  isDark,
  onToggleTheme,
  onOpenSignUp,
  onOpenSignIn,
}: LandingPageProps) {
  const [activeStageId, setActiveStageId] = useState<(typeof PIPELINE_STAGES)[number]['id']>(
    'applied'
  );
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [sheetImgFailed, setSheetImgFailed] = useState(false);
  const [studioImgFailed, setStudioImgFailed] = useState(false);

  const activeStage =
    PIPELINE_STAGES.find((stage) => stage.id === activeStageId) ?? PIPELINE_STAGES[0];

  return (
    <div
      id="top"
      className="min-h-screen bg-[#F8F7F5] dark:bg-[#141312] text-[#191819] dark:text-[#F5F4F2] flex flex-col"
    >
      {/* Top Bar: Strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1B1A18]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single clean brand wordmark */}
          <a
            href="#top"
            className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] rounded-lg"
          >
            <img
              src="/assets/aistudio/image_9e6b3606.png"
              alt="UXD Vault logo"
              referrerPolicy="no-referrer"
              className="w-7 h-7 rounded-lg object-cover bg-[#191819] shrink-0"
            />
            <span className="font-semibold text-[15px] tracking-[-0.01em] text-[#191819] dark:text-[#F5F4F2]">
              UXD Vault
            </span>
          </a>

          {/* Zone 2: Concise single-line navigation links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-7 text-[13px] font-medium text-[#6B6B6B] dark:text-[#A8A49E]"
          >
            <a
              href="#capabilities"
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Pipeline
            </a>
            <a
              href="#intake"
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Lead Intake
            </a>
            <button
              type="button"
              onClick={onOpenSignIn}
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={onOpenSignUp}
              className="h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] focus-visible:ring-offset-2"
            >
              <span>Sign Up</span>
              <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Section 1: Hero Proposition */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-12 sm:pt-16 pb-12">
          <div className="max-w-3xl space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
              <span>Candidate Pipeline</span>
              <span aria-hidden="true">·</span>
              <span>Spreadsheet &amp; HTML Sync</span>
              <span aria-hidden="true">·</span>
              <span>Public Lead Intake</span>
            </div>

            <h1 className="font-bold tracking-[-0.025em] leading-[1.15] text-[#191819] dark:text-[#F5F4F2] text-[28px] sm:text-[36px]">
              Turn scattered designer applications into a structured hiring pipeline.
            </h1>

            <p className="text-[14px] leading-[1.65] text-[#6B6B6B] dark:text-[#A8A49E] max-w-[65ch]">
              UXD Vault consolidates Google Forms responses, Excel imports, and direct
              applications into one private workspace. Remove duplicate entries automatically,
              inspect portfolios and AI product experience, and move candidates cleanly from
              first review to offer.
            </p>

            <div className="pt-2 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={onOpenSignUp}
                className="h-10 px-5 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] focus-visible:ring-offset-2"
              >
                <span>Create Free Account</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={onOpenSignIn}
                className="h-10 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign in to workspace
              </button>
            </div>
          </div>

          {/* Focal 16:9 Product Scene */}
          <div className="mt-8 sm:mt-10 rounded-2xl overflow-hidden border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] aspect-video relative">
            {!heroImgFailed ? (
              <img
                src={heroWorkspaceImg}
                alt="UXD Vault workspace displaying structured candidate Kanban lanes and spreadsheet table"
                referrerPolicy="no-referrer"
                onError={() => setHeroImgFailed(true)}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-[#F4F2EF] dark:bg-[#1F1E1C] text-center">
                <Kanban className="w-10 h-10 text-[#EA5A29] mb-3" />
                <p className="font-semibold text-base text-[#191819] dark:text-[#F5F4F2]">
                  UXD Vault Kanban &amp; List Workspace
                </p>
                <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1">
                  Create an account to open your live candidate pipeline.
                </p>
              </div>
            )}
          </div>

          {/* Full-width 4-column benchmark strip below hero */}
          <div className="mt-6 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 border-t border-[#E7E5E2] dark:border-[#2E2C29] pt-6">
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#191819] dark:text-[#F5F4F2]">
                633
              </div>
              <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1">
                Unique candidates synced from Form Responses
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#191819] dark:text-[#F5F4F2]">
                177
              </div>
              <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1">
                Duplicate rows merged across email &amp; phone
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#191819] dark:text-[#F5F4F2]">
                12
              </div>
              <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1">
                Structured hiring attributes per dossier
              </div>
            </div>
            <div>
              <div className="text-2xl sm:text-3xl font-bold tabular-nums text-[#EA5A29]">
                &lt; 30s
              </div>
              <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1">
                From spreadsheet drop to sorted Kanban lanes
              </div>
            </div>
          </div>
        </section>

        {/* Section 2: Core Capabilities — Asymmetric Bento Grid */}
        <section
          id="capabilities"
          className="border-t border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1B1A18] py-14 sm:py-16"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
            <div className="max-w-2xl space-y-2">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#A09E9B]">
                Core Capabilities
              </div>
              <h2 className="font-bold tracking-[-0.02em] text-[24px] sm:text-[28px] leading-[1.2] text-[#191819] dark:text-[#F5F4F2]">
                Built for high-volume UX &amp; AI design recruiting.
              </h2>
              <p className="text-[14px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                Stop cleaning up broken Google Sheet exports by hand. Every workspace combines
                spreadsheet ingestion, live Kanban boards, and direct candidate intake.
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
              {/* Marquee 2-column capability */}
              <div className="lg:col-span-2 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#1F1E1C] overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch">
                <div className="p-6 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <div className="text-xs font-mono font-medium text-[#EA5A29] tabular-nums">
                      01. Spreadsheet &amp; HTML Sync
                    </div>
                    <h3 className="font-semibold text-[16px] text-[#191819] dark:text-[#F5F4F2]">
                      Automatic deduplication across every upload
                    </h3>
                    <p className="text-[13px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                      Drop `.xlsx`, `.csv`, `.ods`, or Google Sheets `.html` files directly into
                      the workspace. UXD Vault detects repeated applicants by normalized email,
                      phone number, and portfolio URL, merging blank fields into the freshest
                      submission without losing interview status.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E7E5E2] dark:border-[#2E2C29] flex items-center gap-4 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                    <span className="tabular-nums font-semibold text-[#191819] dark:text-[#F5F4F2]">
                      810 rows → 633 unique
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Append or Replace modes</span>
                  </div>
                </div>

                <div className="aspect-[4/3] md:aspect-auto md:h-full bg-[#F4F2EF] dark:bg-[#141312] overflow-hidden">
                  {!sheetImgFailed ? (
                    <img
                      src={sheetSyncImg}
                      alt="Structured spreadsheet deduplication and candidate stage index cards"
                      referrerPolicy="no-referrer"
                      onError={() => setSheetImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                      <FileSpreadsheet className="w-8 h-8 text-[#EA5A29] mb-2" />
                      <span className="text-xs font-medium">
                        Column Auto-Mapping &amp; Deduplication
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Vertical capability card */}
              <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#1F1E1C] p-6 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-medium text-[#EA5A29] tabular-nums">
                    02. Status Pipeline
                  </div>
                  <h3 className="font-semibold text-[16px] text-[#191819] dark:text-[#F5F4F2]">
                    Configurable Kanban &amp; List views
                  </h3>
                  <p className="text-[13px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                    Switch between drag-and-drop Kanban columns and a fast sortable table.
                    Define custom statuses, WIP limits, and experience tracks from Early Career
                    to Staff Design.
                  </p>
                </div>

                <ul className="space-y-2.5 text-xs text-[#191819] dark:text-[#F5F4F2] border-t border-[#E7E5E2] dark:border-[#2E2C29] pt-4">
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#EA5A29] shrink-0" />
                    <span>Bulk status moves across selected candidates</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#EA5A29] shrink-0" />
                    <span>Timestamped stage transition history</span>
                  </li>
                  <li className="flex items-center gap-2">
                    <Check className="w-3.5 h-3.5 text-[#EA5A29] shrink-0" />
                    <span>One-click clean Excel export anytime</span>
                  </li>
                </ul>
              </div>

              {/* Bottom left compact capability */}
              <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#1F1E1C] p-6 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-medium text-[#EA5A29] tabular-nums">
                    03. Private Cloud Workspace
                  </div>
                  <h3 className="font-semibold text-[16px] text-[#191819] dark:text-[#F5F4F2]">
                    Scoped to your verified account
                  </h3>
                  <p className="text-[13px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                    Every candidate record, workflow column, and notification is isolated to your
                    authenticated account in Cloud Firestore with real-time synchronization across
                    devices.
                  </p>
                </div>

                <div className="pt-4 border-t border-[#E7E5E2] dark:border-[#2E2C29] flex items-center gap-2 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                  <ShieldCheck className="w-4 h-4 text-[#EA5A29] shrink-0" />
                  <span>Verified email &amp; Google sign-in</span>
                </div>
              </div>

              {/* Bottom right 2-column capability with studio image */}
              <div
                id="intake"
                className="lg:col-span-2 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#1F1E1C] overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch"
              >
                <div className="aspect-[4/3] md:aspect-auto md:h-full bg-[#F4F2EF] dark:bg-[#141312] overflow-hidden">
                  {!studioImgFailed ? (
                    <img
                      src={intakeStudioImg}
                      alt="Product design leads reviewing a designer portfolio during hiring calibration"
                      referrerPolicy="no-referrer"
                      onError={() => setStudioImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center">
                      <Send className="w-8 h-8 text-[#EA5A29] mb-2" />
                      <span className="text-xs font-medium">
                        Shareable Public Lead Intake Form
                      </span>
                    </div>
                  )}
                </div>

                <div className="p-6 flex flex-col justify-between gap-6">
                  <div className="space-y-3">
                    <div className="text-xs font-mono font-medium text-[#EA5A29] tabular-nums">
                      04. Live Lead Intake Form
                    </div>
                    <h3 className="font-semibold text-[16px] text-[#191819] dark:text-[#F5F4F2]">
                      Share an application link that routes straight into your board
                    </h3>
                    <p className="text-[13px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                      Publish a dedicated application form capturing portfolio URL, resume link,
                      years of experience, AI product history, notice period, expected salary, and
                      relocation preference—triggering instant notifications when candidates apply.
                    </p>
                  </div>

                  <div className="pt-4 border-t border-[#E7E5E2] dark:border-[#2E2C29] flex items-center gap-4 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                    <span>Auto-routes by seniority track</span>
                    <span aria-hidden="true">·</span>
                    <span>Standalone HTML export</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 3: Interactive Pipeline Walkthrough & Workflow Proof */}
        <section id="workflow" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-5">
              <div className="text-[11px] font-medium uppercase tracking-wider text-[#A09E9B]">
                Interactive Pipeline Preview
              </div>
              <h2 className="font-bold tracking-[-0.02em] text-[24px] sm:text-[28px] leading-[1.2] text-[#191819] dark:text-[#F5F4F2]">
                Inspect every hiring stage before you sign up.
              </h2>
              <p className="text-[14px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                Select a workflow column to see how UXD Vault surfaces candidate qualifications,
                AI design background, and compensation context in a single view.
              </p>

              {/* Interactive stage tabs */}
              <div
                role="tablist"
                aria-label="Pipeline stage preview"
                className="flex flex-wrap gap-1.5 p-1 rounded-xl bg-[#EEECE9] dark:bg-[#1B1A18] border border-[#E7E5E2] dark:border-[#2E2C29]"
              >
                {PIPELINE_STAGES.map((stage) => {
                  const selected = stage.id === activeStage.id;
                  return (
                    <button
                      key={stage.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveStageId(stage.id)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-[8px] transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                        selected
                          ? 'bg-[#FFFFFF] dark:bg-[#282623] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2]'
                          : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                      }`}
                    >
                      {stage.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-6 space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-[#E7E5E2] dark:border-[#2E2C29] pb-5">
                <div>
                  <h3 className="font-semibold text-[18px] text-[#191819] dark:text-[#F5F4F2]">
                    {activeStage.label}
                  </h3>
                  <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-1 max-w-lg leading-relaxed">
                    {activeStage.summary}
                  </p>
                </div>
                <div className="font-mono text-xs font-semibold tabular-nums px-2.5 py-1 rounded-md bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29] shrink-0">
                  {activeStage.count} candidates
                </div>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
                      {activeStage.sampleCandidate.name}
                    </div>
                    <div className="text-xs font-mono text-[#6B6B6B] dark:text-[#A8A49E] tabular-nums mt-0.5">
                      {activeStage.sampleCandidate.code} · {activeStage.sampleCandidate.location}
                    </div>
                  </div>
                  <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                    Notice: {activeStage.sampleCandidate.notice}
                  </div>
                </div>

                <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <div className="py-3 border-t border-[#E7E5E2] dark:border-[#2E2C29]">
                    <dt className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                      Experience Level
                    </dt>
                    <dd className="text-[13px] font-medium text-[#191819] dark:text-[#F5F4F2] mt-1 tabular-nums">
                      {activeStage.sampleCandidate.experience}
                    </dd>
                  </div>
                  <div className="py-3 border-t border-[#E7E5E2] dark:border-[#2E2C29]">
                    <dt className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                      AI Product Experience
                    </dt>
                    <dd className="text-[13px] font-medium text-[#191819] dark:text-[#F5F4F2] mt-1">
                      {activeStage.sampleCandidate.aiWork}
                    </dd>
                  </div>
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* Section 4: Conversion CTA -> Sign Up -> Dashboard */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pb-16">
          <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-8">
            <div className="max-w-2xl space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
                <span className="text-[#EA5A29] font-semibold">01. Sign Up</span>
                <span aria-hidden="true">→</span>
                <span>02. Verify Email</span>
                <span aria-hidden="true">→</span>
                <span>03. Dashboard Opens</span>
              </div>
              <h2 className="font-bold tracking-[-0.02em] text-[24px] sm:text-[28px] leading-[1.2] text-[#191819] dark:text-[#F5F4F2]">
                Ready to open your UXD Vault dashboard?
              </h2>
              <p className="text-[14px] leading-[1.6] text-[#6B6B6B] dark:text-[#A8A49E]">
                Create your workspace account with Google or email. Once verified, your candidate
                dashboard, Kanban board, analytics, and import tools open immediately.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenSignUp}
                className="h-10 px-5 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Layers className="w-4 h-4" aria-hidden="true" />
                <span>Sign Up &amp; Open Dashboard</span>
              </button>
              <button
                type="button"
                onClick={onOpenSignIn}
                className="h-10 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign In
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#141312] py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-[#191819] dark:text-[#F5F4F2]">
              UXD Vault
            </span>
            <span aria-hidden="true">·</span>
            <span>Candidate &amp; Lead Tracking Workspace</span>
          </div>

          <div className="flex flex-wrap items-center gap-5">
            <a
              href="#capabilities"
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0"
            >
              Capabilities
            </a>
            <a
              href="#workflow"
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0"
            >
              Pipeline
            </a>
            <button
              type="button"
              onClick={onOpenSignUp}
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign Up
            </button>
            <button
              type="button"
              onClick={onOpenSignIn}
              className="hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{isDark ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

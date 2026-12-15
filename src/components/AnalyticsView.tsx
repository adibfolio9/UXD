import { useMemo, useState } from 'react';
import { Globe, Search } from 'lucide-react';
import { Project, StatusDefinition, TaskItem } from '../types';
import {
  SearchGroundingResult,
  searchMarketGrounding,
} from '../services/searchGrounding';
import {
  STATUS_CATEGORY_LABELS,
  formatShortDate,
  getStatusColorMeta,
} from '../utils/statusStyles';
import { SearchGroundingResultPanel } from './SearchGroundingBlock';
import { StatusIcon } from './StatusIcon';

interface AnalyticsViewProps {
  statuses: StatusDefinition[];
  tasks: TaskItem[];
  projects: Project[];
  onOpenStatusPipeline: () => void;
}

export function AnalyticsView({
  statuses,
  tasks,
  projects,
  onOpenStatusPipeline,
}: AnalyticsViewProps) {
  const sortedStatuses = [...statuses].sort((a, b) => a.order - b.order);
  const statusMap = new Map(sortedStatuses.map((s) => [s.id, s]));

  const totalItems = tasks.length;
  const doneItems = tasks.filter(
    (t) => statusMap.get(t.statusId)?.category === 'done'
  ).length;
  const inFlightItems = tasks.filter((t) => {
    const cat = statusMap.get(t.statusId)?.category;
    return cat === 'active' || cat === 'review';
  }).length;
  const aiExperiencedCount = tasks.filter((t) =>
    /^yes/i.test(t.designedAiProduct.trim())
  ).length;
  const completionPct = totalItems === 0 ? 0 : Math.round((doneItems / totalItems) * 100);

  const [marketQuery, setMarketQuery] = useState('');
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketError, setMarketError] = useState<string | null>(null);
  const [marketResult, setMarketResult] = useState<SearchGroundingResult | null>(null);

  const poolContext = useMemo(() => {
    const locationCounts = new Map<string, number>();
    let gulfReady = 0;
    let immediateCount = 0;

    for (const t of tasks) {
      const loc = t.currentLocation.trim() || 'Unspecified';
      locationCounts.set(loc, (locationCounts.get(loc) ?? 0) + 1);
      if (/(dubai|gulf)/i.test(t.readyToRelocateIn)) gulfReady += 1;
      if (/^immediate$/i.test(t.noticePeriod.trim())) immediateCount += 1;
    }

    const topLocations = Array.from(locationCounts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 4)
      .map(([loc, cnt]) => `${loc}: ${cnt}`)
      .join(', ');

    return `Total candidates: ${totalItems}; AI product experienced: ${aiExperiencedCount}; Immediate joiners: ${immediateCount}; Dubai/Gulf relocation open: ${gulfReady}; Top locations: ${topLocations}`;
  }, [tasks, totalItems, aiExperiencedCount]);

  const runMarketSearch = async (queryText: string) => {
    const clean = queryText.trim();
    if (!clean || marketLoading) return;
    setMarketQuery(clean);
    setMarketError(null);
    setMarketLoading(true);
    try {
      const res = await searchMarketGrounding({
        query: clean,
        poolContext,
      });
      setMarketResult(res);
    } catch (err) {
      setMarketError(
        err instanceof Error ? err.message : 'Unable to fetch grounded market research.'
      );
    } finally {
      setMarketLoading(false);
    }
  };

  const marketPresets = [
    '2026 UX & AI Product Designer salary ranges in Bengaluru and Delhi NCR by years of experience',
    'Current Dubai & UAE hiring demand, relocation packages, and compensation benchmarks for Senior Product Designers in 2026',
    'Top portfolio evaluation criteria and interview trends for AI-native Product Designers in 2026',
  ];

  return (
    <div className="h-full overflow-y-auto px-4 sm:px-8 py-6">
      <div className="max-w-5xl mx-auto space-y-6 pb-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-[#E7E5E2] dark:border-[#2E2C29] pb-5">
          <div>
            <h1 className="text-[28px] sm:text-[30px] font-bold tracking-[-0.025em] leading-tight text-[#191819] dark:text-[#F5F4F2]">
              Status Flow Analytics
            </h1>
            <p className="mt-1 text-[13px] text-[#6B6B6B] dark:text-[#A8A49E]">
              Live stage distribution and candidate readiness computed from your arranged status pipeline.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenStatusPipeline}
            className="h-9 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors whitespace-nowrap shrink-0"
          >
            Adjust Status Pipeline
          </button>
        </div>

        {/* 4-Column Summary Strip */}
        <section aria-label="Workspace totals" className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 sm:p-5 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C]">
            <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">Total Candidates</div>
            <div className="mt-2 text-[28px] font-bold tabular-nums tracking-[-0.02em] text-[#191819] dark:text-[#F5F4F2]">
              {totalItems}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#A09E9B] tabular-nums">
              {projects.length} active roles
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C]">
            <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">In Active Review</div>
            <div className="mt-2 text-[28px] font-bold tabular-nums tracking-[-0.02em] text-[#EA5A29]">
              {inFlightItems}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#A09E9B]">
              Interviews &amp; assessments
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C]">
            <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">AI Product Experience</div>
            <div className="mt-2 text-[28px] font-bold tabular-nums tracking-[-0.02em] text-[#191819] dark:text-[#F5F4F2]">
              {aiExperiencedCount}
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#A09E9B] tabular-nums">
              {totalItems === 0 ? 0 : Math.round((aiExperiencedCount / totalItems) * 100)}% of pool
            </div>
          </div>

          <div className="p-4 sm:p-5 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C]">
            <div className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E]">Selected / Offer Rate</div>
            <div className="mt-2 text-[28px] font-bold tabular-nums tracking-[-0.02em] text-[#15803D] dark:text-[#4ADE80]">
              {completionPct}%
            </div>
            <div className="mt-1 text-[11px] font-medium text-[#A09E9B] tabular-nums">
              {doneItems} of {totalItems} completed
            </div>
          </div>
        </section>

        {/* Distribution Across Arranged Statuses */}
        <section aria-label="Distribution by arranged status" className="space-y-3">
          <h2 className="text-[18px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
            Distribution by Arranged Status Order
          </h2>

          <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] divide-y divide-[#E7E5E2] dark:divide-[#2E2C29]">
            {sortedStatuses.map((status, idx) => {
              const statusTasks = tasks.filter((t) => t.statusId === status.id);
              const count = statusTasks.length;
              const sharePct = totalItems === 0 ? 0 : Math.round((count / totalItems) * 100);
              const isOverWip = status.wipLimit !== null && count > status.wipLimit;
              const { barClass } = getStatusColorMeta(status.color);

              return (
                <div key={status.id} className="p-4 flex flex-col sm:flex-row sm:items-center gap-4">
                  <div className="sm:w-64 flex items-center gap-2.5 shrink-0">
                    <span className="text-xs font-mono tabular-nums text-[#A09E9B] w-5">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <StatusIcon category={status.category} color={status.color} className="w-4 h-4" />
                    <div className="min-w-0">
                      <div className="text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] truncate">
                        {status.name}
                      </div>
                      <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
                        {STATUS_CATEGORY_LABELS[status.category]}
                      </div>
                    </div>
                  </div>

                  <div className="flex-1 flex items-center gap-3">
                    <div className="flex-1 h-2 rounded-full bg-[#F4F2EF] dark:bg-[#282623] overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${barClass}`}
                        style={{ width: `${sharePct}%` }}
                      />
                    </div>
                    <span className="w-10 text-right text-xs font-mono tabular-nums text-[#6B6B6B] dark:text-[#A8A49E]">
                      {sharePct}%
                    </span>
                  </div>

                  <div className="sm:w-44 flex items-center justify-end gap-4 text-xs font-mono tabular-nums shrink-0">
                    <span
                      className={
                        isOverWip
                          ? 'text-[#DC2626] dark:text-[#F87171] font-semibold'
                          : 'text-[#191819] dark:text-[#F5F4F2]'
                      }
                    >
                      {count} {count === 1 ? 'row' : 'rows'}
                      {status.wipLimit !== null ? ` / ${status.wipLimit} cap` : ''}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Role Breakdown Table */}
        <section aria-label="Role status matrix" className="space-y-3">
          <h2 className="text-[18px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
            Role / Track Breakdown Matrix
          </h2>

          <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F4F2EF] dark:bg-[#282623] text-xs font-semibold text-[#6B6B6B] dark:text-[#A8A49E]">
                    <th className="px-4 py-3">Role / Track</th>
                    <th className="px-3 py-3 text-right">Target Date</th>
                    <th className="px-3 py-3 text-right">Backlog</th>
                    <th className="px-3 py-3 text-right">In-Flight</th>
                    <th className="px-3 py-3 text-right">On Hold</th>
                    <th className="px-3 py-3 text-right">Completed</th>
                    <th className="px-4 py-3 text-right">Completion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] text-[13px]">
                  {projects.map((project) => {
                    const projTasks = tasks.filter((t) => t.projectId === project.id);
                    const backlog = projTasks.filter(
                      (t) => statusMap.get(t.statusId)?.category === 'backlog'
                    ).length;
                    const active = projTasks.filter((t) => {
                      const cat = statusMap.get(t.statusId)?.category;
                      return cat === 'active' || cat === 'review';
                    }).length;
                    const blocked = projTasks.filter(
                      (t) => statusMap.get(t.statusId)?.category === 'blocked'
                    ).length;
                    const done = projTasks.filter(
                      (t) => statusMap.get(t.statusId)?.category === 'done'
                    ).length;
                    const pct =
                      projTasks.length === 0
                        ? 0
                        : Math.round((done / projTasks.length) * 100);

                    return (
                      <tr key={project.id} className="h-12">
                        <td className="px-4 py-2.5">
                          <div className="font-semibold text-[#191819] dark:text-[#F5F4F2]">
                            {project.name}
                          </div>
                          <div className="text-xs text-[#A09E9B]">
                            {project.key} · {projTasks.length} candidates
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#6B6B6B] dark:text-[#A8A49E]">
                          {formatShortDate(project.targetDate)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#191819] dark:text-[#F5F4F2]">
                          {backlog}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#EA5A29] font-semibold">
                          {active}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#DC2626] dark:text-[#F87171] font-medium">
                          {blocked}
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums text-[#15803D] dark:text-[#4ADE80] font-medium">
                          {done}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs tabular-nums text-[#191819] dark:text-[#F5F4F2] font-semibold">
                          {pct}%
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* Live Google Search Market Research */}
        <section aria-label="Live Google Search Market Research" className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-[18px] font-semibold text-[#191819] dark:text-[#F5F4F2] flex items-center gap-2">
                <Globe className="w-4 h-4 text-[#EA5A29]" />
                <span>Live Recruiting Market Grounding</span>
              </h2>
              <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] mt-0.5">
                Query up-to-date salary bands, relocation demand, and AI design hiring trends grounded with Google Search.
              </p>
            </div>
            <span className="text-[11px] font-medium text-[#A09E9B] shrink-0">
              Gemini 4 Hydrogen · Google Search
            </span>
          </div>

          <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] p-5 space-y-4">
            <div className="flex flex-wrap gap-2">
              {marketPresets.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  disabled={marketLoading}
                  onClick={() => void runMarketSearch(preset)}
                  className="px-3 py-1.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F8F7F5] dark:bg-[#282623] hover:border-[#EA5A29] text-xs text-[#191819] dark:text-[#F5F4F2] text-left transition-colors disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Search className="w-3 h-3 text-[#EA5A29] shrink-0" />
                  <span>{preset}</span>
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void runMarketSearch(marketQuery);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <input
                type="text"
                value={marketQuery}
                onChange={(e) => setMarketQuery(e.target.value)}
                placeholder="Ask a live recruiting market question (e.g., notice period buyout norms in India for senior UX designers)..."
                aria-label="Live recruiting market query"
                className="flex-1 h-10 px-3.5 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
              />
              <button
                type="submit"
                disabled={marketLoading || !marketQuery.trim()}
                className="h-10 px-4 rounded-[8px] bg-[#191819] hover:bg-[#2C2A2B] dark:bg-[#EA5A29] dark:hover:bg-[#D84E20] disabled:opacity-45 text-[13px] font-semibold text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Search Web Data</span>
              </button>
            </form>

            <SearchGroundingResultPanel
              result={marketResult}
              loading={marketLoading}
              error={marketError}
              emptyHint="Select a benchmark prompt above or enter a query to fetch cited Google Search market data tailored to your candidate pool."
            />
          </div>
        </section>
      </div>
    </div>
  );
}

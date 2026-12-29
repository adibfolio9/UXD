import { Fragment, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Filter,
  FolderKanban,
  Globe,
  ListTodo,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import {
  PriorityLevel,
  Project,
  StatusDefinition,
  TaskItem,
} from '../types';
import { parseCandidateTimestampMs } from '../utils/deduplicateCandidates';
import {
  PRIORITY_LABELS,
  isExternalUrlValue,
  sanitizeExternalUrl,
} from '../utils/statusStyles';
import { CandidateAvatar } from './CandidateAvatar';
import { ResumePreviewModal } from './ResumePreviewModal';
import { StatusIcon } from './StatusIcon';

interface ListViewProps {
  statuses: StatusDefinition[];
  tasks: TaskItem[];
  projects: Project[];
  priorityFilter: PriorityLevel | 'all';
  onPriorityFilterChange: (priority: PriorityLevel | 'all') => void;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onMoveTask: (taskId: string, targetStatusId: string) => void;
  onBulkMoveTasks: (taskIds: string[], targetStatusId: string) => void;
  onSelectTask: (taskId: string) => void;
  onOpenNewItem: () => void;
  onOpenImportSheet: () => void;
  onSyncLatestSheet: () => void;
  onSyncGoogleSheetNow: () => void;
  onOpenSheetSyncSettings: () => void;
  googleSheetAutoSyncActive: boolean;
  googleSheetLinked: boolean;
  isSyncingGoogleSheet: boolean;
  onOpenShareResumes: () => void;
  onExportExcel: () => void;
  onRemoveDuplicates: () => void;
  onOpenLeadForm?: () => void;
  onSwitchMode: (mode: 'list' | 'board') => void;
}

type SortKey = 'timestamp' | 'fullName' | 'yearsOfExperience' | 'expectedSalary' | 'status';

export function ListView({
  statuses,
  tasks,
  projects,
  priorityFilter,
  onPriorityFilterChange,
  searchQuery,
  onSearchChange,
  onMoveTask,
  onBulkMoveTasks,
  onSelectTask,
  onOpenNewItem,
  onOpenImportSheet,
  onSyncLatestSheet,
  onSyncGoogleSheetNow,
  onOpenSheetSyncSettings,
  googleSheetAutoSyncActive,
  googleSheetLinked,
  isSyncingGoogleSheet,
  onOpenShareResumes,
  onExportExcel,
  onRemoveDuplicates,
  onOpenLeadForm,
  onSwitchMode,
}: ListViewProps) {
  const sortedStatuses = useMemo(
    () => [...statuses].sort((a, b) => a.order - b.order),
    [statuses]
  );
  const statusOrderMap = useMemo(
    () => new Map(sortedStatuses.map((s, idx) => [s.id, idx])),
    [sortedStatuses]
  );
  const projectMap = useMemo(
    () => new Map(projects.map((p) => [p.id, p])),
    [projects]
  );

  const [groupByStatus, setGroupByStatus] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string | 'all'>('all');
  const [experienceFilter, setExperienceFilter] = useState<string>('all');
  const [aiFilter, setAiFilter] = useState<string>('all');
  const [noticeFilter, setNoticeFilter] = useState<string>('all');
  const [locationFilter, setLocationFilter] = useState<string>('all');
  const [readinessFilter, setReadinessFilter] = useState<string>('all');

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkTargetStatusId, setBulkTargetStatusId] = useState<string>(
    sortedStatuses[0]?.id ?? ''
  );
  const [sortKey, setSortKey] = useState<SortKey | null>('timestamp');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [pageSize, setPageSize] = useState<number>(50);
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [resumePreviewTask, setResumePreviewTask] = useState<TaskItem | null>(null);

  const resolvedStatusFilter =
    statusFilter === 'all' || sortedStatuses.some((s) => s.id === statusFilter)
      ? statusFilter
      : 'all';

  const resolvedBulkStatusId = sortedStatuses.some((s) => s.id === bulkTargetStatusId)
    ? bulkTargetStatusId
    : sortedStatuses[0]?.id ?? '';

  const filterOptions = useMemo(() => {
    const expSet = new Set<string>();
    const aiSet = new Set<string>();
    const noticeSet = new Set<string>();
    const locSet = new Set<string>();
    for (const t of tasks) {
      if (t.yearsOfExperience.trim()) expSet.add(t.yearsOfExperience.trim());
      if (t.designedAiProduct.trim()) aiSet.add(t.designedAiProduct.trim());
      if (t.noticePeriod.trim()) noticeSet.add(t.noticePeriod.trim());
      if (t.currentLocation.trim()) locSet.add(t.currentLocation.trim());
    }
    return {
      experiences: Array.from(expSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
      aiProducts: Array.from(aiSet).sort(),
      notices: Array.from(noticeSet).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })),
      locations: Array.from(locSet).sort(),
    };
  }, [tasks]);

  // Apply non-status field filters first so status tabs show accurate matching counts
  const fieldFilteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (experienceFilter !== 'all' && t.yearsOfExperience.trim() !== experienceFilter) {
        return false;
      }
      if (aiFilter !== 'all' && t.designedAiProduct.trim() !== aiFilter) {
        return false;
      }
      if (noticeFilter !== 'all' && t.noticePeriod.trim() !== noticeFilter) {
        return false;
      }
      if (locationFilter !== 'all' && t.currentLocation.trim() !== locationFilter) {
        return false;
      }
      if (readinessFilter !== 'all') {
        if (readinessFilter === 'portfolio' && !isExternalUrlValue(t.portfolioUrl)) return false;
        if (readinessFilter === 'resume' && !isExternalUrlValue(t.resumeUrl)) return false;
        if (
          readinessFilter === 'both_docs' &&
          (!isExternalUrlValue(t.portfolioUrl) || !isExternalUrlValue(t.resumeUrl))
        ) {
          return false;
        }
        if (readinessFilter === 'gulf' && !/(dubai|gulf)/i.test(t.readyToRelocateIn)) {
          return false;
        }
      }
      return true;
    });
  }, [tasks, experienceFilter, aiFilter, noticeFilter, locationFilter, readinessFilter]);

  const statusTabCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of fieldFilteredTasks) {
      counts.set(t.statusId, (counts.get(t.statusId) ?? 0) + 1);
    }
    return counts;
  }, [fieldFilteredTasks]);

  const filteredTasks = useMemo(() => {
    if (resolvedStatusFilter === 'all') return fieldFilteredTasks;
    return fieldFilteredTasks.filter((t) => t.statusId === resolvedStatusFilter);
  }, [fieldFilteredTasks, resolvedStatusFilter]);

  const hasActiveLocalFilters =
    resolvedStatusFilter !== 'all' ||
    experienceFilter !== 'all' ||
    aiFilter !== 'all' ||
    noticeFilter !== 'all' ||
    locationFilter !== 'all' ||
    readinessFilter !== 'all';

  const hasAnyFilters =
    hasActiveLocalFilters || priorityFilter !== 'all' || searchQuery.trim().length > 0;

  const resetAllFilters = () => {
    setStatusFilter('all');
    setExperienceFilter('all');
    setAiFilter('all');
    setNoticeFilter('all');
    setLocationFilter('all');
    setReadinessFilter('all');
    onPriorityFilterChange('all');
    onSearchChange('');
    setCurrentPage(1);
  };

  const taskIdSet = useMemo(() => new Set(filteredTasks.map((t) => t.id)), [filteredTasks]);
  const validSelectedIds = useMemo(
    () => selectedIds.filter((id) => taskIdSet.has(id)),
    [selectedIds, taskIdSet]
  );
  const selectedIdSet = useMemo(() => new Set(validSelectedIds), [validSelectedIds]);

  const handleSort = (key: SortKey) => {
    setCurrentPage(1);
    if (sortKey === key) {
      if (sortDir === 'asc') {
        setSortDir('desc');
      } else {
        setSortKey(null);
      }
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  };

  const compareTasks = (a: TaskItem, b: TaskItem, key: SortKey, dir: 'asc' | 'desc') => {
    let cmp = 0;
    if (key === 'status') {
      cmp = (statusOrderMap.get(a.statusId) ?? 0) - (statusOrderMap.get(b.statusId) ?? 0);
    } else if (key === 'timestamp') {
      cmp =
        parseCandidateTimestampMs(a.timestamp, a.updatedAt) -
        parseCandidateTimestampMs(b.timestamp, b.updatedAt);
    } else if (key === 'yearsOfExperience') {
      const numA = parseFloat(a.yearsOfExperience) || 0;
      const numB = parseFloat(b.yearsOfExperience) || 0;
      cmp = numA - numB || a.yearsOfExperience.localeCompare(b.yearsOfExperience);
    } else {
      cmp = (a[key] || '').localeCompare(b[key] || '', undefined, {
        numeric: true,
        sensitivity: 'base',
      });
    }
    return dir === 'asc' ? cmp : -cmp;
  };

  const orderedTasks = useMemo(() => {
    const copy = [...filteredTasks];
    if (groupByStatus) {
      copy.sort((a, b) => {
        const statusDiff =
          (statusOrderMap.get(a.statusId) ?? 0) - (statusOrderMap.get(b.statusId) ?? 0);
        if (statusDiff !== 0) return statusDiff;
        if (sortKey) return compareTasks(a, b, sortKey, sortDir);
        return a.order - b.order;
      });
      return copy;
    }

    if (sortKey) {
      copy.sort((a, b) => compareTasks(a, b, sortKey, sortDir));
    } else {
      copy.sort((a, b) => a.order - b.order);
    }
    return copy;
  }, [filteredTasks, groupByStatus, sortKey, sortDir, statusOrderMap]);

  const statusCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const t of orderedTasks) {
      counts.set(t.statusId, (counts.get(t.statusId) ?? 0) + 1);
    }
    return counts;
  }, [orderedTasks]);

  const effectivePageSize = pageSize === 0 ? Math.max(orderedTasks.length, 1) : pageSize;
  const totalPages = Math.max(1, Math.ceil(orderedTasks.length / effectivePageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * effectivePageSize;
  const endIndex = Math.min(startIndex + effectivePageSize, orderedTasks.length);

  const pageTasks = useMemo(
    () => orderedTasks.slice(startIndex, endIndex),
    [orderedTasks, startIndex, endIndex]
  );

  const allPageSelected =
    pageTasks.length > 0 && pageTasks.every((t) => selectedIdSet.has(t.id));

  const toggleSelectPage = () => {
    if (allPageSelected) {
      const pageSet = new Set(pageTasks.map((t) => t.id));
      setSelectedIds((prev) => prev.filter((id) => !pageSet.has(id)));
    } else {
      const merged = new Set(validSelectedIds);
      pageTasks.forEach((t) => merged.add(t.id));
      setSelectedIds(Array.from(merged));
    }
  };

  const toggleOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleBulkApply = () => {
    if (!resolvedBulkStatusId || validSelectedIds.length === 0) return;
    onBulkMoveTasks(validSelectedIds, resolvedBulkStatusId);
    setSelectedIds([]);
  };

  const priorities: (PriorityLevel | 'all')[] = ['all', 'urgent', 'high', 'medium', 'low'];

  const renderSortIcon = (key: SortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3 h-3 text-[#A09E9B] opacity-70" aria-hidden="true" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-[#EA5A29]" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3 h-3 text-[#EA5A29]" aria-hidden="true" />
    );
  };

  const renderRow = (task: TaskItem) => {
    const project = projectMap.get(task.projectId);
    const isChecked = selectedIdSet.has(task.id);
    const portfolioIsUrl = isExternalUrlValue(task.portfolioUrl);
    const resumeIsUrl = isExternalUrlValue(task.resumeUrl);

    return (
      <tr
        key={task.id}
        className={`h-12 transition-colors duration-150 ${
          isChecked
            ? 'bg-[#FFF0E9] dark:bg-[#EA5A29]/15'
            : 'hover:bg-[#F8F7F5] dark:hover:bg-[#282623]'
        }`}
      >
        <td className="px-3.5 py-2 align-middle">
          <input
            type="checkbox"
            checked={isChecked}
            onChange={() => toggleOne(task.id)}
            aria-label={`Select ${task.fullName}`}
            className="rounded border-[#E7E5E2] dark:border-[#3A3733] text-[#EA5A29] focus:ring-[#EA5A29]"
          />
        </td>
        <td className="px-3 py-2 align-middle">
          <select
            value={task.statusId}
            onChange={(e) => onMoveTask(task.id, e.target.value)}
            aria-label={`Status for ${task.fullName}`}
            className="w-40 h-8 px-2.5 text-xs font-medium rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
          >
            {sortedStatuses.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </td>
        <td className="px-3 py-2 align-middle whitespace-nowrap">
          <button
            type="button"
            onClick={() => onSelectTask(task.id)}
            className="flex items-center gap-2.5 text-left group focus-visible:outline-none focus-visible:underline"
          >
            <CandidateAvatar name={task.fullName} size="md" />
            <div className="min-w-0">
              <div className="text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] group-hover:text-[#EA5A29] transition-colors truncate max-w-[200px]">
                {task.fullName || 'Unnamed Candidate'}
              </div>
              <div className="text-[11px] text-[#A09E9B] font-mono tabular-nums truncate max-w-[200px]">
                {task.code}
                {project ? ` · ${project.name}` : ''}
              </div>
            </div>
          </button>
        </td>
        <td className="px-3 py-2 align-middle text-xs whitespace-nowrap">
          {portfolioIsUrl ? (
            <a
              href={sanitizeExternalUrl(task.portfolioUrl)}
              target="_blank"
              rel="noopener noreferrer"
              title={task.portfolioUrl}
              className="inline-flex items-center gap-1 text-[#EA5A29] hover:underline max-w-[200px]"
            >
              <span className="truncate">
                {sanitizeExternalUrl(task.portfolioUrl).replace(/^https?:\/\//i, '')}
              </span>
              <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <span
              className="text-[#6B6B6B] dark:text-[#A8A49E] max-w-[180px] inline-block truncate"
              title={task.portfolioUrl}
            >
              {task.portfolioUrl && task.portfolioUrl !== '-' ? task.portfolioUrl : '—'}
            </span>
          )}
        </td>
        <td className="px-3 py-2 align-middle text-xs whitespace-nowrap">
          {task.resumeUrl ? (
            resumeIsUrl ? (
              <div className="inline-flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setResumePreviewTask(task)}
                  className="h-7 px-2.5 rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#F4F2EF] dark:bg-[#282623] hover:bg-[#EEECE9] dark:hover:bg-[#32302C] text-[#191819] dark:text-[#F5F4F2] text-xs font-medium inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <FileText className="w-3.5 h-3.5 text-[#EA5A29] shrink-0" aria-hidden="true" />
                  <span>View Resume</span>
                </button>
                <a
                  href={sanitizeExternalUrl(task.resumeUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Open ${task.fullName} resume in new tab`}
                  title="Open resume in new tab"
                  className="p-1 text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#EA5A29] transition-colors"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onSelectTask(task.id)}
                className="inline-flex items-center gap-1 text-[#191819] dark:text-[#F5F4F2] hover:text-[#EA5A29] max-w-[160px]"
              >
                <FileText className="w-3.5 h-3.5 shrink-0 text-[#A09E9B]" aria-hidden="true" />
                <span className="truncate">{task.resumeUrl}</span>
              </button>
            )
          ) : (
            <span className="text-[#A09E9B]">—</span>
          )}
        </td>
        <td className="px-3 py-2 align-middle font-mono text-xs tabular-nums text-[#191819] dark:text-[#F5F4F2] whitespace-nowrap">
          {task.yearsOfExperience || '—'}
        </td>
        <td className="px-3 py-2 align-middle text-xs text-[#191819] dark:text-[#F5F4F2] max-w-[240px]">
          <div className="truncate" title={task.designedAiProduct}>
            {task.designedAiProduct || '—'}
          </div>
        </td>
        <td className="px-3 py-2 align-middle text-xs text-[#191819] dark:text-[#F5F4F2] whitespace-nowrap">
          {task.noticePeriod || '—'}
        </td>
        <td className="px-3 py-2 align-middle font-mono text-xs tabular-nums text-[#191819] dark:text-[#F5F4F2] font-medium whitespace-nowrap">
          {task.expectedSalary || '—'}
        </td>
        <td className="px-3 py-2 align-middle text-xs text-[#191819] dark:text-[#F5F4F2] whitespace-nowrap">
          {task.currentLocation || '—'}
        </td>
        <td className="px-3 py-2 align-middle text-xs text-[#191819] dark:text-[#F5F4F2] max-w-[200px]">
          <div className="truncate" title={task.readyToRelocateIn}>
            {task.readyToRelocateIn || '—'}
          </div>
        </td>
        <td className="px-3 py-2 align-middle text-xs whitespace-nowrap">
          {task.email ? (
            <a
              href={`mailto:${task.email}`}
              className="text-[#191819] dark:text-[#F5F4F2] hover:text-[#EA5A29] hover:underline"
            >
              {task.email}
            </a>
          ) : (
            <span className="text-[#A09E9B]">—</span>
          )}
        </td>
        <td className="px-3 py-2 align-middle font-mono text-xs tabular-nums text-[#191819] dark:text-[#F5F4F2] whitespace-nowrap">
          {task.contactNo || '—'}
        </td>
        <td className="px-3 py-2 align-middle text-xs text-[#6B6B6B] dark:text-[#A8A49E] max-w-[220px]">
          <div className="truncate" title={task.message}>
            {task.message || '—'}
          </div>
        </td>
        <td className="px-4 py-2 align-middle font-mono text-xs tabular-nums text-[#6B6B6B] dark:text-[#A8A49E] whitespace-nowrap">
          {task.timestamp || '—'}
        </td>
      </tr>
    );
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Toolbar + Filtration Bar */}
      <div className="px-4 sm:px-6 py-3 bg-[#FFFFFF] dark:bg-[#1B1A18] border-b border-[#E7E5E2] dark:border-[#2E2C29] space-y-2.5 shrink-0">
        {/* Row 1: View Mode, Priority & Bulk/Export */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div
              role="tablist"
              aria-label="Leads display mode"
              className="inline-flex items-center p-1 rounded-[10px] bg-[#EEECE9] dark:bg-[#282623] border border-[#E7E5E2] dark:border-[#3A3733] shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => onSwitchMode('list')}
                className="px-3 py-1 text-xs font-semibold rounded-[8px] inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap border bg-[#FFFFFF] dark:bg-[#1F1E1C] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
              >
                <ListTodo className="w-3.5 h-3.5 text-[#EA5A29]" />
                <span>Leads</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={false}
                onClick={() => onSwitchMode('board')}
                className="px-3 py-1 text-xs font-semibold rounded-[8px] inline-flex items-center gap-1.5 transition-colors duration-150 whitespace-nowrap border border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
              >
                <FolderKanban className="w-3.5 h-3.5" />
                <span>Kanban</span>
              </button>
            </div>

            <div className="relative md:hidden w-full sm:w-56">
              <Search
                className="w-4 h-4 text-[#A09E9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => {
                  onSearchChange(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Filter rows..."
                className="w-full h-9 pl-9 pr-3 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
              />
            </div>

            <div
              role="group"
              aria-label="Table layout mode"
              className="inline-flex items-center p-1 rounded-[10px] bg-[#EEECE9] dark:bg-[#282623] border border-[#E7E5E2] dark:border-[#3A3733]"
            >
              <button
                type="button"
                onClick={() => {
                  setGroupByStatus(true);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-[8px] transition-colors duration-150 whitespace-nowrap border ${
                  groupByStatus
                    ? 'bg-[#FFFFFF] dark:bg-[#1F1E1C] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2]'
                    : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                }`}
              >
                Grouped by Status
              </button>
              <button
                type="button"
                onClick={() => {
                  setGroupByStatus(false);
                  setCurrentPage(1);
                }}
                className={`px-3 py-1 text-xs font-semibold rounded-[8px] transition-colors duration-150 whitespace-nowrap border ${
                  !groupByStatus
                    ? 'bg-[#FFFFFF] dark:bg-[#1F1E1C] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2]'
                    : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                }`}
              >
                Flat Table
              </button>
            </div>

            <div
              role="group"
              aria-label="Filter by priority"
              className="inline-flex items-center p-1 rounded-[10px] bg-[#EEECE9] dark:bg-[#282623] border border-[#E7E5E2] dark:border-[#3A3733] overflow-x-auto max-w-full"
            >
              {priorities.map((p) => {
                const active = priorityFilter === p;
                return (
                  <button
                    key={p}
                    type="button"
                    onClick={() => {
                      onPriorityFilterChange(p);
                      setCurrentPage(1);
                    }}
                    className={`px-3 py-1 text-xs font-semibold rounded-[8px] transition-colors duration-150 whitespace-nowrap shrink-0 border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] ${
                      active
                        ? 'bg-[#FFFFFF] dark:bg-[#1F1E1C] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2]'
                        : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                    }`}
                  >
                    {p === 'all' ? 'All' : PRIORITY_LABELS[p]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Bulk Status Arrangement Bar or Quick Excel Actions */}
          {validSelectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] font-mono tabular-nums">
                {validSelectedIds.length} selected
              </span>
              {validSelectedIds.length < orderedTasks.length && (
                <button
                  type="button"
                  onClick={() => setSelectedIds(orderedTasks.map((t) => t.id))}
                  className="text-xs font-semibold text-[#EA5A29] hover:underline whitespace-nowrap"
                >
                  Select all {orderedTasks.length}
                </button>
              )}
              <select
                value={resolvedBulkStatusId}
                onChange={(e) => setBulkTargetStatusId(e.target.value)}
                aria-label="Bulk target status"
                className="h-9 px-2.5 text-xs font-medium rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
              >
                {sortedStatuses.map((s) => (
                  <option key={s.id} value={s.id}>
                    Move to {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={handleBulkApply}
                className="h-9 px-3.5 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold inline-flex items-center gap-1 transition-colors whitespace-nowrap"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Apply</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="h-9 px-2.5 text-xs font-medium text-[#6B6B6B] hover:text-[#191819] dark:text-[#A8A49E] dark:hover:text-[#F5F4F2]"
              >
                Clear
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              {onOpenLeadForm && (
                <button
                  type="button"
                  onClick={onOpenLeadForm}
                  className="text-xs font-semibold text-[#EA5A29] hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <ClipboardList className="w-3.5 h-3.5" />
                  <span>Lead Form</span>
                </button>
              )}
              <button
                type="button"
                onClick={onOpenImportSheet}
                className="text-xs font-semibold text-[#EA5A29] hover:underline inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Drop or Import Excel</span>
              </button>
              <button
                type="button"
                onClick={googleSheetLinked ? onSyncGoogleSheetNow : onOpenSheetSyncSettings}
                disabled={isSyncingGoogleSheet}
                className="text-xs font-semibold text-[#EA5A29] hover:underline disabled:opacity-50 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {googleSheetAutoSyncActive && !isSyncingGoogleSheet && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#16A34A]" />
                )}
                <RefreshCw className={`w-3.5 h-3.5 ${isSyncingGoogleSheet ? 'animate-spin' : ''}`} />
                <span>
                  {isSyncingGoogleSheet
                    ? 'Syncing Google Form...'
                    : googleSheetLinked
                      ? 'Sync Google Form'
                      : 'Auto-Sync Google Form'}
                </span>
              </button>
              <button
                type="button"
                onClick={onOpenShareResumes}
                disabled={tasks.length === 0}
                className="text-xs font-semibold text-[#191819] dark:text-[#F5F4F2] hover:text-[#EA5A29] disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Globe className="w-3.5 h-3.5" />
                <span>Share Resumes Publicly</span>
              </button>
              <button
                type="button"
                onClick={onSyncLatestSheet}
                className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Sync Built-in Sheet</span>
              </button>
              <button
                type="button"
                onClick={onRemoveDuplicates}
                disabled={tasks.length === 0}
                className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Remove Duplicates</span>
              </button>
              <button
                type="button"
                onClick={onExportExcel}
                disabled={orderedTasks.length === 0}
                className="text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] disabled:opacity-40 inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .xlsx</span>
              </button>
              <span className="text-xs font-mono tabular-nums text-[#A09E9B] whitespace-nowrap">
                {orderedTasks.length === tasks.length
                  ? `${orderedTasks.length} ${orderedTasks.length === 1 ? 'row' : 'rows'}`
                  : `${orderedTasks.length} of ${tasks.length} rows`}
              </span>
            </div>
          )}
        </div>

        {/* Row 2: Status Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter by status"
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={resolvedStatusFilter === 'all'}
            onClick={() => {
              setStatusFilter('all');
              setCurrentPage(1);
            }}
            className={`h-8 px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
              resolvedStatusFilter === 'all'
                ? 'bg-[#191819] dark:bg-[#F5F4F2] text-white dark:text-[#191819] border-transparent'
                : 'bg-[#FFFFFF] dark:bg-[#1F1E1C] text-[#6B6B6B] dark:text-[#A8A49E] border-[#E7E5E2] dark:border-[#2E2C29] hover:text-[#191819] dark:hover:text-[#F5F4F2]'
            }`}
          >
            <span>All Statuses</span>
            <span className="font-mono tabular-nums opacity-80">
              {fieldFilteredTasks.length}
            </span>
          </button>

          {sortedStatuses.map((status) => {
            const count = statusTabCounts.get(status.id) ?? 0;
            const active = resolvedStatusFilter === status.id;
            return (
              <button
                key={status.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusFilter(active ? 'all' : status.id);
                  setCurrentPage(1);
                }}
                className={`h-8 px-3 rounded-[8px] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 border ${
                  active
                    ? 'bg-[#EA5A29] text-white border-transparent'
                    : 'bg-[#FFFFFF] dark:bg-[#1F1E1C] text-[#191819] dark:text-[#F5F4F2] border-[#E7E5E2] dark:border-[#2E2C29] hover:bg-[#F4F2EF] dark:hover:bg-[#282623]'
                }`}
              >
                {!active && (
                  <StatusIcon
                    category={status.category}
                    color={status.color}
                    className="w-3.5 h-3.5"
                  />
                )}
                <span>{status.name}</span>
                <span
                  className={`font-mono tabular-nums ${
                    active ? 'text-white/85' : 'text-[#A09E9B]'
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Row 3: Candidate Field Filters */}
        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A09E9B] mr-0.5">
            <Filter className="w-3 h-3" aria-hidden="true" />
            <span>Filters</span>
          </span>

          <select
            value={experienceFilter}
            onChange={(e) => {
              setExperienceFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by experience"
            className="h-8 px-2.5 text-xs font-medium rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
          >
            <option value="all">Experience: All</option>
            {filterOptions.experiences.map((exp) => (
              <option key={exp} value={exp}>
                {exp}
              </option>
            ))}
          </select>

          <select
            value={aiFilter}
            onChange={(e) => {
              setAiFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by AI product experience"
            className="h-8 px-2.5 text-xs font-medium rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29] max-w-[180px]"
          >
            <option value="all">AI Product: All</option>
            {filterOptions.aiProducts.map((ai) => (
              <option key={ai} value={ai}>
                {ai}
              </option>
            ))}
          </select>

          <select
            value={noticeFilter}
            onChange={(e) => {
              setNoticeFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by notice period"
            className="h-8 px-2.5 text-xs font-medium rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
          >
            <option value="all">Notice: All</option>
            {filterOptions.notices.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>

          <select
            value={locationFilter}
            onChange={(e) => {
              setLocationFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by location"
            className="h-8 px-2.5 text-xs font-medium rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29] max-w-[180px]"
          >
            <option value="all">Location: All</option>
            {filterOptions.locations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <select
            value={readinessFilter}
            onChange={(e) => {
              setReadinessFilter(e.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter by links and relocation"
            className="h-8 px-2.5 text-xs font-medium rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
          >
            <option value="all">Links &amp; Relocation: All</option>
            <option value="portfolio">Has Portfolio Link</option>
            <option value="resume">Has Resume Link</option>
            <option value="both_docs">Has Portfolio &amp; Resume</option>
            <option value="gulf">Ready for Dubai / Gulf</option>
          </select>

          {hasAnyFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="h-8 px-2.5 rounded-[8px] text-xs font-semibold text-[#EA5A29] hover:bg-[#FFF0E9] dark:hover:bg-[#EA5A29]/15 inline-flex items-center gap-1 transition-colors whitespace-nowrap"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset Filters</span>
            </button>
          )}
        </div>
      </div>

      {/* Table Container */}
      <div className="flex-1 overflow-auto px-4 sm:px-6 py-5 flex flex-col min-h-0">
        {orderedTasks.length === 0 ? (
          <div className="max-w-md mx-auto my-14 p-8 rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] text-center space-y-3">
            <h2 className="text-[16px] font-semibold text-[#191819] dark:text-[#F5F4F2]">
              No matching table rows
            </h2>
            <p className="text-[13px] text-[#6B6B6B] dark:text-[#A8A49E] leading-relaxed">
              {hasAnyFilters
                ? 'No candidates match the selected status or field filters.'
                : 'Drop an Excel, CSV, or HTML sheet directly onto this window or add a new candidate record manually.'}
            </p>
            <div className="flex items-center justify-center gap-2.5 pt-2">
              {hasAnyFilters ? (
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold transition-colors"
                >
                  <X className="w-4 h-4" />
                  <span>Reset All Filters</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={onOpenImportSheet}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] text-[13px] font-semibold hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] transition-colors"
                  >
                    <FileSpreadsheet className="w-4 h-4" />
                    <span>Import Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={onOpenNewItem}
                    className="inline-flex items-center gap-1.5 h-10 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Row</span>
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] overflow-hidden flex flex-col min-h-0 flex-1">
            <div className="overflow-auto flex-1">
              <table className="w-full text-left border-collapse min-w-[1920px]">
                <thead className="sticky top-0 z-10 bg-[#F4F2EF] dark:bg-[#282623] border-b border-[#E7E5E2] dark:border-[#2E2C29]">
                  <tr className="text-[12px] font-semibold text-[#6B6B6B] dark:text-[#A8A49E]">
                    <th className="w-10 px-3.5 py-3">
                      <input
                        type="checkbox"
                        checked={allPageSelected}
                        onChange={toggleSelectPage}
                        aria-label="Select visible rows"
                        className="rounded border-[#E7E5E2] dark:border-[#3A3733] text-[#EA5A29] focus:ring-[#EA5A29]"
                      />
                    </th>
                    <th className="px-3 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('status')}
                        className="inline-flex items-center gap-1 hover:text-[#191819] dark:hover:text-[#F5F4F2]"
                      >
                        <span>Status</span>
                        {renderSortIcon('status')}
                      </button>
                    </th>
                    <th className="px-3 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('fullName')}
                        className="inline-flex items-center gap-1 hover:text-[#191819] dark:hover:text-[#F5F4F2]"
                      >
                        <span>Full Name</span>
                        {renderSortIcon('fullName')}
                      </button>
                    </th>
                    <th className="px-3 py-3 whitespace-nowrap">Portfolio Links</th>
                    <th className="px-3 py-3 whitespace-nowrap">Resume View</th>
                    <th className="px-3 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('yearsOfExperience')}
                        className="inline-flex items-center gap-1 hover:text-[#191819] dark:hover:text-[#F5F4F2]"
                      >
                        <span>Experience</span>
                        {renderSortIcon('yearsOfExperience')}
                      </button>
                    </th>
                    <th className="px-3 py-3 whitespace-nowrap">AI Product</th>
                    <th className="px-3 py-3 whitespace-nowrap">Notice Period</th>
                    <th className="px-3 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('expectedSalary')}
                        className="inline-flex items-center gap-1 hover:text-[#191819] dark:hover:text-[#F5F4F2]"
                      >
                        <span>Expected Salary</span>
                        {renderSortIcon('expectedSalary')}
                      </button>
                    </th>
                    <th className="px-3 py-3 whitespace-nowrap">Current Location</th>
                    <th className="px-3 py-3 whitespace-nowrap">Ready to Relocate</th>
                    <th className="px-3 py-3 whitespace-nowrap">Email ID</th>
                    <th className="px-3 py-3 whitespace-nowrap">Contact No / WhatsApp</th>
                    <th className="px-3 py-3 whitespace-nowrap">Any Message</th>
                    <th className="px-4 py-3 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleSort('timestamp')}
                        className="inline-flex items-center gap-1 hover:text-[#191819] dark:hover:text-[#F5F4F2]"
                      >
                        <span>Timestamp</span>
                        {renderSortIcon('timestamp')}
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7E5E2] dark:divide-[#2E2C29] text-[13px]">
                  {groupByStatus
                    ? sortedStatuses.map((status) => {
                        const groupTasks = pageTasks.filter((t) => t.statusId === status.id);
                        if (groupTasks.length === 0) return null;
                        const totalInStatus = statusCounts.get(status.id) ?? groupTasks.length;

                        return (
                          <Fragment key={`group-${status.id}`}>
                            <tr className="bg-[#F8F7F5] dark:bg-[#282623]">
                              <td colSpan={15} className="px-4 py-2">
                                <div className="flex items-center gap-2 text-xs font-semibold text-[#191819] dark:text-[#F5F4F2]">
                                  <StatusIcon
                                    category={status.category}
                                    color={status.color}
                                    className="w-3.5 h-3.5"
                                  />
                                  <span>{status.name}</span>
                                  <span className="font-mono tabular-nums text-[#A09E9B] font-normal">
                                    {totalInStatus}
                                    {status.wipLimit !== null ? ` / ${status.wipLimit} max` : ''}
                                  </span>
                                </div>
                              </td>
                            </tr>
                            {groupTasks.map(renderRow)}
                          </Fragment>
                        );
                      })
                    : pageTasks.map(renderRow)}
                </tbody>
              </table>
            </div>

            {/* Pagination Bar */}
            <div className="px-4 py-2.5 border-t border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#1B1A18] flex flex-wrap items-center justify-between gap-3 text-xs shrink-0">
              <div className="font-mono tabular-nums text-[#6B6B6B] dark:text-[#A8A49E]">
                Showing {startIndex + 1}–{endIndex} of {orderedTasks.length} rows
              </div>

              <div className="flex items-center gap-3">
                <select
                  value={pageSize}
                  onChange={(e) => {
                    setPageSize(Number(e.target.value));
                    setCurrentPage(1);
                  }}
                  aria-label="Rows per page"
                  className="h-8 px-2.5 text-xs font-medium rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2]"
                >
                  <option value={50}>50 / page</option>
                  <option value={100}>100 / page</option>
                  <option value={0}>All ({orderedTasks.length})</option>
                </select>

                {totalPages > 1 && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={safePage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      aria-label="Previous page"
                      className="h-8 px-2.5 rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center gap-1"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Prev</span>
                    </button>
                    <span className="px-2 font-mono tabular-nums text-[#6B6B6B] dark:text-[#A8A49E]">
                      {safePage} / {totalPages}
                    </span>
                    <button
                      type="button"
                      disabled={safePage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      aria-label="Next page"
                      className="h-8 px-2.5 rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center gap-1"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>

      <ResumePreviewModal
        task={resumePreviewTask}
        onClose={() => setResumePreviewTask(null)}
      />
    </div>
  );
}


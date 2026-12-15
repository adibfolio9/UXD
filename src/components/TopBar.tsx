import { ReactNode } from 'react';
import { FileSpreadsheet, Menu, Plus, Search, X } from 'lucide-react';
import { Project, ViewMode } from '../types';

interface TopBarProps {
  workspaceName: string;
  activeView: ViewMode;
  selectedProject: Project | null;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNavigateDashboard: () => void;
  onOpenNewItem: () => void;
  onOpenImportSheet: () => void;
  onOpenMobileMenu: () => void;
  notificationSlot?: ReactNode;
}

const VIEW_TITLES: Record<ViewMode, string> = {
  dashboard: 'Dashboard',
  form: 'Lead Form',
  board: 'Kanban Board',
  list: 'List / Table',
  pipeline: 'Status Pipeline',
  analytics: 'Flow Analytics',
  import: 'Sheet Sync & Import',
  'resume-audit': 'AI Resume Audit',
};

export function TopBar({
  workspaceName,
  activeView,
  selectedProject,
  searchQuery,
  onSearchChange,
  onNavigateDashboard,
  onOpenNewItem,
  onOpenImportSheet,
  onOpenMobileMenu,
  notificationSlot,
}: TopBarProps) {
  const projectLabel = selectedProject ? selectedProject.name : 'All Roles';

  return (
    <header className="h-14 px-4 sm:px-6 bg-[#FFFFFF] dark:bg-[#1B1A18] border-b border-[#E7E5E2] dark:border-[#2E2C29] flex items-center justify-between gap-6 sticky top-0 z-20 shrink-0">
      {/* Zone 1: Mobile Menu + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden min-h-10 min-w-10 inline-flex items-center justify-center rounded-[8px] text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
        >
          <Menu className="w-5 h-5" />
        </button>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[13px] min-w-0">
          <button
            type="button"
            onClick={onNavigateDashboard}
            className="hidden sm:inline text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:underline"
          >
            {workspaceName}
          </button>
          <span className="hidden sm:inline text-[#E7E5E2] dark:text-[#3A3733]" aria-hidden="true">
            /
          </span>
          <span className="text-[#6B6B6B] dark:text-[#A8A49E] truncate max-w-[140px] sm:max-w-[200px]">
            {projectLabel}
          </span>
          <span className="text-[#E7E5E2] dark:text-[#3A3733]" aria-hidden="true">
            /
          </span>
          <span className="font-semibold text-[#191819] dark:text-[#F5F4F2] whitespace-nowrap shrink-0">
            {VIEW_TITLES[activeView]}
          </span>
        </nav>
      </div>

      {/* Zone 2 + 3: Search & Primary Actions */}
      <div className="flex items-center gap-2.5 shrink-0">
        {activeView !== 'pipeline' &&
          activeView !== 'import' &&
          activeView !== 'form' &&
          activeView !== 'resume-audit' && (
          <div className="relative hidden md:block w-56 lg:w-64">
            <Search
              className="w-4 h-4 text-[#A09E9B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search name, email, skill..."
              className="w-full h-9 pl-9 pr-8 text-[13px] rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29] transition-colors"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A09E9B] hover:text-[#191819] dark:hover:text-[#F5F4F2]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {activeView !== 'import' && activeView !== 'resume-audit' && (
          <button
            type="button"
            onClick={onOpenImportSheet}
            className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] text-[13px] font-semibold hover:bg-[#F4F2EF] dark:hover:bg-[#32302C] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#6B6B6B] dark:text-[#A8A49E]" />
            <span className="hidden sm:inline">Import Excel</span>
          </button>
        )}

        {activeView !== 'resume-audit' && (
          <button
            type="button"
            onClick={onOpenNewItem}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] focus-visible:ring-offset-2 dark:focus-visible:ring-offset-[#1B1A18]"
          >
            <Plus className="w-4 h-4" />
            <span>New Candidate</span>
          </button>
        )}

        {notificationSlot}
      </div>
    </header>
  );
}

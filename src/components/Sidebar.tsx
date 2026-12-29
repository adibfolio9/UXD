import { useState } from 'react';
import {
  BarChart3,
  FileCheck2,
  FileSpreadsheet,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  LogOut,
  Moon,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  X,
} from 'lucide-react';
import { Project, TaskItem, ViewMode } from '../types';

interface SidebarProps {
  workspaceName: string;
  activeView: ViewMode;
  leadsMode?: 'list' | 'board';
  onSelectView: (view: ViewMode) => void;
  projects: Project[];
  tasks: TaskItem[];
  selectedProjectId: string | 'all';
  onSelectProject: (projectId: string | 'all') => void;
  onCreateProject: (name: string, key: string) => void;
  onResetWorkspace: () => void;
  isDark: boolean;
  onToggleTheme: () => void;
  userDisplayName: string;
  userEmail: string;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const PRIMARY_NAV_ITEMS: { id: ViewMode; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'list', label: 'Leads', icon: ListTodo },
  { id: 'resume-audit', label: 'AI Resume Audit', icon: FileCheck2 },
];

const SECONDARY_NAV_ITEMS: { id: ViewMode; label: string; icon: typeof LayoutDashboard }[] = [
  { id: 'pipeline', label: 'Create Pipeline', icon: SlidersHorizontal },
  { id: 'import', label: 'Sheet Sync & Import', icon: FileSpreadsheet },
];

export function Sidebar({
  workspaceName,
  activeView,
  leadsMode = 'list',
  onSelectView,
  projects,
  tasks,
  selectedProjectId,
  onSelectProject,
  onCreateProject,
  onResetWorkspace,
  isDark,
  onToggleTheme,
  userDisplayName,
  userEmail,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const [addingProject, setAddingProject] = useState(false);
  const [projectName, setProjectName] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [confirmingReset, setConfirmingReset] = useState(false);

  const handleAddProject = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = projectName.trim();
    if (!trimmedName) return;
    const derivedKey =
      projectKey.trim().toUpperCase().slice(0, 5) ||
      trimmedName
        .replace(/[^A-Za-z0-9]/g, '')
        .toUpperCase()
        .slice(0, 4) ||
      'PROJ';
    onCreateProject(trimmedName, derivedKey);
    setProjectName('');
    setProjectKey('');
    setAddingProject(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#EEECE9] dark:bg-[#1B1A18] border-r border-[#E7E5E2] dark:border-[#2E2C29] select-none">
      {/* Brand Header */}
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#E7E5E2] dark:border-[#2E2C29] shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelectView('dashboard');
            onCloseMobile();
          }}
          aria-label="Go to Dashboard"
          className="flex items-center gap-2.5 min-w-0 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] hover:opacity-85 transition-opacity"
        >
          <img
            src="/assets/aistudio/image_9e6b3606.png"
            alt="UXD Vault official logo"
            referrerPolicy="no-referrer"
            className="w-8 h-8 rounded-lg object-cover bg-[#191819] shrink-0"
          />
          <span className="font-semibold text-[15px] tracking-[-0.01em] text-[#191819] dark:text-[#F5F4F2] truncate">
            UXD Vault
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-2 -mr-2 text-[#6B6B6B] hover:text-[#191819] dark:text-[#A8A49E] dark:hover:text-[#F5F4F2] rounded-lg transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Workspace Identifier */}
      <div className="px-5 py-3.5 border-b border-[#E7E5E2] dark:border-[#2E2C29]">
        <div className="text-[11px] font-medium text-[#A09E9B]">Workspace</div>
        <div className="text-[13px] font-semibold text-[#191819] dark:text-[#F5F4F2] truncate mt-0.5">
          {workspaceName}
        </div>
      </div>

      {/* Primary Views */}
      <div className="px-3 py-3.5 space-y-1">
        <div className="px-2.5 pb-1 text-[11px] font-medium text-[#A09E9B]">
          Views
        </div>
        {PRIMARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isLeadsGroup = item.id === 'list';
          const isActive = isLeadsGroup
            ? activeView === 'list' || activeView === 'board' || activeView === 'form'
            : activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(isLeadsGroup ? leadsMode : item.id);
                onCloseMobile();
              }}
              className={`w-full min-h-9 px-3 py-2 rounded-[10px] flex items-center gap-2.5 text-[13px] transition-colors duration-150 whitespace-nowrap border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] ${
                isActive
                  ? 'bg-[#FFFFFF] dark:bg-[#282623] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2] font-semibold'
                  : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] font-medium hover:bg-white/60 dark:hover:bg-[#282623]/60 hover:text-[#191819] dark:hover:text-[#F5F4F2]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-[#EA5A29] dark:text-[#F26D3D]'
                    : 'text-[#A09E9B]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}

        <div className="my-2 border-t border-[#E7E5E2] dark:border-[#2E2C29]" />

        {SECONDARY_NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectView(item.id);
                onCloseMobile();
              }}
              className={`w-full min-h-9 px-3 py-2 rounded-[10px] flex items-center gap-2.5 text-[13px] transition-colors duration-150 whitespace-nowrap border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] ${
                isActive
                  ? 'bg-[#FFFFFF] dark:bg-[#282623] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2] font-semibold'
                  : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] font-medium hover:bg-white/60 dark:hover:bg-[#282623]/60 hover:text-[#191819] dark:hover:text-[#F5F4F2]'
              }`}
            >
              <Icon
                className={`w-4 h-4 shrink-0 ${
                  isActive
                    ? 'text-[#EA5A29] dark:text-[#F26D3D]'
                    : 'text-[#A09E9B]'
                }`}
                aria-hidden="true"
              />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Projects / Roles Filter */}
      <div className="px-3 py-2 flex-1 overflow-y-auto border-t border-[#E7E5E2] dark:border-[#2E2C29]">
        <div className="px-2.5 py-2 flex items-center justify-between">
          <span className="text-[11px] font-medium text-[#A09E9B]">
            Roles &amp; Tracks
          </span>
          <button
            type="button"
            onClick={() => setAddingProject((prev) => !prev)}
            aria-label="Add role or track"
            className="p-1.5 rounded-lg text-[#6B6B6B] hover:text-[#191819] dark:text-[#A8A49E] dark:hover:text-[#F5F4F2] hover:bg-white/60 dark:hover:bg-[#282623] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {addingProject && (
          <form
            onSubmit={handleAddProject}
            className="mb-2 p-2.5 rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] space-y-2"
          >
            <input
              type="text"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              placeholder="Role or track name"
              autoFocus
              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
            />
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
                placeholder="Key (e.g. AUTH)"
                maxLength={5}
                className="w-24 px-2.5 py-1.5 text-xs font-mono uppercase rounded-lg border border-[#E7E5E2] dark:border-[#3A3733] bg-[#FFFFFF] dark:bg-[#282623] text-[#191819] dark:text-[#F5F4F2] placeholder:text-[#A09E9B] focus:outline-none focus:ring-2 focus:ring-[#EA5A29]"
              />
              <button
                type="submit"
                className="flex-1 px-2.5 py-1.5 text-[13px] font-semibold rounded-[8px] bg-[#191819] hover:bg-[#2C2A2B] dark:bg-[#EA5A29] dark:hover:bg-[#D84E20] text-white transition-colors"
              >
                Create
              </button>
            </div>
          </form>
        )}

        <div className="space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onSelectProject('all');
              onCloseMobile();
            }}
            className={`w-full min-h-9 px-3 py-2 rounded-[10px] flex items-center justify-between text-[13px] border transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] ${
              selectedProjectId === 'all'
                ? 'bg-[#FFFFFF] dark:bg-[#282623] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2] font-semibold'
                : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-white/60 dark:hover:bg-[#282623]/60 hover:text-[#191819] dark:hover:text-[#F5F4F2]'
            }`}
          >
            <span className="truncate">All Roles</span>
            <span className="text-xs font-mono tabular-nums text-[#A09E9B]">
              {tasks.length}
            </span>
          </button>

          {projects.map((project) => {
            const count = tasks.filter((t) => t.projectId === project.id).length;
            const isSelected = selectedProjectId === project.id;
            return (
              <button
                key={project.id}
                type="button"
                onClick={() => {
                  onSelectProject(project.id);
                  onCloseMobile();
                }}
                className={`w-full min-h-9 px-3 py-2 rounded-[10px] flex items-center justify-between gap-2 text-[13px] border transition-colors duration-150 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29] ${
                  isSelected
                    ? 'bg-[#FFFFFF] dark:bg-[#282623] border-[#E7E5E2] dark:border-[#3A3733] text-[#191819] dark:text-[#F5F4F2] font-semibold'
                    : 'border-transparent text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-white/60 dark:hover:bg-[#282623]/60 hover:text-[#191819] dark:hover:text-[#F5F4F2]'
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`text-[11px] font-mono shrink-0 ${
                      isSelected ? 'text-[#EA5A29]' : 'text-[#A09E9B]'
                    }`}
                  >
                    {project.key}
                  </span>
                  <span className="truncate">{project.name}</span>
                </span>
                <span className="text-xs font-mono tabular-nums text-[#A09E9B] shrink-0">
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="p-3 border-t border-[#E7E5E2] dark:border-[#2E2C29] space-y-1 shrink-0">
        <button
          type="button"
          onClick={onToggleTheme}
          className="w-full min-h-9 px-3 py-2 rounded-[10px] flex items-center justify-between text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-white/60 dark:hover:bg-[#282623]/60 hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
        >
          <span className="flex items-center gap-2">
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            <span>{isDark ? 'Light Appearance' : 'Dark Appearance'}</span>
          </span>
        </button>

        {confirmingReset ? (
          <div className="p-2 rounded-[10px] bg-[#FFFFFF] dark:bg-[#282623] border border-[#E7E5E2] dark:border-[#3A3733] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                onResetWorkspace();
                setConfirmingReset(false);
              }}
              className="flex-1 h-8 px-2.5 rounded-[8px] bg-[#DC2626] text-white text-xs font-semibold hover:bg-[#B91C1C] transition-colors"
            >
              Confirm Reset
            </button>
            <button
              type="button"
              onClick={() => setConfirmingReset(false)}
              className="h-8 px-2.5 rounded-[8px] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2]"
            >
              Cancel
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmingReset(true)}
            className="w-full min-h-9 px-3 py-2 rounded-[10px] flex items-center gap-2 text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-white/60 dark:hover:bg-[#282623]/60 hover:text-[#191819] dark:hover:text-[#F5F4F2] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#EA5A29]"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>Reset Sheet Data</span>
          </button>
        )}
        {/* Account Info + Sign Out */}
        <div className="pt-2 mt-1 border-t border-[#E7E5E2] dark:border-[#2E2C29] flex items-center justify-between gap-2 px-2 py-1.5">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-[#FFF0E9] dark:bg-[#EA5A29]/20 text-[#EA5A29] dark:text-[#F26D3D] border border-[#EA5A29]/20 text-[11px] font-semibold flex items-center justify-center shrink-0">
              {(userDisplayName || userEmail || 'U').slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <div className="text-xs font-medium text-[#191819] dark:text-[#F5F4F2] truncate">
                {userDisplayName || 'Signed In'}
              </div>
              <div className="text-[11px] text-[#A09E9B] truncate">
                {userEmail}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            title="Sign out"
            aria-label="Sign out"
            className="p-2 rounded-lg text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#DC2626] dark:hover:text-[#F87171] hover:bg-[#FEF2F2] dark:hover:bg-[#DC2626]/15 transition-colors shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-72 max-w-[85vw] h-full z-10">
            {sidebarContent}
          </aside>
        </div>
      )}
    </>
  );
}

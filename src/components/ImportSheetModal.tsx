import { FileSpreadsheet, X } from 'lucide-react';
import { Project, StatusDefinition, TaskItem, TeamMember } from '../types';
import { ParsedWorkbook } from '../utils/excelImport';
import { ExcelImporter } from './ExcelImporter';

interface ImportSheetModalProps {
  open: boolean;
  initialWorkbook: ParsedWorkbook | null;
  initialError?: string | null;
  statuses: StatusDefinition[];
  projects: Project[];
  members: TeamMember[];
  nextCodeNumber: number;
  defaultTargetView: 'board' | 'list';
  onClose: () => void;
  onConfirmImport: (payload: {
    targetView: 'board' | 'list';
    mode: 'append' | 'replace';
    newStatuses: StatusDefinition[];
    newProjects: Project[];
    importedTasks: TaskItem[];
    nextCodeNumber: number;
    duplicateRowsRemoved?: number;
    deduplicate?: boolean;
  }) => void;
}

export function ImportSheetModal({
  open,
  initialWorkbook,
  initialError = null,
  statuses,
  projects,
  members,
  nextCodeNumber,
  defaultTargetView,
  onClose,
  onConfirmImport,
}: ImportSheetModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Import Excel or CSV spreadsheet"
    >
      <div
        className="fixed inset-0 bg-[#191819]/40"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 w-full max-w-3xl max-h-[90vh] rounded-[14px] border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#FFFFFF] dark:bg-[#1F1E1C] shadow-lg flex flex-col overflow-hidden">
        <div className="px-6 py-4 border-b border-[#E7E5E2] dark:border-[#2E2C29] flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <FileSpreadsheet className="w-5 h-5 text-[#EA5A29]" />
            <h2 className="text-[16px] font-semibold tracking-[-0.01em] text-[#191819] dark:text-[#F5F4F2]">
              Import Excel Sheet to Kanban or List View
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close import modal"
            className="p-1.5 rounded-[8px] text-[#A09E9B] hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6">
          <ExcelImporter
            initialWorkbook={initialWorkbook}
            initialError={initialError}
            statuses={statuses}
            projects={projects}
            members={members}
            nextCodeNumber={nextCodeNumber}
            defaultTargetView={defaultTargetView}
            onCancel={onClose}
            onConfirmImport={(payload) => {
              onConfirmImport(payload);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}

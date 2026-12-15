import { PriorityLevel, StatusCategory, StatusColor } from '../types';

export const STATUS_COLOR_OPTIONS: {
  id: StatusColor;
  label: string;
  iconClass: string;
  barClass: string;
  tintBgClass: string;
}[] = [
  {
    id: 'slate',
    label: 'Stone',
    iconClass: 'text-[#6B6B6B] dark:text-[#A8A49E]',
    barClass: 'bg-[#A09E9B]',
    tintBgClass: 'bg-[#F4F2EF] dark:bg-[#282623]',
  },
  {
    id: 'violet',
    label: 'Indigo',
    iconClass: 'text-[#6D28D9] dark:text-[#A78BFA]',
    barClass: 'bg-[#7C3AED]',
    tintBgClass: 'bg-[#F5F3FF] dark:bg-[#7C3AED]/15',
  },
  {
    id: 'blue',
    label: 'Cobalt',
    iconClass: 'text-[#2563EB] dark:text-[#60A5FA]',
    barClass: 'bg-[#2563EB] dark:bg-[#3B82F6]',
    tintBgClass: 'bg-[#EFF6FF] dark:bg-[#2563EB]/15',
  },
  {
    id: 'amber',
    label: 'Orange',
    iconClass: 'text-[#EA5A29] dark:text-[#F26D3D]',
    barClass: 'bg-[#EA5A29] dark:bg-[#F26D3D]',
    tintBgClass: 'bg-[#FFF0E9] dark:bg-[#EA5A29]/15',
  },
  {
    id: 'rose',
    label: 'Crimson',
    iconClass: 'text-[#DC2626] dark:text-[#F87171]',
    barClass: 'bg-[#DC2626] dark:bg-[#EF4444]',
    tintBgClass: 'bg-[#FEF2F2] dark:bg-[#DC2626]/15',
  },
  {
    id: 'emerald',
    label: 'Emerald',
    iconClass: 'text-[#15803D] dark:text-[#4ADE80]',
    barClass: 'bg-[#16A34A] dark:bg-[#22C55E]',
    tintBgClass: 'bg-[#F0FDF4] dark:bg-[#16A34A]/15',
  },
];

export function getStatusColorMeta(color: StatusColor) {
  return STATUS_COLOR_OPTIONS.find((c) => c.id === color) ?? STATUS_COLOR_OPTIONS[0];
}

export const STATUS_CATEGORY_LABELS: Record<StatusCategory, string> = {
  backlog: 'Backlog',
  active: 'Active Work',
  review: 'Verification',
  blocked: 'Blocked',
  done: 'Completed',
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  urgent: 'Urgent',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const PRIORITY_TEXT_CLASSES: Record<PriorityLevel, string> = {
  urgent: 'text-[#DC2626] dark:text-[#F87171] font-medium',
  high: 'text-[#EA5A29] dark:text-[#F26D3D] font-medium',
  medium: 'text-[#191819] dark:text-[#F5F4F2]',
  low: 'text-[#6B6B6B] dark:text-[#A8A49E]',
};

export function formatShortDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(isoDate.includes('T') ? isoDate : `${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function extractExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === '-' || /^n\/?a$/i.test(trimmed)) return null;
  if (/^(javascript|data|vbscript):/i.test(trimmed)) return null;

  const explicitMatch = trimmed.match(/https?:\/\/[^\s<>"']+/i);
  if (explicitMatch) {
    return explicitMatch[0].replace(/[),.;]+$/, '');
  }

  if (!/\s/.test(trimmed) && (/^www\./i.test(trimmed) || /^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#].*)?$/i.test(trimmed))) {
    return `https://${trimmed}`;
  }

  return null;
}

export function sanitizeExternalUrl(raw: string): string {
  return extractExternalUrl(raw) ?? '#';
}

export function isExternalUrlValue(raw: string): boolean {
  return extractExternalUrl(raw) !== null;
}

export function getEmbeddableResumeUrl(raw: string): string | null {
  const clean = extractExternalUrl(raw);
  if (!clean) return null;

  try {
    const url = new URL(clean);
    const host = url.hostname.toLowerCase();
    if (host === 'drive.google.com' || host === 'drive.usercontent.google.com') {
      const idParam = url.searchParams.get('id');
      if (idParam) {
        return `https://drive.google.com/file/d/${encodeURIComponent(idParam.trim())}/preview`;
      }
      const fileMatch = url.pathname.match(/\/file\/d\/([^/]+)/);
      if (fileMatch?.[1]) {
        return `https://drive.google.com/file/d/${encodeURIComponent(fileMatch[1])}/preview`;
      }
    }
    if (host === 'docs.google.com') {
      const docMatch = url.pathname.match(/\/(document|presentation|spreadsheets)\/d\/([^/]+)/);
      if (docMatch?.[1] && docMatch?.[2]) {
        return `https://docs.google.com/${docMatch[1]}/d/${encodeURIComponent(docMatch[2])}/preview`;
      }
    }
  } catch {
    return clean;
  }

  return clean;
}



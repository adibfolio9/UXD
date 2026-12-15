import { User } from 'lucide-react';

interface CandidateAvatarProps {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const AVATAR_TONES = [
  'bg-[#FFF0E9] text-[#EA5A29] ring-[#EA5A29]/20 dark:bg-[#EA5A29]/20 dark:text-[#FF8C64] dark:ring-[#EA5A29]/30',
  'bg-[#EEF2FF] text-[#4338CA] ring-[#4338CA]/15 dark:bg-[#6366F1]/20 dark:text-[#A5B4FC] dark:ring-[#6366F1]/30',
  'bg-[#F3F4F6] text-[#374151] ring-[#D1D5DB] dark:bg-[#282623] dark:text-[#E5E3DF] dark:ring-[#3A3733]',
  'bg-[#F0F9FF] text-[#0369A1] ring-[#0369A1]/20 dark:bg-[#0EA5E9]/20 dark:text-[#7DD3FC] dark:ring-[#0EA5E9]/30',
  'bg-[#ECFDF5] text-[#15803D] ring-[#15803D]/20 dark:bg-[#4ADE80]/15 dark:text-[#4ADE80] dark:ring-[#4ADE80]/30',
  'bg-[#FFFBEB] text-[#B45309] ring-[#B45309]/20 dark:bg-[#F59E0B]/20 dark:text-[#FCD34D] dark:ring-[#F59E0B]/30',
  'bg-[#FEF2F2] text-[#DC2626] ring-[#DC2626]/18 dark:bg-[#DC2626]/20 dark:text-[#F87171] dark:ring-[#DC2626]/30',
  'bg-[#F4F2EF] text-[#191819] ring-[#E7E5E2] dark:bg-[#282623] dark:text-[#F5F4F2] dark:ring-[#3A3733]',
] as const;

const SIZE_CLASSES: Record<NonNullable<CandidateAvatarProps['size']>, string> = {
  sm: 'w-7 h-7 text-[11px]',
  md: 'w-8 h-8 text-[11px]',
  lg: 'w-11 h-11 text-sm',
};

const ICON_CLASSES: Record<NonNullable<CandidateAvatarProps['size']>, string> = {
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
};

function getInitials(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[^a-zA-Z0-9\s.]/g, ' ')
    .replace(/\./g, ' ')
    .trim();
  if (!cleaned) return '';

  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function getToneIndex(name: string): number {
  const normalized = name.trim().toLowerCase();
  let hash = 0;
  for (let i = 0; i < normalized.length; i += 1) {
    hash = (hash * 31 + normalized.charCodeAt(i)) >>> 0;
  }
  return hash % AVATAR_TONES.length;
}

export function CandidateAvatar({
  name,
  size = 'md',
  className = '',
}: CandidateAvatarProps) {
  const initials = getInitials(name);
  const toneClass = initials
    ? AVATAR_TONES[getToneIndex(name)]
    : AVATAR_TONES[AVATAR_TONES.length - 1];

  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center rounded-full ring-1 ring-inset font-semibold tracking-tight select-none shrink-0 ${SIZE_CLASSES[size]} ${toneClass} ${className}`}
    >
      {initials || <User className={ICON_CLASSES[size]} />}
    </span>
  );
}

import { useEffect, useState } from 'react';
import { ArrowRight, Bell, X } from 'lucide-react';
import { LeadNotification } from '../types';
import { CandidateAvatar } from './CandidateAvatar';

interface NewLeadToastProps {
  notification: LeadNotification | null;
  queueCount: number;
  onViewLead: (candidateId: string, notificationId: string) => void;
  onDismiss: () => void;
}

export function NewLeadToast({
  notification,
  queueCount,
  onViewLead,
  onDismiss,
}: NewLeadToastProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (!notification || paused) return;
    const timer = window.setTimeout(() => {
      onDismiss();
    }, 9000);
    return () => window.clearTimeout(timer);
  }, [notification, paused, onDismiss]);

  if (!notification) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      className="fixed bottom-5 right-5 z-40 w-[min(92vw,376px)] rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] p-4 shadow-[0_8px_24px_rgba(25,24,25,0.08)] dark:shadow-[0_8px_24px_rgba(0,0,0,0.4)]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-[#EA5A29]">
          <Bell className="w-3.5 h-3.5 shrink-0" />
          <span>
            {queueCount > 1 ? `New Lead Received (+${queueCount - 1} more)` : 'New Lead Received'}
          </span>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="p-1 -m-1 rounded-md text-[#A09E9B] hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623]"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="mt-3 flex items-center gap-3">
        <CandidateAvatar name={notification.candidateName} size="md" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold text-[#191819] dark:text-[#F5F4F2] truncate">
            {notification.candidateName}
          </div>
          <div className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] truncate">
            {notification.candidateCode}
            {notification.experience ? ` · ${notification.experience}` : ''}
            {notification.designedAiProduct ? ` · AI: ${notification.designedAiProduct}` : ''}
          </div>
        </div>
      </div>

      <div className="mt-3 pt-3 border-t border-[#E7E5E2] dark:border-[#2E2C29] flex items-center justify-end gap-2">
        <button
          type="button"
          onClick={onDismiss}
          className="h-8 px-3 rounded-[8px] text-xs font-medium text-[#6B6B6B] dark:text-[#A8A49E] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors whitespace-nowrap"
        >
          Dismiss
        </button>
        <button
          type="button"
          onClick={() => onViewLead(notification.candidateId, notification.id)}
          className="h-8 px-3 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
        >
          <span>View Lead</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}

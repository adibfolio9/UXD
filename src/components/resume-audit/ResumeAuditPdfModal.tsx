import { useEffect, useState } from 'react';
import { Download, FileText, Loader2, X } from 'lucide-react';
import { ResumeAuditRecord } from '../../types/resumeAudit';
import {
  buildResumeAuditPdfBlobUrl,
  downloadResumeAuditPdf,
} from '../../utils/resumeAuditPdf';

interface ResumeAuditPdfModalProps {
  audit: ResumeAuditRecord | null;
  onClose: () => void;
  onTrackDownload: (audit: ResumeAuditRecord) => void;
}

export function ResumeAuditPdfModal({
  audit,
  onClose,
  onTrackDownload,
}: ResumeAuditPdfModalProps) {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isDownloading, setIsDownloading] = useState(false);

  useEffect(() => {
    if (!audit) {
      setBlobUrl(null);
      setError(null);
      return;
    }

    let isCancelled = false;
    let activeUrl: string | null = null;
    setBlobUrl(null);
    setError(null);

    void (async () => {
      try {
        const url = await buildResumeAuditPdfBlobUrl(audit);
        if (isCancelled) {
          URL.revokeObjectURL(url);
          return;
        }
        activeUrl = url;
        setBlobUrl(url);
        setError(null);
      } catch (err) {
        if (isCancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to render PDF preview.'
        );
        setBlobUrl(null);
      }
    })();

    return () => {
      isCancelled = true;
      if (activeUrl) {
        URL.revokeObjectURL(activeUrl);
      }
    };
  }, [audit]);

  useEffect(() => {
    if (!audit) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [audit, onClose]);

  if (!audit) return null;

  const handleDownload = async () => {
    if (isDownloading) return;
    setIsDownloading(true);
    try {
      await downloadResumeAuditPdf(audit);
      onTrackDownload(audit);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to generate PDF download.'
      );
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-[#191819]/50"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Preview for ${audit.candidateName}`}
    >
      <div className="w-full max-w-5xl h-[90vh] flex flex-col rounded-2xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white dark:bg-[#1F1E1C] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#E7E5E2] dark:border-[#2E2C29] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-[10px] bg-[#FFF0E9] dark:bg-[#EA5A29]/15 text-[#EA5A29] flex items-center justify-center shrink-0 border border-[#EA5A29]/20">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-[15px] font-semibold text-[#191819] dark:text-[#F5F4F2] truncate">
                {audit.candidateName} — 11-Page Resume Audit Report
              </h2>
              <p className="text-xs text-[#6B6B6B] dark:text-[#A8A49E] font-mono tabular-nums truncate">
                {audit.reportId} · Score {audit.overallScore}/100 · {audit.readinessTier}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer"
            >
              {isDownloading ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{isDownloading ? 'Generating...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF preview"
              className="w-9 h-9 rounded-[8px] inline-flex items-center justify-center text-[#6B6B6B] dark:text-[#A8A49E] hover:text-[#191819] dark:hover:text-[#F5F4F2] hover:bg-[#F4F2EF] dark:hover:bg-[#282623] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[#F8F7F5] dark:bg-[#141312] p-3">
          {error ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-center p-6">
              <p className="text-sm text-[#DC2626] dark:text-[#F87171] font-medium">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={isDownloading}
                className="h-9 px-4 rounded-[8px] bg-[#EA5A29] hover:bg-[#D84E20] disabled:opacity-60 text-white text-xs font-semibold transition-colors"
              >
                {isDownloading ? 'Generating PDF...' : 'Download PDF Directly'}
              </button>
            </div>
          ) : blobUrl ? (
            <iframe
              src={blobUrl}
              title={`UXD Vault Resume Audit PDF — ${audit.candidateName}`}
              className="w-full h-full rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-white"
            />
          ) : (
            <div className="h-full flex items-center justify-center gap-2 text-xs text-[#6B6B6B] dark:text-[#A8A49E]">
              <Loader2 className="w-4 h-4 animate-spin text-[#EA5A29]" />
              <span>Generating 11-page PDF preview...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

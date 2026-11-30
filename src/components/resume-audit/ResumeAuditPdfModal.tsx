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
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label={`PDF Preview for ${audit.candidateName}`}
    >
      <div className="w-full max-w-5xl h-[90vh] flex flex-col rounded-2xl border border-black/[0.10] dark:border-white/[0.14] bg-white dark:bg-[#1C1C1E] shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-black/[0.08] dark:border-white/[0.10] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#0071E3]/10 dark:bg-[#0A84FF]/15 text-[#0071E3] dark:text-[#2997FF] flex items-center justify-center shrink-0">
              <FileText className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-display font-semibold text-[#1D1D1F] dark:text-[#F5F5F7] truncate">
                {audit.candidateName} — 11-Page Resume Audit Report
              </h2>
              <p className="text-xs text-[#6E6E73] dark:text-[#A1A1A6] font-mono tabular-nums truncate">
                {audit.reportId} · Score {audit.overallScore}/100 · {audit.readinessTier}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void handleDownload()}
              disabled={isDownloading}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-[10px] bg-[#0071E3] hover:bg-[#0077ED] disabled:opacity-60 dark:bg-[#0A84FF] dark:hover:bg-[#2997FF] text-white text-xs font-medium transition-colors"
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
              className="w-9 h-9 rounded-[10px] inline-flex items-center justify-center text-[#6E6E73] dark:text-[#A1A1A6] hover:bg-black/[0.05] dark:hover:bg-white/[0.08] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 bg-[#F5F5F7] dark:bg-black p-3">
          {error ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-center p-6">
              <p className="text-sm text-[#D70015] dark:text-[#FF453A] font-medium">
                {error}
              </p>
              <button
                type="button"
                onClick={() => void handleDownload()}
                disabled={isDownloading}
                className="h-9 px-4 rounded-[10px] bg-[#0071E3] disabled:opacity-60 text-white text-xs font-medium"
              >
                {isDownloading ? 'Generating PDF...' : 'Download PDF Directly'}
              </button>
            </div>
          ) : blobUrl ? (
            <iframe
              src={blobUrl}
              title={`UXD Vault Resume Audit PDF — ${audit.candidateName}`}
              className="w-full h-full rounded-xl border border-black/[0.08] dark:border-white/[0.10] bg-white"
            />
          ) : (
            <div className="h-full flex items-center justify-center gap-2 text-xs text-[#6E6E73] dark:text-[#A1A1A6]">
              <Loader2 className="w-4 h-4 animate-spin text-[#0071E3] dark:text-[#2997FF]" />
              <span>Generating 11-page PDF preview...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

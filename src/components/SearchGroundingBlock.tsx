import { Fragment, ReactNode } from 'react';
import { ExternalLink, Globe, Loader2, Search } from 'lucide-react';
import { SearchGroundingResult } from '../services/searchGrounding';

interface SearchGroundingResultPanelProps {
  result: SearchGroundingResult | null;
  loading: boolean;
  error: string | null;
  emptyHint?: string;
}

function renderInlineBold(text: string): ReactNode[] {
  const segments = text.split(/(\*\*[^*]+\*\*)/g);
  return segments.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-[#191819] dark:text-[#F5F4F2]">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

function FormattedGroundingText({ text }: { text: string }) {
  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-[13px] leading-relaxed text-[#4A4946] dark:text-[#D0CCC5]">
      {lines.map((line, index) => {
        if (/^#{1,3}\s+/.test(line)) {
          const heading = line.replace(/^#{1,3}\s+/, '');
          return (
            <div
              key={index}
              className="pt-1 font-semibold text-[13px] text-[#191819] dark:text-[#F5F4F2]"
            >
              {renderInlineBold(heading)}
            </div>
          );
        }

        if (/^[-*•]\s+/.test(line) || /^\d+\.\s+/.test(line)) {
          const clean = line.replace(/^([-*•]|\d+\.)\s+/, '');
          return (
            <div key={index} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#EA5A29] mt-2 shrink-0"
              />
              <p className="flex-1 min-w-0">{renderInlineBold(clean)}</p>
            </div>
          );
        }

        return <p key={index}>{renderInlineBold(line)}</p>;
      })}
    </div>
  );
}

export function SearchGroundingResultPanel({
  result,
  loading,
  error,
  emptyHint,
}: SearchGroundingResultPanelProps) {
  if (loading) {
    return (
      <div className="p-4 rounded-xl border border-[#EA5A29]/25 bg-[#FFF0E9] dark:bg-[#EA5A29]/15 flex items-center gap-2.5 text-xs text-[#EA5A29]">
        <Loader2 className="w-4 h-4 animate-spin shrink-0" />
        <span>Searching live Google Search data via Gemini 4 Hydrogen...</span>
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="p-3.5 rounded-xl bg-[#FEF2F2] dark:bg-[#DC2626]/12 border border-[#DC2626]/20 text-xs text-[#DC2626] dark:text-[#F87171]"
      >
        {error}
      </div>
    );
  }

  if (!result) {
    return emptyHint ? (
      <p className="text-xs text-[#A09E9B] leading-relaxed">{emptyHint}</p>
    ) : null;
  }

  return (
    <div className="rounded-xl border border-[#E7E5E2] dark:border-[#2E2C29] bg-[#F8F7F5] dark:bg-[#282623] p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-[#E7E5E2] dark:border-[#3A3733]">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#EA5A29]">
          <Globe className="w-3.5 h-3.5" />
          <span>Google Search Grounded</span>
        </div>
        <span className="font-mono text-[11px] text-[#A09E9B]">
          {result.model} · {new Date(result.groundedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </span>
      </div>

      <FormattedGroundingText text={result.answer} />

      {result.searchQueries.length > 0 && (
        <div className="pt-2 border-t border-[#E7E5E2] dark:border-[#3A3733] space-y-1.5">
          <div className="text-[11px] font-medium text-[#A09E9B] flex items-center gap-1.5">
            <Search className="w-3 h-3" />
            <span>Search queries</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {result.searchQueries.map((q) => (
              <span
                key={q}
                className="px-2 py-0.5 rounded-md bg-white dark:bg-[#1F1E1C] border border-[#E7E5E2] dark:border-[#3A3733] text-[11px] text-[#6B6B6B] dark:text-[#A8A49E]"
              >
                {q}
              </span>
            ))}
          </div>
        </div>
      )}

      {result.sources.length > 0 && (
        <div className="pt-2 border-t border-[#E7E5E2] dark:border-[#3A3733] space-y-2">
          <div className="text-[11px] font-medium text-[#6B6B6B] dark:text-[#A8A49E]">
            Web Sources ({result.sources.length})
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {result.sources.map((src) => (
              <a
                key={src.uri}
                href={src.uri}
                target="_blank"
                rel="noopener noreferrer"
                className="group p-2.5 rounded-[8px] border border-[#E7E5E2] dark:border-[#3A3733] bg-white dark:bg-[#1F1E1C] hover:border-[#EA5A29] transition-colors flex items-start justify-between gap-2 min-w-0"
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#191819] dark:text-[#F5F4F2] group-hover:text-[#EA5A29] truncate">
                    {src.title}
                  </div>
                  <div className="text-[11px] font-mono text-[#A09E9B] truncate mt-0.5">
                    {src.domain}
                  </div>
                </div>
                <ExternalLink className="w-3.5 h-3.5 text-[#A09E9B] group-hover:text-[#EA5A29] shrink-0 mt-0.5" />
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

import { auth } from '../firebase';
import {
  AuditReportContent,
  AuditUserTargets,
  DimensionScoreItem,
  ExtractedResumeProfile,
  ReadinessThresholds,
  ReadinessTier,
} from '../types/resumeAudit';

export function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => {
      reject(new Error('Failed to read the selected PDF file.'));
    };
    reader.readAsDataURL(file);
  });
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in with a verified account to run a resume audit.');
  }
  const idToken = await user.getIdToken();
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${idToken}`,
  };
}

async function parseApiJsonResponse<T extends { error?: string }>(
  resp: Response,
  actionLabel: string
): Promise<T> {
  const rawText = await resp.text();
  const contentType = (resp.headers.get('content-type') || '').toLowerCase();
  const trimmed = rawText.trim();

  if (!trimmed) {
    throw new Error(
      `The server returned an empty response while ${actionLabel} (HTTP ${resp.status}). Please retry.`
    );
  }

  if (
    contentType.includes('text/html') ||
    trimmed.startsWith('<!doctype') ||
    trimmed.startsWith('<html')
  ) {
    throw new Error(
      `The AI audit service was temporarily busy or restarting while ${actionLabel} (HTTP ${resp.status}). Please wait a moment and try again.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    throw new Error(
      `Unexpected non-JSON response while ${actionLabel} (HTTP ${resp.status}). Please retry.`
    );
  }
}

export async function extractResumePdfApi(params: {
  pdfBase64: string;
  fileName: string;
  targets?: Partial<AuditUserTargets>;
}): Promise<{
  pageCount: number;
  byteLength: number;
  extractedProfile: ExtractedResumeProfile;
}> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/resume-audit/extract', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const payload = await parseApiJsonResponse<{
    error?: string;
    pageCount?: number;
    byteLength?: number;
    extractedProfile?: ExtractedResumeProfile;
  }>(resp, 'extracting resume PDF');

  if (!resp.ok || !payload.extractedProfile) {
    throw new Error(
      payload?.error || `Failed to extract resume PDF (HTTP ${resp.status}).`
    );
  }

  return {
    pageCount: payload.pageCount ?? 1,
    byteLength: payload.byteLength ?? 0,
    extractedProfile: payload.extractedProfile,
  };
}

export async function generateResumeAuditApi(params: {
  extractedProfile: ExtractedResumeProfile;
  targets: AuditUserTargets;
  thresholds: ReadinessThresholds;
  pdfBase64?: string;
}): Promise<{
  resolvedTargetRole: string;
  isTargetRoleAiInferred: boolean;
  thresholds: ReadinessThresholds;
  dimensions: DimensionScoreItem[];
  overallScore: number;
  readinessTier: ReadinessTier;
  report: AuditReportContent;
}> {
  const headers = await getAuthHeaders();
  const resp = await fetch('/api/resume-audit/generate', {
    method: 'POST',
    headers,
    body: JSON.stringify(params),
  });

  const payload = await parseApiJsonResponse<{
    error?: string;
    resolvedTargetRole?: string;
    isTargetRoleAiInferred?: boolean;
    thresholds?: ReadinessThresholds;
    dimensions?: DimensionScoreItem[];
    overallScore?: number;
    readinessTier?: ReadinessTier;
    report?: AuditReportContent;
  }>(resp, 'generating AI resume audit report');

  if (!resp.ok || !payload.report || !Array.isArray(payload.dimensions)) {
    throw new Error(
      payload?.error || `Failed to generate AI resume audit report (HTTP ${resp.status}).`
    );
  }

  return {
    resolvedTargetRole: payload.resolvedTargetRole || 'Product Designer',
    isTargetRoleAiInferred: Boolean(payload.isTargetRoleAiInferred),
    thresholds: payload.thresholds ?? params.thresholds,
    dimensions: payload.dimensions,
    overallScore: payload.overallScore ?? 0,
    readinessTier: payload.readinessTier ?? 'Developing',
    report: payload.report,
  };
}

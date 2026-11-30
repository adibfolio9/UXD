import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { OperationType, db, handleFirestoreError } from '../firebase';
import {
  AuditLogEntry,
  AuditProcessingStatus,
  AuditReportContent,
  AuditUserTargets,
  DEFAULT_READINESS_THRESHOLDS,
  DimensionScoreItem,
  ExtractedResumeProfile,
  ReadinessThresholds,
  ResumeAuditRecord,
  classifyReadinessTier,
  computeOverallScore,
  normalizeThresholds,
} from '../types/resumeAudit';

const VALID_ID_RE = /^[a-zA-Z0-9_-]+$/;

function sanitizeAuditId(raw: string): string {
  const cleaned = (raw ?? '').replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 128);
  if (cleaned && VALID_ID_RE.test(cleaned)) return cleaned;
  return `audit-${Date.now()}`;
}

function clamp(val: string | undefined | null, max: number): string {
  return (val ?? '').slice(0, max);
}

function formatTs(ts: unknown): string {
  if (ts instanceof Timestamp) {
    return ts.toDate().toISOString();
  }
  if (typeof ts === 'string' && ts.trim()) {
    return ts;
  }
  return new Date().toISOString();
}

function safeJsonParse<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function toAuditDocPayload(
  uid: string,
  record: ResumeAuditRecord,
  includeCreatedAt: boolean
) {
  const thresholds = normalizeThresholds(record.thresholds);
  const overallScore = computeOverallScore(record.dimensions);
  const readinessTier = classifyReadinessTier(overallScore, thresholds);
  const positioningDim = record.dimensions.find((d) => d.key === 'positioning');
  const impactDim = record.dimensions.find((d) => d.key === 'impactMetrics');

  const positioningScore = positioningDim
    ? Math.max(0, Math.min(15, Math.round(positioningDim.score)))
    : 0;
  const impactScore = impactDim
    ? Math.max(0, Math.min(20, Math.round(impactDim.score)))
    : 0;

  const base: Record<string, unknown> = {
    ownerUid: uid,
    id: sanitizeAuditId(record.id),
    reportId: clamp(record.reportId || `UXD-${Date.now()}`, 64),
    candidateName: clamp(record.candidateName.trim() || 'Candidate', 200),
    fileName: clamp(record.fileName.trim() || 'resume.pdf', 260),
    fileSizeBytes: Math.max(0, Math.min(20000000, Math.floor(record.fileSizeBytes || 0))),
    filePageCount: Math.max(0, Math.min(50, Math.floor(record.filePageCount || 1))),
    status: record.status,
    errorMessage: clamp(record.errorMessage || '', 1000),
    resolvedTargetRole: clamp(record.resolvedTargetRole.trim() || 'Product Designer', 200),
    isTargetRoleAiInferred: Boolean(record.isTargetRoleAiInferred),
    overallScore,
    positioningScore,
    impactScore,
    readinessTier,
    downloadCount: Math.max(0, Math.min(1000000, Math.floor(record.downloadCount || 0))),
    retentionDays: Math.max(0, Math.min(3650, Math.floor(record.retentionDays ?? 90))),
    targetsJson: clamp(JSON.stringify(record.targets ?? {}), 4000),
    thresholdsJson: clamp(JSON.stringify(thresholds), 500),
    extractedProfileJson: clamp(JSON.stringify(record.extractedProfile ?? {}), 120000),
    dimensionsJson: clamp(JSON.stringify(record.dimensions ?? []), 40000),
    reportJson: clamp(JSON.stringify(record.report ?? {}), 350000),
    auditLogJson: clamp(JSON.stringify((record.auditLog ?? []).slice(-40)), 30000),
    updatedAt: serverTimestamp(),
  };

  if (includeCreatedAt) {
    base.createdAt = serverTimestamp();
  }

  return base;
}

export function subscribeToResumeAudits(
  uid: string,
  onAudits: (audits: ResumeAuditRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  const path = `users/${uid}/resumeAudits`;
  return onSnapshot(
    query(collection(db, 'users', uid, 'resumeAudits'), where('ownerUid', '==', uid)),
    (snap) => {
      const items: ResumeAuditRecord[] = snap.docs.map((d) => {
        const data = d.data();
        const thresholds = normalizeThresholds(
          safeJsonParse<ReadinessThresholds>(
            data.thresholdsJson,
            DEFAULT_READINESS_THRESHOLDS
          )
        );
        const dimensions = safeJsonParse<DimensionScoreItem[]>(data.dimensionsJson, []);
        const overallScore =
          typeof data.overallScore === 'number'
            ? Math.max(0, Math.min(100, Math.round(data.overallScore)))
            : computeOverallScore(dimensions);

        return {
          id: d.id,
          ownerUid: String(data.ownerUid ?? uid),
          reportId: String(data.reportId ?? d.id),
          candidateName: String(data.candidateName ?? 'Candidate'),
          fileName: String(data.fileName ?? 'resume.pdf'),
          fileSizeBytes: Number(data.fileSizeBytes ?? 0),
          filePageCount: Number(data.filePageCount ?? 1),
          status: (String(data.status ?? 'completed') as AuditProcessingStatus) || 'completed',
          errorMessage: String(data.errorMessage ?? ''),
          targets: safeJsonParse<AuditUserTargets>(data.targetsJson, {
            targetRole: '',
            targetIndustry: '',
            targetExperienceLevel: 'auto',
            targetCountry: '',
            portfolioUrl: '',
          }),
          resolvedTargetRole: String(data.resolvedTargetRole ?? 'Product Designer'),
          isTargetRoleAiInferred: Boolean(data.isTargetRoleAiInferred),
          thresholds,
          overallScore,
          readinessTier: classifyReadinessTier(overallScore, thresholds),
          dimensions,
          extractedProfile: safeJsonParse<ExtractedResumeProfile>(
            data.extractedProfileJson,
            {} as ExtractedResumeProfile
          ),
          report: safeJsonParse<AuditReportContent>(
            data.reportJson,
            {} as AuditReportContent
          ),
          downloadCount: Number(data.downloadCount ?? 0),
          retentionDays: Number(data.retentionDays ?? 90),
          auditLog: safeJsonParse<AuditLogEntry[]>(data.auditLogJson, []),
          createdAt: formatTs(data.createdAt),
          updatedAt: formatTs(data.updatedAt),
        };
      });

      items.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      onAudits(items);
    },
    (err) => {
      try {
        handleFirestoreError(err, OperationType.LIST, path);
      } catch (wrapped) {
        onError(wrapped as Error);
      }
    }
  );
}

export async function saveResumeAuditToCloud(
  uid: string,
  record: ResumeAuditRecord
): Promise<void> {
  const id = sanitizeAuditId(record.id);
  const path = `users/${uid}/resumeAudits/${id}`;
  try {
    const payload = toAuditDocPayload(uid, { ...record, id }, true);
    await setDoc(doc(db, 'users', uid, 'resumeAudits', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateResumeAuditInCloud(
  uid: string,
  record: ResumeAuditRecord
): Promise<void> {
  const id = sanitizeAuditId(record.id);
  const path = `users/${uid}/resumeAudits/${id}`;
  try {
    const payload = toAuditDocPayload(uid, { ...record, id }, false);
    delete payload.ownerUid;
    delete payload.id;
    delete payload.reportId;
    delete payload.fileName;
    delete payload.fileSizeBytes;
    delete payload.filePageCount;
    delete payload.downloadCount;
    await updateDoc(doc(db, 'users', uid, 'resumeAudits', id), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function trackResumeAuditDownloadInCloud(
  uid: string,
  record: ResumeAuditRecord
): Promise<void> {
  const id = sanitizeAuditId(record.id);
  const path = `users/${uid}/resumeAudits/${id}`;
  const nextCount = Math.max(0, Math.floor((record.downloadCount || 0) + 1));
  const nextLog: AuditLogEntry[] = [
    ...(record.auditLog ?? []),
    {
      at: new Date().toISOString(),
      event: 'PDF Downloaded',
      detail: `Exported 11-page PDF (${record.reportId}) — download #${nextCount}`,
    },
  ].slice(-40);

  try {
    await updateDoc(doc(db, 'users', uid, 'resumeAudits', id), {
      downloadCount: nextCount,
      auditLogJson: clamp(JSON.stringify(nextLog), 30000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateResumeAuditRetentionInCloud(
  uid: string,
  record: ResumeAuditRecord,
  retentionDays: number
): Promise<void> {
  const id = sanitizeAuditId(record.id);
  const path = `users/${uid}/resumeAudits/${id}`;
  const safeDays = Math.max(0, Math.min(3650, Math.floor(retentionDays)));
  const nextLog: AuditLogEntry[] = [
    ...(record.auditLog ?? []),
    {
      at: new Date().toISOString(),
      event: 'Retention Policy Updated',
      detail: safeDays === 0 ? 'Set to Keep Until Deleted' : `Retention set to ${safeDays} days`,
    },
  ].slice(-40);

  try {
    await updateDoc(doc(db, 'users', uid, 'resumeAudits', id), {
      retentionDays: safeDays,
      auditLogJson: clamp(JSON.stringify(nextLog), 30000),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteResumeAuditFromCloud(
  uid: string,
  auditId: string
): Promise<void> {
  const id = sanitizeAuditId(auditId);
  const path = `users/${uid}/resumeAudits/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'resumeAudits', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

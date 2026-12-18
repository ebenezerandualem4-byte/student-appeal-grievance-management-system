export interface GrievanceCategory {
  id: string;
  name: string;
  description: string | null;
}

export interface CaseSubmissionPayload {
  departmentId: string;
  categoryId: string;
  description: string;
}

export interface SubmittedCase {
  id: string;
  caseNumber: string;
  title: string;
  description: string;
  currentStatus: string;
  currentLevel: string;
  departmentId: string;
  categoryId: string;
  submissionDate: string;
}

export interface CaseListItem {
  id: string;
  caseNumber: string;
  title: string;
  currentStatus: string;
  currentLevel: string;
  submissionDate: string;
  updatedAt: string;
  closedAt: string | null;
  department: { id: string; name: string };
  category: { id: string; name: string };
  student: { id: string; fullName: string };
}

export interface CaseListMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface CaseDocument {
  id: string;
  caseId: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadDate: string;
}

export interface CaseDecision {
  id: string;
  caseId: string;
  authorityLevel: string;
  outcome: string;
  description: string;
  recommendation: string | null;
  decisionDate: string;
}

export interface CaseHistory {
  id: string;
  activityDescription: string;
  previousStatus: string | null;
  newStatus: string;
  activityDate: string;
}

export type CourtReferralStatus = 'PENDING' | 'RECORDED';

export interface CourtReferralRecord {
  id: string;
  caseId: string;
  referredById: string;
  referralDate: string;
  referralDetails: string;
  courtOutcome: string | null;
  outcomeDate: string | null;
  referredBy: {
    id: string;
    fullName: string;
  };
  status?: CourtReferralStatus;
}

export interface CourtReferralMutationResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: string;
    currentLevel: string;
  };
  courtReferral: CourtReferralRecord;
}

export interface PostCourtClosureResult {
  case: {
    id: string;
    caseNumber: string;
    currentStatus: string;
    currentLevel: string;
    closedAt: string;
  };
  decisionId: string | null;
}

export interface CaseDetail {
  id: string;
  caseNumber: string;
  title: string;
  description: string;
  currentStatus: string;
  currentLevel: string;
  submissionDate: string;
  closedAt: string | null;
  updatedAt: string;
  studentId: string;
  departmentId: string;
  student: { id: string; fullName: string; email: string; studentIdNumber: string | null };
  department: { id: string; name: string };
  category: { id: string; name: string };
  documents: CaseDocument[];
  investigationReports: unknown[];
  decisions: CaseDecision[];
  histories: CaseHistory[];
  courtReferral?: CourtReferralRecord | null;
}

export interface UploadedEvidence {
  id: string;
  caseId: string;
  documentType: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadDate: string;
}

export interface SignedDocumentDownload {
  signedUrl: string;
  expiresInSeconds: number;
}

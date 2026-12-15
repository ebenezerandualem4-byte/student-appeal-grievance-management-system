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

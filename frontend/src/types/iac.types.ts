export type IacCaseStatus =
  | "SUBMITTED"
  | "UNDER_INVESTIGATION"
  | "FORWARDED_TO_DEPARTMENT";

export interface IacCaseSummary {
  id: string;
  caseNumber: string;
  category: string;
  department: string;
  submissionDate: string;
  status: IacCaseStatus;
  descriptionPreview: string;
}

export interface IacEvidence {
  id: string;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  uploadDate: string;
  downloadUrl?: string;
}

export interface IacActivity {
  id: string;
  date: string;
  description: string;
}

export interface IacInvestigation {
  findings: string;
  activities: IacActivity[];
}

export interface IacReport {
  id: string;
  summary: string;
  findings: string;
  recommendation: string;
  authorName: string;
  createdAt: string;
  updatedAt: string;
}

export interface IacCaseDetail extends IacCaseSummary {
  description: string;
  evidence: IacEvidence[];
  investigation: IacInvestigation;
  report: IacReport | null;
  targetDepartment: string;
}

export interface IacQueueQuery {
  search: string;
  status: "ALL" | IacCaseStatus;
}

export interface IacInvestigationPayload {
  activities: { description: string }[];
  findings: string;
}

export interface IacReportPayload {
  summary: string;
  findings: string;
  recommendation: string;
}

export interface IacForwardResult {
  status: "FORWARDED_TO_DEPARTMENT";
  forwardedAt: string;
}

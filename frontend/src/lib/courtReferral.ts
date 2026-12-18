import { apiClient } from '@/lib/apiClient';
import type {
  CaseDocument,
  CourtReferralMutationResult,
  CourtReferralRecord,
  PostCourtClosureResult,
} from '@/types/case';

const ALLOWED_COURT_FILE_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;
const MAX_COURT_FILE_SIZE_BYTES = 10 * 1024 * 1024;

export function validateCourtAttachment(file: File): string | null {
  if (
    !ALLOWED_COURT_FILE_TYPES.includes(
      file.type as (typeof ALLOWED_COURT_FILE_TYPES)[number],
    )
  ) {
    return 'Only PDF, JPEG, and PNG files are allowed.';
  }
  if (file.size <= 0) {
    return 'The selected file is empty.';
  }
  if (file.size > MAX_COURT_FILE_SIZE_BYTES) {
    return 'The file must be 10 MB or smaller.';
  }
  return null;
}

export async function getCourtReferral(caseId: string) {
  return apiClient<CourtReferralRecord | null>(
    `/cases/${encodeURIComponent(caseId)}/court-referral`,
    {
      method: 'GET',
    },
  );
}

export async function createCourtReferral(caseId: string, referralDetails: string) {
  return apiClient<CourtReferralMutationResult>(
    `/cases/${encodeURIComponent(caseId)}/court-referral`,
    {
      method: 'POST',
      body: JSON.stringify({ referralDetails }),
    },
  );
}

export async function recordCourtOutcome(caseId: string, courtOutcome: string) {
  return apiClient<CourtReferralMutationResult>(
    `/cases/${encodeURIComponent(caseId)}/court-outcome`,
    {
      method: 'PATCH',
      body: JSON.stringify({ courtOutcome }),
    },
  );
}

export async function uploadCourtDocument(caseId: string, file: File) {
  const formData = new FormData();
  formData.append('file', file);

  return apiClient<CaseDocument>(
    `/cases/${encodeURIComponent(caseId)}/court-documents`,
    {
      method: 'POST',
      body: formData,
    },
  );
}

export async function closeCourtReferredCase(caseId: string) {
  return apiClient<PostCourtClosureResult>(
    `/cases/${encodeURIComponent(caseId)}/close`,
    {
      method: 'POST',
    },
  );
}

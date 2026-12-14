import { ApiError } from './apiError';

const CASE_NUMBER_INSTITUTION_PREFIX = 'DBU-COC';
const MAX_SEQUENCE = 9999;

export function getCaseNumberPrefix(year: number): string {
  return `${CASE_NUMBER_INSTITUTION_PREFIX}-${year}-`;
}

export function formatCaseNumber(year: number, sequence: number): string {
  if (!Number.isInteger(sequence) || sequence < 1) {
    throw new ApiError(
      500,
      'INVALID_CASE_NUMBER_SEQUENCE',
      'Case number sequence must be positive',
    );
  }

  if (sequence > MAX_SEQUENCE) {
    throw new ApiError(
      500,
      'CASE_NUMBER_EXHAUSTED',
      `Maximum case number sequence (${MAX_SEQUENCE}) reached for year ${year}`,
    );
  }

  return `${getCaseNumberPrefix(year)}${String(sequence).padStart(4, '0')}`;
}

export function parseCaseNumberSequence(caseNumber: string, year: number): number | null {
  const pattern = new RegExp(`^${CASE_NUMBER_INSTITUTION_PREFIX}-${year}-(\\d{4})$`);
  const match = pattern.exec(caseNumber.trim());
  if (!match || !match[1]) {
    return null;
  }

  const parsed = Number.parseInt(match[1], 10);
  if (!Number.isInteger(parsed) || parsed < 1 || parsed > MAX_SEQUENCE) {
    return null;
  }

  return parsed;
}

export function generateNextCaseNumber(
  latestCaseNumber: string | null | undefined,
  year: number = new Date().getUTCFullYear(),
): string {
  if (!latestCaseNumber) {
    return formatCaseNumber(year, 1);
  }

  const currentSequence = parseCaseNumberSequence(latestCaseNumber, year);
  if (currentSequence === null) {
    throw new ApiError(
      500,
      'INVALID_CASE_NUMBER_SEQUENCE',
      'Existing case number does not match expected format',
    );
  }

  return formatCaseNumber(year, currentSequence + 1);
}

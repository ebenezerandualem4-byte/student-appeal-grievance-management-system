export type StatusTone = 'info' | 'warning' | 'success' | 'neutral';

export type CaseStatusGroup = 'all' | 'active' | 'pending' | 'resolved' | 'closed';

export const ACTIVE_STATUSES = [
  'SUBMITTED',
  'UNDER_INVESTIGATION',
  'DEPARTMENT_REVIEW',
  'COLLEGE_REVIEW',
  'AVP_REVIEW',
  'PRESIDENT_REVIEW',
] as const;

export const PENDING_STATUSES = [
  'UNDER_INVESTIGATION',
  'DEPARTMENT_REVIEW',
  'COLLEGE_REVIEW',
  'AVP_REVIEW',
  'PRESIDENT_REVIEW',
] as const;

export const RESOLVED_STATUSES = ['COURT_OUTCOME_RECORDED'] as const;
export const CLOSED_STATUSES = ['RESOLVED_CLOSED'] as const;

export const STATUS_FILTER_OPTIONS = [
  { value: 'SUBMITTED', label: 'Submitted' },
  { value: 'UNDER_INVESTIGATION', label: 'Under investigation' },
  { value: 'DEPARTMENT_REVIEW', label: 'Department review' },
  { value: 'COLLEGE_REVIEW', label: 'College review' },
  { value: 'AVP_REVIEW', label: 'AVP review' },
  { value: 'PRESIDENT_REVIEW', label: 'President review' },
  { value: 'COURT_OUTCOME_RECORDED', label: 'Court outcome recorded' },
  { value: 'RESOLVED_CLOSED', label: 'Resolved and closed' },
] as const;

export const CASE_LIFECYCLE_STAGES = [
  { key: 'submitted', label: 'Submitted', description: 'Case recorded' },
  { key: 'review', label: 'Under Review', description: 'Investigation & review' },
  { key: 'outcome', label: 'Outcome', description: 'Decision recorded' },
  { key: 'closed', label: 'Closed', description: 'Case finalized' },
] as const;

export function formatStatus(status: string): string {
  return status
    .toLowerCase()
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

export function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(new Date(value));
}

export function formatDateTime(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(value));
}

export function formatFileSize(size: number): string {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export function getStatusTone(status: string): StatusTone {
  switch (status) {
    case 'SUBMITTED':
      return 'info';
    case 'UNDER_INVESTIGATION':
    case 'DEPARTMENT_REVIEW':
    case 'COLLEGE_REVIEW':
    case 'AVP_REVIEW':
    case 'PRESIDENT_REVIEW':
      return 'warning';
    case 'COURT_OUTCOME_RECORDED':
      return 'success';
    case 'RESOLVED_CLOSED':
      return 'neutral';
    default:
      return 'info';
  }
}

export function getStatusNextStep(status: string): string {
  switch (status) {
    case 'SUBMITTED':
      return 'Your case is recorded and awaiting initial committee screening.';
    case 'UNDER_INVESTIGATION':
      return 'Your case is currently being examined and supporting details are under review.';
    case 'DEPARTMENT_REVIEW':
      return 'Your case has been forwarded to the relevant department for review.';
    case 'COLLEGE_REVIEW':
      return 'Your case is under review at the college level.';
    case 'AVP_REVIEW':
      return 'Your case is under review by the Academic Vice President office.';
    case 'PRESIDENT_REVIEW':
      return 'Your case is under review by the University President office.';
    case 'COURT_OUTCOME_RECORDED':
      return 'An outcome has been recorded. Check the Decisions section below for details.';
    case 'RESOLVED_CLOSED':
      return 'This case has been resolved and closed. Your record remains available for reference.';
    default:
      return 'Check the timeline below for the latest recorded updates on your case.';
  }
}

export function getCaseStageIndex(status: string): number {
  switch (status) {
    case 'SUBMITTED':
      return 0;
    case 'UNDER_INVESTIGATION':
    case 'DEPARTMENT_REVIEW':
    case 'COLLEGE_REVIEW':
    case 'AVP_REVIEW':
    case 'PRESIDENT_REVIEW':
      return 1;
    case 'COURT_OUTCOME_RECORDED':
      return 2;
    case 'RESOLVED_CLOSED':
      return 3;
    default:
      return 0;
  }
}

export function matchesStatusGroup(status: string, group: CaseStatusGroup): boolean {
  if (group === 'all') return true;
  if (group === 'active') return (ACTIVE_STATUSES as readonly string[]).includes(status);
  if (group === 'pending') return (PENDING_STATUSES as readonly string[]).includes(status);
  if (group === 'resolved') return (RESOLVED_STATUSES as readonly string[]).includes(status);
  if (group === 'closed') return (CLOSED_STATUSES as readonly string[]).includes(status);
  return true;
}

export function isPendingStatus(status: string): boolean {
  return (PENDING_STATUSES as readonly string[]).includes(status);
}

export function getOutcomeTone(outcome: string): StatusTone {
  const normalized = outcome.toUpperCase();
  if (normalized.includes('APPROV') || normalized.includes('UPHOLD') || normalized.includes('FAVOR') || normalized.includes('RESOLV')) {
    return 'success';
  }
  if (normalized.includes('REJECT') || normalized.includes('DENY') || normalized.includes('DISMISS')) {
    return 'neutral';
  }
  if (normalized.includes('ESCALAT') || normalized.includes('PEND') || normalized.includes('DEFER')) {
    return 'warning';
  }
  return 'info';
}

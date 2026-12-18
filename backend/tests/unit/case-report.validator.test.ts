import { CaseStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { caseReportQuerySchema } from '../../src/validators/case-report.validator';

describe('caseReportQuerySchema', () => {
  it('parses valid filters and supplies pagination defaults', () => {
    expect(
      caseReportQuerySchema.parse({
        startDate: '2026-01-01',
        endDate: '2026-01-31',
        status: CaseStatus.SUBMITTED,
      }),
    ).toEqual({
      startDate: '2026-01-01',
      endDate: '2026-01-31',
      status: CaseStatus.SUBMITTED,
      page: 1,
      limit: 10,
    });
  });

  it.each([
    { startDate: '2026-02-30' },
    { startDate: '2026-01-01T00:00:00Z' },
    { page: 0 },
    { page: 1.5 },
    { limit: 101 },
    { status: 'NOT_A_CASE_STATUS' },
  ])('rejects invalid date, status, or pagination values: %o', (query) => {
    expect(() => caseReportQuerySchema.parse(query)).toThrow();
  });

  it('rejects a start date later than the end date', () => {
    expect(() =>
      caseReportQuerySchema.parse({
        startDate: '2026-02-01',
        endDate: '2026-01-31',
      }),
    ).toThrow(/later than end date/i);
  });
});

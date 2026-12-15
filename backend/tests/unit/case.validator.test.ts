import { CaseStatus } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { listCasesQuerySchema } from '../../src/validators/case.validator';

describe('listCasesQuerySchema', () => {
  it('applies the default page and limit', () => {
    expect(listCasesQuerySchema.parse({})).toEqual({ page: 1, limit: 10 });
  });

  it('coerces numeric strings from the query string', () => {
    expect(listCasesQuerySchema.parse({ page: '2', limit: '25' })).toEqual({
      page: 2,
      limit: 25,
    });
  });

  it('accepts a valid status filter', () => {
    expect(listCasesQuerySchema.parse({ status: CaseStatus.UNDER_INVESTIGATION })).toEqual({
      page: 1,
      limit: 10,
      status: CaseStatus.UNDER_INVESTIGATION,
    });
  });

  it('rejects a page below 1', () => {
    expect(() => listCasesQuerySchema.parse({ page: '0' })).toThrow();
  });

  it('rejects a limit above 100', () => {
    expect(() => listCasesQuerySchema.parse({ limit: '101' })).toThrow();
  });

  it('rejects an unknown status', () => {
    expect(() => listCasesQuerySchema.parse({ status: 'NOT_A_STATUS' })).toThrow();
  });
});

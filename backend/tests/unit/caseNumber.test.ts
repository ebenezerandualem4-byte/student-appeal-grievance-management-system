import { describe, it, expect } from 'vitest';
import { ApiError } from '../../src/utils/apiError';
import {
  formatCaseNumber,
  generateNextCaseNumber,
  getCaseNumberPrefix,
  parseCaseNumberSequence,
} from '../../src/utils/caseNumber';

describe('caseNumber utility (Unit)', () => {
  it('generates 0001 for the first case of a year', () => {
    expect(generateNextCaseNumber(null, 2026)).toBe('DBU-COC-2026-0001');
    expect(generateNextCaseNumber(undefined, 2026)).toBe('DBU-COC-2026-0001');
  });

  it('increments an existing sequence with four-digit zero padding', () => {
    expect(generateNextCaseNumber('DBU-COC-2026-0001', 2026)).toBe('DBU-COC-2026-0002');
    expect(generateNextCaseNumber('DBU-COC-2026-0099', 2026)).toBe('DBU-COC-2026-0100');
    expect(generateNextCaseNumber('DBU-COC-2026-9998', 2026)).toBe('DBU-COC-2026-9999');
  });

  it('starts a new sequence at 0001 for a new year', () => {
    expect(getCaseNumberPrefix(2027)).toBe('DBU-COC-2027-');
    expect(generateNextCaseNumber(null, 2027)).toBe('DBU-COC-2027-0001');
    expect(parseCaseNumberSequence('DBU-COC-2026-0042', 2027)).toBeNull();
  });

  it('handles sequence exhaustion at 9999 safely without generating 10000', () => {
    expect(() => generateNextCaseNumber('DBU-COC-2026-9999', 2026)).toThrowError(ApiError);
    try {
      generateNextCaseNumber('DBU-COC-2026-9999', 2026);
    } catch (err) {
      expect(err).toMatchObject({
        statusCode: 500,
        code: 'CASE_NUMBER_EXHAUSTED',
      });
    }
    expect(() => formatCaseNumber(2026, 10000)).toThrowError(ApiError);
  });

  it('handles malformed or unexpected existing case-number values safely', () => {
    for (const bad of ['INVALID', 'DBU-COC-2026-ABC1', 'DBU-COC-2026-0000', 'DBU-COC-2025-0001']) {
      expect(parseCaseNumberSequence(bad, 2026)).toBeNull();
      expect(() => generateNextCaseNumber(bad, 2026)).toThrowError(ApiError);
    }
  });
});

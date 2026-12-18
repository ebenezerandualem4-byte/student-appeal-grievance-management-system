import { describe, it, expect } from 'vitest';
import {
  caseIdParamsSchema,
  createInvestigationReportSchema,
} from '../../src/validators/iac-investigation.validator';

// Prisma `@default(cuid())` ids look like this
const validCuid = 'clx1234567890abcdefghij';

describe('createInvestigationReportSchema', () => {
  it('accepts a valid report body', () => {
    const result = createInvestigationReportSchema.safeParse({
      summary: 'Grade review findings',
      findings: 'The exam was marked incorrectly.',
    });

    expect(result.success).toBe(true);
  });

  it('trims summary and findings', () => {
    const parsed = createInvestigationReportSchema.parse({
      summary: '  summary  ',
      findings: '  findings  ',
    });

    expect(parsed.summary).toBe('summary');
    expect(parsed.findings).toBe('findings');
  });

  it('rejects a missing summary', () => {
    const result = createInvestigationReportSchema.safeParse({ findings: 'x' });
    expect(result.success).toBe(false);
  });

  it('rejects a blank (whitespace-only) summary', () => {
    const result = createInvestigationReportSchema.safeParse({
      summary: '   ',
      findings: 'x',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'summary');
      expect(issue?.message).toBe('Summary is required');
    }
  });

  it('rejects blank findings', () => {
    const result = createInvestigationReportSchema.safeParse({
      summary: 'ok',
      findings: '',
    });

    expect(result.success).toBe(false);
  });

  it('rejects a summary over 5000 characters', () => {
    const result = createInvestigationReportSchema.safeParse({
      summary: 'a'.repeat(5001),
      findings: 'ok',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      const issue = result.error.issues.find((i) => i.path[0] === 'summary');
      expect(issue?.message).toBe('Summary must be at most 5000 characters');
    }
  });

  it('rejects findings over 20000 characters', () => {
    const result = createInvestigationReportSchema.safeParse({
      summary: 'ok',
      findings: 'a'.repeat(20001),
    });

    expect(result.success).toBe(false);
  });

  it('rejects unknown fields such as preparedById', () => {
    const result = createInvestigationReportSchema.safeParse({
      summary: 'ok',
      findings: 'ok',
      preparedById: 'attacker-supplied-id',
    });

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.issues).toContainEqual(
        expect.objectContaining({
          code: 'unrecognized_keys',
          keys: ['preparedById'],
        }),
      );
    }
  });
});

describe('caseIdParamsSchema', () => {
  it('accepts a valid cuid', () => {
    const result = caseIdParamsSchema.safeParse({ id: validCuid });
    expect(result.success).toBe(true);
  });

  it('rejects an invalid id', () => {
    const result = caseIdParamsSchema.safeParse({ id: 'not-a-valid-id' });
    expect(result.success).toBe(false);
  });
});

import { z } from 'zod';
export { caseIdParamsSchema } from './decision.validator';

/**
 * Request body for POST /cases/:id/court-referral (FR-26, BR-10).
 */
export const createCourtReferralSchema = z
  .object({
    referralDetails: z
      .string()
      .trim()
      .min(1, 'Referral details are required')
      .max(5000, 'Referral details must be at most 5000 characters'),
  })
  .strict();

/**
 * Request body for PATCH /cases/:id/court-outcome (FR-27).
 */
export const recordCourtOutcomeSchema = z
  .object({
    courtOutcome: z
      .string()
      .trim()
      .min(1, 'Court outcome is required')
      .max(5000, 'Court outcome must be at most 5000 characters'),
  })
  .strict();

export type CreateCourtReferralInput = z.infer<typeof createCourtReferralSchema>;
export type RecordCourtOutcomeInput = z.infer<typeof recordCourtOutcomeSchema>;

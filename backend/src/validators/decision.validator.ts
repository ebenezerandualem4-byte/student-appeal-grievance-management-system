import { DecisionOutcome } from '@prisma/client';
import { z } from 'zod';
import { resourceIdParamsSchema } from './common.validator';

export const caseIdParamsSchema = resourceIdParamsSchema;

export const createDecisionSchema = z
  .object({
    outcome: z.enum([DecisionOutcome.RESOLVED, DecisionOutcome.UNRESOLVED_ESCALATE]),
    description: z.string().trim().min(1, 'Description is required').max(5000, 'Description must be at most 5000 characters'),
    recommendation: z.string().trim().max(5000, 'Recommendation must be at most 5000 characters').optional(),
  })
  .strict();

export const escalateCaseSchema = z
  .object({
    reason: z.string().trim().min(1, 'Escalation reason is required').max(5000, 'Escalation reason must be at most 5000 characters'),
  })
  .strict();

export type CaseIdParams = z.infer<typeof caseIdParamsSchema>;
export type CreateDecisionInput = z.infer<typeof createDecisionSchema>;
export type EscalateCaseInput = z.infer<typeof escalateCaseSchema>;

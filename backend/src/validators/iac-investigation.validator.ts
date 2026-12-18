import { z } from 'zod';

export const caseIdParamsSchema = z.object({
  id: z.string().cuid('Invalid case id'),
}).strict();

export const createInvestigationReportSchema = z.object({
  summary: z
    .string()
    .trim()
    .min(1, 'Summary is required')
    .max(5000, 'Summary must be at most 5000 characters'),
  findings: z
    .string()
    .trim()
    .min(1, 'Findings are required')
    .max(20000, 'Findings must be at most 20000 characters'),
})
  .strict();

export const forwardToDepartmentParamsSchema = caseIdParamsSchema;

export type CaseIdParams = z.infer<typeof caseIdParamsSchema>;
export type CreateInvestigationReportInput = z.infer<typeof createInvestigationReportSchema>;

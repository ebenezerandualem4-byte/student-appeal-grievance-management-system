import { CaseStatus } from '@prisma/client';
import { z } from 'zod';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

export const listCasesQuerySchema = z.object({
  page: z.coerce
    .number()
    .int('Page must be an integer')
    .min(1, 'Page must be at least 1')
    .default(DEFAULT_PAGE),
  limit: z.coerce
    .number()
    .int('Limit must be an integer')
    .min(1, 'Limit must be at least 1')
    .max(MAX_LIMIT, `Limit must be at most ${MAX_LIMIT}`)
    .default(DEFAULT_LIMIT),
  status: z.nativeEnum(CaseStatus).optional(),
});

export const caseIdParamsSchema = z.object({
  id: z.string().trim().min(1, 'Case id is required'),
});

export type ListCasesQuery = z.infer<typeof listCasesQuerySchema>;

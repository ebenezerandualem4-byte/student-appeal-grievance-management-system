import { NextFunction, Request, Response } from 'express';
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

export const caseHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(DEFAULT_PAGE),
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
});

export type ListCasesQuery = z.infer<typeof listCasesQuerySchema>;

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

export const idempotencyKeySchema = z
  .string({ error: 'Idempotency-Key header is required' })
  .trim()
  .min(8, 'Idempotency-Key header must be at least 8 characters')
  .max(128, 'Idempotency-Key header must be at most 128 characters')
  .regex(
    IDEMPOTENCY_KEY_PATTERN,
    'Idempotency-Key header may contain only ASCII letters, digits, periods, underscores, and hyphens',
  );

const idempotencyHeaderObjectSchema = z.object({
  'Idempotency-Key': idempotencyKeySchema,
});

export function validateIdempotencyKey(req: Request, _res: Response, next: NextFunction): void {
  const parsed = idempotencyHeaderObjectSchema.safeParse({
    'Idempotency-Key': req.get('Idempotency-Key'),
  });
  if (!parsed.success) {
    next(parsed.error);
    return;
  }

  next();
}

export const createCaseSchema = z
  .object({
    departmentId: z.string().trim().min(1, 'Department is required'),
    categoryId: z.string().trim().min(1, 'Category is required'),
    description: z
      .string()
      .trim()
      .min(20, 'Description must be at least 20 characters')
      .max(5000, 'Description must be at most 5000 characters'),
  })
  .strict();

export type CreateCaseInput = z.infer<typeof createCaseSchema>;

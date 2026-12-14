import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';

export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9._-]{8,128}$/;

export const idempotencyKeySchema = z
  .string({ required_error: 'Idempotency-Key header is required' })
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

import { z } from 'zod';

export const resourceIdSchema = z
  .string()
  .trim()
  .min(1, 'ID is required')
  .max(128, 'ID must be at most 128 characters')
  .regex(/^[A-Za-z0-9][A-Za-z0-9_-]*$/, 'ID contains invalid characters');

export const resourceIdParamsSchema = z
  .object({
    id: resourceIdSchema,
  })
  .strict();

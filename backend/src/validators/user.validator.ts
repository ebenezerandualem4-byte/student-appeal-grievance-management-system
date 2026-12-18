import { z } from 'zod';
import { resourceIdSchema } from './common.validator';

export const updateProfileSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters')
      .max(100, 'Full name must be at most 100 characters')
      .optional(),
    departmentId: resourceIdSchema.optional(),
  })
  .strict()
  .refine((data) => data.fullName !== undefined || data.departmentId !== undefined, {
    message: 'At least one permitted field (fullName or departmentId) is required',
  });

export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

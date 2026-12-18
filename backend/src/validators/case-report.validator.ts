import { CaseStatus } from '@prisma/client';
import { z } from 'zod';

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

const dateOnlySchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  }, 'Date must be a valid calendar date');

export const caseReportQuerySchema = z
  .object({
    startDate: dateOnlySchema.optional(),
    endDate: dateOnlySchema.optional(),
    status: z.nativeEnum(CaseStatus).optional(),
    departmentId: z.string().trim().min(1, 'Department ID cannot be empty').optional(),
    categoryId: z.string().trim().min(1, 'Category ID cannot be empty').optional(),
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
  })
  .strict()
  .superRefine((query, context) => {
    if (query.startDate && query.endDate && query.startDate > query.endDate) {
      context.addIssue({
        code: 'custom',
        path: ['startDate'],
        message: 'Start date must not be later than end date',
      });
    }
  });

export type CaseReportQuery = z.infer<typeof caseReportQuerySchema>;

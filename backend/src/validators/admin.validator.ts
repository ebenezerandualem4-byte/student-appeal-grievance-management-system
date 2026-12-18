import { AccountStatus, RoleName } from '@prisma/client';
import { z } from 'zod';
import { resourceIdParamsSchema, resourceIdSchema } from './common.validator';

export const adminIdParamsSchema = resourceIdParamsSchema;

export const adminListUsersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
  role: z.nativeEnum(RoleName).optional(),
  accountStatus: z.nativeEnum(AccountStatus).optional(),
  departmentId: resourceIdSchema.optional(),
  search: z.string().trim().max(100).optional(),
});

export const adminCreateUserSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(3, 'Full name must be at least 3 characters')
      .max(100, 'Full name must be at most 100 characters'),
    email: z.string().trim().toLowerCase().email('Valid email address is required'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters'),
    role: z.nativeEnum(RoleName),
    departmentId: resourceIdSchema.nullable().optional(),
    studentIdNumber: z.string().trim().min(3).max(30).nullable().optional(),
    accountStatus: z.nativeEnum(AccountStatus).optional().default(AccountStatus.ACTIVE),
  })
  .strict();

export const adminUpdateUserSchema = z
  .object({
    fullName: z.string().trim().min(3).max(100).optional(),
    email: z.string().trim().toLowerCase().email('Valid email address is required').optional(),
    departmentId: resourceIdSchema.nullable().optional(),
    studentIdNumber: z.string().trim().min(3).max(30).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const adminUpdateRoleSchema = z
  .object({
    role: z.nativeEnum(RoleName),
    departmentId: resourceIdSchema.nullable().optional(),
  })
  .strict();

export const adminUpdateStatusSchema = z
  .object({
    accountStatus: z.nativeEnum(AccountStatus),
  })
  .strict();

export const adminCreateDepartmentSchema = z
  .object({
    name: z.string().trim().min(2, 'Department name must be at least 2 characters').max(100),
    description: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

export const adminUpdateDepartmentSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    description: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const adminUpdateCategorySchema = z
  .object({
    description: z.string().trim().max(500).nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

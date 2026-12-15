import { z } from 'zod';

const DBU_EMAIL_DOMAIN = '@dbu.edu.et';

export const registerSchema = z
  .object({
    studentIdNumber: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9/-]{5,20}$/,
        'Student ID must be 5-20 characters (letters, numbers, / or - only)',
      ),
    fullName: z
      .string()
      .trim()
      .min(3, 'Full name must be at least 3 characters')
      .max(100, 'Full name must be at most 100 characters')
      .regex(
        /^[A-Za-z\s.'-]+$/,
        'Full name may only contain letters, spaces, periods, apostrophes, and hyphens',
      ),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .email('Valid email address is required')
      .refine((val) => val.endsWith(DBU_EMAIL_DOMAIN), {
        message: 'Student email must use the @dbu.edu.et domain',
      }),
    departmentId: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9_-]{3,50}$/, 'Invalid department ID format'),
    password: z
      .string()
      .min(8, 'Password must be at least 8 characters')
      .max(72, 'Password must be at most 72 characters')
      .regex(/^\S+$/, 'Password must not contain spaces')
      .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
      .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
      .regex(/[0-9]/, 'Password must contain at least one number')
      .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  })
  .strict();

export const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().email('Valid email address is required'),
    password: z
      .string()
      .min(1, 'Password is required')
      .max(72, 'Password must be at most 72 characters'),
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;

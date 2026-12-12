import { z } from "zod";
import type {
  LoginField,
  LoginInput,
  RegisterField,
  RegisterInput,
} from "@/types/auth.types";

// Client-side rules for FR-01 / FR-02. They should mirror the backend Zod validators
// (backend/src/validators/auth.validator.ts). The server always re-checks.
//
// ASSUMPTIONS (confirm with the backend team, then keep both sides identical):
//   password: 8 to 128 characters with at least one letter and one number
//   student ID: 3 to 30 letters, numbers, "/" or "-"
//   full name: 2 to 100 characters

export const PASSWORD_HINT = "Use at least 8 characters, with at least one letter and one number.";

const email = z
  .string()
  .trim()
  .min(1, "Enter your email address.")
  .email("Enter a valid email address, like name@dbu.edu.et.")
  .transform((value) => value.toLowerCase());

const loginSchema = z.object({
  email,
  password: z.string().min(1, "Enter your password."),
});

const registerSchema = z.object({
  studentIdNumber: z
    .string()
    .trim()
    .min(1, "Enter your student ID number.")
    .regex(/^[A-Za-z0-9/-]{3,30}$/, "Use 3 to 30 letters, numbers, / or -."),
  fullName: z
    .string()
    .trim()
    .min(1, "Enter your full name.")
    .min(2, "Enter your full name.")
    .max(100, "Use 100 characters or fewer."),
  email,
  departmentId: z.string().min(1, "Select your department."),
  password: z
    .string()
    .min(1, "Create a password.")
    .min(8, "Use at least 8 characters.")
    .max(128, "Use 128 characters or fewer.")
    .regex(/[A-Za-z]/, "Include at least one letter.")
    .regex(/\d/, "Include at least one number."),
  confirmPassword: z.string().min(1, "Re-enter your password."),
});

type Errors<F extends string> = Partial<Record<F, string>>;
export type Validation<T, F extends string> =
  | { ok: true; data: T }
  | { ok: false; errors: Errors<F> };

function firstMessages<F extends string>(issues: { path: PropertyKey[]; message: string }[]): Errors<F> {
  const errors: Errors<F> = {};
  for (const issue of issues) {
    const field = String(issue.path[0]) as F;
    if (!errors[field]) errors[field] = issue.message; // keep the first message per field
  }
  return errors;
}

export function validateLogin(input: unknown): Validation<LoginInput, LoginField> {
  const result = loginSchema.safeParse(input);
  return result.success
    ? { ok: true, data: result.data }
    : { ok: false, errors: firstMessages<LoginField>(result.error.issues) };
}

export function validateRegister(input: unknown): Validation<RegisterInput, RegisterField> {
  const result = registerSchema.safeParse(input);
  const errors: Errors<RegisterField> = result.success
    ? {}
    : firstMessages<RegisterField>(result.error.issues);

  // Checked here, not inside the schema, so the mismatch shows up even while other
  // fields still have errors.
  const raw = (input ?? {}) as Partial<RegisterInput>;
  if (
    !errors.confirmPassword &&
    typeof raw.password === "string" &&
    typeof raw.confirmPassword === "string" &&
    raw.password !== raw.confirmPassword
  ) {
    errors.confirmPassword = "Passwords do not match.";
  }

  if (result.success && Object.keys(errors).length === 0) return { ok: true, data: result.data };
  return { ok: false, errors };
}
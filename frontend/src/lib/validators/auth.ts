import type { LoginPayload, RegisterStudentPayload } from '@/types/auth';

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginForm(
  values: LoginPayload,
): FieldErrors<keyof LoginPayload> {
  const errors: FieldErrors<keyof LoginPayload> = {};

  const email = values.email.trim();
  if (!email) {
    errors.email = 'Email address is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length > 72) {
    errors.password = 'Password must be at most 72 characters.';
  }

  return errors;
}

export interface RegisterFormValues extends RegisterStudentPayload {
  confirmPassword: string;
}

export function validateRegisterForm(
  values: RegisterFormValues,
): FieldErrors<keyof RegisterFormValues> {
  const errors: FieldErrors<keyof RegisterFormValues> = {};

  if (!values.studentIdNumber.trim()) {
    errors.studentIdNumber = 'Student ID number is required.';
  }

  if (!values.fullName.trim()) {
    errors.fullName = 'Full name is required.';
  } else if (values.fullName.trim().length < 2) {
    errors.fullName = 'Full name must be at least 2 characters.';
  }

  const email = values.email.trim();
  if (!email) {
    errors.email = 'University email is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  }

  if (!values.departmentId.trim()) {
    errors.departmentId = 'Please select your department.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters long.';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

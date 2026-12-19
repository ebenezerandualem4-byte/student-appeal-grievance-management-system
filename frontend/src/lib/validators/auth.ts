
import type { LoginPayload, RegisterStudentPayload } from '@/types/auth';

export type FieldErrors<T extends string> = Partial<Record<T, string>>;

const EMAIL_REGEX = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;
const DBU_EMAIL_REGEX = /^[^\s@]+@dbu\.edu\.et$/i;
const STUDENT_ID_REGEX = /^[A-Za-z0-9/-]{5,20}$/;
const FULL_NAME_REGEX = /^[A-Za-z\s.'-]+$/;
const DEPARTMENT_ID_REGEX = /^[A-Za-z0-9_-]{3,50}$/;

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

  const studentIdNumber = values.studentIdNumber.trim();
  const fullName = values.fullName.trim();
  const email = values.email.trim();
  const departmentId = values.departmentId.trim();

  if (!studentIdNumber) {
    errors.studentIdNumber = 'Student ID number is required.';
  } else if (!STUDENT_ID_REGEX.test(studentIdNumber)) {
    errors.studentIdNumber =
      'Student ID must be 5–20 characters and contain only letters, numbers, / or -.';
  }

  if (!fullName) {
    errors.fullName = 'Full name is required.';
  } else if (fullName.length < 3) {
    errors.fullName = 'Full name must be at least 3 characters.';
  } else if (fullName.length > 100) {
    errors.fullName = 'Full name must be at most 100 characters.';
  } else if (!FULL_NAME_REGEX.test(fullName)) {
    errors.fullName =
      'Full name may only contain letters, spaces, periods, apostrophes, and hyphens.';
  }

  if (!email) {
    errors.email = 'University email is required.';
  } else if (!EMAIL_REGEX.test(email)) {
    errors.email = 'Please enter a valid email address.';
  } else if (!DBU_EMAIL_REGEX.test(email)) {
    errors.email = 'Your email must use the @dbu.edu.et domain.';
  }

  if (!departmentId) {
    errors.departmentId = 'Please select your department.';
  } else if (!DEPARTMENT_ID_REGEX.test(departmentId)) {
    errors.departmentId =
      'The selected department ID has an invalid format.';
  }

  if (!values.password) {
    errors.password = 'Password is required.';
  } else if (values.password.length < 8) {
    errors.password = 'Password must be at least 8 characters long.';
  } else if (values.password.length > 72) {
    errors.password = 'Password must be at most 72 characters long.';
  } else if (/\s/.test(values.password)) {
    errors.password = 'Password must not contain spaces.';
  } else if (!/[A-Z]/.test(values.password)) {
    errors.password = 'Password must contain at least one uppercase letter.';
  } else if (!/[a-z]/.test(values.password)) {
    errors.password = 'Password must contain at least one lowercase letter.';
  } else if (!/[0-9]/.test(values.password)) {
    errors.password = 'Password must contain at least one number.';
  } else if (!/[^A-Za-z0-9]/.test(values.password)) {
    errors.password = 'Password must contain at least one special character.';
  }

  if (!values.confirmPassword) {
    errors.confirmPassword = 'Please confirm your password.';
  } else if (values.confirmPassword !== values.password) {
    errors.confirmPassword = 'Passwords do not match.';
  }

  return errors;
}

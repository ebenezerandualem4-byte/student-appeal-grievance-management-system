'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { FormShell } from '@/components/forms/FormShell';
import { Alert, Button, Input, Select } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import {
  ApiClientError,
  getUserFacingApiError,
} from '@/lib/apiClient';
import {
  getDashboardPathForRole,
  getDepartments,
  registerStudent,
} from '@/lib/auth';
import {
  FieldErrors,
  RegisterFormValues,
  validateRegisterForm,
} from '@/lib/validators/auth';
import type { Department, UserSummary } from '@/types/auth';

function extractUser(data: unknown): UserSummary | null {
  if (!data || typeof data !== 'object') return null;
  if ('role' in data && 'email' in data) return data as UserSummary;
  if ('user' in data && data.user && typeof data.user === 'object') {
    return data.user as UserSummary;
  }
  return null;
}

function getRegistrationErrorMessage(error: ApiClientError): string {
  switch (error.code) {
    case 'INVALID_DEPARTMENT':
      return 'The selected department is no longer active. Please choose an active department and try again.';

    case 'DUPLICATE_ACCOUNT':
      return 'An account with this email address or student ID already exists. Try signing in instead.';

    case 'NETWORK_ERROR':
      return 'The registration service could not be reached. Check your connection and try again.';

    default:
      return getUserFacingApiError(
        error,
        'Registration could not be completed. Please review your details and try again.',
      );
  }
}

export default function RegisterPage() {
  const router = useRouter();
  const { refreshUser, setUser } = useAuth();

  const [values, setValues] = useState<RegisterFormValues>({
    studentIdNumber: '',
    fullName: '',
    email: '',
    departmentId: '',
    password: '',
    confirmPassword: '',
  });
  const [fieldErrors, setFieldErrors] = useState<
    FieldErrors<keyof RegisterFormValues>
  >({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [isLoadingDepartments, setIsLoadingDepartments] = useState(true);
  const [departmentLoadError, setDepartmentLoadError] = useState<string | null>(
    null,
  );
  const [departmentLoadAttempt, setDepartmentLoadAttempt] = useState(0);

  useEffect(() => {
    let isCurrent = true;
    setIsLoadingDepartments(true);
    setDepartmentLoadError(null);

    getDepartments()
      .then((response) => {
        if (isCurrent) setDepartments(response.data);
      })
     .catch((error: unknown) => {
  if (!isCurrent) return;

  setDepartmentLoadError(
    error instanceof ApiClientError
      ? getUserFacingApiError(
          error,
          'Could not load active departments. Please try again.',
        )
      : 'Could not load active departments. Please try again.',
  );
})
      .finally(() => {
        if (isCurrent) setIsLoadingDepartments(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [departmentLoadAttempt]);

  const handleFieldChange =
    (field: keyof RegisterFormValues) =>
    (event: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      const nextValue = event.target.value;
      setValues((prev) => ({ ...prev, [field]: nextValue }));
      if (fieldErrors[field]) {
        setFieldErrors((prev) => ({ ...prev, [field]: undefined }));
      }
      if (serverError) setServerError(null);
    };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError(null);
    setSuccessMessage(null);

    const validationErrors = validateRegisterForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    if (!departments.some((department) => department.id === values.departmentId)) {
      setFieldErrors({
        departmentId: 'Please select an active department from the list.',
      });
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await registerStudent({
        studentIdNumber: values.studentIdNumber.trim(),
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        departmentId: values.departmentId,
        password: values.password,
      });

      const returnedUser = extractUser(response.data);
      const activeUser = returnedUser ?? (await refreshUser());
      if (returnedUser) {
        setUser(returnedUser);
      }

      setSuccessMessage(
        'Registration successful! Redirecting to your student dashboard...',
      );

      const targetPath = activeUser
        ? getDashboardPathForRole(activeUser.role)
        : '/dashboard';
      router.replace(targetPath);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendFieldErrors = error.getFieldErrors();
        if (Object.keys(backendFieldErrors).length > 0) {
          setFieldErrors(
            backendFieldErrors as FieldErrors<keyof RegisterFormValues>,
          );
        }
        setServerError(getRegistrationErrorMessage(error));
      } else {
        setServerError('An unexpected error occurred during registration.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthPageLayout
      title="Create Account"
      description="Create a student account with your university details to submit and track appeals."
      contentClassName="max-w-[520px]"
    >
      <FormShell
        onSubmit={handleSubmit}
        serverError={serverError}
        successMessage={successMessage}
        onDismissError={() => setServerError(null)}
        onDismissSuccess={() => setSuccessMessage(null)}
        className="gap-4"
      >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Student ID Number"
              name="studentIdNumber"
              placeholder="e.g. 1601522"
              maxLength={20}
              required
              value={values.studentIdNumber}
              onChange={handleFieldChange('studentIdNumber')}
              error={fieldErrors.studentIdNumber}
              disabled={isSubmitting}
              containerClassName="auth-field"
              className="auth-control shadow-none focus:border-blue-500 focus:ring-blue-100"
            />

            <Input
              label="Full Name"
              name="fullName"
              autoComplete="name"
              placeholder="e.g. Altaseb Chernet"
              maxLength={100}
              required
              value={values.fullName}
              onChange={handleFieldChange('fullName')}
              error={fieldErrors.fullName}
              disabled={isSubmitting}
              containerClassName="auth-field"
              className="auth-control shadow-none focus:border-blue-500 focus:ring-blue-100"
            />
          </div>

          <Input
            label="University Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@dbu.edu.et"
            required
            value={values.email}
            onChange={handleFieldChange('email')}
            error={fieldErrors.email}
            disabled={isSubmitting}
            containerClassName="auth-field"
            className="auth-control shadow-none focus:border-blue-500 focus:ring-blue-100"
          />

          {departmentLoadError && (
            <Alert variant="error" title="Departments unavailable">
              <p>{departmentLoadError}</p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-2"
                onClick={() =>
                  setDepartmentLoadAttempt((attempt) => attempt + 1)
                }
              >
                Retry
              </Button>
            </Alert>
          )}

          <Select
            label="Department"
            name="departmentId"
            placeholder={
              isLoadingDepartments
                ? 'Loading departments...'
                : departments.length === 0
                  ? 'No active departments available'
                  : 'Select your department'
            }
            hint={
              departments.length === 0 &&
              !isLoadingDepartments &&
              !departmentLoadError
                ? 'Registration is unavailable until an active department is configured.'
                : undefined
            }
            required
            options={departments.map((department) => ({
              value: department.id,
              label: department.name,
            }))}
            value={values.departmentId}
            onChange={handleFieldChange('departmentId')}
            error={fieldErrors.departmentId}
            containerClassName="auth-field"
            className="auth-control shadow-none focus:border-blue-500 focus:ring-blue-100"
            disabled={
              isSubmitting ||
              isLoadingDepartments ||
              departments.length === 0 ||
              Boolean(departmentLoadError)
            }
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              hint="8-72 characters; include upper/lowercase, a number, and a symbol. No spaces."
              maxLength={72}
              required
              value={values.password}
              onChange={handleFieldChange('password')}
              error={fieldErrors.password}
              disabled={isSubmitting}
              containerClassName="auth-field"
              className="auth-control shadow-none focus:border-blue-500 focus:ring-blue-100"
            />

            <Input
              label="Confirm Password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter password"
              maxLength={72}
              required
              value={values.confirmPassword}
              onChange={handleFieldChange('confirmPassword')}
              error={fieldErrors.confirmPassword}
              disabled={isSubmitting}
              containerClassName="auth-field"
              className="auth-control shadow-none focus:border-blue-500 focus:ring-blue-100"
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
            loadingText="Creating account..."
            className="auth-submit mt-1 h-[52px] text-xs font-bold uppercase tracking-tight shadow-[0_4px_10px_-4px_rgba(37,99,235,0.5)]"
          >
            Create Account <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Button>
      </FormShell>

      <p className="mt-7 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">
        Already have an account?{' '}
        <Link
          href="/login"
          className="font-semibold text-blue-600 hover:text-blue-700 hover:underline"
        >
          Sign in
        </Link>
      </p>
    </AuthPageLayout>
  );
}

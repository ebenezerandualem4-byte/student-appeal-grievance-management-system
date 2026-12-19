'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { PageContainer } from '@/components/layout/PageContainer';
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
    <PageContainer maxWidth="xl" className="py-8 sm:py-12">
      <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-[1.75rem] border border-slate-200 bg-surface shadow-[0_28px_80px_-40px_rgba(15,23,42,0.6)] lg:grid-cols-[0.82fr_1.18fr]">
        <aside className="relative hidden overflow-hidden bg-[var(--auth-panel)] p-8 text-white lg:flex lg:flex-col lg:justify-between xl:p-10">
          <div
            className="absolute -right-20 -top-20 h-56 w-56 rounded-full border border-white/10"
            aria-hidden="true"
          />
          <div
            className="absolute -bottom-24 -left-24 h-64 w-64 rounded-full border border-white/10"
            aria-hidden="true"
          />

          <div className="relative">
            <p className="mb-4 text-xs font-bold uppercase tracking-[0.24em] text-white/75">
              Student registration
            </p>
            <h2 className="max-w-sm font-display text-4xl font-semibold leading-tight text-white">
              Create your university account
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-6 text-white/75">
              Register once to submit student appeals and keep every update and response in one place.
            </p>

            <div className="mt-8 grid grid-cols-2 gap-6">
              <div className="border-t border-white/30 pt-4">
                <p className="font-display text-xl font-bold text-white">Submit</p>
                <p className="mt-1 text-xs leading-5 text-white/70">File academic appeals clearly</p>
              </div>
              <div className="border-t border-white/30 pt-4">
                <p className="font-display text-xl font-bold text-white">Track</p>
                <p className="mt-1 text-xs leading-5 text-white/70">Follow progress and decisions</p>
              </div>
            </div>
          </div>
        </aside>

        <div className="p-6 sm:p-10">
        <div className="mb-7 text-center lg:text-left">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/60 lg:mx-0">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--foreground)]">
            Student Registration
          </h1>
        </div>

        <FormShell
          onSubmit={handleSubmit}
          serverError={serverError}
          successMessage={successMessage}
          onDismissError={() => {
            setServerError(null);
          }}
          onDismissSuccess={() => setSuccessMessage(null)}
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Student ID Number"
              name="studentIdNumber"
              placeholder="e.g. 1601522"
              required
              value={values.studentIdNumber}
              onChange={handleFieldChange('studentIdNumber')}
              error={fieldErrors.studentIdNumber}
              disabled={isSubmitting}
            />

            <Input
              label="Full Name"
              name="fullName"
              autoComplete="name"
              placeholder="e.g. Altaseb Chernet"
              required
              value={values.fullName}
              onChange={handleFieldChange('fullName')}
              error={fieldErrors.fullName}
              disabled={isSubmitting}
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
              hint="At least 8 characters"
              required
              value={values.password}
              onChange={handleFieldChange('password')}
              error={fieldErrors.password}
              disabled={isSubmitting}
            />

            <Input
              label="Confirm Password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Re-enter password"
              required
              value={values.confirmPassword}
              onChange={handleFieldChange('confirmPassword')}
              error={fieldErrors.confirmPassword}
              disabled={isSubmitting}
            />
          </div>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
            loadingText="Creating account..."
            className="mt-2"
          >
            Create Student Account
          </Button>
        </FormShell>

        <p className="mt-7 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link
            href="/login"
            className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Sign in here
          </Link>
        </p>
        </div>
      </div>
    </PageContainer>
  );
}

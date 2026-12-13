'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { UserPlus } from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button, DbuLogo, Input } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/apiClient';
import {
  getDashboardPathForRole,
  registerStudent,
} from '@/lib/auth';
import {
  FieldErrors,
  RegisterFormValues,
  validateRegisterForm,
} from '@/lib/validators/auth';
import type { UserSummary } from '@/types/auth';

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
      return 'Registration cannot continue because this department is not configured. Please use a valid department ID provided by the university administrator.';
    case 'DUPLICATE_ACCOUNT':
      return 'An account with this email address or student ID already exists. Try signing in instead.';
    case 'NETWORK_ERROR':
      return 'The registration service could not be reached. Confirm that the backend is running at http://localhost:5000 and try again.';
    default:
      return error.message || 'Registration could not be completed. Please review your details and try again.';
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
          <div className="relative">
            <div className="mb-10 inline-flex rounded-2xl border border-white/15 bg-white/10 p-2">
              <DbuLogo compact className="h-10 w-14" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-yellow-200">
              Student registration
            </p>
            <h2 className="mt-4 font-display text-4xl font-semibold leading-tight">
              Start with a clear record.
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-6 text-slate-300">
              Create your account once, then keep every appeal update and response in view.
            </p>
          </div>
          <div className="relative border-t border-white/15 pt-5 text-xs leading-5 text-slate-400">
            <p className="font-semibold text-slate-200">For DBU students</p>
            <p className="mt-1">Use your university details so your account can be matched correctly.</p>
          </div>
        </aside>

        <div className="p-6 sm:p-10">
        <div className="mb-7 text-center lg:text-left">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/60 lg:mx-0">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Student registration
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Student Registration
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Create your College of Computing student account to submit and track appeals
          </p>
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

          <Input
            label="Department"
            name="departmentId"
            placeholder="Enter your department ID"
            hint="Enter the ID of a department already configured by the university administrator."
            required
            value={values.departmentId}
            onChange={handleFieldChange('departmentId')}
            error={fieldErrors.departmentId}
            disabled={isSubmitting}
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

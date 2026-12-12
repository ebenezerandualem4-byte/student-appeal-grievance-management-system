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
        setServerError(error.message);
      } else {
        setServerError('An unexpected error occurred during registration.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageContainer maxWidth="sm" className="py-8 sm:py-12">
      <div className="mx-auto w-full max-w-lg rounded-3xl border border-slate-200/80 bg-surface/95 p-6 shadow-[0_24px_70px_-35px_rgba(15,23,42,0.45)] backdrop-blur sm:p-8">
        <div className="mb-6 text-center">
          <DbuLogo className="mx-auto mb-4" />
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/60">
            <UserPlus className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Student registration
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Student Registration
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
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
            hint="Department selection will be connected in Issue 07."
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

        <p className="mt-6 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-600">
          Already registered?{' '}
          <Link
            href="/login"
            className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Sign in here
          </Link>
        </p>
      </div>
    </PageContainer>
  );
}

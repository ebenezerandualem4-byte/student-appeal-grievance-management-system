'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button, DbuLogo, Input, LoadingScreen } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/apiClient';
import { getDashboardPathForRole, loginUser } from '@/lib/auth';
import { FieldErrors, validateLoginForm } from '@/lib/validators/auth';
import type { LoginPayload, UserSummary } from '@/types/auth';

function extractUser(data: unknown): UserSummary | null {
  if (!data || typeof data !== 'object') return null;
  if ('role' in data && 'email' in data) return data as UserSummary;
  if ('user' in data && data.user && typeof data.user === 'object') {
    return data.user as UserSummary;
  }
  return null;
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refreshUser, setUser } = useAuth();

  const [values, setValues] = useState<LoginPayload>({
    email: '',
    password: '',
  });
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<keyof LoginPayload>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange =
    (field: keyof LoginPayload) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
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

    const validationErrors = validateLoginForm(values);
    if (Object.keys(validationErrors).length > 0) {
      setFieldErrors(validationErrors);
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await loginUser({
        email: values.email.trim(),
        password: values.password,
      });

      const returnedUser = extractUser(response.data);
      const activeUser = returnedUser ?? (await refreshUser());
      if (returnedUser) {
        setUser(returnedUser);
      }

      setSuccessMessage('Signed in successfully. Redirecting to your dashboard...');

      const nextParam = searchParams.get('next');
      const safeNext =
        nextParam && nextParam.startsWith('/') && !nextParam.startsWith('//')
          ? nextParam
          : null;

      const targetPath =
        safeNext ??
        (activeUser ? getDashboardPathForRole(activeUser.role) : '/dashboard');

      router.replace(targetPath);
      router.refresh();
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendFieldErrors = error.getFieldErrors();
        if (Object.keys(backendFieldErrors).length > 0) {
          setFieldErrors(backendFieldErrors as FieldErrors<keyof LoginPayload>);
        }
        setServerError(error.message);
      } else {
        setServerError('An unexpected error occurred while signing in.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <PageContainer maxWidth="sm" className="py-10 sm:py-16">
      <div className="mx-auto w-full max-w-md rounded-3xl border border-slate-200/80 bg-surface/95 p-6 shadow-[0_24px_70px_-35px_rgba(15,23,42,0.45)] backdrop-blur sm:p-8">
        <div className="mb-6 text-center">
          <DbuLogo className="mx-auto mb-4" />
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/60">
            <LogIn className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Secure university access
          </p>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
            Sign in to your account
          </h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Access the Debre Berhan University Appeal &amp; Grievance Portal
          </p>
        </div>

        <FormShell
          onSubmit={handleSubmit}
          serverError={serverError}
          successMessage={successMessage}
          onDismissError={() => setServerError(null)}
          onDismissSuccess={() => setSuccessMessage(null)}
        >
          <Input
            label="University Email"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@dbu.edu.et"
            required
            value={values.email}
            onChange={handleChange('email')}
            error={fieldErrors.email}
            disabled={isSubmitting}
          />

          <Input
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            required
            value={values.password}
            onChange={handleChange('password')}
            error={fieldErrors.password}
            disabled={isSubmitting}
          />

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isSubmitting}
            loadingText="Signing in..."
            className="mt-2"
          >
            Sign In
          </Button>
        </FormShell>

        <p className="mt-6 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-600">
          New student?{' '}
          <Link
            href="/register"
            className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Create a student account
          </Link>
        </p>
      </div>
    </PageContainer>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingScreen fullPage message="Loading sign in..." />}>
      <LoginFormContent />
    </Suspense>
  );
}

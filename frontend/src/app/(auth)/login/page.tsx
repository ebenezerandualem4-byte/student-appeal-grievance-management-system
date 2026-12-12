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
    <PageContainer maxWidth="lg" className="py-8 sm:py-14">
      <div className="mx-auto grid w-full max-w-4xl overflow-hidden rounded-[1.75rem] border border-slate-200 bg-surface shadow-[0_28px_80px_-40px_rgba(15,23,42,0.6)] lg:grid-cols-[0.9fr_1.1fr]">
        <aside className="relative hidden overflow-hidden bg-[var(--auth-panel)] p-8 text-white lg:flex lg:flex-col lg:justify-between xl:p-10">
          <div className="relative">
            <div className="mb-10 inline-flex rounded-2xl border border-white/15 bg-white/10 p-2">
              <DbuLogo compact className="h-10 w-14" />
            </div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-yellow-200">
              University access
            </p>
            <h2 className="mt-4 font-display text-4xl font-semibold leading-tight">
              Your voice belongs in the process.
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-6 text-slate-300">
              Submit, follow, and resolve academic appeals through one trusted university channel.
            </p>
          </div>
          <div className="relative border-t border-white/15 pt-5 text-xs leading-5 text-slate-400">
            <p className="font-semibold text-slate-200">Secure by design</p>
            <p className="mt-1">Your session is protected with HTTP-only authentication cookies.</p>
          </div>
        </aside>

        <div className="p-6 sm:p-10">
          <div className="mb-7 text-center lg:text-left">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/60 lg:mx-0">
            <LogIn className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-[0.18em] text-brand-600">
            Secure university access
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Sign in to your account
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">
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

        <p className="mt-7 border-t border-slate-200/80 pt-5 text-center text-sm text-slate-600">
          New student?{' '}
          <Link
            href="/register"
            className="font-semibold text-brand-600 hover:text-brand-700 hover:underline"
          >
            Create a student account
          </Link>
        </p>
        </div>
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

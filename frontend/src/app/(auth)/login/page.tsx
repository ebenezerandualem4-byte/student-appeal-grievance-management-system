'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { LogIn } from 'lucide-react';
import { FormShell } from '@/components/forms/FormShell';
import { PageContainer } from '@/components/layout/PageContainer';
import { Button, Input, LoadingScreen } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import {
  ApiClientError,
  getUserFacingApiError,
} from '@/lib/apiClient';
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
          setFieldErrors(
            backendFieldErrors as FieldErrors<keyof LoginPayload>,
          );
        }

        setServerError(
          getUserFacingApiError(
            error,
            'Sign-in could not be completed. Please check your details and try again.',
          ),
        );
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
              DBU SAGMS
            </p>
            <h2 className="max-w-sm font-display text-4xl font-semibold leading-tight text-white">
              Student Appeal &amp; Grievance Management
            </h2>
            <p className="mt-5 max-w-xs text-sm leading-6 text-white/75">
              Debre Berhan University&apos;s secure portal for submitting, reviewing, and tracking student appeals.
            </p>

            <div className="mt-8 border-l border-white/25 pl-5">
              {[
                'Submit appeals',
                'Monitor case progress',
                'Receive official responses',
              ].map((item, index) => (
                <div
                  key={item}
                  className="relative flex items-center gap-3 py-2.5"
                >
                  <span className="absolute -left-[27px] flex h-2.5 w-2.5 rounded-full bg-white/80 ring-4 ring-[var(--auth-panel)]" />
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center text-xs font-bold text-white/65">
                    {index + 1}
                  </span>
                  <span className="text-sm font-medium text-white/90">{item}</span>
                </div>
              ))}
            </div>
          </div>
        </aside>

        <div className="p-6 sm:p-10">
          <div className="mb-7 text-center lg:text-left">
          <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/60 lg:mx-0">
            <LogIn className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--foreground)]">
            Sign in to your account
          </h1>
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

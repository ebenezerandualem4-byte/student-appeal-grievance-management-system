'use client';

import React, { Suspense, useState } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowRight } from 'lucide-react';
import { AuthPageLayout } from '@/components/auth/AuthPageLayout';
import { FormShell } from '@/components/forms/FormShell';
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
    <AuthPageLayout
      title="Welcome Back"
      description="Sign in with your university email and password to manage your appeals and follow case updates."
    >
      <FormShell
        onSubmit={handleSubmit}
        serverError={serverError}
        successMessage={successMessage}
        onDismissError={() => setServerError(null)}
        onDismissSuccess={() => setSuccessMessage(null)}
        className="gap-5"
      >
        <Input
          label="University email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="name@dbu.edu.et"
          required
          value={values.email}
          onChange={handleChange('email')}
          error={fieldErrors.email}
          disabled={isSubmitting}
          containerClassName="auth-field"
          className="auth-control h-12 px-4 shadow-none focus:border-blue-500 focus:ring-blue-100"
        />

        <Input
          label="Password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          maxLength={72}
          required
          value={values.password}
          onChange={handleChange('password')}
          error={fieldErrors.password}
          disabled={isSubmitting}
          containerClassName="auth-field"
          className="auth-control h-12 px-4 shadow-none focus:border-blue-500 focus:ring-blue-100"
        />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          isLoading={isSubmitting}
          loadingText="Signing in..."
          className="auth-submit mt-1 h-[52px] text-xs font-bold uppercase tracking-tight shadow-[0_4px_10px_-4px_rgba(37,99,235,0.5)]"
        >
          Sign In <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </FormShell>

      <p className="mt-8 border-t border-slate-100 pt-6 text-center text-sm text-slate-500">
        New student?{' '}
        <Link
          href="/register"
          className="font-semibold text-blue-600 transition-colors hover:text-blue-700 hover:underline"
        >
          Create account
        </Link>
      </p>
    </AuthPageLayout>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<LoadingScreen fullPage message="Loading sign in..." />}>
      <LoginFormContent />
    </Suspense>
  );
}

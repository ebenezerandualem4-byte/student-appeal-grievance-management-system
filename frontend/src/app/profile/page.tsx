'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, Input, LoadingScreen } from '@/components/ui';
import { FormShell } from '@/components/forms/FormShell';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/apiClient';
import {
  getRoleDisplayName,
  getStudentProfile,
  updateStudentProfile,
} from '@/lib/auth';
import type { StudentProfile } from '@/types/auth';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading, setUser } = useAuth();
  const userId = user?.id;
  const isStudent = user?.role === 'STUDENT';
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{ fullName?: string }>({});
  const [pageError, setPageError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isLoading && !user) {
      router.replace('/login');
    }
  }, [isLoading, user, router]);

  useEffect(() => {
    if (!userId || !isStudent) return;

    let isCurrent = true;
    setIsLoadingProfile(true);
    setProfile(null);
    setFullName('');
    setPageError(null);
    getStudentProfile()
      .then((response) => {
        if (!isCurrent) return;
        setProfile(response.data);
        setFullName(response.data.fullName);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setPageError(
          error instanceof ApiClientError
            ? error.message
            : 'Could not load your profile. Please try again.',
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoadingProfile(false);
      });

    return () => {
      isCurrent = false;
    };
  }, [userId, isStudent]);

  if (isLoading || !user || (isStudent && isLoadingProfile)) {
    return <LoadingScreen fullPage message="Loading your profile..." />;
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setPageError(null);
    setSuccessMessage(null);

    const trimmedName = fullName.trim();
    if (trimmedName.length < 2) {
      setFieldErrors({ fullName: 'Full name must be at least 2 characters.' });
      return;
    }

    const update: { fullName?: string } = {};
    if (trimmedName !== profile?.fullName) update.fullName = trimmedName;

    if (Object.keys(update).length === 0) {
      setSuccessMessage('There are no profile changes to save.');
      return;
    }

    setIsSaving(true);
    try {
      const response = await updateStudentProfile(update);
      setProfile(response.data);
      setFullName(response.data.fullName);
      setUser((current) =>
        current
          ? {
              ...current,
              fullName: response.data.fullName,
              departmentId: response.data.departmentId,
            }
          : current,
      );
      setSuccessMessage('Your profile was updated.');
    } catch (error) {
      if (error instanceof ApiClientError) {
        const backendErrors = error.getFieldErrors();
        setFieldErrors(
          backendErrors.fullName
            ? { fullName: backendErrors.fullName }
            : {},
        );
        setPageError(backendErrors.fullName ? null : error.message);
      } else {
        setPageError('Could not update your profile. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PageContainer
      maxWidth="md"
      title="My Profile"
      description="View and manage your account details."
    >
      {pageError && (
        <Alert
          variant="error"
          title="Profile unavailable"
          className="mb-5"
          onDismiss={() => setPageError(null)}
        >
          {pageError}
        </Alert>
      )}

      {isStudent ? (
        <div className="rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:p-7">
          <FormShell
            onSubmit={handleSubmit}
            successMessage={successMessage}
            onDismissSuccess={() => setSuccessMessage(null)}
          >
            <Input
              label="Full Name"
              name="fullName"
              autoComplete="name"
              required
              value={fullName}
              onChange={(event) => {
                setFullName(event.target.value);
                setFieldErrors((current) => ({ ...current, fullName: undefined }));
              }}
              error={fieldErrors.fullName}
              disabled={isSaving}
            />
            <Input
              label="University Email"
              name="email"
              value={profile?.email ?? user.email}
              readOnly
            />
            <Input
              label="Student ID Number"
              name="studentIdNumber"
              value={profile?.studentIdNumber ?? ''}
              readOnly
            />
            <Input
              label="Department"
              name="department"
              value={
                profile?.department?.name ??
                (profile?.departmentId ? 'Department unavailable' : 'Not assigned')
              }
              readOnly
              hint="Department changes require administrator assistance."
            />
            <Button
              type="submit"
              variant="primary"
              isLoading={isSaving}
              loadingText="Saving..."
            >
              Save Changes
            </Button>
          </FormShell>
        </div>
      ) : (
        <div className="grid gap-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:grid-cols-2 sm:p-7">
          <Input label="Full Name" name="fullName" value={user.fullName} readOnly />
          <Input label="University Email" name="email" value={user.email} readOnly />
          <Input
            label="Role"
            name="role"
            value={getRoleDisplayName(user.role)}
            readOnly
          />
          <Input
            label="Department ID"
            name="departmentId"
            value={user.departmentId ?? 'Not assigned'}
            readOnly
          />
          <p className="text-sm text-slate-600 sm:col-span-2">
            Profile editing is currently available for student accounts.
          </p>
        </div>
      )}
    </PageContainer>
  );
}

'use client';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, Input, LoadingScreen, Select } from '@/components/ui';
import { FormShell } from '@/components/forms/FormShell';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/apiClient';
import {
  getDepartments,
  getRoleDisplayName,
  getStudentProfile,
  updateStudentProfile,
} from '@/lib/auth';
import type { Department, StudentProfile } from '@/types/auth';

export default function ProfilePage() {
  const router = useRouter();
  const { user, isLoading, setUser } = useAuth();
  const userId = user?.id;
  const isStudent = user?.role === 'STUDENT';
  const [profile, setProfile] = useState<StudentProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [departments, setDepartments] = useState<Department[]>([]);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    departmentId?: string;
  }>({});
  const [pageError, setPageError] = useState<string | null>(null);
  const [departmentError, setDepartmentError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isLoadingDepartments, setIsLoadingDepartments] = useState(true);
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
    setDepartmentId('');
    setPageError(null);
    getStudentProfile()
      .then((response) => {
        if (!isCurrent) return;
        setProfile(response.data);
        setFullName(response.data.fullName);
        setDepartmentId(response.data.departmentId ?? '');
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

  useEffect(() => {
    if (!userId || !isStudent) return;

    let isCurrent = true;
    setIsLoadingDepartments(true);
    setDepartments([]);
    setDepartmentError(null);
    getDepartments()
      .then((response) => {
        if (isCurrent) setDepartments(response.data);
      })
      .catch((error: unknown) => {
        if (!isCurrent) return;
        setDepartmentError(
          error instanceof ApiClientError
            ? error.message
            : 'Could not load active departments. Please try again.',
        );
      })
      .finally(() => {
        if (isCurrent) setIsLoadingDepartments(false);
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
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFieldErrors({
        fullName: 'Full name must be between 2 and 100 characters.',
      });
      return;
    }

    const update: { fullName?: string; departmentId?: string } = {};
    if (trimmedName !== profile?.fullName) update.fullName = trimmedName;
    if (departmentId !== (profile?.departmentId ?? '')) {
      if (!departments.some((department) => department.id === departmentId)) {
        setFieldErrors({
          departmentId: 'Please choose an active department from the list.',
        });
        return;
      }
      update.departmentId = departmentId;
    }

    if (Object.keys(update).length === 0) {
      setSuccessMessage('There are no profile changes to save.');
      return;
    }

    setIsSaving(true);
    try {
      const response = await updateStudentProfile(update);
      setProfile(response.data);
      setFullName(response.data.fullName);
      setDepartmentId(response.data.departmentId ?? '');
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
        setFieldErrors(backendErrors);
        if (error.code === 'INVALID_DEPARTMENT') {
          setFieldErrors({
            departmentId: 'The selected department is no longer active. Choose another.',
          });
        }
        setPageError(
          Object.keys(backendErrors).length > 0 ||
            error.code === 'INVALID_DEPARTMENT'
            ? null
            : error.message,
        );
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
              maxLength={100}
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
            <Select
              label="Department"
              name="departmentId"
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setFieldErrors((current) => ({
                  ...current,
                  departmentId: undefined,
                }));
              }}
              options={[
                ...(profile?.departmentId &&
                !departments.some((department) => department.id === profile.departmentId)
                  ? [
                      {
                        value: profile.departmentId,
                        label: `${profile.department?.name ?? 'Current department'} (inactive or unavailable)`,
                        disabled: true,
                      },
                    ]
                  : []),
                ...departments.map((department) => ({
                  value: department.id,
                  label: department.name,
                })),
              ]}
              placeholder={
                isLoadingDepartments
                  ? 'Loading departments...'
                  : departments.length === 0
                    ? 'No active departments available'
                    : 'Select a department'
              }
              hint={
                departments.length === 0 && !isLoadingDepartments
                  ? 'Contact an administrator if your department should be available.'
                  : undefined
              }
              error={fieldErrors.departmentId}
              disabled={isSaving || isLoadingDepartments || Boolean(departmentError)}
            />
            {departmentError && (
              <Alert variant="error" title="Departments unavailable">
                {departmentError}
              </Alert>
            )}
            {!isLoadingDepartments &&
              !departmentError &&
              departments.length === 0 && (
                <p className="text-sm text-slate-600">
                  No active departments are currently available. You can still update your name.
                </p>
              )}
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

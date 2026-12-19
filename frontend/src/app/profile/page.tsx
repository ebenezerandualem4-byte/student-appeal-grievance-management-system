'use client';

import { getUserFacingApiError } from '@/lib/apiClient';

import React, { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Lock } from 'lucide-react';
import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, Button, Input, LoadingScreen, Select, StatusBadge } from '@/components/ui';
import { FormShell } from '@/components/forms/FormShell';
import { useAuth } from '@/hooks/useAuth';
import { ApiClientError } from '@/lib/apiClient';
import {
  getDashboardPathForRole,
  getDepartments,
  getRoleDisplayName,
  getStudentProfile,
  updateStudentProfile,
} from '@/lib/auth';
import type { Department, StudentProfile } from '@/types/auth';

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'S';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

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
          getUserFacingApiError(error, 'Could not load your profile. Please try again.'),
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
          getUserFacingApiError(error, 'Could not load active departments. Please try again.'),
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

  const trimmedName = fullName.trim();
  const isDirty = isStudent
    ? Boolean(
        profile &&
          (trimmedName !== profile.fullName || departmentId !== (profile.departmentId ?? '')),
      )
    : false;

  const handleDiscard = () => {
    if (!profile) return;
    setFullName(profile.fullName);
    setDepartmentId(profile.departmentId ?? '');
    setFieldErrors({});
    setPageError(null);
    setSuccessMessage(null);
  };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFieldErrors({});
    setPageError(null);
    setSuccessMessage(null);

    if (trimmedName.length < 2) {
      setFieldErrors({ fullName: 'Full name must be at least 2 characters.' });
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
          Object.keys(backendErrors).length > 0 || error.code === 'INVALID_DEPARTMENT'
            ? null
            : getUserFacingApiError(error, 'Your profile could not be updated. Please try again.'),
        );
      } else {
        setPageError('Could not update your profile. Please try again.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const displayName = profile?.fullName ?? user.fullName;
  const displayEmail = profile?.email ?? user.email;

  return (
    <PageContainer
      maxWidth="md"
      breadcrumbs={[
        { label: 'Dashboard', href: getDashboardPathForRole(user.role) },
        { label: 'Profile' },
      ]}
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

      {/* Account Summary Header */}
      <div className="mb-5 flex flex-wrap items-center gap-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-xs sm:p-6">
        <span
          aria-hidden="true"
          className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-action font-display text-xl font-bold text-on-brand shadow-xs"
        >
          {getInitials(displayName)}
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="truncate font-display text-xl font-bold text-slate-900">
            {displayName}
          </h2>
          <p className="truncate text-sm text-slate-600">{displayEmail}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge status="ROLE" label={getRoleDisplayName(user.role)} tone="info" showDot={false} />
          <StatusBadge
            status={user.accountStatus}
            tone={user.accountStatus === 'ACTIVE' ? 'success' : 'neutral'}
          />
        </div>
      </div>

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
                setSuccessMessage(null);
              }}
              error={fieldErrors.fullName}
              disabled={isSaving}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="University Email"
                name="email"
                value={displayEmail}
                readOnly
                hint="Managed by the university. Contact support to request a change."
                className="bg-page/70 text-slate-600"
              />
              <Input
                label="Student ID Number"
                name="studentIdNumber"
                value={profile?.studentIdNumber ?? 'Not provided'}
                readOnly
                hint="Verified university identifier (read-only)."
                className="bg-page/70 font-mono text-slate-600"
              />
            </div>

            <p className="flex items-center gap-1.5 text-xs text-slate-500">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              Email and Student ID are locked to protect the integrity of your appeal records.
            </p>

            <Select
              label="Department"
              name="departmentId"
              value={departmentId}
              onChange={(event) => {
                setDepartmentId(event.target.value);
                setFieldErrors((current) => ({ ...current, departmentId: undefined }));
                setSuccessMessage(null);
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
                  : 'Used as the default department when submitting a new appeal.'
              }
              error={fieldErrors.departmentId}
              disabled={isSaving || isLoadingDepartments || Boolean(departmentError)}
            />

            {departmentError && (
              <Alert variant="error" title="Departments unavailable">
                {departmentError}
              </Alert>
            )}

            {!isLoadingDepartments && !departmentError && departments.length === 0 && (
              <p className="text-sm text-slate-600">
                No active departments are currently available. You can still update your name.
              </p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-200 pt-5">
              {isDirty && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={handleDiscard}
                  disabled={isSaving}
                >
                  Discard changes
                </Button>
              )}
              <Button
                type="submit"
                variant="primary"
                disabled={!isDirty}
                isLoading={isSaving}
                loadingText="Saving..."
              >
                Save Changes
              </Button>
            </div>
          </FormShell>
        </div>
      ) : (
        <div className="grid gap-4 rounded-2xl border border-slate-200 bg-surface p-5 shadow-sm sm:grid-cols-2 sm:p-7">
          <Input label="Full Name" name="fullName" value={user.fullName} readOnly className="bg-page/70" />
          <Input label="University Email" name="email" value={user.email} readOnly className="bg-page/70" />
          <Input label="Role" name="role" value={getRoleDisplayName(user.role)} readOnly className="bg-page/70" />
          <Input
            label="Department ID"
            name="departmentId"
            value={user.departmentId ?? 'Not assigned'}
            readOnly
            className="bg-page/70"
          />
          <p className="text-sm text-slate-600 sm:col-span-2">
            Profile editing is currently available for student accounts.
          </p>
        </div>
      )}
    </PageContainer>
  );
}


'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  UserCog,
  Pencil,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';

import { PageContainer } from '@/components/layout/PageContainer';
import {
  Alert,
  Button,
  Input,
  Modal,
  Select,
} from '@/components/ui';

import { useAuth } from '@/hooks/useAuth';
import { getUserFacingApiError } from '@/lib/apiClient';

import {
  listAdminUsers,
  listAdminRoles,
  listAdminDepartments,
  createAdminUser,
  updateAdminUser,
  assignAdminUserRole,
  updateAdminUserStatus,
} from '@/lib/admin';

import type {
  AdminUser,
  AdminRole,
  AdminDepartment,
  AccountStatus,
} from '@/lib/admin';

import type { RoleName } from '@/types/auth';

type DialogMode = 'create' | 'edit' | 'role' | null;

interface PendingStatusChange {
  user: AdminUser;
  status: AccountStatus;
}

const STATUS_OPTIONS: AccountStatus[] = [
  'ACTIVE',
  'INACTIVE',
  'SUSPENDED',
];

const formatRole = (role: string) =>
  role.replaceAll('_', ' ');

const getStatusAction = (status: AccountStatus) => {
  const actions: Record<AccountStatus, string> = {
    ACTIVE: 'activate',
    INACTIVE: 'deactivate',
    SUSPENDED: 'suspend',
  };

  return actions[status];
};

const getStatusPastTense = (status: AccountStatus) => {
  const actions: Record<AccountStatus, string> = {
    ACTIVE: 'activated',
    INACTIVE: 'deactivated',
    SUSPENDED: 'suspended',
  };

  return actions[status];
};

export default function UserManagementPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [roles, setRoles] = useState<AdminRole[]>([]);
  const [departments, setDepartments] = useState<AdminDepartment[]>([]);

  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('');

  const [loadError, setLoadError] = useState<string | null>(null);
  const [isLoadingUsers, setIsLoadingUsers] = useState(true);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [dialogMode, setDialogMode] = useState<DialogMode>(null);
  const [selectedUser, setSelectedUser] = useState<AdminUser | null>(null);

  const [pendingStatusChange, setPendingStatusChange] =
    useState<PendingStatusChange | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [studentIdNumber, setStudentIdNumber] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [selectedRole, setSelectedRole] = useState('');

  useEffect(() => {
    if (isLoading) return;

    if (!user) {
      router.replace('/login');
    } else if (user.role !== 'SYSTEM_ADMIN') {
      router.replace('/dashboard');
    }
  }, [isLoading, router, user]);

  const loadUsers = useCallback(async () => {
    if (!user || user.role !== 'SYSTEM_ADMIN') return;

    setIsLoadingUsers(true);
    setLoadError(null);

    try {
      const response = await listAdminUsers(
        1,
        50,
        roleFilter ? (roleFilter as RoleName) : undefined,
        { search },
      );

      setUsers(response.data);
    } catch (error) {
      setUsers([]);
      setLoadError(
        getUserFacingApiError(
          error,
          'Unable to load users. Please try again.',
        ),
      );
    } finally {
      setIsLoadingUsers(false);
    }
  }, [roleFilter, search, user]);

  const loadReferenceData = useCallback(async () => {
    if (!user || user.role !== 'SYSTEM_ADMIN') return;

    try {
      const [rolesResponse, departmentsResponse] = await Promise.all([
        listAdminRoles(),
        listAdminDepartments(),
      ]);

      setRoles(rolesResponse.data);
      setDepartments(departmentsResponse.data);
    } catch (error) {
      setFormError(
        getUserFacingApiError(
          error,
          'Unable to load available roles or departments.',
        ),
      );
    }
  }, [user]);

  useEffect(() => {
    if (!user || user.role !== 'SYSTEM_ADMIN') return;

    void loadUsers();
    void loadReferenceData();
  }, [user, loadUsers, loadReferenceData]);

  const resetForm = () => {
    setFullName('');
    setEmail('');
    setPassword('');
    setStudentIdNumber('');
    setDepartmentId('');
    setSelectedRole('');
    setFormError(null);
    setSelectedUser(null);
  };

  const closeDialog = () => {
    if (isSubmitting) return;

    setDialogMode(null);
    resetForm();
  };

  const openCreateDialog = () => {
    setSuccessMessage(null);
    resetForm();

    const firstStaffRole = roles.find(
      (item) => item.name !== 'STUDENT',
    );

    setSelectedRole(firstStaffRole?.name ?? '');
    setDialogMode('create');
  };

  const openEditDialog = (item: AdminUser) => {
    setSuccessMessage(null);
    resetForm();

    setSelectedUser(item);
    setFullName(item.fullName);
    setEmail(item.email);
    setStudentIdNumber(item.studentIdNumber ?? '');
    setDepartmentId(item.departmentId ?? '');

    setDialogMode('edit');
  };

  const openRoleDialog = (item: AdminUser) => {
    setSuccessMessage(null);
    resetForm();

    setSelectedUser(item);
    setSelectedRole(item.role.name);
    setDepartmentId(item.departmentId ?? '');

    setDialogMode('role');
  };

  const submitCreate = async () => {
    setFormError(null);
    setSuccessMessage(null);

    if (fullName.trim().length < 3) {
      setFormError('Full name must be at least 3 characters.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Enter a valid email address.');
      return;
    }

    if (password.length < 8) {
      setFormError('Password must contain at least 8 characters.');
      return;
    }

    if (!selectedRole || selectedRole === 'STUDENT') {
      setFormError('Select a valid administrator or staff role.');
      return;
    }

    if (selectedRole === 'DEPARTMENT' && !departmentId) {
      setFormError('Select a department for the DEPARTMENT role.');
      return;
    }

    setIsSubmitting(true);

    try {
      await createAdminUser({
        fullName: fullName.trim(),
        email: email.trim(),
        password,
        role: selectedRole as RoleName,
        departmentId: departmentId || null,
        studentIdNumber: studentIdNumber.trim() || null,
      });

      setSuccessMessage(
        'The new staff account has been created successfully.',
      );

      setDialogMode(null);
      resetForm();
      await loadUsers();
    } catch (error) {
      setFormError(
        getUserFacingApiError(
          error,
          'Unable to create this account.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitEdit = async () => {
    if (!selectedUser) return;

    setFormError(null);
    setSuccessMessage(null);

    if (fullName.trim().length < 3) {
      setFormError('Full name must be at least 3 characters.');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setFormError('Enter a valid email address.');
      return;
    }

    setIsSubmitting(true);

    try {
      await updateAdminUser(selectedUser.id, {
        fullName: fullName.trim(),
        email: email.trim(),
        departmentId: departmentId || null,
        studentIdNumber: studentIdNumber.trim() || null,
      });

      setSuccessMessage(
        'User details have been updated successfully.',
      );

      setDialogMode(null);
      resetForm();
      await loadUsers();
    } catch (error) {
      setFormError(
        getUserFacingApiError(
          error,
          'Unable to update this account.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitRoleChange = async () => {
    if (!selectedUser) return;

    if (!selectedRole) {
      setFormError('Select a role.');
      return;
    }

    if (selectedRole === 'DEPARTMENT' && !departmentId) {
      setFormError('Select a department for the DEPARTMENT role.');
      return;
    }

    setFormError(null);
    setSuccessMessage(null);
    setIsSubmitting(true);

    try {
      await assignAdminUserRole(selectedUser.id, {
        role: selectedRole as RoleName,
        departmentId: departmentId || null,
      });

      setSuccessMessage(
        'The user role has been changed successfully.',
      );

      setDialogMode(null);
      resetForm();
      await loadUsers();
    } catch (error) {
      setFormError(
        getUserFacingApiError(
          error,
          'Unable to change this account role.',
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const changeStatus = (
    item: AdminUser,
    status: AccountStatus,
  ) => {
    if (item.accountStatus === status || isUpdatingStatus) return;

    setLoadError(null);
    setSuccessMessage(null);

    setPendingStatusChange({
      user: item,
      status,
    });
  };

  const confirmStatusChange = async () => {
    if (!pendingStatusChange || isUpdatingStatus) return;

    const { user: targetUser, status } = pendingStatusChange;

    setIsUpdatingStatus(true);
    setLoadError(null);
    setSuccessMessage(null);

    try {
      await updateAdminUserStatus(targetUser.id, status);

      setPendingStatusChange(null);

      setSuccessMessage(
        `${targetUser.fullName}'s account has been ${getStatusPastTense(status)} successfully.`,
      );

      await loadUsers();
    } catch (error) {
      setPendingStatusChange(null);

      setLoadError(
        getUserFacingApiError(
          error,
          'Unable to update account status. The backend may have protected the last active administrator.',
        ),
      );

      await loadUsers();
    } finally {
      setIsUpdatingStatus(false);
    }
  };

  const closeStatusConfirmation = () => {
    if (isUpdatingStatus) return;

    setPendingStatusChange(null);
    void loadUsers();
  };

  const roleOptions = roles
    .filter((item) => item.name !== 'STUDENT')
    .map((item) => ({
      value: item.name,
      label: formatRole(item.name),
    }));

  const departmentOptions = departments
    .filter((item) => item.isActive)
    .map((item) => ({
      value: item.id,
      label: item.name,
    }));

  const isCreate = dialogMode === 'create';
  const isEdit = dialogMode === 'edit';
  const isRole = dialogMode === 'role';

  const dialogTitle = isCreate
    ? 'Create staff account'
    : isEdit
      ? 'Edit user details'
      : 'Change user role';

  const submitDialog = () => {
    if (isCreate) return void submitCreate();
    if (isEdit) return void submitEdit();
    if (isRole) return void submitRoleChange();
  };

  return (
    <PageContainer
      title="User Management"
      description="Manage university accounts, roles, and account statuses."
      maxWidth="2xl"
    >
      <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
        <div className="grid flex-1 gap-3 sm:grid-cols-2">
          <label>
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">
              Search users
            </span>

            <div className="relative">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Name, email, or student ID"
                className="h-11 w-full rounded-xl border border-slate-300 bg-surface pl-10 pr-3 text-sm text-slate-900"
              />
            </div>
          </label>

          <Select
            label="Filter by role"
            value={roleFilter}
            onChange={(event) => setRoleFilter(event.target.value)}
            placeholder="All roles"
            options={roles.map((item) => ({
              value: item.name,
              label: formatRole(item.name),
            }))}
          />
        </div>

        <Button type="button" onClick={openCreateDialog}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add user
        </Button>
      </div>

      {loadError && (
        <div className="mt-4">
          <Alert variant="error" title="User management error">
            {loadError}
          </Alert>
        </div>
      )}

      {successMessage && (
        <div className="mt-4">
          <Alert
            variant="success"
            title="Action completed successfully"
            onDismiss={() => setSuccessMessage(null)}
          >
            {successMessage}
          </Alert>
        </div>
      )}

      <section
        className="mt-5"
        aria-label="User management results"
        aria-live="polite"
      >
        {isLoadingUsers ? (
          <div className="rounded-xl border border-slate-200 bg-surface p-8 text-center text-sm text-slate-600">
            Loading users...
          </div>
        ) : users.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-10 text-center">
            <UserCog
              className="mx-auto h-8 w-8 text-slate-400"
              aria-hidden="true"
            />

            <p className="mt-3 font-semibold text-slate-800">
              No users found
            </p>

            <p className="mt-1 text-sm text-slate-500">
              Try another search or role filter.
            </p>

            <Button
              type="button"
              variant="outline"
              className="mt-4"
              onClick={() => void loadUsers()}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Refresh
            </Button>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-surface">
            <table className="w-full min-w-[66rem] text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-600">
                <tr>
                  <th className="px-4 py-3">Name</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Actions</th>
                </tr>
              </thead>

              <tbody>
                {users.map((item) => (
                  <tr key={item.id} className="border-t border-slate-100">
                    <td className="px-4 py-3 font-semibold">
                      {item.fullName}
                    </td>

                    <td className="px-4 py-3">{item.email}</td>

                    <td className="px-4 py-3">
                      {formatRole(item.role.name)}
                    </td>

                    <td className="px-4 py-3">
                      {item.department?.name ?? '—'}
                    </td>

                    <td className="px-4 py-3">
                      <Select
                        aria-label={`Status for ${item.fullName}`}
                        value={item.accountStatus}
                        onChange={(event) =>
                          changeStatus(
                            item,
                            event.target.value as AccountStatus,
                          )
                        }
                        options={STATUS_OPTIONS.map((status) => ({
                          value: status,
                          label: status,
                        }))}
                        className="h-9 min-w-32"
                      />
                    </td>

                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openEditDialog(item)}
                          aria-label={`Edit ${item.fullName}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => openRoleDialog(item)}
                          aria-label={`Change role for ${item.fullName}`}
                        >
                          <ShieldCheck className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal
        isOpen={dialogMode !== null}
        onClose={closeDialog}
        title={dialogTitle}
        description="Enter the account information and save your changes."
        size="lg"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={closeDialog}
              disabled={isSubmitting}
            >
              Cancel
            </Button>

            <Button
              type="button"
              onClick={submitDialog}
              isLoading={isSubmitting}
            >
              {isCreate ? 'Create account' : 'Save changes'}
            </Button>
          </>
        }
      >
        {formError && (
          <Alert
            variant="error"
            title="Unable to complete action"
            className="mb-4"
          >
            {formError}
          </Alert>
        )}

        <div className="grid gap-4">
          {(isCreate || isEdit) && (
            <>
              <Input
                label="Full name"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
              />

              <Input
                label="Email"
                type="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                required
              />

              <Select
                label="Department"
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
                placeholder="No department"
                options={departmentOptions}
              />

              <Input
                label="Student ID (optional)"
                value={studentIdNumber}
                onChange={(event) =>
                  setStudentIdNumber(event.target.value)
                }
              />
            </>
          )}

          {isCreate && (
            <>
              <Input
                label="Temporary password"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
                hint="At least 8 characters"
              />

              <Select
                label="Role"
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
                placeholder="Choose a role"
                options={roleOptions}
              />
            </>
          )}

          {isRole && (
            <>
              <p className="text-sm text-slate-600">
                Changing role for{' '}
                <strong>{selectedUser?.fullName}</strong>
              </p>

              <Select
                label="New role"
                value={selectedRole}
                onChange={(event) => setSelectedRole(event.target.value)}
                placeholder="Choose a role"
                options={roleOptions}
              />

              <Select
                label="Department"
                value={departmentId}
                onChange={(event) => setDepartmentId(event.target.value)}
                placeholder="No department"
                options={departmentOptions}
              />
            </>
          )}
        </div>
      </Modal>

      <Modal
        isOpen={pendingStatusChange !== null}
        onClose={closeStatusConfirmation}
        title="Confirm account status change"
        description={
          pendingStatusChange
            ? `Are you sure you want to ${getStatusAction(
                pendingStatusChange.status,
              )} ${pendingStatusChange.user.fullName}'s account?`
            : undefined
        }
        size="sm"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={closeStatusConfirmation}
              disabled={isUpdatingStatus}
            >
              Cancel
            </Button>

            <Button
              type="button"
              onClick={confirmStatusChange}
              isLoading={isUpdatingStatus}
              disabled={isUpdatingStatus}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {pendingStatusChange?.status === 'ACTIVE'
            ? 'This account will become active again.'
            : pendingStatusChange?.status === 'INACTIVE'
              ? 'This account will no longer be active.'
              : 'This account will be suspended.'}
        </p>
      </Modal>
    </PageContainer>
  );
}


import { apiClient } from '@/lib/apiClient';
import type { RoleName } from '@/types/auth';

export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'SUSPENDED';

export interface AdminRole {
  id: string;
  name: RoleName;
  description: string | null;
}

export interface AdminDepartment {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface AdminUser {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  accountStatus: AccountStatus;
  departmentId: string | null;
  createdAt: string;
  updatedAt: string;
  role: {
    id: string;
    name: RoleName;
  };
  department: {
    id: string;
    name: string;
  } | null;
}

export interface ReferenceManagementItem {
  id: string;
  name: string;
  description?: string | null;
  isActive: boolean;
}

export interface AdminUserFilters {
  accountStatus?: AccountStatus;
  departmentId?: string;
  search?: string;
}

export interface AdminListMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export async function listAdminRoles() {
  return apiClient<AdminRole[]>('/admin/roles');
}

export async function listAdminUsers(
  page = 1,
  limit = 10,
  role?: RoleName,
  filters: AdminUserFilters = {},
) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });

  if (role) params.set('role', role);
  if (filters.accountStatus) {
    params.set('accountStatus', filters.accountStatus);
  }
  if (filters.departmentId) {
    params.set('departmentId', filters.departmentId);
  }
  if (filters.search?.trim()) {
    params.set('search', filters.search.trim());
  }

  return apiClient<AdminUser[]>(
    `/admin/users?${params.toString()}`,
  );
}

export async function getAdminUser(userId: string) {
  return apiClient<AdminUser>(
    `/admin/users/${encodeURIComponent(userId)}`,
  );
}

export async function createAdminUser(payload: {
  fullName: string;
  email: string;
  password: string;
  role: RoleName;
  departmentId?: string | null;
  studentIdNumber?: string | null;
  accountStatus?: AccountStatus;
}) {
  return apiClient<AdminUser>('/admin/users', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateAdminUser(
  userId: string,
  payload: {
    fullName?: string;
    email?: string;
    departmentId?: string | null;
    studentIdNumber?: string | null;
  },
) {
  return apiClient<AdminUser>(
    `/admin/users/${encodeURIComponent(userId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function assignAdminUserRole(
  userId: string,
  payload: {
    role: RoleName;
    departmentId?: string | null;
  },
) {
  return apiClient<AdminUser>(
    `/admin/users/${encodeURIComponent(userId)}/role`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

export async function updateAdminUserStatus(
  userId: string,
  accountStatus: AccountStatus,
) {
  return apiClient<AdminUser>(
    `/admin/users/${encodeURIComponent(userId)}/status`,
    {
      method: 'PATCH',
      body: JSON.stringify({ accountStatus }),
    },
  );
}

export async function listAdminDepartments() {
  return apiClient<AdminDepartment[]>('/admin/departments');
}

export async function createDepartment(payload: {
  name: string;
  description?: string | null;
  isActive?: boolean;
}) {
  return apiClient<AdminDepartment>('/admin/departments', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function updateDepartment(
  departmentId: string,
  payload: {
    name?: string;
    description?: string | null;
    isActive?: boolean;
  },
) {
  return apiClient<AdminDepartment>(
    `/admin/departments/${encodeURIComponent(departmentId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

// Requires backend DELETE endpoint.
export async function deleteDepartment(departmentId: string) {
  return apiClient<unknown>(
    `/admin/departments/${encodeURIComponent(departmentId)}`,
    {
      method: 'DELETE',
    },
  );
}

export async function listAdminCategories() {
  return apiClient<ReferenceManagementItem[]>('/admin/categories');
}

// Requires backend POST endpoint.
export async function createCategory(payload: {
  name: string;
  description?: string;
}) {
  return apiClient<ReferenceManagementItem>('/admin/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

// Requires backend PATCH schema to accept name.
export async function updateCategory(
  categoryId: string,
  payload: {
    name?: string;
    description?: string | null;
    isActive?: boolean;
  },
) {
  return apiClient<ReferenceManagementItem>(
    `/admin/categories/${encodeURIComponent(categoryId)}`,
    {
      method: 'PATCH',
      body: JSON.stringify(payload),
    },
  );
}

// Requires backend DELETE endpoint.
export async function deleteCategory(categoryId: string) {
  return apiClient<unknown>(
    `/admin/categories/${encodeURIComponent(categoryId)}`,
    {
      method: 'DELETE',
    },
  );
}

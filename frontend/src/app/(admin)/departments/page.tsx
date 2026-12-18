'use client';

import { ReferenceCatalog } from '@/components/admin/ReferenceCatalog';
import {
  createDepartment,
  listAdminDepartments,
  updateDepartment,
} from '@/lib/admin';

export default function DepartmentsPage() {
  return (
    <ReferenceCatalog
      title="Departments"
      description="View and manage university departments."
      loadItems={listAdminDepartments}
      createItem={createDepartment}
      updateItem={updateDepartment}
      managementLabel="department"
    />
  );
}
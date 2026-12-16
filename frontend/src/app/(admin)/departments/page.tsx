'use client';

import { ReferenceCatalog } from '@/components/admin/ReferenceCatalog';
import { getDepartments } from '@/lib/auth';

export default function DepartmentsPage() {
  return (
    <ReferenceCatalog
      title="Departments"
      description="View departments currently available for student case submissions."
      loadItems={getDepartments}
      emptyMessage="No active departments are available."
      readOnlyMessage="This page lists active departments only. Creating, editing, and changing department status require administrator APIs that are not available yet."
    />
  );
}

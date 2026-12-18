
'use client';

import { ReferenceCatalog } from '@/components/admin/ReferenceCatalog';
import { listAdminCategories, updateCategory } from '@/lib/admin';

export default function GrievanceCategoriesPage() {
  return (
    <ReferenceCatalog
      title="Grievance Categories"
      description="View and manage grievance category descriptions and active status."
      loadItems={listAdminCategories}
      updateItem={(id, payload) =>
        updateCategory(id, {
          description: payload.description,
          isActive: payload.isActive,
        })
      }
      managementLabel="category"
      editableName={false}
    />
  );
}

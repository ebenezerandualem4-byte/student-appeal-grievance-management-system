'use client';

import { ReferenceCatalog } from '@/components/admin/ReferenceCatalog';
import { getGrievanceCategories } from '@/lib/cases';

export default function GrievanceCategoriesPage() {
  return (
    <ReferenceCatalog
      title="Grievance Categories"
      description="View the active grievance categories available to students."
      loadItems={getGrievanceCategories}
      emptyMessage="No active grievance categories are available."
      readOnlyMessage="This page is read-only. Adding, editing, and changing category status require administrator APIs that are not available yet."
    />
  );
}

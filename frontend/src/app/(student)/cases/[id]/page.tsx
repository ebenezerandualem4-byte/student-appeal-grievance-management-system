import type { Metadata } from "next";
import { Suspense } from "react";
import { CaseDetailView } from "@/components/cases/CaseDetailView";
import { Skeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "Case details | DBU Appeals" };

// The ownership check happens in the data layer (getMyCase), never only in the UI:
// a case that is not the student's own looks exactly like a case that does not exist.

// `params` is read inside a Suspense boundary (required when cacheComponents is on).
async function CaseDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <CaseDetailView caseId={id} />;
}

export default function StudentCaseDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <CaseDetail params={params} />
    </Suspense>
  );
}
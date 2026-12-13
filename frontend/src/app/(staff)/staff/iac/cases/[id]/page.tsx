import type { Metadata } from "next";
import { Suspense } from "react";
import { IacCaseReview } from "@/components/iac/IacCaseReview";
import { Skeleton } from "@/components/ui/Skeleton";

export const metadata: Metadata = { title: "IAC case review | DBU Appeals" };

async function IacCase({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <IacCaseReview caseId={id} />;
}

export default function IacCasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<Skeleton className="h-64 w-full" />}>
      <IacCase params={params} />
    </Suspense>
  );
}

import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardView } from "@/components/cases/DashboardView";

export const metadata: Metadata = { title: "My cases | DBU Appeals" };

// FR-28 case status tracking, FR-29 case history
export default function StudentDashboardPage() {
  return (
    // useSearchParams (mock scenarios) needs a Suspense boundary
    <Suspense fallback={null}>
      <DashboardView />
    </Suspense>
  );
}
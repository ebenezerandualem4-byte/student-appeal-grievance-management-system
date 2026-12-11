import type { Metadata } from "next";
import { Suspense } from "react";
import { NewCaseForm } from "@/components/cases/NewCaseForm";

export const metadata: Metadata = { title: "Submit a case | DBU Appeals" };

// FR-05 department, FR-06 category, FR-07 submission, FR-09 case number; BR-03, BR-04
export default function NewCasePage() {
  return (
    // useSearchParams (mock scenarios) needs a Suspense boundary
    <Suspense fallback={null}>
      <NewCaseForm />
    </Suspense>
  );
}
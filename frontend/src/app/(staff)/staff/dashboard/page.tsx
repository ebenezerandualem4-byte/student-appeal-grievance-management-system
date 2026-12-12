import type { Metadata } from "next";

export const metadata: Metadata = { title: "Staff dashboard | DBU Appeals" };

// Placeholder: the real staff screens are built in their own issues.
export default function StaffDashboardPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-slate-900">Staff dashboard</h1>
      <p className="mt-2 text-sm text-slate-600">
        You are logged in. This area is coming soon.
      </p>
    </>
  );
}

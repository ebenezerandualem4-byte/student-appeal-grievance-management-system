import type { Metadata } from "next";

export const metadata: Metadata = { title: "Administrator dashboard | DBU Appeals" };

// Placeholder: the real admin screens are built in their own issues.
export default function AdminDashboardPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-slate-900">Administrator dashboard</h1>
      <p className="mt-2 text-sm text-slate-600">
        You are logged in. This area is coming soon.
      </p>
    </>
  );
}

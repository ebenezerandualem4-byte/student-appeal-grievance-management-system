import type { Metadata } from "next";
import { RegisterForm } from "@/components/auth/RegisterForm";

export const metadata: Metadata = { title: "Create account | DBU Appeals" };

// FR-02 student registration
export default function RegisterPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-slate-900">Create a student account</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">
        Staff accounts are created by the system administrator.
      </p>
      <RegisterForm />
    </>
  );
}
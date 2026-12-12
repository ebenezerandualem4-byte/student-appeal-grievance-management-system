import type { Metadata } from "next";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = { title: "Log in | DBU Appeals" };

// FR-01 login
export default function LoginPage() {
  return (
    <>
      <h1 className="font-heading text-2xl font-bold text-slate-900">Log in</h1>
      <p className="mb-6 mt-1 text-sm text-slate-600">Use the email and password of your account.</p>
      <LoginForm />
    </>
  );
}
"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/hooks/useAuth";
import { describeAuthError } from "@/lib/authErrors";
import { USE_MOCK } from "@/lib/config";
import { validateLogin } from "@/lib/validators/auth";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/mocks/auth";
import { ROLE_LABEL } from "@/lib/roles";
import type { LoginField } from "@/types/auth.types";

export function LoginForm() {
  const { login } = useAuth();
  const registered = useSearchParams().get("registered") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Partial<Record<LoginField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false); // blocks double clicks before React re-renders
  const alertRef = useRef<HTMLDivElement>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;

    const result = validateLogin({ email, password });
    if (!result.ok) {
      setErrors(result.errors);
      setFormError(null);
      document.getElementById(result.errors.email ? "email" : "password")?.focus();
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrors({});
    setFormError(null);
    try {
      await login(result.data);
      // GuestOnly sees the new session and redirects to the role dashboard.
    } catch (err) {
      const { message, fieldErrors } = describeAuthError(err, "login", ["email", "password"]);
      setFormError(message);
      setErrors(fieldErrors);
      setTimeout(() => alertRef.current?.focus(), 0);
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={submitting}>
      {registered && !formError && (
        <Alert tone="success" title="Account created">
          You can now log in with your email and password.
        </Alert>
      )}
      {formError && (
        <Alert ref={alertRef} tone="error">
          {formError}
        </Alert>
      )}

      <Input
        id="email"
        label="Email address"
        type="email"
        autoComplete="username"
        inputMode="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
        disabled={submitting}
      />
      <PasswordInput
        id="password"
        label="Password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        disabled={submitting}
      />

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting && <Spinner />}
        {submitting ? "Logging in…" : "Log in"}
      </Button>

      <p className="text-center text-sm text-slate-700">
        New student?{" "}
        <Link href="/register" className="font-semibold text-brand-600 underline">
          Create an account
        </Link>
      </p>

      {USE_MOCK && (
        <details className="rounded-lg border border-warning-200 bg-warning-50 p-3 text-xs text-warning-900">
          <summary className="cursor-pointer font-semibold">Mock mode: demo accounts</summary>
          <p className="mt-2">
            Password for all: <code>{DEMO_PASSWORD}</code>
          </p>
          <ul className="mt-2 space-y-1">
            {DEMO_ACCOUNTS.map((a) => (
              <li key={a.email}>
                <button
                  type="button"
                  className="underline"
                  onClick={() => {
                    setEmail(a.email);
                    setPassword(DEMO_PASSWORD);
                  }}
                >
                  {a.email}
                </button>{" "}
                ({"note" in a ? a.note : ROLE_LABEL[a.role]})
              </li>
            ))}
          </ul>
        </details>
      )}
    </form>
  );
}
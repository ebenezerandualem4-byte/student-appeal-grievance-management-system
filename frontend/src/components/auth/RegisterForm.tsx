"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert } from "@/components/ui/Alert";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { PasswordInput } from "@/components/ui/PasswordInput";
import { Select } from "@/components/ui/Select";
import { Spinner } from "@/components/ui/Spinner";
import { useAsync } from "@/hooks/useAsync";
import { useAuth } from "@/hooks/useAuth";
import { listDepartments } from "@/lib/authApi";
import { describeAuthError } from "@/lib/authErrors";
import { PASSWORD_HINT, validateRegister } from "@/lib/validators/auth";
import type { RegisterField, RegisterInput } from "@/types/auth.types";

const FIELD_ORDER: RegisterField[] = [
  "studentIdNumber",
  "fullName",
  "email",
  "departmentId",
  "password",
  "confirmPassword",
];
const EMPTY: RegisterInput = {
  studentIdNumber: "",
  fullName: "",
  email: "",
  departmentId: "",
  password: "",
  confirmPassword: "",
};

export function RegisterForm() {
  const { register } = useAuth();
  const router = useRouter();
  const departments = useAsync(listDepartments, "departments");

  const [values, setValues] = useState<RegisterInput>(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<RegisterField, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const alertRef = useRef<HTMLDivElement>(null);

  const set = (field: RegisterField) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    setValues((v) => ({ ...v, [field]: e.target.value }));
    // Clear a field's error as soon as the student edits it.
    setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  };

  const focusFirst = (errs: Partial<Record<RegisterField, string>>) => {
    const first = FIELD_ORDER.find((f) => errs[f]);
    if (first) document.getElementById(first)?.focus();
  };

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submittingRef.current) return;

    const result = validateRegister(values);
    if (!result.ok) {
      setErrors(result.errors);
      setFormError(null);
      focusFirst(result.errors);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrors({});
    setFormError(null);
    try {
      await register({ ...result.data, confirmPassword: values.confirmPassword });
      router.replace("/login?registered=1");
    } catch (err) {
      const { message, fieldErrors } = describeAuthError(err, "register", FIELD_ORDER);
      setFormError(message);
      setErrors(fieldErrors);
      setTimeout(() => (Object.keys(fieldErrors).length ? focusFirst(fieldErrors) : alertRef.current?.focus()), 0);
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  const deptReady = departments.status === "success";

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-5" aria-busy={submitting}>
      {formError && (
        <Alert ref={alertRef} tone="error">
          {formError}
        </Alert>
      )}

      <Input
        id="studentIdNumber"
        label="Student ID number"
        autoComplete="off"
        required
        value={values.studentIdNumber}
        onChange={set("studentIdNumber")}
        error={errors.studentIdNumber}
        disabled={submitting}
      />
      <Input
        id="fullName"
        label="Full name"
        autoComplete="name"
        required
        value={values.fullName}
        onChange={set("fullName")}
        error={errors.fullName}
        disabled={submitting}
      />
      <Input
        id="email"
        label="Email address"
        type="email"
        inputMode="email"
        autoComplete="email"
        required
        value={values.email}
        onChange={set("email")}
        error={errors.email}
        disabled={submitting}
      />

      {departments.status === "error" ? (
        <Alert tone="error" title="Could not load departments">
          <button type="button" className="underline" onClick={departments.retry}>
            Try again
          </button>
        </Alert>
      ) : (
        <Select
          id="departmentId"
          label="Department"
          required
          placeholder={deptReady ? "Select your department" : "Loading departments…"}
          options={deptReady ? departments.data.map((d) => ({ value: d.id, label: d.name })) : []}
          value={values.departmentId}
          onChange={set("departmentId")}
          error={errors.departmentId}
          disabled={submitting || !deptReady}
        />
      )}

      <PasswordInput
        id="password"
        label="Password"
        autoComplete="new-password"
        required
        hint={PASSWORD_HINT}
        value={values.password}
        onChange={set("password")}
        error={errors.password}
        disabled={submitting}
      />
      <PasswordInput
        id="confirmPassword"
        label="Confirm password"
        autoComplete="new-password"
        required
        value={values.confirmPassword}
        onChange={set("confirmPassword")}
        error={errors.confirmPassword}
        disabled={submitting}
      />

      <Button type="submit" className="w-full" disabled={submitting}>
        {submitting && <Spinner />}
        {submitting ? "Creating account…" : "Create account"}
      </Button>

      <p className="text-center text-sm text-slate-700">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-brand-600 underline">
          Log in
        </Link>
      </p>
    </form>
  );
}
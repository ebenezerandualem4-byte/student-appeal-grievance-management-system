import Link from "next/link";
import { AlertTriangle, FileSearch, Inbox, SearchX, ShieldAlert } from "lucide-react";
import { Button, buttonClasses } from "@/components/ui/Button";

function StateBox({
  icon,
  title,
  description,
  children,
  role,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
  role?: "alert" | "status";
}) {
  return (
    <div
      role={role}
      className="flex flex-col items-center px-6 py-12 text-center"
    >
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        {icon}
      </div>
      <h2 className="font-heading text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {children && <div className="mt-5 flex flex-wrap justify-center gap-3">{children}</div>}
    </div>
  );
}

/** The student has not submitted anything yet. */
export function EmptyState({ newCaseHref }: { newCaseHref: string }) {
  return (
    <StateBox
      icon={<Inbox size={24} aria-hidden="true" />}
      title="You have not submitted any cases yet"
      description="When you submit an appeal or grievance, you can follow its progress and read its decisions here."
    >
      <Link href={newCaseHref} className={buttonClasses("primary")}>
        Submit a new case
      </Link>
    </StateBox>
  );
}

/** Filters or search matched nothing. */
export function NoResultsState({ onClear }: { onClear: () => void }) {
  return (
    <StateBox
      role="status"
      icon={<SearchX size={24} aria-hidden="true" />}
      title="No cases match your search"
      description="Try a different case number or category, or clear the filters to see all your cases."
    >
      <Button variant="secondary" onClick={onClear}>
        Clear filters
      </Button>
    </StateBox>
  );
}

export function ErrorState({
  message,
  onRetry,
}: {
  message?: string;
  onRetry: () => void;
}) {
  return (
    <StateBox
      role="alert"
      icon={<AlertTriangle size={24} aria-hidden="true" />}
      title="Something went wrong"
      description={message ?? "We could not load this information. Please try again."}
    >
      <Button variant="secondary" onClick={onRetry}>
        Try again
      </Button>
    </StateBox>
  );
}

/** Shown for a case that does not exist OR belongs to someone else (same message on purpose). */
export function CaseNotFoundState({ backHref }: { backHref: string }) {
  return (
    <StateBox
      role="alert"
      icon={<FileSearch size={24} aria-hidden="true" />}
      title="Case not found"
      description="This case does not exist, or you do not have permission to view it. You can only open cases that you submitted."
    >
      <Link href={backHref} className={buttonClasses("primary")}>
        Back to my cases
      </Link>
    </StateBox>
  );
}

/** Signed in, but the role does not match this area. (UX only; the API enforces access.) */
export function AccessDeniedState({ homeHref }: { homeHref: string }) {
  return (
    <StateBox
      role="alert"
      icon={<ShieldAlert size={24} aria-hidden="true" />}
      title="You do not have access to this page"
      description="Your account role cannot open this area. Go back to your own dashboard."
    >
      <Link href={homeHref} className={buttonClasses("primary")}>
        Go to my dashboard
      </Link>
    </StateBox>
  );
}
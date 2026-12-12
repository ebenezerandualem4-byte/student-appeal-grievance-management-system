import { forwardRef } from "react";
import { AlertCircle, CheckCircle2, Info, TriangleAlert } from "lucide-react";

type Tone = "error" | "success" | "info" | "warning";

const TONES: Record<Tone, { box: string; icon: typeof Info }> = {
  error: { box: "border-danger-300 bg-danger-50 text-danger-900", icon: AlertCircle },
  success: { box: "border-status-resolved-border bg-status-resolved-bg text-status-resolved-text", icon: CheckCircle2 },
  info: { box: "border-brand-400 bg-brand-50 text-brand-900", icon: Info },
  warning: { box: "border-warning-200 bg-warning-50 text-warning-900", icon: TriangleAlert },
};

/** Errors are announced immediately (role=alert); the rest politely (role=status). */
export const Alert = forwardRef<
  HTMLDivElement,
  { tone?: Tone; title?: string; children?: React.ReactNode; className?: string }
>(function Alert({ tone = "info", title, children, className = "" }, ref) {
  const { box, icon: Icon } = TONES[tone];
  return (
    <div
      ref={ref}
      tabIndex={-1}
      role={tone === "error" ? "alert" : "status"}
      className={`flex gap-3 rounded-lg border px-4 py-3 text-sm focus:outline-none ${box} ${className}`}
    >
      <Icon size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={title ? "mt-0.5" : ""}>{children}</div>}
      </div>
    </div>
  );
});
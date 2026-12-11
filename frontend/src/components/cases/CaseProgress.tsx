import { Check } from "lucide-react";
import { PROGRESS_STEPS } from "@/constants/caseStatus";

/** Where the case is on its journey: Committee, Department, College, VP, President. */
export function CaseProgress({ step, finished }: { step: number; finished: boolean }) {
  return (
    <ol className="grid grid-cols-6 gap-1" aria-label="Case progress">
      {PROGRESS_STEPS.map((label, i) => {
        const done = i < step || (finished && i === step);
        const current = i === step && !finished;
        return (
          <li
            key={label}
            aria-current={current ? "step" : undefined}
            className="flex flex-col items-center text-center"
          >
            <span
              className={`flex h-7 w-7 items-center justify-center rounded-full text-xs font-bold ${
                done
                  ? "bg-brand-solid text-on-brand"
                  : current
                    ? "bg-brand-action text-on-brand ring-4 ring-brand-action/25"
                    : "bg-neutral-200 text-neutral-600"
              }`}
            >
              {done ? <Check size={14} aria-hidden="true" /> : i + 1}
            </span>
            <span
              className={`mt-1.5 text-[11px] leading-tight sm:text-xs ${
                current ? "font-semibold text-neutral-900" : "text-neutral-600"
              }`}
            >
              {label}
              <span className="sr-only">{done ? " (completed)" : current ? " (current step)" : " (not reached)"}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
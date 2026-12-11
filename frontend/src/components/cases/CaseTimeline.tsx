import { StatusBadge } from "@/components/cases/StatusBadge";
import { formatDateTime } from "@/lib/format";
import type { TimelineEvent } from "@/types/case.types";

/** Chronological (oldest first). The newest entry is highlighted as "Latest". */
export function CaseTimeline({ events }: { events: TimelineEvent[] }) {
  if (events.length === 0) {
    return <p className="text-sm text-neutral-600">No activity has been recorded yet.</p>;
  }

  return (
    <ol className="relative">
      {events.map((event, i) => {
        const isLatest = i === events.length - 1;
        return (
          <li key={event.id} className="relative flex gap-4 pb-6 last:pb-0">
            {!isLatest && (
              <span
                aria-hidden="true"
                className="absolute bottom-0 left-[7px] top-6 w-0.5 bg-neutral-300"
              />
            )}
            <span
              aria-hidden="true"
              className={`relative mt-1 h-4 w-4 shrink-0 rounded-full border-2 ${
                isLatest ? "border-brand-action bg-brand-action" : "border-brand-600 bg-surface"
              }`}
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold text-neutral-900">{event.title}</h3>
                {isLatest && (
                  <span className="rounded bg-brand-action/20 px-1.5 py-0.5 text-[11px] font-semibold text-brand-action-hover">
                    Latest
                  </span>
                )}
              </div>
              <time dateTime={event.date} className="block text-xs text-neutral-600">
                {formatDateTime(event.date)}
              </time>
              {event.description && <p className="mt-1 text-sm text-neutral-700">{event.description}</p>}
              {event.status && (
                <div className="mt-2">
                  <StatusBadge status={event.status} />
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
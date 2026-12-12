"use client";

import { useEffect, useId, useRef } from "react";

/**
 * Accessible modal on the native <dialog>: focus is trapped, the page behind is inert and
 * Escape closes it. With dismissible=false (e.g. "session expired") Escape and backdrop clicks do nothing.
 */
export function Modal({
  open,
  onClose,
  title,
  children,
  actions,
  dismissible = true,
}: {
  open: boolean;
  onClose?: () => void;
  title: string;
  children: React.ReactNode;
  actions: React.ReactNode;
  dismissible?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault(); // we control closing through `open`
        if (dismissible) onClose?.();
      }}
      onClick={(e) => {
        if (dismissible && e.target === ref.current) onClose?.();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-xl bg-surface p-0 text-neutral-900 shadow-xl backdrop:bg-slate-900/60"
    >
      {open && (
        <div className="p-6">
          <h2 id={titleId} className="font-heading text-lg font-bold text-slate-900">
            {title}
          </h2>
          <div className="mt-2 text-sm text-slate-700">{children}</div>
          <div className="mt-6 flex flex-wrap justify-end gap-3">{actions}</div>
        </div>
      )}
    </dialog>
  );
}
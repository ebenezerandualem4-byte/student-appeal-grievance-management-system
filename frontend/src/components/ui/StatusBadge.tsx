import React from 'react';
import { formatStatus, getStatusTone, type StatusTone } from '@/lib/caseDisplay';

export interface StatusBadgeProps {
  status: string;
  label?: string;
  tone?: StatusTone;
  size?: 'sm' | 'md';
  showDot?: boolean;
  className?: string;
}

const toneClasses: Record<StatusTone, { badge: string; dot: string }> = {
  info: {
    badge: 'bg-[var(--status-info-bg)] text-[var(--status-info-fg)] ring-1 ring-inset ring-[var(--status-info-fg)]/20',
    dot: 'bg-[var(--status-info-fg)]',
  },
  warning: {
    badge: 'bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)] ring-1 ring-inset ring-[var(--status-warning-fg)]/25',
    dot: 'bg-[var(--status-warning-fg)]',
  },
  success: {
    badge: 'bg-[var(--status-success-bg)] text-[var(--status-success-fg)] ring-1 ring-inset ring-[var(--status-success-fg)]/25',
    dot: 'bg-[var(--status-success-fg)]',
  },
  neutral: {
    badge: 'bg-slate-100 text-slate-700 ring-1 ring-inset ring-slate-300',
    dot: 'bg-slate-500',
  },
};

const sizeClasses: Record<NonNullable<StatusBadgeProps['size']>, string> = {
  sm: 'px-2.5 py-1 text-xs gap-1.5',
  md: 'px-3 py-1.5 text-sm gap-2',
};

/**
 * Color-coded semantic status badge that adapts cleanly to light and dark themes.
 */
export function StatusBadge({
  status,
  label,
  tone,
  size = 'sm',
  showDot = true,
  className = '',
}: StatusBadgeProps) {
  const resolvedTone = tone ?? getStatusTone(status);
  const styles = toneClasses[resolvedTone];

  return (
    <span
      className={`inline-flex shrink-0 items-center whitespace-nowrap rounded-full font-semibold leading-none ${styles.badge} ${sizeClasses[size]} ${className}`}
    >
      {showDot && (
        <span
          aria-hidden="true"
          className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot}`}
        />
      )}
      {label ?? formatStatus(status)}
    </span>
  );
}

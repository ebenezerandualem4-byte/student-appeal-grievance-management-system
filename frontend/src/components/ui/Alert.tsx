import React from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from 'lucide-react';

export interface AlertProps {
  variant?: 'info' | 'success' | 'warning' | 'error';
  title?: string;
  children: React.ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const variantConfig: Record<
  NonNullable<AlertProps['variant']>,
  { container: string; icon: React.ComponentType<{ className?: string }> }
> = {
  info: {
    container: 'sagms-alert-info',
    icon: Info,
  },
  success: {
    container: 'sagms-alert-success',
    icon: CheckCircle2,
  },
  warning: {
    container: 'sagms-alert-warning',
    icon: AlertTriangle,
  },
  error: {
    container: 'sagms-alert-error',
    icon: AlertCircle,
  },
};

/**
 * Accessible alert banner for status, validation, success, and server errors.
 */
export function Alert({
  variant = 'info',
  title,
  children,
  onDismiss,
  className = '',
}: AlertProps) {
  const { container, icon: Icon } = variantConfig[variant];

  return (
    <div
      role="alert"
      className={`flex items-start gap-3 rounded-xl border p-4 text-sm leading-5 ${container} ${className}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        {title && <p className="font-semibold">{title}</p>}
        <div className={title ? 'mt-0.5 break-words' : 'break-words'}>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg opacity-70 transition-opacity hover:bg-black/5 hover:opacity-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

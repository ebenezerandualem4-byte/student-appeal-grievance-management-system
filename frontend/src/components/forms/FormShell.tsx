import React from 'react';
import { Alert } from '@/components/ui/Alert';

export interface FormShellProps
  extends React.FormHTMLAttributes<HTMLFormElement> {
  serverError?: string | null;
  successMessage?: string | null;
  onDismissError?: () => void;
  onDismissSuccess?: () => void;
  children: React.ReactNode;
}

/**
 * Reusable form wrapper that consistently renders server-level error and success banners.
 */
export function FormShell({
  serverError,
  successMessage,
  onDismissError,
  onDismissSuccess,
  children,
  className = '',
  noValidate = true,
  ...props
}: FormShellProps) {
  return (
    <form
      noValidate={noValidate}
      className={`flex flex-col gap-4 ${className}`}
      {...props}
    >
      {serverError && (
        <Alert
          variant="error"
          title="Unable to proceed"
          onDismiss={onDismissError}
        >
          {serverError}
        </Alert>
      )}

      {successMessage && (
        <Alert
          variant="success"
          title="Success"
          onDismiss={onDismissSuccess}
        >
          {successMessage}
        </Alert>
      )}

      {children}
    </form>
  );
}

import React from 'react';
import { Loader2 } from 'lucide-react';

export interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  label?: string;
}

const spinnerSizes: Record<NonNullable<SpinnerProps['size']>, string> = {
  sm: 'h-4 w-4',
  md: 'h-6 w-6',
  lg: 'h-8 w-8',
};

export function Spinner({
  size = 'md',
  className = '',
  label = 'Loading',
}: SpinnerProps) {
  return (
    <span role="status" aria-label={label} className="inline-flex items-center">
      <Loader2
        className={`animate-spin text-brand-600 ${spinnerSizes[size]} ${className}`}
        aria-hidden="true"
      />
      <span className="sr-only">{label}</span>
    </span>
  );
}

export interface LoadingScreenProps {
  message?: string;
  fullPage?: boolean;
}

/**
 * Centered loading state for route transitions, auth checks, or data fetches.
 */
export function LoadingScreen({
  message = 'Loading...',
  fullPage = false,
}: LoadingScreenProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center gap-3 text-slate-600 ${
        fullPage ? 'min-h-[60vh]' : 'py-12'
      }`}
    >
      <Spinner size="lg" label={message} />
      <p className="text-sm font-medium">{message}</p>
    </div>
  );
}

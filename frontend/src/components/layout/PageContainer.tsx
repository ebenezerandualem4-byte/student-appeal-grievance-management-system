import React from 'react';
import { Breadcrumbs, type BreadcrumbItem } from '@/components/ui/Breadcrumbs';

export interface PageContainerProps {
  children: React.ReactNode;
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  breadcrumbs?: BreadcrumbItem[];
  maxWidth?: 'sm' | 'md' | 'lg' | 'xl' | '2xl' | 'full';
  className?: string;
}

const maxWidthClasses: Record<NonNullable<PageContainerProps['maxWidth']>, string> = {
  sm: 'max-w-2xl',
  md: 'max-w-4xl',
  lg: 'max-w-6xl',
  xl: 'max-w-7xl',
  '2xl': 'max-w-screen-2xl',
  full: 'max-w-full',
};

/**
 * Shared responsive page container for consistent horizontal gutters,
 * max-width constraints, and optional page header with actions.
 */
export function PageContainer({
  children,
  title,
  description,
  actions,
  breadcrumbs,
  maxWidth = 'xl',
  className = '',
}: PageContainerProps) {
  return (
    <div
      className={`mx-auto w-full px-4 py-8 sm:px-6 sm:py-10 lg:px-8 ${maxWidthClasses[maxWidth]} ${className}`}
    >
      {breadcrumbs && <Breadcrumbs items={breadcrumbs} />}
      {(title || description || actions) && (
        <header className="mb-8 flex flex-col gap-4 border-b border-slate-200 pb-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            {title && (
              <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
                {title}
              </h1>
            )}
            {description && (
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">{description}</p>
            )}
          </div>
          {actions && (
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {actions}
            </div>
          )}
        </header>
      )}
      {children}
    </div>
  );
}

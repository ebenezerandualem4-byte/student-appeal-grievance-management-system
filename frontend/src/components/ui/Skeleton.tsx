import React from 'react';

function SkeletonBlock({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`animate-pulse rounded-md bg-slate-200 ${className}`}
    />
  );
}

export function PageLoadingSkeleton({ label }: { label: string }) {
  return (
    <div
      role="status"
      aria-label={label}
      aria-busy="true"
      className="mx-auto min-h-[60vh] w-full max-w-screen-2xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8"
    >
      <span className="sr-only">{label}</span>
      <div className="mb-8 border-b border-slate-200 pb-5">
        <SkeletonBlock className="h-9 w-2/3 max-w-sm" />
        <SkeletonBlock className="mt-3 h-4 w-full max-w-lg" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
            <SkeletonBlock className="h-4 w-2/3" />
            <SkeletonBlock className="mt-4 h-8 w-1/3" />
          </div>
        ))}
      </div>
      <SkeletonBlock className="mt-5 h-16 w-full rounded-xl" />
      <div className="mt-8 grid gap-3">
        {Array.from({ length: 3 }, (_, index) => (
          <div key={index} className="rounded-xl border border-slate-200 bg-surface p-4">
            <SkeletonBlock className="h-4 w-1/4" />
            <SkeletonBlock className="mt-3 h-4 w-3/4" />
            <SkeletonBlock className="mt-3 h-3 w-1/2" />
          </div>
        ))}
      </div>
    </div>
  );
}

export function DashboardCasesSkeleton() {
  return (
    <div role="status" aria-label="Loading recent cases" aria-busy="true" className="grid gap-3">
      <span className="sr-only">Loading recent cases</span>
      {Array.from({ length: 3 }, (_, index) => (
        <div key={index} className="rounded-xl border border-slate-200 bg-surface p-4">
          <SkeletonBlock className="h-3 w-28" />
          <SkeletonBlock className="mt-3 h-4 w-3/4" />
          <SkeletonBlock className="mt-3 h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export function StudentCasesSkeleton() {
  return (
    <div role="status" aria-label="Loading your cases" aria-busy="true">
      <span className="sr-only">Loading your cases</span>
      <div className="mb-5 grid gap-3 sm:grid-cols-[1fr_220px]">
        <SkeletonBlock className="h-11 rounded-xl" />
        <SkeletonBlock className="h-11 rounded-xl" />
      </div>
      <div className="grid gap-3">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="rounded-xl border border-slate-200 bg-surface p-4 sm:flex sm:items-center sm:justify-between sm:gap-5">
            <div className="min-w-0 flex-1">
              <SkeletonBlock className="h-3 w-28" />
              <SkeletonBlock className="mt-3 h-4 w-3/4" />
              <SkeletonBlock className="mt-3 h-3 w-full max-w-sm" />
            </div>
            <div className="mt-4 flex items-center justify-between gap-3 sm:mt-0 sm:flex-col sm:items-end">
              <SkeletonBlock className="h-6 w-28 rounded-full" />
              <SkeletonBlock className="h-9 w-9 rounded-lg" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function StudentCaseDetailSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading case details"
      aria-busy="true"
      className="grid gap-4 sm:gap-6 md:grid-cols-[minmax(0,1fr)_280px]"
    >
      <span className="sr-only">Loading case details</span>
      <div className="grid min-w-0 gap-6">
        <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <SkeletonBlock className="h-4 w-32" />
          <SkeletonBlock className="mt-3 h-7 w-36 rounded-full" />
          <SkeletonBlock className="mt-5 h-6 w-3/4" />
          <SkeletonBlock className="mt-3 h-4 w-full" />
          <SkeletonBlock className="mt-2 h-4 w-5/6" />
          <SkeletonBlock className="mt-2 h-4 w-2/3" />
        </section>
        <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <SkeletonBlock className="h-6 w-40" />
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="mt-5 flex gap-3">
              <SkeletonBlock className="h-4 w-4 shrink-0 rounded-full" />
              <div className="min-w-0 flex-1">
                <SkeletonBlock className="h-4 w-full max-w-md" />
                <SkeletonBlock className="mt-2 h-3 w-40" />
              </div>
            </div>
          ))}
        </section>
      </div>
      <aside className="grid content-start gap-4">
        <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <SkeletonBlock className="h-5 w-36" />
          {Array.from({ length: 5 }, (_, index) => (
            <div key={index} className="mt-4">
              <SkeletonBlock className="h-3 w-20" />
              <SkeletonBlock className="mt-2 h-4 w-3/4" />
            </div>
          ))}
        </section>
        <section className="rounded-xl border border-slate-200 bg-surface p-4 sm:p-5">
          <SkeletonBlock className="h-5 w-40" />
          <SkeletonBlock className="mt-4 h-11 w-full rounded-lg" />
          <SkeletonBlock className="mt-2 h-11 w-full rounded-lg" />
        </section>
      </aside>
    </div>
  );
}

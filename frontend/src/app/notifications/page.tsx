
'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  Bell,
  CheckCircle2,
  Clock,
  FileText,
  RefreshCw,
} from 'lucide-react';

import { PageContainer } from '@/components/layout/PageContainer';
import { Alert, PageLoadingSkeleton } from '@/components/ui';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/hooks/useNotifications';
import type { RoleName } from '@/types/auth';

function formatDate(value: string) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);
}

function getCasePath(role: RoleName, caseId: string) {
  const encodedId = encodeURIComponent(caseId);

  switch (role) {
    case 'STUDENT':
      return `/cases/${encodedId}`;

    case 'INITIAL_APPEAL_COMMITTEE':
      return `/iac/cases/${encodedId}`;

    case 'DEPARTMENT':
      return `/department/cases/${encodedId}`;

    case 'COLLEGE':
    case 'ACADEMIC_VICE_PRESIDENT':
    case 'PRESIDENT':
      return `/authority/cases/${encodedId}`;

    case 'SYSTEM_ADMIN':
    default:
      return null;
  }
}

export default function NotificationsPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();

  const {
    notifications,
    unreadCount,
    pagination,
    isLoading,
    error,
    refresh,
    markRead,
  } = useNotifications();

  const [page, setPage] = useState(1);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (isAuthLoading) return;

    if (!user) {
      router.replace('/login');
    }
  }, [isAuthLoading, router, user]);

  useEffect(() => {
    if (!isAuthLoading && user) {
      void refresh(page);
    }
  }, [isAuthLoading, page, refresh, user]);

  const handleMarkAsRead = async (notificationId: string) => {
    setActionError(null);

    try {
      await markRead(notificationId);
    } catch {
      setActionError(
        'Unable to mark this notification as read. Please try again.',
      );
    }
  };

  if (isAuthLoading || !user) {
    return <PageLoadingSkeleton label="Verifying your session" />;
  }

  return (
    <PageContainer
      title="Notifications"
      description="Stay informed about important updates concerning your account and cases."
      maxWidth="2xl"
    >
      <div className="mb-5 grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-surface p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <Bell className="h-5 w-5" aria-hidden="true" />
          </span>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Total notifications
            </p>
            <p className="text-xl font-bold text-slate-900">
              {pagination?.total ?? notifications.length}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-surface p-4">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>

          <div>
            <p className="text-xs font-medium text-slate-500">
              Unread notifications
            </p>
            <p className="text-xl font-bold text-slate-900">
              {unreadCount}
            </p>
          </div>
        </div>
      </div>

      {actionError && (
        <div className="mb-4">
          <Alert variant="error" title="Action unsuccessful">
            {actionError}
          </Alert>
        </div>
      )}

      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="text-base font-bold text-slate-900">
          Recent updates
        </h2>

        <button
          type="button"
          onClick={() => void refresh(page)}
          disabled={isLoading}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </button>
      </div>

      {isLoading && notifications.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-surface p-8 text-center">
          <RefreshCw className="mx-auto h-7 w-7 animate-spin text-brand-600" />
          <p className="mt-3 text-sm text-slate-500">
            Loading your notifications...
          </p>
        </div>
      ) : error ? (
        <Alert variant="error" title="Unable to load notifications">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>

            <button
              type="button"
              className="font-semibold underline"
              onClick={() => void refresh(page)}
            >
              Retry
            </button>
          </div>
        </Alert>
      ) : notifications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-10 text-center">
          <Bell
            className="mx-auto h-9 w-9 text-slate-400"
            aria-hidden="true"
          />

          <p className="mt-3 font-semibold text-slate-800">
            No notifications yet
          </p>

          <p className="mt-1 text-sm text-slate-500">
            Important updates will appear here when they are available.
          </p>
        </div>
      ) : (
        <div className="grid gap-3">
          {notifications.map((notification) => {
            const casePath = notification.case?.id
              ? getCasePath(user.role, notification.case.id)
              : null;

            return (
              <article
                key={notification.id}
                className={`rounded-xl border bg-surface p-4 transition-colors ${
                  notification.isRead
                    ? 'border-slate-200'
                    : 'border-brand-300 bg-brand-50/30'
                }`}
              >
                <div className="flex items-start gap-3">
                  <span
                    className={`mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      notification.isRead
                        ? 'bg-slate-100 text-slate-500'
                        : 'bg-brand-100 text-brand-700'
                    }`}
                  >
                    {notification.isRead ? (
                      <CheckCircle2
                        className="h-5 w-5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Bell className="h-5 w-5" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900">
                        {notification.title}
                      </h3>

                      {!notification.isRead && (
                        <span className="rounded-full bg-brand-100 px-2.5 py-1 text-[11px] font-bold text-brand-700">
                          Unread
                        </span>
                      )}
                    </div>

                    <p className="mt-2 break-words text-sm leading-6 text-slate-600">
                      {notification.message}
                    </p>

                    {notification.case?.caseNumber && (
                      <p className="mt-2 flex items-center gap-2 text-xs font-semibold text-brand-700">
                        <FileText
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                        Case: {notification.case.caseNumber}
                      </p>
                    )}

                    <p className="mt-2 text-xs text-slate-500">
                      {formatDate(notification.createdAt)}
                    </p>

                    <div className="mt-3 flex flex-wrap items-center gap-4">
                      {casePath && (
                        <Link
                          href={casePath}
                          onClick={() => {
                            if (!notification.isRead) {
                              void handleMarkAsRead(notification.id);
                            }
                          }}
                          className="text-sm font-semibold text-brand-700 underline hover:text-brand-900"
                        >
                          View case
                        </Link>
                      )}

                      {!notification.isRead && (
                        <button
                          type="button"
                          onClick={() =>
                            void handleMarkAsRead(notification.id)
                          }
                          className="text-sm font-semibold text-slate-600 underline hover:text-slate-900"
                        >
                          Mark as read
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <div className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={page <= 1 || isLoading}
            onClick={() => setPage((value) => value - 1)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            Previous
          </button>

          <span className="text-sm text-slate-500">
            Page {pagination.page} of {pagination.totalPages}
          </span>

          <button
            type="button"
            disabled={page >= pagination.totalPages || isLoading}
            onClick={() => setPage((value) => value + 1)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold disabled:opacity-50"
          >
            Next
          </button>
        </div>
      )}
    </PageContainer>
  );
}

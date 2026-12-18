
'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
  Bell,
  CheckCheck,
  LoaderCircle,
  RefreshCw,
} from 'lucide-react';

import { useNotifications } from '@/hooks/useNotifications';
import { useAuth } from '@/hooks/useAuth';
import type { RoleName } from '@/types/auth';

function getCasePath(role: RoleName, caseId: string): string | null {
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

function formatDate(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 'Date unavailable';
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);

  const { user } = useAuth();

  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    refresh,
    markRead,
  } = useNotifications();

  const handleNotificationClick = async (notificationId: string) => {
    try {
      await markRead(notificationId);
    } catch {
      // The hook already provides a user-facing error.
    }

    setIsOpen(false);
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((current) => !current)}
        aria-label={
          unreadCount > 0
            ? `Notifications, ${unreadCount} unread`
            : 'Notifications'
        }
        aria-expanded={isOpen}
        aria-haspopup="dialog"
        className="relative inline-flex h-11 w-11 items-center justify-center rounded-xl text-on-brand transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <Bell className="h-5 w-5" aria-hidden="true" />

        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          className="absolute right-0 z-50 mt-3 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-border bg-surface shadow-xl"
          role="dialog"
          aria-label="Notifications"
        >
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <h2 className="text-sm font-bold text-foreground">
                Notifications
              </h2>

              <p className="mt-0.5 text-xs text-muted-foreground">
                {unreadCount} unread
              </p>
            </div>

            <button
              type="button"
              onClick={() => void refresh()}
              disabled={isLoading}
              aria-label="Refresh notifications"
              className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw
                className={`h-4 w-4 ${
                  isLoading ? 'animate-spin' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          </div>

          {error && (
            <div className="px-4 py-3" role="alert">
              <p className="text-sm text-red-600">{error}</p>

              <button
                type="button"
                onClick={() => void refresh()}
                disabled={isLoading}
                className="mt-2 text-xs font-semibold text-primary underline disabled:opacity-50"
              >
                Try again
              </button>
            </div>
          )}

          {isLoading && notifications.length === 0 && (
            <div className="flex items-center justify-center gap-2 px-4 py-8 text-sm text-muted-foreground">
              <LoaderCircle
                className="h-4 w-4 animate-spin"
                aria-hidden="true"
              />
              Loading notifications...
            </div>
          )}

          {!isLoading && !error && notifications.length === 0 && (
            <div className="px-4 py-8 text-center">
              <Bell
                className="mx-auto h-8 w-8 text-muted-foreground"
                aria-hidden="true"
              />

              <p className="mt-3 text-sm font-semibold text-foreground">
                No notifications yet
              </p>

              <p className="mt-1 text-xs text-muted-foreground">
                Important updates about your cases will appear here.
              </p>
            </div>
          )}

          {notifications.length > 0 && (
            <ul className="max-h-96 divide-y divide-border overflow-y-auto">
              {notifications.slice(0, 5).map((notification) => {
                const casePath =
                  user && notification.case?.id
                    ? getCasePath(user.role, notification.case.id)
                    : null;

                const content = (
                  <div
                    className={`px-4 py-3 transition-colors hover:bg-muted ${
                      notification.isRead ? '' : 'bg-primary/5'
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      {!notification.isRead && (
                        <span
                          className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary"
                          aria-label="Unread"
                        />
                      )}

                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold text-foreground">
                          {notification.title}
                        </p>

                        <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                          {notification.message}
                        </p>

                        {notification.case?.caseNumber && (
                          <p className="mt-2 text-xs font-medium text-primary">
                            Case: {notification.case.caseNumber}
                          </p>
                        )}

                        <p className="mt-1 text-[11px] text-muted-foreground">
                          {formatDate(notification.createdAt)}
                        </p>
                      </div>
                    </div>
                  </div>
                );

                return (
                  <li key={notification.id}>
                    {casePath ? (
                      <Link
                        href={casePath}
                        onClick={() =>
                          void handleNotificationClick(notification.id)
                        }
                        className="block focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {content}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() =>
                          void handleNotificationClick(notification.id)
                        }
                        className="block w-full text-left focus-visible:outline-2 focus-visible:outline-primary"
                      >
                        {content}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <div className="border-t border-border px-4 py-3">
            <Link
              href="/notifications"
              onClick={() => setIsOpen(false)}
              className="flex items-center justify-center gap-2 text-sm font-semibold text-primary hover:underline"
            >
              <CheckCheck className="h-4 w-4" aria-hidden="true" />
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

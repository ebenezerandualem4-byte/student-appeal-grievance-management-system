
'use client';

import Link from 'next/link';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { NotificationItem } from './NotificationItem';
import { Button } from '@/components/ui';
import { notificationsArePreview } from '@/lib/notifications';
import type { Notification } from '@/types/notification';

interface NotificationDropdownProps {
  notifications: Notification[];
  unreadCount: number;
  isLoading: boolean;
  error: string | null;
  onMarkAsRead: (notificationId: string) => void;
  onMarkAllAsRead: () => void;
  onRetry: () => void;
  onClose: () => void;
}

export function NotificationDropdown({
  notifications,
  unreadCount,
  isLoading,
  error,
  onMarkAsRead,
  onMarkAllAsRead,
  onRetry,
  onClose,
}: NotificationDropdownProps) {
  return (
    <section
      id="notifications-dropdown"
      aria-label="Notifications"
      className="absolute right-0 top-full z-50 mt-3 flex w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-96"
    >
      {notificationsArePreview && (
        <p
          role="note"
          className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs leading-5 text-amber-900"
        >
          Preview data only; live notification APIs are not available yet.
        </p>
      )}
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 p-4">
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Notifications
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            {unreadCount === 0
              ? 'You are all caught up'
              : `${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`}
          </p>
        </div>

        {unreadCount > 0 && !isLoading && !error && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onMarkAllAsRead}
            className="shrink-0 text-brand-700"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Mark all read
          </Button>
        )}
      </div>

      <div className="max-h-[min(28rem,65vh)] overflow-y-auto">
        {isLoading ? (
          <div
            className="flex flex-col items-center justify-center gap-3 p-10 text-center"
            role="status"
          >
            <RefreshCw
              className="h-6 w-6 animate-spin text-brand-600"
              aria-hidden="true"
            />
            <p className="text-sm text-slate-500">
              Loading notifications...
            </p>
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-col items-center gap-3 p-8 text-center">
            <p className="text-sm text-red-600">{error}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={onRetry}
            >
              Try again
            </Button>
          </div>
        ) : notifications.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 p-10 text-center">
            <Bell
              className="h-9 w-9 text-slate-300"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-slate-700">
              No notifications yet
            </p>
            <p className="text-xs text-slate-500">
              Updates about your grievance cases will appear here.
            </p>
          </div>
        ) : (
          notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onMarkAsRead={onMarkAsRead}
              onNavigate={onClose}
            />
          ))
        )}
      </div>

      <div className="border-t border-slate-100 p-3">
        <Link
          href="/notifications"
          onClick={onClose}
          className="flex min-h-10 items-center justify-center rounded-xl text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        >
          View all notifications
        </Link>
      </div>
    </section>
  );
}

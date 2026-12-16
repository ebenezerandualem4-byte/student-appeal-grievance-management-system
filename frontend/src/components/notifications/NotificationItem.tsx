
import Link from 'next/link';
import { Bell, Check } from 'lucide-react';
import type { Notification } from '@/types/notification';

interface NotificationItemProps {
  notification: Notification;
  onMarkAsRead: (notificationId: string) => void;
  onNavigate?: () => void;
}

function formatNotificationDate(date: string): string {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Date unavailable';
  }

  return new Intl.DateTimeFormat('en', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsedDate);
}

export function NotificationItem({
  notification,
  onMarkAsRead,
  onNavigate,
}: NotificationItemProps) {
  return (
    <article
      className={`flex gap-3 border-b border-slate-100 p-4 transition-colors last:border-b-0 ${
        notification.isRead
          ? 'bg-surface'
          : 'bg-brand-50/50'
      }`}
    >
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${
          notification.isRead
            ? 'bg-slate-100 text-slate-500'
            : 'bg-brand-100 text-brand-700'
        }`}
      >
        <Bell className="h-5 w-5" aria-hidden="true" />
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            {notification.title}
          </h3>

          {!notification.isRead && (
            <span
              className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-600"
              aria-label="Unread notification"
              title="Unread"
            />
          )}
        </div>

        <p className="mt-1 text-sm leading-5 text-slate-600">
          {notification.message}
        </p>

        {notification.caseNumber && (
          <p className="mt-1 text-xs font-medium text-slate-500">
            Case: {notification.caseNumber}
          </p>
        )}

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
          <time
            dateTime={notification.createdAt}
            className="text-xs text-slate-500"
          >
            {formatNotificationDate(notification.createdAt)}
          </time>

          <div className="flex items-center gap-3">
            {notification.caseId && (
              <Link
                href={`/cases/${encodeURIComponent(notification.caseId)}`}
                onClick={onNavigate}
                className="text-xs font-semibold text-brand-700 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
              >
                View case
              </Link>
            )}

            {!notification.isRead && (
              <button
                type="button"
                onClick={() => onMarkAsRead(notification.id)}
                className="inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-brand-700 transition-colors hover:bg-brand-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
                aria-label={`Mark "${notification.title}" as read`}
              >
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                Mark read
              </button>
            )}
          </div>
        </div>
      </div>
    </article>
  );
}

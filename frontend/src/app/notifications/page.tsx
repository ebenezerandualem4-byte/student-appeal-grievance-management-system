
'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Bell, CheckCheck } from 'lucide-react';

import { PageContainer } from '@/components/layout/PageContainer';
import { NotificationItem } from '@/components/notifications/NotificationItem';
import { useAuth } from '@/hooks/useAuth';
import { useNotifications } from '@/hooks/useNotifications';
import { notificationsArePreview } from '@/lib/notifications';

export default function NotificationsPage() {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();

  const {
    notifications,
    unreadCount,
    isLoading,
    error,
    loadNotifications,
    markAsRead,
    markAllAsRead,
  } = useNotifications();

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.replace('/login');
    }
  }, [isAuthLoading, router, user]);

  if (isAuthLoading || !user) {
    return (
      <PageContainer title="Notifications" maxWidth="2xl">
        <div className="rounded-xl border border-slate-200 bg-surface p-8 text-center">
          <p className="text-sm text-slate-500">
            Verifying your session...
          </p>
        </div>
      </PageContainer>
    );
  }

  return (
    <PageContainer
      title="Notifications"
      description="Stay informed about updates and activity related to your cases."
      maxWidth="2xl"
    >
      {notificationsArePreview && (
        <p
          role="note"
          className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
        >
          These are preview notifications stored in memory for development.
          They are not connected to live case events yet.
        </p>
      )}

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-sm text-slate-600">
            {notifications.length} total notification
            {notifications.length === 1 ? '' : 's'}
          </p>
          <p className="mt-1 text-sm font-medium text-brand-700">
            {unreadCount} unread
          </p>
        </div>

        {unreadCount > 0 && !isLoading && !error && (
          <button
            type="button"
            onClick={() => void markAllAsRead()}
            className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-brand-200 px-3 py-2 text-sm font-semibold text-brand-700 transition-colors hover:bg-brand-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
          >
            <CheckCheck className="h-4 w-4" aria-hidden="true" />
            Mark all as read
          </button>
        )}
      </div>

      {isLoading ? (
        <div
          className="rounded-xl border border-slate-200 bg-surface p-10 text-center"
          role="status"
        >
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-brand-600 border-t-transparent" />
          <p className="mt-3 text-sm text-slate-500">
            Loading notifications...
          </p>
        </div>
      ) : error ? (
        <div role="alert" className="rounded-xl border border-red-200 bg-surface p-8 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button
            type="button"
            onClick={() => void loadNotifications()}
            className="mt-4 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Try again
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-10 text-center">
          <Bell
            className="mx-auto h-9 w-9 text-slate-300"
            aria-hidden="true"
          />
          <h2 className="mt-3 font-semibold text-slate-800">
            No notifications yet
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Updates about your cases will appear here.
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-surface">
          {notifications.map((notification) => (
            <NotificationItem
              key={notification.id}
              notification={notification}
              onMarkAsRead={(id) => {
                void markAsRead(id);
              }}
            />
          ))}
        </div>
      )}
    </PageContainer>
  );
}

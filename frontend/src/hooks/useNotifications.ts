
'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationAsRead,
} from '@/lib/notifications';

import { getUserFacingApiError } from '@/lib/apiClient';
import { useAuth } from '@/hooks/useAuth';

import type {
  Notification,
  NotificationPagination,
} from '@/types/notification';

export function useNotifications() {
  const { user, isLoading: isAuthLoading } = useAuth();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const [pagination, setPagination] =
    useState<NotificationPagination | null>(null);

  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendingReadRequests = useRef(new Set<string>());

  const refresh = useCallback(
    async (page = 1) => {
      if (!user) {
        setNotifications([]);
        setUnreadCount(0);
        setPagination(null);
        setError(null);
        return;
      }

      setIsLoading(true);
      setError(null);

      try {
        const [listResult, countResult] = await Promise.all([
          getNotifications(page, 20),
          getUnreadNotificationCount(),
        ]);

        setNotifications(listResult.notifications);
        setPagination(listResult.pagination);
        setUnreadCount(countResult);
      } catch (loadError) {
        setError(
          getUserFacingApiError(
            loadError,
            'Notifications could not be loaded. Please try again.',
          ),
        );
      } finally {
        setIsLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    if (!isAuthLoading) {
      void refresh();
    }
  }, [isAuthLoading, refresh]);

  const markRead = useCallback(
    async (notificationId: string) => {
      const existingNotification = notifications.find(
        (item) => item.id === notificationId,
      );

      if (
        !existingNotification ||
        existingNotification.isRead ||
        pendingReadRequests.current.has(notificationId)
      ) {
        return;
      }

      pendingReadRequests.current.add(notificationId);

      try {
        const updatedNotification =
          await markNotificationAsRead(notificationId);

        setNotifications((current) =>
          current.map((item) =>
            item.id === notificationId
              ? {
                  ...item,
                  ...updatedNotification,
                  case: item.case,
                }
              : item,
          ),
        );

        setUnreadCount((current) => Math.max(0, current - 1));

        setError(null);
      } catch (markError) {
        setError(
          getUserFacingApiError(
            markError,
            'The notification could not be marked as read.',
          ),
        );

        throw markError;
      } finally {
        pendingReadRequests.current.delete(notificationId);
      }
    },
    [notifications],
  );

  return {
    notifications,
    unreadCount,
    pagination,
    isLoading: isAuthLoading || isLoading,
    error,
    refresh,
    markRead,
  };
}

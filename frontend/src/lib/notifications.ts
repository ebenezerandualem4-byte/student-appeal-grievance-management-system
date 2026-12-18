
import { apiClient } from '@/lib/apiClient';
import type {
  Notification,
  NotificationListData,
  UnreadNotificationCountData,
} from '@/types/notification';

export async function getNotifications(
  page = 1,
  limit = 20,
): Promise<NotificationListData> {
  const response = await apiClient<NotificationListData>(
    `/notifications?page=${page}&limit=${limit}`,
  );

  return response.data;
}

export async function getUnreadNotificationCount(): Promise<number> {
  const response = await apiClient<UnreadNotificationCountData>(
    '/notifications/unread-count',
  );

  return response.data.unreadCount;
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<Notification> {
  const response = await apiClient<Notification>(
    `/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: 'PATCH',
    },
  );

  return response.data;
}

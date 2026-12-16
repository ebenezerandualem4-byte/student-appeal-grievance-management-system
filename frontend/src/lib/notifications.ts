
import type {
  Notification,
  NotificationListResult,
} from '@/types/notification';

export const notificationsArePreview = process.env.NODE_ENV !== 'production';

/**
 * TEMPORARY LOCAL DATA
 *
 * Replace this implementation with the agreed backend API
 * when notification endpoints become available.
 *
 * This data exists only in memory and resets on page refresh.
 */
let localNotifications: Notification[] = [
  {
    id: 'local-001',
    title: 'Case status updated',
    message: 'Your grievance case has received a status update.',
    caseId: null,
    caseNumber: null,
    isRead: false,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'local-002',
    title: 'New case activity',
    message: 'There is a new update related to your submitted grievance.',
    caseId: null,
    caseNumber: null,
    isRead: false,
    createdAt: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
  },
  {
    id: 'local-003',
    title: 'Notification example',
    message: 'This is an example of an already-read notification.',
    caseId: null,
    caseNumber: null,
    isRead: true,
    createdAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(),
  },
];

function ensurePreviewNotificationsAvailable(): void {
  if (!notificationsArePreview) {
    throw new Error(
      'Live notifications are unavailable until the backend provides authenticated notification list and read endpoints.',
    );
  }
}

function createNotificationResult(): NotificationListResult {
  const items = localNotifications.map((notification) => ({
    ...notification,
  }));

  return {
    items,
    unreadCount: items.filter((notification) => !notification.isRead).length,
  };
}

/** Returns the current local notification list. */
export async function getNotifications(): Promise<NotificationListResult> {
  ensurePreviewNotificationsAvailable();
  return createNotificationResult();
}

/** Marks one local notification as read. */
export async function markNotificationAsRead(
  notificationId: string,
): Promise<NotificationListResult> {
  ensurePreviewNotificationsAvailable();
  localNotifications = localNotifications.map((notification) =>
    notification.id === notificationId
      ? { ...notification, isRead: true }
      : notification,
  );

  return createNotificationResult();
}

/** Marks all local notifications as read. */
export async function markAllNotificationsAsRead(): Promise<NotificationListResult> {
  ensurePreviewNotificationsAvailable();
  localNotifications = localNotifications.map((notification) => ({
    ...notification,
    isRead: true,
  }));

  return createNotificationResult();
}

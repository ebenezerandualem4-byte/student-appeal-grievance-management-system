
/**
 * Frontend notification model.
 * We will map the backend response to this model
 * after the notification API contract is confirmed.
 */
export interface Notification {
  id: string;
  title: string;
  message: string;
  caseId: string | null;
  caseNumber: string | null;
  isRead: boolean;
  createdAt: string;
}

export interface NotificationListResult {
  items: Notification[];
  unreadCount: number;
}

export interface Notification {
  id: string;
  caseId: string | null;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  case: {
    id: string;
    caseNumber: string;
  } | null;
}

export interface NotificationPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface NotificationListData {
  notifications: Notification[];
  pagination: NotificationPagination;
}

export interface UnreadNotificationCountData {
  unreadCount: number;
}

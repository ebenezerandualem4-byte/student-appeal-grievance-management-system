import { prisma } from '../config/prisma';

export interface CreateNotificationData {
  userId: string;
  caseId?: string;
  title: string;
  message: string;
}

export const notificationModel = {
  create(data: CreateNotificationData) {
    return prisma.notification.create({
      data: {
        userId: data.userId,
        caseId: data.caseId ?? null,
        title: data.title,
        message: data.message,
      },
      select: {
        id: true,
        userId: true,
        caseId: true,
        title: true,
        message: true,
        isRead: true,
        createdAt: true,
      },
    });
  },
};

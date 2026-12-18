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

  async listByUser(userId: string, page: number, limit: number) {
    const [notifications, total] = await prisma.$transaction([
      prisma.notification.findMany({
        where: { userId },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          caseId: true,
          title: true,
          message: true,
          isRead: true,
          createdAt: true,
          case: {
            select: {
              id: true,
              caseNumber: true,
            },
          },
        },
      }),
      prisma.notification.count({
        where: { userId },
      }),
    ]);

    return { notifications, total };
  },

  countUnread(userId: string) {
    return prisma.notification.count({
      where: { userId, isRead: false },
    });
  },

  async markAsRead(userId: string, notificationId: string) {
    const updated = await prisma.notification.updateMany({
      where: {
        id: notificationId,
        userId,
      },
      data: { isRead: true },
    });

    if (updated.count !== 1) {
      return null;
    }

    return prisma.notification.findUnique({
      where: { id: notificationId },
      select: {
        id: true,
        caseId: true,
        title: true,
        message: true,
        isRead: true,
        createdAt: true,
      },
    });
  },
};

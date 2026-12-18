import type { Request, RequestHandler, Response } from 'express';
import { notificationModel } from '../models/notification.model';
import { ApiError } from '../utils/apiError';
import {
  listNotificationsQuerySchema,
  notificationIdParamsSchema,
} from '../validators/notification.validator';

function requireUser(req: Request): { id: string } {
  if (!req.user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  return req.user;
}

export const listNotificationsHandler: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req);
    const { page, limit } = listNotificationsQuerySchema.parse(req.query);
    const { notifications, total } = await notificationModel.listByUser(user.id, page, limit);

    res.status(200).json({
      success: true,
      data: {
        notifications,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const unreadNotificationCountHandler: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req);
    const count = await notificationModel.countUnread(user.id);

    res.status(200).json({
      success: true,
      data: { unreadCount: count },
    });
  } catch (error) {
    next(error);
  }
};

export const markNotificationReadHandler: RequestHandler = async (req, res, next) => {
  try {
    const user = requireUser(req);
    const { id } = notificationIdParamsSchema.parse(req.params);
    const notification = await notificationModel.markAsRead(user.id, id);

    if (!notification) {
      throw new ApiError(
        404,
        'NOTIFICATION_NOT_FOUND',
        'Notification not found',
      );
    }

    res.status(200).json({
      success: true,
      data: notification,
    });
  } catch (error) {
    next(error);
  }
};

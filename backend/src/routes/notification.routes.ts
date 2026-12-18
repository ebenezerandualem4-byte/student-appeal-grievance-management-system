import { Router } from 'express';
import { Permissions } from '../config/permissions';
import {
  listNotificationsHandler,
  markNotificationReadHandler,
  unreadNotificationCountHandler,
} from '../controllers/notification.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorizePermission } from '../middlewares/authorize';

const router = Router();

router.get(
  '/',
  authenticate,
  authorizePermission(Permissions.NOTIFICATION_READ_OWN),
  listNotificationsHandler,
);

router.get(
  '/unread-count',
  authenticate,
  authorizePermission(Permissions.NOTIFICATION_READ_OWN),
  unreadNotificationCountHandler,
);

router.patch(
  '/:id/read',
  authenticate,
  authorizePermission(Permissions.NOTIFICATION_UPDATE_OWN),
  markNotificationReadHandler,
);

export default router;

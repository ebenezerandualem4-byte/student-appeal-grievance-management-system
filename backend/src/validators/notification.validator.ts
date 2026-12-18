import { z } from 'zod';
import { resourceIdParamsSchema } from './common.validator';

export const listNotificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const notificationIdParamsSchema = resourceIdParamsSchema;

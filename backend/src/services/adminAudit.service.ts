import { env } from '../config/env';

export interface AdminAuditEntry {
  actorId: string;
  action: string;
  targetType: 'USER' | 'DEPARTMENT' | 'CATEGORY';
  targetId: string;
  details: Record<string, unknown>;
}

export const adminAuditService = {
  record(entry: AdminAuditEntry): void {
    const payload = {
      ...entry,
      timestamp: new Date().toISOString(),
    };

    if (env.NODE_ENV !== 'test') {
      console.info('[ADMIN_AUDIT]', JSON.stringify(payload));
    }
  },
};

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { AccountStatus, RoleName } from '@prisma/client';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  listByUser: vi.fn(),
  countUnread: vi.fn(),
  markAsRead: vi.fn(),
}));

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: mocks.findById },
}));

vi.mock('../../src/models/notification.model', () => ({
  notificationModel: {
    listByUser: mocks.listByUser,
    countUnread: mocks.countUnread,
    markAsRead: mocks.markAsRead,
  },
}));

process.env.NODE_ENV = 'test';
process.env.PORT = '5000';
process.env.CORS_ORIGIN = 'http://localhost:3000';
process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
process.env.SUPABASE_URL = 'https://example.supabase.co';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
process.env.JWT_ACCESS_SECRET = 'test-access-secret-16chars';
process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

const JWT_SECRET = 'test-access-secret-16chars';
const student = {
  id: 'student-a',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.STUDENT },
};

function cookieFor(userId: string): string[] {
  const token = jwt.sign({ sub: userId, type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
  return [`accessToken=${token}`];
}

let app: Express;

beforeAll(async () => {
  app = (await import('../../src/app')).default;
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.findById.mockResolvedValue(student);
});

describe('Notification center API', () => {
  it('requires authentication to list notifications', async () => {
    const response = await request(app).get('/api/v1/notifications');
    expect(response.status).toBe(401);
  });

  it('lists only the authenticated user notifications with pagination', async () => {
    mocks.listByUser.mockResolvedValue({
      notifications: [{
        id: 'notification-1',
        caseId: 'case-1',
        title: 'Case submitted',
        message: 'Your case SAGMS-2026-0001 has been submitted for review.',
        isRead: false,
        createdAt: new Date('2026-12-18T00:00:00.000Z'),
        case: { id: 'case-1', caseNumber: 'SAGMS-2026-0001' },
      }],
      total: 1,
    });

    const response = await request(app)
      .get('/api/v1/notifications?page=1&limit=20')
      .set('Cookie', cookieFor('student-a'));

    expect(response.status).toBe(200);
    expect(mocks.listByUser).toHaveBeenCalledWith('student-a', 1, 20);
    expect(response.body.data.pagination).toEqual({
      page: 1,
      limit: 20,
      total: 1,
      totalPages: 1,
    });
  });

  it('rejects invalid pagination parameters', async () => {
    const response = await request(app)
      .get('/api/v1/notifications?page=0&limit=101')
      .set('Cookie', cookieFor('student-a'));

    expect(response.status).toBe(400);
  });

  it('returns the unread count only for the authenticated user', async () => {
    mocks.countUnread.mockResolvedValue(2);

    const response = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Cookie', cookieFor('student-a'));

    expect(response.status).toBe(200);
    expect(mocks.countUnread).toHaveBeenCalledWith('student-a');
    expect(response.body.data.unreadCount).toBe(2);
  });

  it('marks an owned notification as read and persists the read state', async () => {
    mocks.markAsRead.mockResolvedValue({
      id: 'notification-1',
      isRead: true,
      title: 'Case submitted',
      message: 'Your case SAGMS-2026-0001 has been submitted for review.',
    });

    const response = await request(app)
      .patch('/api/v1/notifications/notification-1/read')
      .set('Cookie', cookieFor('student-a'));

    expect(response.status).toBe(200);
    expect(mocks.markAsRead).toHaveBeenCalledWith('student-a', 'notification-1');
    expect(response.body.data.isRead).toBe(true);
  });

  it('handles already-read notifications safely', async () => {
    mocks.markAsRead.mockResolvedValue({
      id: 'notification-1',
      isRead: true,
    });

    const response = await request(app)
      .patch('/api/v1/notifications/notification-1/read')
      .set('Cookie', cookieFor('student-a'));

    expect(response.status).toBe(200);
  });

  it('returns 404 without disclosing another users notification', async () => {
    mocks.markAsRead.mockResolvedValue(null);

    const response = await request(app)
      .patch('/api/v1/notifications/notification-b/read')
      .set('Cookie', cookieFor('student-a'));

    expect(response.status).toBe(404);
    expect(mocks.markAsRead).toHaveBeenCalledWith('student-a', 'notification-b');
  });

  it('sanitizes unexpected errors from list, unread-count, and mark-read services', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; API_KEY=private-token';

    mocks.listByUser.mockRejectedValueOnce(new Error(internalError));
    const listResponse = await request(app)
      .get('/api/v1/notifications')
      .set('Cookie', cookieFor('student-a'));
    expectSanitizedInternalServerError(listResponse, internalError);

    mocks.countUnread.mockRejectedValueOnce(new Error(internalError));
    const unreadCountResponse = await request(app)
      .get('/api/v1/notifications/unread-count')
      .set('Cookie', cookieFor('student-a'));
    expectSanitizedInternalServerError(unreadCountResponse, internalError);

    mocks.markAsRead.mockRejectedValueOnce(new Error(internalError));
    const markAsReadResponse = await request(app)
      .patch('/api/v1/notifications/notification-1/read')
      .set('Cookie', cookieFor('student-a'));
    expectSanitizedInternalServerError(markAsReadResponse, internalError);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest';

const mockCreate = vi.hoisted(() => vi.fn());

vi.mock('../../src/models/notification.model', () => ({
  notificationModel: { create: mockCreate },
}));

import {
  createNotificationTemplate,
  NotificationEventType,
  notificationService,
} from '../../src/services/notification.service';

describe('notificationService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('creates a case-submitted notification for the case owner', async () => {
    await notificationService.createCaseSubmittedNotification({
      studentId: 'student-1',
      caseId: 'case-1',
      caseNumber: 'SAGMS-2026-0001',
    });

    expect(mockCreate).toHaveBeenCalledWith({
      userId: 'student-1',
      caseId: 'case-1',
      title: 'Case submitted',
      message: 'Your case SAGMS-2026-0001 has been submitted for review.',
    });
  });

  it('uses supported event templates and excludes sensitive titles and findings', () => {
    for (const eventType of Object.values(NotificationEventType)) {
      const template = createNotificationTemplate(eventType, {
        caseNumber: 'SAGMS-2026-0001',
        departmentName: 'Computer Science',
        authorityLabel: 'College',
      });
      expect(template.message).not.toContain('secret');
      expect(template.message).not.toContain('confidential');
      expect(template.message).not.toContain('recommendation');
    }

    expect(
      createNotificationTemplate(NotificationEventType.CASE_UNDER_INVESTIGATION, {
        caseNumber: 'SAGMS-2026-0001',
      }).message,
    ).not.toContain('findings');
  });

  it('creates transaction-scoped notifications', async () => {
    const tx = {
      notification: { create: vi.fn().mockResolvedValue({}) },
    } as never;

    await notificationService.createCaseEventNotification({
      studentId: 'student-1',
      caseId: 'case-1',
      caseNumber: 'SAGMS-2026-0001',
      eventType: NotificationEventType.CASE_CLOSED,
      tx,
    });

    expect(tx.notification.create).toHaveBeenCalledWith({
      data: {
        userId: 'student-1',
        caseId: 'case-1',
        title: 'Case resolved and closed',
        message: 'Your case SAGMS-2026-0001 has been resolved and closed.',
      },
    });
  });
});

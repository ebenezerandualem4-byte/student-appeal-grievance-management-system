import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { describe, expect, it, vi } from 'vitest';
import { Permissions, hasPermission } from '../../src/config/permissions';

const prismaMock = vi.hoisted(() => ({
  decision: { count: vi.fn() },
  caseEscalation: { count: vi.fn() },
}));

vi.mock('../../src/config/prisma', () => ({ prisma: prismaMock }));

import { canReadCase } from '../../src/services/authorization.service';

describe('SYSTEM_ADMIN case read policy', () => {
  it('does not grant administrators access to case history through generic admin permissions', async () => {
    const admin = {
      id: 'admin-1',
      role: RoleName.SYSTEM_ADMIN,
      departmentId: null,
    };
    const caseRecord = {
      id: 'case-1',
      studentId: 'student-1',
      departmentId: 'department-1',
      currentStatus: CaseStatus.SUBMITTED,
      currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
    };

    expect(hasPermission(admin.role, Permissions.CASE_READ_OWN)).toBe(false);
    expect(hasPermission(admin.role, Permissions.CASE_READ_ASSIGNED)).toBe(false);
    await expect(canReadCase(admin, caseRecord)).resolves.toBe(false);
    expect(prismaMock.decision.count).not.toHaveBeenCalled();
    expect(prismaMock.caseEscalation.count).not.toHaveBeenCalled();
  });
});

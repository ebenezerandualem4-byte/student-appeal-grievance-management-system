import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AccountStatus, RoleName } from '@prisma/client';
import { ApiError } from '../../src/utils/apiError';

const mockFindProfileById = vi.fn();
const mockUpdateProfileById = vi.fn();
const mockAssertActiveDepartment = vi.fn();

vi.mock('../../src/models/user.model', () => ({
  userModel: {
    findProfileById: mockFindProfileById,
    updateProfileById: mockUpdateProfileById,
  },
}));

vi.mock('../../src/services/reference.service', () => ({
  referenceService: {
    assertActiveDepartment: mockAssertActiveDepartment,
  },
}));

describe('userService (Unit)', () => {
  const createdAt = new Date('2026-12-13T00:00:00.000Z');
  const baseDbUser = {
    id: 'student-1',
    studentIdNumber: 'TEST-1001',
    fullName: 'Test Student',
    email: 'student@example.invalid',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-1',
    createdAt,
    role: { name: RoleName.STUDENT },
    department: { id: 'dept-1', name: 'Test Department' },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('getStudentProfile', () => {
    it('returns the mapped student profile without passwordHash or roleId', async () => {
      mockFindProfileById.mockResolvedValue(baseDbUser);

      const { userService } = await import('../../src/services/user.service');
      const result = await userService.getStudentProfile('student-1');

      expect(mockFindProfileById).toHaveBeenCalledWith('student-1');
      expect(result).toEqual({
        id: 'student-1',
        studentIdNumber: 'TEST-1001',
        fullName: 'Test Student',
        email: 'student@example.invalid',
        role: RoleName.STUDENT,
        departmentId: 'dept-1',
        department: { id: 'dept-1', name: 'Test Department' },
        accountStatus: AccountStatus.ACTIVE,
        createdAt,
      });
      expect(result).not.toHaveProperty('passwordHash');
      expect(result).not.toHaveProperty('roleId');
    });

    it('preserves nullable department fields when department is null', async () => {
      mockFindProfileById.mockResolvedValue({
        ...baseDbUser,
        id: 'student-2',
        studentIdNumber: null,
        departmentId: null,
        department: null,
      });

      const { userService } = await import('../../src/services/user.service');
      const result = await userService.getStudentProfile('student-2');

      expect(result.studentIdNumber).toBeNull();
      expect(result.departmentId).toBeNull();
      expect(result.department).toBeNull();
    });

    it('throws 404 USER_NOT_FOUND when the user profile does not exist', async () => {
      mockFindProfileById.mockResolvedValue(null);

      const { userService } = await import('../../src/services/user.service');

      await expect(userService.getStudentProfile('missing-user')).rejects.toMatchObject({
        statusCode: 404,
        code: 'USER_NOT_FOUND',
      } satisfies Partial<ApiError>);
    });
  });

  describe('updateStudentProfile', () => {
    it('updates fullName only without calling assertActiveDepartment', async () => {
      mockFindProfileById.mockResolvedValue(baseDbUser);
      mockUpdateProfileById.mockResolvedValue({
        ...baseDbUser,
        fullName: 'Updated Student',
      });

      const { userService } = await import('../../src/services/user.service');
      const result = await userService.updateStudentProfile('student-1', {
        fullName: 'Updated Student',
      });

      expect(mockAssertActiveDepartment).not.toHaveBeenCalled();
      expect(mockUpdateProfileById).toHaveBeenCalledWith('student-1', {
        fullName: 'Updated Student',
      });
      expect(result.fullName).toBe('Updated Student');
    });

    it('validates active department before updating departmentId', async () => {
      mockFindProfileById.mockResolvedValue(baseDbUser);
      mockAssertActiveDepartment.mockResolvedValue({
        id: 'dept-2',
        name: 'Second Department',
        description: null,
      });
      mockUpdateProfileById.mockResolvedValue({
        ...baseDbUser,
        departmentId: 'dept-2',
        department: { id: 'dept-2', name: 'Second Department' },
      });

      const { userService } = await import('../../src/services/user.service');
      const result = await userService.updateStudentProfile('student-1', {
        departmentId: 'dept-2',
      });

      expect(mockAssertActiveDepartment).toHaveBeenCalledWith('dept-2');
      expect(mockUpdateProfileById).toHaveBeenCalledWith('student-1', {
        departmentId: 'dept-2',
      });
      expect(result.departmentId).toBe('dept-2');
      expect(result.department).toEqual({ id: 'dept-2', name: 'Second Department' });
    });

    it('does not call updateProfileById when assertActiveDepartment rejects', async () => {
      mockFindProfileById.mockResolvedValue(baseDbUser);
      mockAssertActiveDepartment.mockRejectedValue(
        new ApiError(
          400,
          'INVALID_DEPARTMENT',
          'Selected department does not exist or is inactive',
        ),
      );

      const { userService } = await import('../../src/services/user.service');

      await expect(
        userService.updateStudentProfile('student-1', { departmentId: 'dept-inactive' }),
      ).rejects.toMatchObject({
        statusCode: 400,
        code: 'INVALID_DEPARTMENT',
      } satisfies Partial<ApiError>);

      expect(mockUpdateProfileById).not.toHaveBeenCalled();
    });

    it('throws 404 USER_NOT_FOUND when user does not exist', async () => {
      mockFindProfileById.mockResolvedValue(null);

      const { userService } = await import('../../src/services/user.service');

      await expect(
        userService.updateStudentProfile('missing-user', { fullName: 'Updated Name' }),
      ).rejects.toMatchObject({
        statusCode: 404,
        code: 'USER_NOT_FOUND',
      } satisfies Partial<ApiError>);

      expect(mockUpdateProfileById).not.toHaveBeenCalled();
    });
  });
});

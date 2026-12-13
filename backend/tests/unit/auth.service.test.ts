import { describe, it, expect, beforeEach, vi } from 'vitest';
import { AccountStatus, RoleName } from '@prisma/client';
import { ApiError } from '../../src/utils/apiError';

const mockDepartments = [
  { id: 'dept-active', name: 'Active Department', description: 'Active', isActive: true },
  { id: 'dept-inactive', name: 'Inactive Department', description: 'Inactive', isActive: false },
];

const mockCreateStudent = vi.fn(
  async (data: {
    studentIdNumber: string;
    fullName: string;
    email: string;
    passwordHash: string;
    roleId: string;
    departmentId: string;
  }) => ({
    id: 'user-1',
    studentIdNumber: data.studentIdNumber,
    fullName: data.fullName,
    email: data.email,
    passwordHash: data.passwordHash,
    accountStatus: AccountStatus.ACTIVE,
    departmentId: data.departmentId,
    createdAt: new Date('2026-12-13T00:00:00.000Z'),
    role: { name: RoleName.STUDENT },
  }),
);

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    department: {
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return mockDepartments.find((d) => d.id === where.id) ?? null;
      }),
    },
  },
}));

vi.mock('../../src/models/user.model', () => ({
  userModel: {
    findByEmail: vi.fn(async () => null),
    findByStudentIdNumber: vi.fn(async () => null),
    findRoleByName: vi.fn(async () => ({ id: 'role-student', name: RoleName.STUDENT })),
    createStudent: mockCreateStudent,
  },
}));

vi.mock('../../src/utils/password', () => ({
  hashPassword: vi.fn(async () => 'hashed-password'),
  verifyPassword: vi.fn(async () => true),
}));

vi.mock('../../src/utils/jwt', () => ({
  signAccessToken: vi.fn(() => 'mock-access-token'),
  signRefreshToken: vi.fn(() => 'mock-refresh-token'),
  verifyRefreshToken: vi.fn(),
}));

describe('authService.registerStudent active department validation (Unit)', () => {
  const baseInput = {
    studentIdNumber: 'TEST-1001',
    fullName: 'Test Student',
    email: 'test.student@example.invalid',
    departmentId: 'dept-active',
    password: 'StrongPassword123!',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('registers a student when the selected department exists and is active', async () => {
    const { authService } = await import('../../src/services/auth.service');
    const result = await authService.registerStudent(baseInput);

    expect(result.user.departmentId).toBe('dept-active');
    expect(result.user.role).toBe(RoleName.STUDENT);
    expect(mockCreateStudent).toHaveBeenCalledTimes(1);
    expect(mockCreateStudent).toHaveBeenCalledWith(
      expect.objectContaining({ departmentId: 'dept-active' }),
    );
  });

  it('rejects a nonexistent department with 400 INVALID_DEPARTMENT and does not create a student', async () => {
    const { authService } = await import('../../src/services/auth.service');

    await expect(
      authService.registerStudent({ ...baseInput, departmentId: 'missing-dept' }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DEPARTMENT',
      message: 'Selected department does not exist or is inactive',
    } satisfies Partial<ApiError>);

    expect(mockCreateStudent).not.toHaveBeenCalled();
  });

  it('rejects an inactive department with 400 INVALID_DEPARTMENT and does not create a student', async () => {
    const { authService } = await import('../../src/services/auth.service');

    await expect(
      authService.registerStudent({ ...baseInput, departmentId: 'dept-inactive' }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DEPARTMENT',
      message: 'Selected department does not exist or is inactive',
    } satisfies Partial<ApiError>);

    expect(mockCreateStudent).not.toHaveBeenCalled();
  });
});

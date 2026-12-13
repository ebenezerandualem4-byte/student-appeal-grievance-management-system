import { AccountStatus, RoleName } from '@prisma/client';
import { userModel } from '../models/user.model';
import { ApiError } from '../utils/apiError';
import { UpdateProfileInput } from '../validators/user.validator';
import { referenceService } from './reference.service';

export interface StudentProfile {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  role: RoleName;
  departmentId: string | null;
  department: {
    id: string;
    name: string;
  } | null;
  accountStatus: AccountStatus;
  createdAt: Date;
}

function mapProfile(user: {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  accountStatus: AccountStatus;
  departmentId: string | null;
  createdAt: Date;
  role: { name: RoleName };
  department: { id: string; name: string } | null;
}): StudentProfile {
  return {
    id: user.id,
    studentIdNumber: user.studentIdNumber,
    fullName: user.fullName,
    email: user.email,
    role: user.role.name,
    departmentId: user.departmentId,
    department: user.department
      ? {
          id: user.department.id,
          name: user.department.name,
        }
      : null,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  };
}

export const userService = {
  async getStudentProfile(userId: string): Promise<StudentProfile> {
    const user = await userModel.findProfileById(userId);
    if (!user) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'Student profile not found');
    }

    return mapProfile(user);
  },

  async updateStudentProfile(userId: string, input: UpdateProfileInput): Promise<StudentProfile> {
    const existing = await userModel.findProfileById(userId);
    if (!existing) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'Student profile not found');
    }

    if (input.departmentId !== undefined) {
      await referenceService.assertActiveDepartment(input.departmentId);
    }

    const updated = await userModel.updateProfileById(userId, {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.departmentId !== undefined ? { departmentId: input.departmentId } : {}),
    });

    return mapProfile(updated);
  },
};

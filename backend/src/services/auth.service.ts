import { AccountStatus, RoleName } from '@prisma/client';
import { userModel } from '../models/user.model';
import { ApiError } from '../utils/apiError';
import { hashPassword, verifyPassword } from '../utils/password';
import { signAccessToken, signRefreshToken, verifyRefreshToken } from '../utils/jwt';
import { LoginInput, RegisterInput } from '../validators/auth.validator';

export interface SafeUser {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  role: RoleName;
  departmentId: string | null;
  accountStatus: AccountStatus;
  createdAt: Date;
}

function toSafeUser(user: {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  accountStatus: AccountStatus;
  departmentId: string | null;
  createdAt: Date;
  role: { name: RoleName };
}): SafeUser {
  return {
    id: user.id,
    studentIdNumber: user.studentIdNumber,
    fullName: user.fullName,
    email: user.email,
    role: user.role.name,
    departmentId: user.departmentId,
    accountStatus: user.accountStatus,
    createdAt: user.createdAt,
  };
}

export const authService = {
  async registerStudent(input: RegisterInput) {
    const existingByEmail = await userModel.findByEmail(input.email);
    if (existingByEmail) {
      throw new ApiError(
        409,
        'DUPLICATE_ACCOUNT',
        'An account with this email or student ID already exists',
      );
    }

    const existingByStudentId = await userModel.findByStudentIdNumber(input.studentIdNumber);
    if (existingByStudentId) {
      throw new ApiError(
        409,
        'DUPLICATE_ACCOUNT',
        'An account with this email or student ID already exists',
      );
    }

    const department = await userModel.findDepartmentById(input.departmentId);
    if (!department) {
      throw new ApiError(400, 'INVALID_DEPARTMENT', 'Selected department does not exist');
    }

    const studentRole = await userModel.findRoleByName(RoleName.STUDENT);
    if (!studentRole) {
      throw new ApiError(500, 'ROLE_NOT_CONFIGURED', 'Student role is not configured');
    }

    const passwordHash = await hashPassword(input.password);

    const createdUser = await userModel.createStudent({
      studentIdNumber: input.studentIdNumber,
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      roleId: studentRole.id,
      departmentId: department.id,
    });

    const accessToken = signAccessToken({ sub: createdUser.id, role: createdUser.role.name });
    const refreshToken = signRefreshToken(createdUser.id);

    return {
      user: toSafeUser(createdUser),
      accessToken,
      refreshToken,
    };
  },

  async login(input: LoginInput) {
    const user = await userModel.findByEmail(input.email);
    if (!user) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    const isPasswordValid = await verifyPassword(input.password, user.passwordHash);
    if (!isPasswordValid) {
      throw new ApiError(401, 'INVALID_CREDENTIALS', 'Invalid email or password');
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new ApiError(
        403,
        'ACCOUNT_INACTIVE',
        'Your account is inactive or suspended. Please contact an administrator.',
      );
    }

    const accessToken = signAccessToken({ sub: user.id, role: user.role.name });
    const refreshToken = signRefreshToken(user.id);

    return {
      user: toSafeUser(user),
      accessToken,
      refreshToken,
    };
  },

  async refresh(refreshToken: string | undefined) {
    if (!refreshToken) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Refresh token is missing');
    }

    let decoded;
    try {
      decoded = verifyRefreshToken(refreshToken);
    } catch {
      throw new ApiError(401, 'INVALID_TOKEN', 'Invalid or expired refresh token');
    }

    const user = await userModel.findById(decoded.sub);
    if (!user || user.accountStatus !== AccountStatus.ACTIVE) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Account is unavailable or inactive');
    }

    const newAccessToken = signAccessToken({ sub: user.id, role: user.role.name });
    const newRefreshToken = signRefreshToken(user.id);

    return {
      user: toSafeUser(user),
      accessToken: newAccessToken,
      refreshToken: newRefreshToken,
    };
  },

  async getMe(userId: string) {
    const user = await userModel.findById(userId);
    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authenticated user not found');
    }

    return toSafeUser(user);
  },
};

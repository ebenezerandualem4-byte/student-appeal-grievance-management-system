import { AccountStatus, RoleName } from '@prisma/client';
import { adminModel } from '../models/admin.model';
import { categoryModel } from '../models/category.model';
import { departmentModel } from '../models/department.model';
import { adminAuditService } from './adminAudit.service';
import { ApiError } from '../utils/apiError';
import { hashPassword } from '../utils/password';

export const adminService = {
  async listRoles() {
    return adminModel.findAllRoles();
  },

  async listUsers(query: {
    page: number;
    limit: number;
    role?: RoleName;
    accountStatus?: AccountStatus;
    departmentId?: string;
    search?: string;
  }) {
    const { items, totalItems } = await adminModel.findUsersPaginated(query);
    return {
      items,
      meta: {
        page: query.page,
        limit: query.limit,
        totalItems,
        totalPages: Math.max(1, Math.ceil(totalItems / query.limit)),
      },
    };
  },

  async getUserById(userId: string) {
    const user = await adminModel.findUserById(userId);
    if (!user) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    }
    return user;
  },

  async createUser(
    actorId: string,
    input: {
      fullName: string;
      email: string;
      password: string;
      role: RoleName;
      departmentId?: string | null;
      studentIdNumber?: string | null;
      accountStatus: AccountStatus;
    },
  ) {
    const existingEmail = await adminModel.findUserByEmail(input.email);
    if (existingEmail) {
      throw new ApiError(409, 'DUPLICATE_EMAIL', 'A user with this email already exists');
    }

    if (input.studentIdNumber) {
      const existingStudentId = await adminModel.findUserByStudentId(input.studentIdNumber);
      if (existingStudentId) {
        throw new ApiError(
          409,
          'DUPLICATE_STUDENT_ID',
          'A user with this student ID already exists',
        );
      }
    }

    if (
      (input.role === RoleName.DEPARTMENT || input.role === RoleName.STUDENT) &&
      !input.departmentId
    ) {
      throw new ApiError(
        400,
        'DEPARTMENT_REQUIRED',
        `A departmentId is required when provisioning a ${input.role} account`,
      );
    }

    if (input.departmentId) {
      const dept = await departmentModel.findByIdWithStatus(input.departmentId);
      if (!dept) {
        throw new ApiError(400, 'INVALID_DEPARTMENT', 'Selected department does not exist');
      }
    }

    const roleRecord = await adminModel.findRoleByName(input.role);
    if (!roleRecord) {
      throw new ApiError(400, 'INVALID_ROLE', 'Specified role does not exist');
    }

    const passwordHash = await hashPassword(input.password);
    const created = await adminModel.createUser({
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      roleId: roleRecord.id,
      departmentId: input.departmentId ?? null,
      studentIdNumber: input.studentIdNumber ?? null,
      accountStatus: input.accountStatus,
    });

    adminAuditService.record({
      actorId,
      action: 'ADMIN_CREATE_USER',
      targetType: 'USER',
      targetId: created.id,
      details: {
        email: created.email,
        role: created.role.name,
        departmentId: created.departmentId,
      },
    });

    return created;
  },

  async updateUser(
    actorId: string,
    userId: string,
    input: {
      fullName?: string;
      email?: string;
      departmentId?: string | null;
      studentIdNumber?: string | null;
    },
  ) {
    const existing = await adminModel.findUserById(userId);
    if (!existing) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    }

    if (input.email && input.email !== existing.email) {
      const dupEmail = await adminModel.findUserByEmail(input.email);
      if (dupEmail) {
        throw new ApiError(409, 'DUPLICATE_EMAIL', 'A user with this email already exists');
      }
    }

    if (input.studentIdNumber && input.studentIdNumber !== existing.studentIdNumber) {
      const dupId = await adminModel.findUserByStudentId(input.studentIdNumber);
      if (dupId) {
        throw new ApiError(
          409,
          'DUPLICATE_STUDENT_ID',
          'A user with this student ID already exists',
        );
      }
    }

    if (input.departmentId) {
      const dept = await departmentModel.findByIdWithStatus(input.departmentId);
      if (!dept) {
        throw new ApiError(400, 'INVALID_DEPARTMENT', 'Selected department does not exist');
      }
    }

    const updated = await adminModel.updateUser(userId, input);

    adminAuditService.record({
      actorId,
      action: 'ADMIN_UPDATE_USER',
      targetType: 'USER',
      targetId: userId,
      details: input,
    });

    return updated;
  },

  async updateUserRole(
    actorId: string,
    userId: string,
    input: { role: RoleName; departmentId?: string | null },
  ) {
    const existing = await adminModel.findUserById(userId);
    if (!existing) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    }

    // Prevent removing the last active SYSTEM_ADMIN
    if (
      existing.role.name === RoleName.SYSTEM_ADMIN &&
      existing.accountStatus === AccountStatus.ACTIVE &&
      input.role !== RoleName.SYSTEM_ADMIN
    ) {
      const activeAdminCount = await adminModel.countActiveAdmins();
      if (activeAdminCount <= 1) {
        throw new ApiError(
          400,
          'LAST_ADMIN_PROTECTED',
          'Cannot demote the last active System Administrator',
        );
      }
    }

    const effectiveDepartmentId =
      input.departmentId !== undefined ? input.departmentId : existing.departmentId;

    if (
      (input.role === RoleName.DEPARTMENT || input.role === RoleName.STUDENT) &&
      !effectiveDepartmentId
    ) {
      throw new ApiError(
        400,
        'DEPARTMENT_REQUIRED',
        `A departmentId is required for the ${input.role} role`,
      );
    }

    if (input.departmentId) {
      const dept = await departmentModel.findByIdWithStatus(input.departmentId);
      if (!dept) {
        throw new ApiError(400, 'INVALID_DEPARTMENT', 'Selected department does not exist');
      }
    }

    const roleRecord = await adminModel.findRoleByName(input.role);
    if (!roleRecord) {
      throw new ApiError(400, 'INVALID_ROLE', 'Specified role does not exist');
    }

    const updated = await adminModel.updateUserRole(userId, roleRecord.id, input.departmentId);

    adminAuditService.record({
      actorId,
      action: 'ADMIN_ASSIGN_ROLE',
      targetType: 'USER',
      targetId: userId,
      details: {
        previousRole: existing.role.name,
        newRole: updated.role.name,
        departmentId: updated.departmentId,
      },
    });

    return updated;
  },

  async updateUserStatus(actorId: string, userId: string, accountStatus: AccountStatus) {
    const existing = await adminModel.findUserById(userId);
    if (!existing) {
      throw new ApiError(404, 'USER_NOT_FOUND', 'User not found');
    }

    // Prevent disabling/suspending the last active SYSTEM_ADMIN
    if (
      existing.role.name === RoleName.SYSTEM_ADMIN &&
      existing.accountStatus === AccountStatus.ACTIVE &&
      accountStatus !== AccountStatus.ACTIVE
    ) {
      const activeAdminCount = await adminModel.countActiveAdmins();
      if (activeAdminCount <= 1) {
        throw new ApiError(
          400,
          'LAST_ADMIN_PROTECTED',
          'Cannot deactivate or suspend the last active System Administrator',
        );
      }
    }

    const updated = await adminModel.updateUserStatus(userId, accountStatus);

    adminAuditService.record({
      actorId,
      action: 'ADMIN_UPDATE_STATUS',
      targetType: 'USER',
      targetId: userId,
      details: {
        previousStatus: existing.accountStatus,
        newStatus: updated.accountStatus,
      },
    });

    return updated;
  },

  async listDepartments() {
    return departmentModel.findManyAll();
  },

  async createDepartment(
    actorId: string,
    input: { name: string; description?: string | null; isActive?: boolean },
  ) {
    const existing = await departmentModel.findByName(input.name);
    if (existing) {
      throw new ApiError(
        409,
        'DUPLICATE_DEPARTMENT',
        'A department with this name already exists',
      );
    }

    const created = await departmentModel.create(input);

    adminAuditService.record({
      actorId,
      action: 'ADMIN_CREATE_DEPARTMENT',
      targetType: 'DEPARTMENT',
      targetId: created.id,
      details: { name: created.name, isActive: created.isActive },
    });

    return created;
  },

  async updateDepartment(
    actorId: string,
    departmentId: string,
    input: { name?: string; description?: string | null; isActive?: boolean },
  ) {
    const existing = await departmentModel.findByIdWithStatus(departmentId);
    if (!existing) {
      throw new ApiError(404, 'DEPARTMENT_NOT_FOUND', 'Department not found');
    }

    if (input.name && input.name !== existing.name) {
      const dupName = await departmentModel.findByName(input.name);
      if (dupName) {
        throw new ApiError(
          409,
          'DUPLICATE_DEPARTMENT',
          'A department with this name already exists',
        );
      }
    }

    const updated = await departmentModel.update(departmentId, input);

    adminAuditService.record({
      actorId,
      action: 'ADMIN_UPDATE_DEPARTMENT',
      targetType: 'DEPARTMENT',
      targetId: departmentId,
      details: input,
    });

    return updated;
  },

  async listCategories() {
    return categoryModel.findManyAll();
  },

  async updateCategory(
    actorId: string,
    categoryId: string,
    input: { description?: string | null; isActive?: boolean },
  ) {
    const existing = await categoryModel.findByIdWithStatus(categoryId);
    if (!existing) {
      throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'Grievance category not found');
    }

    const updated = await categoryModel.update(categoryId, input);

    adminAuditService.record({
      actorId,
      action: 'ADMIN_UPDATE_CATEGORY',
      targetType: 'CATEGORY',
      targetId: categoryId,
      details: input,
    });

    return updated;
  },
};

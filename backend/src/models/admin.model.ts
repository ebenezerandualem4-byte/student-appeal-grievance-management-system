import { AccountStatus, Prisma, RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';

const adminUserSelect = {
  id: true,
  studentIdNumber: true,
  fullName: true,
  email: true,
  accountStatus: true,
  departmentId: true,
  createdAt: true,
  updatedAt: true,
  role: {
    select: {
      id: true,
      name: true,
    },
  },
  department: {
    select: {
      id: true,
      name: true,
    },
  },
} as const;

export const adminModel = {
  findAllRoles() {
    return prisma.role.findMany({
      select: { id: true, name: true, description: true },
      orderBy: { name: 'asc' },
    });
  },

  findRoleByName(name: RoleName) {
    return prisma.role.findUnique({
      where: { name },
      select: { id: true, name: true },
    });
  },

  async findUsersPaginated(params: {
    page: number;
    limit: number;
    role?: RoleName;
    accountStatus?: AccountStatus;
    departmentId?: string;
    search?: string;
  }) {
    const where: Prisma.UserWhereInput = {};

    if (params.role) {
      where.role = { name: params.role };
    }
    if (params.accountStatus) {
      where.accountStatus = params.accountStatus;
    }
    if (params.departmentId) {
      where.departmentId = params.departmentId;
    }
    if (params.search) {
      where.OR = [
        { fullName: { contains: params.search, mode: 'insensitive' } },
        { email: { contains: params.search, mode: 'insensitive' } },
        { studentIdNumber: { contains: params.search, mode: 'insensitive' } },
      ];
    }

    const skip = (params.page - 1) * params.limit;
    const [items, totalItems] = await Promise.all([
      prisma.user.findMany({
        where,
        select: adminUserSelect,
        orderBy: { createdAt: 'desc' },
        skip,
        take: params.limit,
      }),
      prisma.user.count({ where }),
    ]);

    return { items, totalItems };
  },

  findUserById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: adminUserSelect,
    });
  },

  findUserByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
  },

  findUserByStudentId(studentIdNumber: string) {
    return prisma.user.findUnique({
      where: { studentIdNumber },
      select: { id: true },
    });
  },

  countActiveAdmins() {
    return prisma.user.count({
      where: {
        accountStatus: AccountStatus.ACTIVE,
        role: { name: RoleName.SYSTEM_ADMIN },
      },
    });
  },

  createUser(data: {
    fullName: string;
    email: string;
    passwordHash: string;
    roleId: string;
    departmentId: string | null;
    studentIdNumber: string | null;
    accountStatus: AccountStatus;
  }) {
    return prisma.user.create({
      data,
      select: adminUserSelect,
    });
  },

  updateUser(
    id: string,
    data: {
      fullName?: string;
      email?: string;
      departmentId?: string | null;
      studentIdNumber?: string | null;
    },
  ) {
    return prisma.user.update({
      where: { id },
      data,
      select: adminUserSelect,
    });
  },

  updateUserRole(id: string, roleId: string, departmentId?: string | null) {
    return prisma.user.update({
      where: { id },
      data: {
        roleId,
        ...(departmentId !== undefined ? { departmentId } : {}),
      },
      select: adminUserSelect,
    });
  },

  updateUserStatus(id: string, accountStatus: AccountStatus) {
    return prisma.user.update({
      where: { id },
      data: { accountStatus },
      select: adminUserSelect,
    });
  },
};

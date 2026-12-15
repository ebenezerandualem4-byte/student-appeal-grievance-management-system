import { RoleName } from '@prisma/client';
import { prisma } from '../config/prisma';

const userWithRoleSelect = {
  id: true,
  studentIdNumber: true,
  fullName: true,
  email: true,
  passwordHash: true,
  accountStatus: true,
  departmentId: true,
  createdAt: true,
  role: {
    select: {
      name: true,
    },
  },
} as const;

const userProfileSelect = {
  id: true,
  studentIdNumber: true,
  fullName: true,
  email: true,
  accountStatus: true,
  departmentId: true,
  createdAt: true,
  role: {
    select: {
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

export const userModel = {
  findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
      select: userWithRoleSelect,
    });
  },

  findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: userWithRoleSelect,
    });
  },

  findProfileById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: userProfileSelect,
    });
  },

  updateProfileById(
    id: string,
    data: {
      fullName?: string;
      departmentId?: string;
    },
  ) {
    return prisma.user.update({
      where: { id },
      data: {
        ...(data.fullName !== undefined ? { fullName: data.fullName } : {}),
        ...(data.departmentId !== undefined ? { departmentId: data.departmentId } : {}),
      },
      select: userProfileSelect,
    });
  },

  findByStudentIdNumber(studentIdNumber: string) {
    return prisma.user.findUnique({
      where: { studentIdNumber },
      select: { id: true },
    });
  },

  findDepartmentById(departmentId: string) {
    return prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, name: true },
    });
  },

  findRoleByName(name: RoleName) {
    return prisma.role.findUnique({
      where: { name },
      select: { id: true, name: true },
    });
  },

  createStudent(data: {
    studentIdNumber: string;
    fullName: string;
    email: string;
    passwordHash: string;
    roleId: string;
    departmentId: string;
  }) {
    return prisma.user.create({
      data,
      select: userWithRoleSelect,
    });
  },
};

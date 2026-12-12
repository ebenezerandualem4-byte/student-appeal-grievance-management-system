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

import { prisma } from '../config/prisma';

const userWithRoleSelect = {
  id: true,
  accountStatus: true,
  departmentId: true,
  role: {
    select: {
      name: true,
    },
  },
} as const;

export const userModel = {
  findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
      select: userWithRoleSelect,
    });
  },
};

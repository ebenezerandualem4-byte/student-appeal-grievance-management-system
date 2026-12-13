import { prisma } from '../config/prisma';

const departmentPublicSelect = {
  id: true,
  name: true,
  description: true,
} as const;

const departmentWithStatusSelect = {
  id: true,
  name: true,
  description: true,
  isActive: true,
} as const;

export const departmentModel = {
  findManyActive() {
    return prisma.department.findMany({
      where: { isActive: true },
      select: departmentPublicSelect,
      orderBy: { name: 'asc' },
    });
  },

  findByIdWithStatus(id: string) {
    return prisma.department.findUnique({
      where: { id },
      select: departmentWithStatusSelect,
    });
  },
};

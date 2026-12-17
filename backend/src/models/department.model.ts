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

  findManyAll() {
    return prisma.department.findMany({
      select: departmentWithStatusSelect,
      orderBy: { name: 'asc' },
    });
  },

  findByName(name: string) {
    return prisma.department.findUnique({
      where: { name },
      select: departmentWithStatusSelect,
    });
  },

  create(data: { name: string; description?: string | null; isActive?: boolean }) {
    return prisma.department.create({
      data,
      select: departmentWithStatusSelect,
    });
  },

  update(
    id: string,
    data: { name?: string; description?: string | null; isActive?: boolean },
  ) {
    return prisma.department.update({
      where: { id },
      data,
      select: departmentWithStatusSelect,
    });
  },
};

import { prisma } from '../config/prisma';

const categoryPublicSelect = {
  id: true,
  name: true,
  description: true,
} as const;

const categoryWithStatusSelect = {
  id: true,
  name: true,
  description: true,
  isActive: true,
} as const;

export const categoryModel = {
  findManyActive() {
    return prisma.grievanceCategory.findMany({
      where: { isActive: true },
      select: categoryPublicSelect,
      orderBy: { name: 'asc' },
    });
  },

  findByIdWithStatus(id: string) {
    return prisma.grievanceCategory.findUnique({
      where: { id },
      select: categoryWithStatusSelect,
    });
  },

  findManyAll() {
    return prisma.grievanceCategory.findMany({
      select: categoryWithStatusSelect,
      orderBy: { name: 'asc' },
    });
  },

  update(id: string, data: { description?: string | null; isActive?: boolean }) {
    return prisma.grievanceCategory.update({
      where: { id },
      data,
      select: categoryWithStatusSelect,
    });
  },
};

import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ApiError } from '../../src/utils/apiError';

interface MockReferenceRow {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

const mockDepartments: MockReferenceRow[] = [
  {
    id: 'dept-z',
    name: 'Zeta Department',
    description: 'Active department Z',
    isActive: true,
  },
  {
    id: 'dept-a',
    name: 'Alpha Department',
    description: 'Active department A',
    isActive: true,
  },
  {
    id: 'dept-inactive',
    name: 'Archived Department',
    description: 'Inactive department',
    isActive: false,
  },
];

const mockCategories: MockReferenceRow[] = [
  {
    id: 'cat-other',
    name: 'Other',
    description: 'Other grievances',
    isActive: true,
  },
  {
    id: 'cat-academic',
    name: 'Academic-related',
    description: 'Academic issues',
    isActive: true,
  },
  {
    id: 'cat-inactive',
    name: 'Legacy Category',
    description: 'Inactive category',
    isActive: false,
  },
];

function applySelect(row: MockReferenceRow, select?: Record<string, boolean>) {
  if (!select) return row;
  const picked: Record<string, unknown> = {};
  for (const [key, include] of Object.entries(select)) {
    if (include) {
      picked[key] = row[key as keyof MockReferenceRow];
    }
  }
  return picked;
}

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    department: {
      findMany: vi.fn(
        async ({
          where,
          select,
          orderBy,
        }: {
          where?: { isActive?: boolean };
          select?: Record<string, boolean>;
          orderBy?: { name?: 'asc' | 'desc' };
        }) => {
          let rows = mockDepartments.filter((d) =>
            where?.isActive === undefined ? true : d.isActive === where.isActive,
          );
          if (orderBy?.name === 'asc') {
            rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
          }
          return rows.map((r) => applySelect(r, select));
        },
      ),
      findUnique: vi.fn(
        async ({ where, select }: { where: { id: string }; select?: Record<string, boolean> }) => {
          const found = mockDepartments.find((d) => d.id === where.id) ?? null;
          return found ? applySelect(found, select) : null;
        },
      ),
    },
    grievanceCategory: {
      findMany: vi.fn(
        async ({
          where,
          select,
          orderBy,
        }: {
          where?: { isActive?: boolean };
          select?: Record<string, boolean>;
          orderBy?: { name?: 'asc' | 'desc' };
        }) => {
          let rows = mockCategories.filter((c) =>
            where?.isActive === undefined ? true : c.isActive === where.isActive,
          );
          if (orderBy?.name === 'asc') {
            rows = [...rows].sort((a, b) => a.name.localeCompare(b.name));
          }
          return rows.map((r) => applySelect(r, select));
        },
      ),
      findUnique: vi.fn(
        async ({ where, select }: { where: { id: string }; select?: Record<string, boolean> }) => {
          const found = mockCategories.find((c) => c.id === where.id) ?? null;
          return found ? applySelect(found, select) : null;
        },
      ),
    },
  },
}));

describe('referenceService (Unit)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retrieves only active departments sorted alphabetically without isActive field', async () => {
    const { referenceService } = await import('../../src/services/reference.service');
    const result = await referenceService.getActiveDepartments();

    expect(result).toEqual([
      { id: 'dept-a', name: 'Alpha Department', description: 'Active department A' },
      { id: 'dept-z', name: 'Zeta Department', description: 'Active department Z' },
    ]);
    expect(result.some((d) => d.id === 'dept-inactive')).toBe(false);
    expect(result[0]).not.toHaveProperty('isActive');
  });

  it('retrieves only active categories sorted alphabetically without isActive field', async () => {
    const { referenceService } = await import('../../src/services/reference.service');
    const result = await referenceService.getActiveCategories();

    expect(result).toEqual([
      { id: 'cat-academic', name: 'Academic-related', description: 'Academic issues' },
      { id: 'cat-other', name: 'Other', description: 'Other grievances' },
    ]);
    expect(result.some((c) => c.id === 'cat-inactive')).toBe(false);
    expect(result[0]).not.toHaveProperty('isActive');
  });

  it('accepts an existing active department', async () => {
    const { referenceService } = await import('../../src/services/reference.service');
    const dept = await referenceService.assertActiveDepartment('dept-a');

    expect(dept).toEqual({
      id: 'dept-a',
      name: 'Alpha Department',
      description: 'Active department A',
    });
  });

  it('rejects a missing department with 400 INVALID_DEPARTMENT', async () => {
    const { referenceService } = await import('../../src/services/reference.service');

    await expect(referenceService.assertActiveDepartment('missing-dept')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DEPARTMENT',
    } satisfies Partial<ApiError>);
  });

  it('rejects an inactive department with 400 INVALID_DEPARTMENT', async () => {
    const { referenceService } = await import('../../src/services/reference.service');

    await expect(referenceService.assertActiveDepartment('dept-inactive')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_DEPARTMENT',
    } satisfies Partial<ApiError>);
  });

  it('accepts an existing active category', async () => {
    const { referenceService } = await import('../../src/services/reference.service');
    const cat = await referenceService.assertActiveCategory('cat-academic');

    expect(cat).toEqual({
      id: 'cat-academic',
      name: 'Academic-related',
      description: 'Academic issues',
    });
  });

  it('rejects a missing category with 400 INVALID_CATEGORY', async () => {
    const { referenceService } = await import('../../src/services/reference.service');

    await expect(referenceService.assertActiveCategory('missing-cat')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CATEGORY',
    } satisfies Partial<ApiError>);
  });

  it('rejects an inactive category with 400 INVALID_CATEGORY', async () => {
    const { referenceService } = await import('../../src/services/reference.service');

    await expect(referenceService.assertActiveCategory('cat-inactive')).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_CATEGORY',
    } satisfies Partial<ApiError>);
  });
});

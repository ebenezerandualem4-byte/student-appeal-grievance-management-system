import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { AccountStatus, RoleName } from '@prisma/client';

interface MockUser {
  id: string;
  studentIdNumber: string | null;
  fullName: string;
  email: string;
  passwordHash: string;
  accountStatus: AccountStatus;
  roleId: string;
  departmentId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

interface MockRole {
  id: string;
  name: RoleName;
  description: string | null;
}

interface MockDepartment {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

interface MockCategory {
  id: string;
  name: string;
  description: string | null;
  isActive: boolean;
}

const roles: MockRole[] = [
  { id: 'role-student', name: RoleName.STUDENT, description: 'Student' },
  { id: 'role-iac', name: RoleName.INITIAL_APPEAL_COMMITTEE, description: 'IAC' },
  { id: 'role-dept', name: RoleName.DEPARTMENT, description: 'Department' },
  { id: 'role-admin', name: RoleName.SYSTEM_ADMIN, description: 'System Admin' },
];

let users: MockUser[] = [];
let departments: MockDepartment[] = [];
let categories: MockCategory[] = [];

function hydrateUser(u: MockUser) {
  const role = roles.find((r) => r.id === u.roleId)!;
  const dept = u.departmentId ? departments.find((d) => d.id === u.departmentId) ?? null : null;
  return {
    id: u.id,
    studentIdNumber: u.studentIdNumber,
    fullName: u.fullName,
    email: u.email,
    accountStatus: u.accountStatus,
    departmentId: u.departmentId,
    createdAt: u.createdAt,
    updatedAt: u.updatedAt,
    role: { id: role.id, name: role.name },
    department: dept ? { id: dept.id, name: dept.name } : null,
  };
}

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    role: {
      findMany: vi.fn(async () => roles),
      findUnique: vi.fn(async ({ where }: { where: { name: RoleName } }) => {
        return roles.find((r) => r.name === where.name) ?? null;
      }),
    },
    department: {
      findMany: vi.fn(async () => departments),
      findUnique: vi.fn(async ({ where }: { where: { id?: string; name?: string } }) => {
        if (where.id) return departments.find((d) => d.id === where.id) ?? null;
        if (where.name) return departments.find((d) => d.name === where.name) ?? null;
        return null;
      }),
      create: vi.fn(async ({ data }: { data: { name: string; description?: string | null; isActive?: boolean } }) => {
        const created: MockDepartment = {
          id: `dept-${departments.length + 1}`,
          name: data.name,
          description: data.description ?? null,
          isActive: data.isActive ?? true,
        };
        departments.push(created);
        return created;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<MockDepartment> }) => {
        const idx = departments.findIndex((d) => d.id === where.id);
        departments[idx] = { ...departments[idx]!, ...data };
        return departments[idx]!;
      }),
    },
    grievanceCategory: {
      findMany: vi.fn(async () => categories),
      findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
        return categories.find((c) => c.id === where.id) ?? null;
      }),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<MockCategory> }) => {
        const idx = categories.findIndex((c) => c.id === where.id);
        categories[idx] = { ...categories[idx]!, ...data };
        return categories[idx]!;
      }),
    },
    user: {
      findMany: vi.fn(async () => users.map(hydrateUser)),
      count: vi.fn(async ({ where }: { where?: { accountStatus?: AccountStatus; role?: { name: RoleName } } }) => {
        if (where?.accountStatus && where?.role?.name) {
          return users.filter((u) => {
            const r = roles.find((rl) => rl.id === u.roleId);
            return u.accountStatus === where.accountStatus && r?.name === where.role?.name;
          }).length;
        }
        return users.length;
      }),
      findUnique: vi.fn(
        async ({ where }: { where: { id?: string; email?: string; studentIdNumber?: string } }) => {
          let found: MockUser | undefined;
          if (where.id) found = users.find((u) => u.id === where.id);
          else if (where.email) found = users.find((u) => u.email === where.email);
          else if (where.studentIdNumber)
            found = users.find((u) => u.studentIdNumber === where.studentIdNumber);
          return found ? hydrateUser(found) : null;
        },
      ),
      create: vi.fn(
        async ({
          data,
        }: {
          data: {
            fullName: string;
            email: string;
            passwordHash: string;
            roleId: string;
            departmentId: string | null;
            studentIdNumber: string | null;
            accountStatus: AccountStatus;
          };
        }) => {
          const created: MockUser = {
            id: `user-${users.length + 1}`,
            fullName: data.fullName,
            email: data.email,
            passwordHash: data.passwordHash,
            roleId: data.roleId,
            departmentId: data.departmentId,
            studentIdNumber: data.studentIdNumber,
            accountStatus: data.accountStatus,
            createdAt: new Date(),
            updatedAt: new Date(),
          };
          users.push(created);
          return hydrateUser(created);
        },
      ),
      update: vi.fn(async ({ where, data }: { where: { id: string }; data: Partial<MockUser> }) => {
        const idx = users.findIndex((u) => u.id === where.id);
        users[idx] = { ...users[idx]!, ...data, updatedAt: new Date() };
        return hydrateUser(users[idx]!);
      }),
    },
    $disconnect: vi.fn(),
  },
}));

let app: Express;
let signAccessToken: (payload: { sub: string; role: RoleName }) => string;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
  process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-16chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

  const mod = await import('../../src/app');
  app = mod.default;

  const jwtUtils = await import('../../src/utils/jwt');
  signAccessToken = jwtUtils.signAccessToken;
});

beforeEach(() => {
  departments = [
    { id: 'dept-se', name: 'Software Engineering', description: 'SE Dept', isActive: true },
  ];
  categories = [
    { id: 'cat-1', name: 'Academic-related', description: 'Grading issues', isActive: true },
  ];
  users = [
    {
      id: 'admin-1',
      studentIdNumber: null,
      fullName: 'System Admin',
      email: 'admin@dbu.edu.et',
      passwordHash: 'hash',
      accountStatus: AccountStatus.ACTIVE,
      roleId: 'role-admin',
      departmentId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
    {
      id: 'student-1',
      studentIdNumber: '1601522',
      fullName: 'Altaseb Chernet',
      email: 'altaseb@dbu.edu.et',
      passwordHash: 'hash',
      accountStatus: AccountStatus.ACTIVE,
      roleId: 'role-student',
      departmentId: 'dept-se',
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ];
});

function cookieFor(userId: string, role: RoleName): string {
  return `accessToken=${signAccessToken({ sub: userId, role })}`;
}

function expectSanitizedServerError(
  response: {
    status: number;
    body: { error?: { code?: string; message?: string } };
  },
  sensitiveMessage: string,
): void {
  expect(response.status).toBe(500);
  expect(response.body.error?.code).toBe('INTERNAL_SERVER_ERROR');
  expect(response.body.error?.message).toBe('An unexpected error occurred');
  expect(JSON.stringify(response.body)).not.toContain(sensitiveMessage);
}

describe('Admin Management (FR-32, FR-33, FR-34)', () => {
  it('denies non-admin users from accessing admin endpoints', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users')
      .set('Cookie', [cookieFor('student-1', RoleName.STUDENT)]);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const unauth = await request(app).post('/api/v1/admin/departments').send({ name: 'IT' });
    expect(unauth.status).toBe(401);
  });

  it('rejects malformed admin resource IDs before calling the service', async () => {
    const res = await request(app)
      .get('/api/v1/admin/users/bad%20id')
      .set('Cookie', [cookieFor('admin-1', RoleName.SYSTEM_ADMIN)]);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'id' })]),
    );
  });

  it('allows SYSTEM_ADMIN to list, provision, update, assign role, and update status of users', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);

    const listRes = await request(app).get('/api/v1/admin/users').set('Cookie', [adminCookie]);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(2);
    expect(listRes.body.meta.totalItems).toBe(2);

    const createRes = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', [adminCookie])
      .send({
        fullName: 'IAC Member',
        email: 'iac@dbu.edu.et',
        password: 'StrongPassword123!',
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.data.passwordHash).toBeUndefined();
    const createdId = createRes.body.data.id as string;

    const dupRes = await request(app)
      .post('/api/v1/admin/users')
      .set('Cookie', [adminCookie])
      .send({
        fullName: 'Duplicate IAC',
        email: 'iac@dbu.edu.et',
        password: 'StrongPassword123!',
        role: RoleName.INITIAL_APPEAL_COMMITTEE,
      });
    expect(dupRes.status).toBe(409);

    const roleRes = await request(app)
      .patch(`/api/v1/admin/users/${createdId}/role`)
      .set('Cookie', [adminCookie])
      .send({ role: RoleName.DEPARTMENT, departmentId: 'dept-se' });
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.data.role.name).toBe(RoleName.DEPARTMENT);

    const statusRes = await request(app)
      .patch(`/api/v1/admin/users/${createdId}/status`)
      .set('Cookie', [adminCookie])
      .send({ accountStatus: AccountStatus.SUSPENDED });
    expect(statusRes.status).toBe(200);
    expect(statusRes.body.data.accountStatus).toBe(AccountStatus.SUSPENDED);
  });

  it('prevents demoting or deactivating the last active SYSTEM_ADMIN', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);

    const demoteRes = await request(app)
      .patch('/api/v1/admin/users/admin-1/role')
      .set('Cookie', [adminCookie])
      .send({ role: RoleName.INITIAL_APPEAL_COMMITTEE });
    expect(demoteRes.status).toBe(400);
    expect(demoteRes.body.error.code).toBe('LAST_ADMIN_PROTECTED');

    const suspendRes = await request(app)
      .patch('/api/v1/admin/users/admin-1/status')
      .set('Cookie', [adminCookie])
      .send({ accountStatus: AccountStatus.INACTIVE });
    expect(suspendRes.status).toBe(400);
    expect(suspendRes.body.error.code).toBe('LAST_ADMIN_PROTECTED');
  });

  it('allows SYSTEM_ADMIN to manage departments and update grievance category metadata', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);

    const createDept = await request(app)
      .post('/api/v1/admin/departments')
      .set('Cookie', [adminCookie])
      .send({ name: 'Cyber Security', description: 'Cyber Security Dept' });
    expect(createDept.status).toBe(201);
    const deptId = createDept.body.data.id as string;

    const dupDept = await request(app)
      .post('/api/v1/admin/departments')
      .set('Cookie', [adminCookie])
      .send({ name: 'Cyber Security' });
    expect(dupDept.status).toBe(409);

    const updateDept = await request(app)
      .patch(`/api/v1/admin/departments/${deptId}`)
      .set('Cookie', [adminCookie])
      .send({ isActive: false });
    expect(updateDept.status).toBe(200);
    expect(updateDept.body.data.isActive).toBe(false);

    const updateCat = await request(app)
      .patch('/api/v1/admin/categories/cat-1')
      .set('Cookie', [adminCookie])
      .send({ description: 'Updated academic grading issues' });
    expect(updateCat.status).toBe(200);
    expect(updateCat.body.data.description).toBe('Updated academic grading issues');
  });

  it('allows an administrator to list roles, read a user, and list departments and categories safely', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);

    const roleRes = await request(app)
      .get('/api/v1/admin/roles')
      .set('Cookie', [adminCookie]);
    expect(roleRes.status).toBe(200);
    expect(roleRes.body.success).toBe(true);
    expect(roleRes.body.data).toHaveLength(roles.length);
    expect(roleRes.body.data[0]).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      description: expect.any(String),
    });

    const userRes = await request(app)
      .get('/api/v1/admin/users/student-1')
      .set('Cookie', [adminCookie]);
    expect(userRes.status).toBe(200);
    expect(userRes.body).toMatchObject({ success: true });
    expect(userRes.body.data).toMatchObject({
      id: 'student-1',
      email: 'altaseb@dbu.edu.et',
      role: { id: 'role-student', name: RoleName.STUDENT },
      department: { id: 'dept-se', name: 'Software Engineering' },
    });
    expect(userRes.body.data).not.toHaveProperty('password');
    expect(userRes.body.data).not.toHaveProperty('passwordHash');

    const departmentsRes = await request(app)
      .get('/api/v1/admin/departments')
      .set('Cookie', [adminCookie]);
    expect(departmentsRes.status).toBe(200);
    expect(departmentsRes.body.success).toBe(true);
    expect(departmentsRes.body.data).toEqual([
      {
        id: 'dept-se',
        name: 'Software Engineering',
        description: 'SE Dept',
        isActive: true,
      },
    ]);

    const categoriesRes = await request(app)
      .get('/api/v1/admin/categories')
      .set('Cookie', [adminCookie]);
    expect(categoriesRes.status).toBe(200);
    expect(categoriesRes.body.success).toBe(true);
    expect(categoriesRes.body.data).toEqual([
      {
        id: 'cat-1',
        name: 'Academic-related',
        description: 'Grading issues',
        isActive: true,
      },
    ]);
  });

  it('denies non-admin access to each required admin endpoint', async () => {
    const studentCookie = cookieFor('student-1', RoleName.STUDENT);
    const responses = [
      await request(app).get('/api/v1/admin/roles').set('Cookie', [studentCookie]),
      await request(app)
        .get('/api/v1/admin/users/student-1')
        .set('Cookie', [studentCookie]),
      await request(app)
        .patch('/api/v1/admin/users/student-1')
        .set('Cookie', [studentCookie])
        .send({ fullName: 'Unauthorized Update' }),
      await request(app).get('/api/v1/admin/departments').set('Cookie', [studentCookie]),
      await request(app).get('/api/v1/admin/categories').set('Cookie', [studentCookie]),
    ];

    for (const response of responses) {
      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('updates only allowed user profile fields and omits credentials from the response', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);
    const { prisma } = await import('../../src/config/prisma');
    vi.mocked(prisma.user.update).mockClear();

    const response = await request(app)
      .patch('/api/v1/admin/users/student-1')
      .set('Cookie', [adminCookie])
      .send({
        fullName: 'Updated Student Name',
        email: 'updated.student@dbu.edu.et',
        departmentId: 'dept-se',
        studentIdNumber: '1601998',
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.message).toBe('User account updated successfully');
    expect(response.body.data).toMatchObject({
      id: 'student-1',
      fullName: 'Updated Student Name',
      email: 'updated.student@dbu.edu.et',
      departmentId: 'dept-se',
      studentIdNumber: '1601998',
      accountStatus: AccountStatus.ACTIVE,
      role: { name: RoleName.STUDENT },
    });
    expect(response.body.data).not.toHaveProperty('password');
    expect(response.body.data).not.toHaveProperty('passwordHash');
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'student-1' },
        data: {
          fullName: 'Updated Student Name',
          email: 'updated.student@dbu.edu.et',
          departmentId: 'dept-se',
          studentIdNumber: '1601998',
        },
      }),
    );
  });

  it('rejects malformed, missing, and nonexistent user IDs for the applicable routes', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);

    const malformedGet = await request(app)
      .get('/api/v1/admin/users/bad%20id')
      .set('Cookie', [adminCookie]);
    expect(malformedGet.status).toBe(400);
    expect(malformedGet.body.error.code).toBe('VALIDATION_ERROR');
    expect(malformedGet.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'id' })]),
    );

    const malformedPatch = await request(app)
      .patch('/api/v1/admin/users/bad%20id')
      .set('Cookie', [adminCookie])
      .send({ fullName: 'Updated Name' });
    expect(malformedPatch.status).toBe(400);
    expect(malformedPatch.body.error.code).toBe('VALIDATION_ERROR');

    const nonexistentGet = await request(app)
      .get('/api/v1/admin/users/missing-user')
      .set('Cookie', [adminCookie]);
    expect(nonexistentGet.status).toBe(404);
    expect(nonexistentGet.body.error.code).toBe('USER_NOT_FOUND');

    const nonexistentPatch = await request(app)
      .patch('/api/v1/admin/users/missing-user')
      .set('Cookie', [adminCookie])
      .send({ fullName: 'Updated Name' });
    expect(nonexistentPatch.status).toBe(404);
    expect(nonexistentPatch.body.error.code).toBe('USER_NOT_FOUND');

    const missingPatchId = await request(app)
      .patch('/api/v1/admin/users')
      .set('Cookie', [adminCookie])
      .send({ fullName: 'Updated Name' });
    expect(missingPatchId.status).toBe(404);
    expect(missingPatchId.body.error.code).toBe('ROUTE_NOT_FOUND');
  });

  it('rejects empty, invalid, and unsupported user update fields without writing', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);
    const { prisma } = await import('../../src/config/prisma');
    vi.mocked(prisma.user.update).mockClear();

    const invalidBodies = [
      {},
      { email: 'not-an-email' },
      { fullName: 'ab' },
      { password: 'NotAllowed123!' },
      { passwordHash: 'NotAllowed123!' },
      { role: RoleName.SYSTEM_ADMIN },
      { accountStatus: AccountStatus.SUSPENDED },
    ];

    for (const body of invalidBodies) {
      const response = await request(app)
        .patch('/api/v1/admin/users/student-1')
        .set('Cookie', [adminCookie])
        .send(body);
      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('VALIDATION_ERROR');
    }

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('sanitizes service errors from each required admin endpoint', async () => {
    const adminCookie = cookieFor('admin-1', RoleName.SYSTEM_ADMIN);
    const { adminService } = await import('../../src/services/admin.service');

    const rolesError = 'roles datastore connection string';
    const rolesSpy = vi
      .spyOn(adminService, 'listRoles')
      .mockRejectedValueOnce(new Error(rolesError));
    const rolesResponse = await request(app)
      .get('/api/v1/admin/roles')
      .set('Cookie', [adminCookie]);
    expectSanitizedServerError(rolesResponse, rolesError);
    rolesSpy.mockRestore();

    const userError = 'private user datastore detail';
    const userSpy = vi
      .spyOn(adminService, 'getUserById')
      .mockRejectedValueOnce(new Error(userError));
    const userResponse = await request(app)
      .get('/api/v1/admin/users/student-1')
      .set('Cookie', [adminCookie]);
    expectSanitizedServerError(userResponse, userError);
    userSpy.mockRestore();

    const updateError = 'private profile update detail';
    const updateSpy = vi
      .spyOn(adminService, 'updateUser')
      .mockRejectedValueOnce(new Error(updateError));
    const updateResponse = await request(app)
      .patch('/api/v1/admin/users/student-1')
      .set('Cookie', [adminCookie])
      .send({ fullName: 'Updated Name' });
    expectSanitizedServerError(updateResponse, updateError);
    updateSpy.mockRestore();

    const departmentsError = 'private department datastore detail';
    const departmentsSpy = vi
      .spyOn(adminService, 'listDepartments')
      .mockRejectedValueOnce(new Error(departmentsError));
    const departmentsResponse = await request(app)
      .get('/api/v1/admin/departments')
      .set('Cookie', [adminCookie]);
    expectSanitizedServerError(departmentsResponse, departmentsError);
    departmentsSpy.mockRestore();

    const categoriesError = 'private category datastore detail';
    const categoriesSpy = vi
      .spyOn(adminService, 'listCategories')
      .mockRejectedValueOnce(new Error(categoriesError));
    const categoriesResponse = await request(app)
      .get('/api/v1/admin/categories')
      .set('Cookie', [adminCookie]);
    expectSanitizedServerError(categoriesResponse, categoriesError);
    categoriesSpy.mockRestore();
  });
});

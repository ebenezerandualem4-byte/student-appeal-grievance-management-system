import jwt from 'jsonwebtoken';
import { AccountStatus, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { caseId, departmentId } from './decision-fixtures';

export { caseId, departmentId };

export const departmentUserId = 'department-db-user';
export const collegeUserId = 'college-db-user';
export const avpUserId = 'avp-db-user';
export const presidentUserId = 'president-db-user';
export const JWT_SECRET = 'test-access-secret-16chars';

export const activeDepartmentUser = {
  id: departmentUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId,
  role: { name: RoleName.DEPARTMENT },
};

export const activeCollegeUser = {
  id: collegeUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.COLLEGE },
};

export const activeAvpUser = {
  id: avpUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.ACADEMIC_VICE_PRESIDENT },
};

export const activePresidentUser = {
  id: presidentUserId,
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.PRESIDENT },
};

export const activeStudentUser = {
  id: 'student-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.STUDENT },
};

export const activeIacUser = {
  id: 'iac-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.INITIAL_APPEAL_COMMITTEE },
};

export const activeAdminUser = {
  id: 'admin-db-user',
  accountStatus: AccountStatus.ACTIVE,
  departmentId: null,
  role: { name: RoleName.SYSTEM_ADMIN },
};

export const nonAuthorityUsers = [activeStudentUser, activeIacUser, activeAdminUser];

export function cookieFor(userId: string): string[] {
  const token = jwt.sign({ sub: userId, type: 'access' }, JWT_SECRET, { expiresIn: '15m' });
  return [`accessToken=${token}`];
}

export function configureTestEnvironment(): void {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
  process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
  process.env.JWT_ACCESS_SECRET = JWT_SECRET;
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';
}

export function buildRouteCaseRecord(
  stage: CaseStage,
  status: CaseStatus,
  overrides: Record<string, unknown> = {},
) {
  return {
    id: caseId,
    studentId: 'student-db-user',
    departmentId,
    currentStatus: status,
    currentLevel: stage,
    ...overrides,
  };
}

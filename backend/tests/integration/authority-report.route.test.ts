
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import express, { type Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import {
  AccountStatus,
  CaseStage,
  CaseStatus,
  DocumentType,
  RoleName,
} from '@prisma/client';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

const {
  mockUsers,
  mockTokens,
  mockCaseFindUnique,
  mockUserFindUnique,
  mockCanAccessCase,
  mockCountByCaseId,
  mockLockCaseAndCountDocuments,
  mockCreateDocument,
  mockRecordCaseHistory,
  mockUploadFile,
  mockRemoveFile,
  mockBuildStoragePath,
  mockTransaction,
} = vi.hoisted(() => ({
  mockUsers: new Map<string, Record<string, unknown>>(),
  mockTokens: new Map<string, string>(),
  mockCaseFindUnique: vi.fn(),
  mockUserFindUnique: vi.fn(),
  mockCanAccessCase: vi.fn(),
  mockCountByCaseId: vi.fn(),
  mockLockCaseAndCountDocuments: vi.fn(),
  mockCreateDocument: vi.fn(),
  mockRecordCaseHistory: vi.fn(),
  mockUploadFile: vi.fn(),
  mockRemoveFile: vi.fn(),
  mockBuildStoragePath: vi.fn(),
  mockTransaction: vi.fn(),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    user: {
      findUnique: mockUserFindUnique,
    },
    case: {
      findUnique: mockCaseFindUnique,
    },
    $transaction: mockTransaction,
  },
}));

vi.mock('../../src/utils/jwt', () => ({
  verifyAccessToken: vi.fn((token: string) => {
    const userId = mockTokens.get(token);

    if (!userId) {
      throw new Error('Invalid token');
    }

    return { sub: userId, type: 'access' };
  }),
}));

vi.mock('../../src/services/authorization.service', () => ({
  canAccessCase: mockCanAccessCase,
  canReadCaseAsPreviousAuthority: vi.fn().mockResolvedValue(false),
  canReadCase: vi.fn().mockResolvedValue(true),
  canAccessNotification: vi.fn().mockReturnValue(false),
  canDownloadDocumentWithHistory: vi.fn().mockResolvedValue(false),
}));

vi.mock('../../src/models/document.model', () => ({
  documentModel: {
    countByCaseId: mockCountByCaseId,
    lockCaseAndCountDocuments: mockLockCaseAndCountDocuments,
    create: mockCreateDocument,
  },
}));

vi.mock('../../src/services/storage.service', () => ({
  storageService: {
    buildStoragePath: mockBuildStoragePath,
    uploadFile: mockUploadFile,
    removeFile: mockRemoveFile,
  },
}));

vi.mock('../../src/services/case-history.service', () => ({
  CaseHistoryEventType: {
    DOCUMENT_UPLOADED: 'DOCUMENT_UPLOADED',
  },
  recordCaseHistory: mockRecordCaseHistory,
}));

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

const users = [
  {
    id: 'dept-user',
    role: RoleName.DEPARTMENT,
    departmentId: 'dept-1',
    token: 'dept-token',
  },
  {
    id: 'college-user',
    role: RoleName.COLLEGE,
    departmentId: null,
    token: 'college-token',
  },
  {
    id: 'avp-user',
    role: RoleName.ACADEMIC_VICE_PRESIDENT,
    departmentId: null,
    token: 'avp-token',
  },
  {
    id: 'president-user',
    role: RoleName.PRESIDENT,
    departmentId: null,
    token: 'president-token',
  },
  {
    id: 'student-user',
    role: RoleName.STUDENT,
    departmentId: 'dept-1',
    token: 'student-token',
  },
  {
    id: 'iac-user',
    role: RoleName.INITIAL_APPEAL_COMMITTEE,
    departmentId: null,
    token: 'iac-token',
  },
  {
    id: 'admin-user',
    role: RoleName.SYSTEM_ADMIN,
    departmentId: null,
    token: 'admin-token',
  },
];

const stageFixtures = {
  [RoleName.DEPARTMENT]: {
    currentLevel: CaseStage.DEPARTMENT,
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
  },
  [RoleName.COLLEGE]: {
    currentLevel: CaseStage.COLLEGE,
    currentStatus: CaseStatus.COLLEGE_REVIEW,
  },
  [RoleName.ACADEMIC_VICE_PRESIDENT]: {
    currentLevel: CaseStage.ACADEMIC_VICE_PRESIDENT,
    currentStatus: CaseStatus.AVP_REVIEW,
  },
  [RoleName.PRESIDENT]: {
    currentLevel: CaseStage.PRESIDENT,
    currentStatus: CaseStatus.PRESIDENT_REVIEW,
  },
};

let testApp: Express;
let mockCase: Record<string, string>;

function uploadPdf(token: string, caseId = 'case-1') {
  return request(testApp)
    .post(`/api/v1/cases/${caseId}/authority-reports`)
    .set('Cookie', `accessToken=${token}`)
    .attach('file', PDF_BYTES, {
      filename: 'authority-report.pdf',
      contentType: 'application/pdf',
    });
}

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.DATABASE_URL =
    'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
  process.env.DIRECT_URL =
    'postgresql://postgres:test@localhost:5432/postgres';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-16chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

  const caseRouter = (await import('../../src/routes/case.routes')).default;
  const { errorHandler } = await import('../../src/middlewares/errorHandler');

  testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/v1/cases', caseRouter);
  testApp.use(errorHandler);
});

beforeEach(() => {
  vi.clearAllMocks();

  mockUsers.clear();
  mockTokens.clear();

  for (const user of users) {
    mockUsers.set(user.id, {
      id: user.id,
      studentIdNumber: null,
      fullName: 'Integration Test User',
      email: `${user.id}@example.invalid`,
      passwordHash: 'not-used',
      accountStatus: AccountStatus.ACTIVE,
      departmentId: user.departmentId,
      createdAt: new Date(),
      role: { name: user.role },
    });

    mockTokens.set(user.token, user.id);
  }

  mockCase = {
    id: 'case-1',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentLevel: CaseStage.COLLEGE,
    currentStatus: CaseStatus.COLLEGE_REVIEW,
  };

  mockUserFindUnique.mockImplementation(async ({ where }: { where: { id: string } }) =>
    mockUsers.get(where.id) ?? null,
  );

  mockCaseFindUnique.mockImplementation(async () => ({ ...mockCase }));

  mockCanAccessCase.mockReturnValue(true);

  mockCountByCaseId.mockResolvedValue(0);

  mockLockCaseAndCountDocuments.mockImplementation(async () => ({
    currentStatus: mockCase.currentStatus,
    currentLevel: mockCase.currentLevel,
    documentCount: 0,
  }));

  mockBuildStoragePath.mockImplementation(
    (caseId: string, fileName: string) =>
      `cases/${caseId}/test-${fileName}`,
  );

  mockUploadFile.mockResolvedValue(undefined);
  mockRemoveFile.mockResolvedValue(undefined);
  mockRecordCaseHistory.mockResolvedValue(undefined);

  mockCreateDocument.mockImplementation(async (_tx, data) => ({
    id: 'doc-authority-1',
    caseId: data.caseId,
    documentType: data.documentType,
    fileName: data.fileName,
    mimeType: data.mimeType,
    fileSizeBytes: data.fileSizeBytes,
    uploadDate: new Date('2026-12-18T00:00:00.000Z'),
  }));

  mockTransaction.mockImplementation(
    async (callback: (tx: object) => Promise<unknown>) =>
      callback({}),
  );
});

describe('Authority Report Upload API', () => {
  describe('Authentication and authorization', () => {
    it('returns 401 when authentication is missing', async () => {
      const response = await request(testApp)
        .post('/api/v1/cases/case-1/authority-reports')
        .attach('file', PDF_BYTES, {
          filename: 'report.pdf',
          contentType: 'application/pdf',
        });

      expect(response.status).toBe(401);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it.each([
      ['student-token', 'student'],
      ['iac-token', 'IAC'],
      ['admin-token', 'system administrator'],
    ])('rejects %s (%s) with 403', async (token) => {
      const response = await uploadPdf(token);

      expect(response.status).toBe(403);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });
  });

  describe('Successful authority uploads', () => {
    it.each([
      ['dept-token', RoleName.DEPARTMENT],
      ['college-token', RoleName.COLLEGE],
      ['avp-token', RoleName.ACADEMIC_VICE_PRESIDENT],
      ['president-token', RoleName.PRESIDENT],
    ])('allows the correct authority stage for role %s', async (token, role) => {
      const fixture = stageFixtures[role as keyof typeof stageFixtures];

      mockCase.currentLevel = fixture.currentLevel;
      mockCase.currentStatus = fixture.currentStatus;

      const response = await uploadPdf(token);

      expect(response.status).toBe(201);
      expect(response.body.success).toBe(true);
      expect(response.body.data.documentType).toBe(DocumentType.AUTHORITY_REPORT);
      expect(response.body.data.fileName).toBe('authority-report.pdf');
      expect(response.body.data).not.toHaveProperty('storagePath');

      expect(mockUploadFile).toHaveBeenCalledOnce();
      expect(mockCreateDocument).toHaveBeenCalledOnce();
      expect(mockRecordCaseHistory).toHaveBeenCalledOnce();
    });
  });

  describe('File validation', () => {
    it('rejects a missing file with 400', async () => {
      const response = await request(testApp)
        .post('/api/v1/cases/case-1/authority-reports')
        .set('Cookie', 'accessToken=college-token');

      expect(response.status).toBe(400);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects a spoofed PDF file with 415', async () => {
      const response = await request(testApp)
        .post('/api/v1/cases/case-1/authority-reports')
        .set('Cookie', 'accessToken=college-token')
        .attach('file', Buffer.from('not a PDF'), {
          filename: 'report.pdf',
          contentType: 'application/pdf',
        });

      expect(response.status).toBe(415);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects an unsupported file extension', async () => {
      const response = await request(testApp)
        .post('/api/v1/cases/case-1/authority-reports')
        .set('Cookie', 'accessToken=college-token')
        .attach('file', PDF_BYTES, {
          filename: 'report.exe',
          contentType: 'application/pdf',
        });

      expect(response.status).toBe(415);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });
  });

  describe('Case authorization and workflow validation', () => {
    it('rejects a department user from another department', async () => {
      mockCase.departmentId = 'another-department';
      mockCase.currentLevel = CaseStage.DEPARTMENT;
      mockCase.currentStatus = CaseStatus.DEPARTMENT_REVIEW;

      const response = await uploadPdf('dept-token');

      expect(response.status).toBe(403);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects an authority user when the case is at another stage', async () => {
      mockCase.currentLevel = CaseStage.DEPARTMENT;
      mockCase.currentStatus = CaseStatus.DEPARTMENT_REVIEW;

      const response = await uploadPdf('college-token');

      expect(response.status).toBe(409);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects a closed case', async () => {
      mockCase.currentLevel = CaseStage.COLLEGE;
      mockCase.currentStatus = CaseStatus.RESOLVED_CLOSED;

      const response = await uploadPdf('college-token');

      expect(response.status).toBe(400);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects a nonexistent case', async () => {
      mockCaseFindUnique.mockResolvedValue(null);

      const response = await uploadPdf('college-token');

      expect(response.status).toBe(404);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects an upload when the attachment limit is reached', async () => {
      mockCountByCaseId.mockResolvedValue(5);

      const response = await uploadPdf('college-token');

      expect(response.status).toBe(400);
      expect(mockUploadFile).not.toHaveBeenCalled();
    });
  });

  describe('Transaction and storage cleanup', () => {
    it('removes the stored file when document persistence fails', async () => {
      const internalError =
        'postgres://private-user:db-password@internal/db; REPORT_KEY=private-token';
      mockCreateDocument.mockRejectedValue(new Error(internalError));

      const response = await uploadPdf('college-token');

      expectSanitizedInternalServerError(response, internalError);
      expect(mockUploadFile).toHaveBeenCalledOnce();
      expect(mockRemoveFile).toHaveBeenCalledWith(
        'cases/case-1/test-authority-report.pdf',
      );
      expect(mockRecordCaseHistory).not.toHaveBeenCalled();
    });
  });
});

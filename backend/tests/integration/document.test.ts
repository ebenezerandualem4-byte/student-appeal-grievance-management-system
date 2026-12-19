import { describe, it, expect, beforeAll, beforeEach, vi } from 'vitest';
import express, { Express } from 'express';
import cookieParser from 'cookie-parser';
import request from 'supertest';
import { AccountStatus, CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

interface MockDocRow {
  id: string;
  caseId: string;
  uploadedById: string;
  documentType: DocumentType;
  fileName: string;
  mimeType: string;
  fileSizeBytes: number;
  storagePath: string;
  uploadDate: Date;
}

interface MockCaseRow {
  id: string;
  studentId: string;
  departmentId: string;
  currentStatus: CaseStatus;
  currentLevel: CaseStage;
}

const mockUsers = {
  'student-1': {
    id: 'student-1',
    studentIdNumber: 'TEST-1001',
    fullName: 'Test Student',
    email: 'student1@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-1',
    createdAt: new Date(),
    role: { name: RoleName.STUDENT },
  },
  'student-2': {
    id: 'student-2',
    studentIdNumber: 'TEST-1002',
    fullName: 'Other Student',
    email: 'student2@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-2',
    createdAt: new Date(),
    role: { name: RoleName.STUDENT },
  },
  'staff-iac': {
    id: 'staff-iac',
    studentIdNumber: null,
    fullName: 'IAC Member',
    email: 'iac@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.INITIAL_APPEAL_COMMITTEE },
  },
  'staff-dept': {
    id: 'staff-dept',
    studentIdNumber: null,
    fullName: 'Dept Reviewer',
    email: 'dept@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: 'dept-1',
    createdAt: new Date(),
    role: { name: RoleName.DEPARTMENT },
  },
  'staff-college': {
    id: 'staff-college',
    studentIdNumber: null,
    fullName: 'College Dean',
    email: 'college@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.COLLEGE },
  },
  'staff-avp': {
    id: 'staff-avp',
    studentIdNumber: null,
    fullName: 'Academic VP',
    email: 'avp@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.ACADEMIC_VICE_PRESIDENT },
  },
  'staff-president': {
    id: 'staff-president',
    studentIdNumber: null,
    fullName: 'University President',
    email: 'president@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.PRESIDENT },
  },
  'staff-admin': {
    id: 'staff-admin',
    studentIdNumber: null,
    fullName: 'System Admin',
    email: 'admin@example.invalid',
    passwordHash: 'hash',
    accountStatus: AccountStatus.ACTIVE,
    departmentId: null,
    createdAt: new Date(),
    role: { name: RoleName.SYSTEM_ADMIN },
  },
};

const mockCases: Record<string, MockCaseRow> = {
  'case-1': {
    id: 'case-1',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentStatus: CaseStatus.SUBMITTED,
    currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
  },
  'case-dept': {
    id: 'case-dept',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
    currentLevel: CaseStage.DEPARTMENT,
  },
  'case-dept-other': {
    id: 'case-dept-other',
    studentId: 'student-2',
    departmentId: 'dept-2',
    currentStatus: CaseStatus.DEPARTMENT_REVIEW,
    currentLevel: CaseStage.DEPARTMENT,
  },
  'case-college': {
    id: 'case-college',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentStatus: CaseStatus.COLLEGE_REVIEW,
    currentLevel: CaseStage.COLLEGE,
  },
  'case-avp': {
    id: 'case-avp',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentStatus: CaseStatus.AVP_REVIEW,
    currentLevel: CaseStage.ACADEMIC_VICE_PRESIDENT,
  },
  'case-president': {
    id: 'case-president',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentStatus: CaseStatus.PRESIDENT_REVIEW,
    currentLevel: CaseStage.PRESIDENT,
  },
  'case-court': {
    id: 'case-court',
    studentId: 'student-1',
    departmentId: 'dept-1',
    currentStatus: CaseStatus.REFERRED_TO_COURT,
    currentLevel: CaseStage.COURT,
  },
};

const seededDownloadDocs: MockDocRow[] = [
  {
    id: 'doc-iac-evidence',
    caseId: 'case-1',
    uploadedById: 'student-1',
    documentType: DocumentType.EVIDENCE,
    fileName: 'iac-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-1/uuid-iac-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-iac-report',
    caseId: 'case-1',
    uploadedById: 'staff-iac',
    documentType: DocumentType.INVESTIGATION_REPORT,
    fileName: 'iac-report.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-1/uuid-iac-report.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-dept-evidence',
    caseId: 'case-dept',
    uploadedById: 'student-1',
    documentType: DocumentType.EVIDENCE,
    fileName: 'dept-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-dept/uuid-dept-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-dept-other-evidence',
    caseId: 'case-dept-other',
    uploadedById: 'student-2',
    documentType: DocumentType.EVIDENCE,
    fileName: 'dept-other-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-dept-other/uuid-dept-other-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-college-evidence',
    caseId: 'case-college',
    uploadedById: 'student-1',
    documentType: DocumentType.EVIDENCE,
    fileName: 'college-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-college/uuid-college-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-avp-evidence',
    caseId: 'case-avp',
    uploadedById: 'student-1',
    documentType: DocumentType.EVIDENCE,
    fileName: 'avp-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-avp/uuid-avp-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-president-evidence',
    caseId: 'case-president',
    uploadedById: 'student-1',
    documentType: DocumentType.EVIDENCE,
    fileName: 'president-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-president/uuid-president-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
  {
    id: 'doc-court-evidence',
    caseId: 'case-court',
    uploadedById: 'student-1',
    documentType: DocumentType.EVIDENCE,
    fileName: 'court-evidence.pdf',
    mimeType: 'application/pdf',
    fileSizeBytes: PDF_BYTES.length,
    storagePath: 'cases/case-court/uuid-court-evidence.pdf',
    uploadDate: new Date('2026-12-14T00:00:00.000Z'),
  },
];

let mockDocuments: MockDocRow[] = [];

const mockStorageUpload = vi.fn();
const mockStorageRemove = vi.fn();
const mockStorageCreateSignedUrl = vi.fn();

vi.mock('../../src/config/supabase', () => ({
  STORAGE_BUCKET: 'case-documents',
  supabaseAdmin: {
    storage: {
      from: vi.fn(() => ({
        upload: mockStorageUpload,
        remove: mockStorageRemove,
        createSignedUrl: mockStorageCreateSignedUrl,
      })),
    },
  },
}));

vi.mock('../../src/config/prisma', () => {
  const txClient = {
    $queryRaw: vi.fn(async () => [
      { id: mockCases['case-1']!.id, currentStatus: mockCases['case-1']!.currentStatus },
    ]),
    document: {
      count: vi.fn(async ({ where }: { where: { caseId: string } }) => {
        return mockDocuments.filter((d) => d.caseId === where.caseId).length;
      }),
      create: vi.fn(async ({ data }: { data: Omit<MockDocRow, 'id' | 'uploadDate'> }) => {
        const row: MockDocRow = {
          id: `doc-${mockDocuments.length + 1}`,
          ...data,
          uploadDate: new Date('2026-12-14T00:00:00.000Z'),
        };
        mockDocuments.push(row);
        return {
          id: row.id,
          caseId: row.caseId,
          documentType: row.documentType,
          fileName: row.fileName,
          mimeType: row.mimeType,
          fileSizeBytes: row.fileSizeBytes,
          uploadDate: row.uploadDate,
        };
      }),
    },
    caseHistory: {
      create: vi.fn(async () => ({})),
    },
  };

  return {
    prisma: {
      user: {
        findUnique: vi.fn(async ({ where }: { where: { id?: string } }) => {
          return where.id
            ? ((mockUsers as Record<string, (typeof mockUsers)['student-1']>)[where.id] ?? null)
            : null;
        }),
      },
      case: {
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          return mockCases[where.id] ?? null;
        }),
      },
      document: {
        count: vi.fn(async ({ where }: { where: { caseId: string } }) => {
          return mockDocuments.filter((d) => d.caseId === where.caseId).length;
        }),
        findUnique: vi.fn(async ({ where }: { where: { id: string } }) => {
          const found =
            mockDocuments.find((d) => d.id === where.id) ??
            seededDownloadDocs.find((d) => d.id === where.id);
          if (!found) return null;
          return {
            ...found,
            case: mockCases[found.caseId]!,
          };
        }),
      },
      $transaction: vi.fn(async (cb: (tx: typeof txClient) => Promise<unknown>) => cb(txClient)),
    },
  };
});

const TOKEN_TO_USER: Record<string, { sub: string; role: RoleName }> = {
  'student-1-token': { sub: 'student-1', role: RoleName.STUDENT },
  'student-2-token': { sub: 'student-2', role: RoleName.STUDENT },
  'iac-token': { sub: 'staff-iac', role: RoleName.INITIAL_APPEAL_COMMITTEE },
  'dept-token': { sub: 'staff-dept', role: RoleName.DEPARTMENT },
  'college-token': { sub: 'staff-college', role: RoleName.COLLEGE },
  'avp-token': { sub: 'staff-avp', role: RoleName.ACADEMIC_VICE_PRESIDENT },
  'president-token': { sub: 'staff-president', role: RoleName.PRESIDENT },
  'admin-token': { sub: 'staff-admin', role: RoleName.SYSTEM_ADMIN },
};

vi.mock('../../src/utils/jwt', () => ({
  verifyAccessToken: vi.fn((token: string) => {
    const entry = TOKEN_TO_USER[token];
    if (entry) {
      return { sub: entry.sub, role: entry.role, type: 'access' };
    }
    throw new Error('Invalid token');
  }),
}));

let testApp: Express;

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

  const caseRouter = (await import('../../src/routes/case.routes')).default;
  const documentRouter = (await import('../../src/routes/document.routes')).default;
  const { errorHandler } = await import('../../src/middlewares/errorHandler');

  testApp = express();
  testApp.use(express.json());
  testApp.use(cookieParser());
  testApp.use('/api/v1/cases', caseRouter);
  testApp.use('/api/v1/documents', documentRouter);
  testApp.use(errorHandler);
});

beforeEach(() => {
  mockDocuments = [];
  vi.clearAllMocks();
  mockStorageUpload.mockResolvedValue({ data: { path: 'ok' }, error: null });
  mockStorageRemove.mockResolvedValue({ data: [], error: null });
  mockStorageCreateSignedUrl.mockResolvedValue({
    data: { signedUrl: 'https://example.supabase.co/storage/v1/object/sign/case-documents/signed' },
    error: null,
  });
});

describe('Evidence Upload & Secure Download (Issue 08 - Phase 4.2)', () => {
  it('returns 401 when unauthenticated on upload', async () => {
    const res = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .attach('file', PDF_BYTES, { filename: 'evidence.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 for authenticated non-student upload', async () => {
    const res = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=dept-token'])
      .attach('file', PDF_BYTES, { filename: 'evidence.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 400 when file is missing', async () => {
    const res = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=student-1-token']);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FILE_REQUIRED');
  });

  it('rejects unexpected multipart fields before uploading evidence', async () => {
    const res = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=student-1-token'])
      .field('comment', 'unexpected metadata')
      .attach('file', PDF_BYTES, { filename: 'evidence.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'comment' })]),
    );
    expect(mockStorageUpload).not.toHaveBeenCalled();
  });

  it('returns 415 for invalid/spoofed file', async () => {
    const res = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=student-1-token'])
      .attach('file', Buffer.from('not a pdf'), {
        filename: 'spoof.pdf',
        contentType: 'application/pdf',
      });

    expect(res.status).toBe(415);
    expect(res.body.error.code).toBe('INVALID_FILE_SIGNATURE');
  });

  it('returns 413 for oversized file (> 10 MB)', async () => {
    const oversized = Buffer.alloc(10 * 1024 * 1024 + 10, 0x25);
    const res = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=student-1-token'])
      .attach('file', oversized, { filename: 'huge.pdf', contentType: 'application/pdf' });

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
  });

  it('uploads valid PDF evidence, returns 201 without storagePath, and allows authorized 60s download', async () => {
    const uploadRes = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=student-1-token'])
      .attach('file', PDF_BYTES, { filename: 'grade-sheet.pdf', contentType: 'application/pdf' });

    expect(uploadRes.status).toBe(201);
    expect(uploadRes.body.success).toBe(true);
    expect(uploadRes.body.data).toMatchObject({
      id: 'doc-1',
      caseId: 'case-1',
      documentType: DocumentType.EVIDENCE,
      fileName: 'grade-sheet.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: PDF_BYTES.length,
    });
    expect(uploadRes.body.data).not.toHaveProperty('storagePath');

    // Unauthorized download (other student)
    const forbiddenDownload = await request(testApp)
      .get('/api/v1/documents/doc-1/download')
      .set('Cookie', ['accessToken=student-2-token']);
    expect(forbiddenDownload.status).toBe(403);
    expect(forbiddenDownload.body.error.code).toBe('FORBIDDEN');
    expect(mockStorageCreateSignedUrl).not.toHaveBeenCalled();

    // Authorized download (owner student)
    const downloadRes = await request(testApp)
      .get('/api/v1/documents/doc-1/download')
      .set('Cookie', ['accessToken=student-1-token']);
    expect(downloadRes.status).toBe(200);
    expect(downloadRes.body).toEqual({
      success: true,
      data: {
        signedUrl: 'https://example.supabase.co/storage/v1/object/sign/case-documents/signed',
        expiresInSeconds: 60,
      },
    });
    expect(downloadRes.body.data).not.toHaveProperty('storagePath');
    expect(mockStorageCreateSignedUrl).toHaveBeenCalledTimes(1);
  });

  it('sanitizes an unexpected evidence-storage upload error', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; STORAGE_KEY=private-token';
    const { documentService } = await import('../../src/services/document.service');
    const uploadSpy = vi
      .spyOn(documentService, 'uploadStudentEvidence')
      .mockRejectedValueOnce(new Error(internalError));

    const response = await request(testApp)
      .post('/api/v1/cases/case-1/documents')
      .set('Cookie', ['accessToken=student-1-token'])
      .attach('file', PDF_BYTES, { filename: 'evidence.pdf', contentType: 'application/pdf' });

    expect(uploadSpy).toHaveBeenCalledOnce();
    expectSanitizedInternalServerError(response, internalError);
    uploadSpy.mockRestore();
    expect(mockDocuments).toHaveLength(0);
  });
});

describe('Staff & Role-Scoped Document Download Authorization (Issue 08 - Phase 4.5.2)', () => {
  describe('Missing authentication and nonexistent document', () => {
    it('returns 401 UNAUTHORIZED when unauthenticated without calling signed URL generator', async () => {
      const res = await request(testApp).get('/api/v1/documents/doc-iac-evidence/download');

      expect(res.status).toBe(401);
      expect(res.body).toEqual({
        success: false,
        error: {
          code: 'UNAUTHORIZED',
          message: 'Authentication token is missing',
          details: [],
        },
      });
      expect(mockStorageCreateSignedUrl).not.toHaveBeenCalled();
    });

    it('returns 404 DOCUMENT_NOT_FOUND for nonexistent document without calling signed URL generator', async () => {
      const res = await request(testApp)
        .get('/api/v1/documents/nonexistent-doc/download')
        .set('Cookie', ['accessToken=iac-token']);

      expect(res.status).toBe(404);
      expect(res.body).toEqual({
        success: false,
        error: {
          code: 'DOCUMENT_NOT_FOUND',
          message: 'Document not found',
          details: [],
        },
      });
      expect(mockStorageCreateSignedUrl).not.toHaveBeenCalled();
    });
  });

  describe('Positive staff download authorization', () => {
    it.each([
      {
        label: 'INITIAL_APPEAL_COMMITTEE downloading EVIDENCE at IAC stage',
        token: 'iac-token',
        docId: 'doc-iac-evidence',
        storagePath: 'cases/case-1/uuid-iac-evidence.pdf',
      },
      {
        label: 'INITIAL_APPEAL_COMMITTEE downloading INVESTIGATION_REPORT at IAC stage',
        token: 'iac-token',
        docId: 'doc-iac-report',
        storagePath: 'cases/case-1/uuid-iac-report.pdf',
      },
      {
        label: 'DEPARTMENT downloading EVIDENCE from forwarded case in own department',
        token: 'dept-token',
        docId: 'doc-dept-evidence',
        storagePath: 'cases/case-dept/uuid-dept-evidence.pdf',
      },
      {
        label: 'COLLEGE downloading EVIDENCE at COLLEGE stage',
        token: 'college-token',
        docId: 'doc-college-evidence',
        storagePath: 'cases/case-college/uuid-college-evidence.pdf',
      },
      {
        label: 'COLLEGE downloading EVIDENCE after escalation to AVP (read-only)',
        token: 'college-token',
        docId: 'doc-avp-evidence',
        storagePath: 'cases/case-avp/uuid-avp-evidence.pdf',
      },
      {
        label: 'ACADEMIC_VICE_PRESIDENT downloading EVIDENCE at ACADEMIC_VICE_PRESIDENT stage',
        token: 'avp-token',
        docId: 'doc-avp-evidence',
        storagePath: 'cases/case-avp/uuid-avp-evidence.pdf',
      },
      {
        label: 'PRESIDENT downloading EVIDENCE at PRESIDENT stage',
        token: 'president-token',
        docId: 'doc-president-evidence',
        storagePath: 'cases/case-president/uuid-president-evidence.pdf',
      },
      {
        label: 'PRESIDENT downloading EVIDENCE at COURT stage',
        token: 'president-token',
        docId: 'doc-court-evidence',
        storagePath: 'cases/case-court/uuid-court-evidence.pdf',
      },
    ])('allows $label', async ({ token, docId, storagePath }) => {
      const res = await request(testApp)
        .get(`/api/v1/documents/${docId}/download`)
        .set('Cookie', [`accessToken=${token}`]);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        success: true,
        data: {
          signedUrl: 'https://example.supabase.co/storage/v1/object/sign/case-documents/signed',
          expiresInSeconds: 60,
        },
      });
      expect(res.body.data).not.toHaveProperty('storagePath');
      expect(mockStorageCreateSignedUrl).toHaveBeenCalledTimes(1);
      expect(mockStorageCreateSignedUrl).toHaveBeenCalledWith(storagePath, 60);
    });

    it('sanitizes an unexpected signed-download URL error', async () => {
      const internalError =
        'postgres://private-user:db-password@internal/db; STORAGE_KEY=private-token';
      const { documentService } = await import('../../src/services/document.service');
      const downloadSpy = vi
        .spyOn(documentService, 'getSignedDownloadUrl')
        .mockRejectedValueOnce(new Error(internalError));

      const response = await request(testApp)
        .get('/api/v1/documents/doc-iac-evidence/download')
        .set('Cookie', ['accessToken=iac-token']);

      expectSanitizedInternalServerError(response, internalError);
      expect(downloadSpy).toHaveBeenCalledOnce();
      downloadSpy.mockRestore();
    });
  });

  describe('Negative role and scope authorization', () => {
    it.each([
      {
        label: 'STUDENT attempting to download INVESTIGATION_REPORT from own case',
        token: 'student-1-token',
        docId: 'doc-iac-report',
      },
      {
        label: 'INITIAL_APPEAL_COMMITTEE accessing a COLLEGE-stage case',
        token: 'iac-token',
        docId: 'doc-college-evidence',
      },
      {
        label: 'DEPARTMENT accessing a SUBMITTED (un-forwarded) case',
        token: 'dept-token',
        docId: 'doc-iac-evidence',
      },
      {
        label: 'DEPARTMENT accessing another department case',
        token: 'dept-token',
        docId: 'doc-dept-other-evidence',
      },
      {
        label: 'COLLEGE accessing a DEPARTMENT-stage case before escalation',
        token: 'college-token',
        docId: 'doc-dept-evidence',
      },
      {
        label: 'ACADEMIC_VICE_PRESIDENT accessing a case outside AVP stage',
        token: 'avp-token',
        docId: 'doc-college-evidence',
      },
      {
        label: 'PRESIDENT accessing a case outside PRESIDENT/COURT stage',
        token: 'president-token',
        docId: 'doc-avp-evidence',
      },
      {
        label: 'SYSTEM_ADMIN attempting to download any case document',
        token: 'admin-token',
        docId: 'doc-iac-evidence',
      },
    ])(
      'returns 403 FORBIDDEN for $label without generating signed URL',
      async ({ token, docId }) => {
        const res = await request(testApp)
          .get(`/api/v1/documents/${docId}/download`)
          .set('Cookie', [`accessToken=${token}`]);

        expect(res.status).toBe(403);
        expect(res.body).toEqual({
          success: false,
          error: {
            code: 'FORBIDDEN',
            message: 'You do not have permission to access this document',
            details: [],
          },
        });
        expect(mockStorageCreateSignedUrl).not.toHaveBeenCalled();
      },
    );
  });
});

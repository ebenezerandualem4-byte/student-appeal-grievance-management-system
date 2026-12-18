import { CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../../src/types/express';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

const {
  mockFindUnique,
  mockCountByCaseId,
  mockLockCaseAndCountDocuments,
  mockCreateDocument,
  mockCaseHistoryCreate,
  mockTransaction,
  mockUploadFile,
  mockRemoveFile,
  mockBuildStoragePath,
} = vi.hoisted(() => ({
  mockFindUnique: vi.fn(),
  mockCountByCaseId: vi.fn(),
  mockLockCaseAndCountDocuments: vi.fn(),
  mockCreateDocument: vi.fn(),
  mockCaseHistoryCreate: vi.fn(),
  mockTransaction: vi.fn(),
  mockUploadFile: vi.fn(),
  mockRemoveFile: vi.fn(),
  mockBuildStoragePath: vi.fn(
    (caseId: string, fileName: string) => `cases/${caseId}/uuid-${fileName}`,
  ),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    case: { findUnique: mockFindUnique },
    $transaction: mockTransaction,
  },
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

import { authorityReportService } from '../../src/services/authority-report.service';

const validFile = {
  originalname: 'college-report.pdf',
  mimetype: 'application/pdf',
  size: PDF_BYTES.length,
  buffer: PDF_BYTES,
};

const collegeActor: AuthenticatedUser = {
  id: 'college-1',
  role: RoleName.COLLEGE,
  departmentId: null,
};

const deptActor: AuthenticatedUser = {
  id: 'dept-1',
  role: RoleName.DEPARTMENT,
  departmentId: 'dept-se',
};

const iacActor: AuthenticatedUser = {
  id: 'iac-1',
  role: RoleName.INITIAL_APPEAL_COMMITTEE,
  departmentId: null,
};

describe('authorityReportService (Unit)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindUnique.mockResolvedValue({
      id: 'case-1',
      studentId: 'student-1',
      departmentId: 'dept-se',
      currentStatus: CaseStatus.COLLEGE_REVIEW,
      currentLevel: CaseStage.COLLEGE,
    });
    mockCountByCaseId.mockResolvedValue(0);
    mockUploadFile.mockResolvedValue(undefined);
    mockRemoveFile.mockResolvedValue(undefined);
    mockTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({ caseHistory: { create: mockCaseHistoryCreate } }),
    );
  });

  it('counts only AUTHORITY_REPORT documents and logs CaseHistory atomically', async () => {
    const createdDoc = {
      id: 'doc-auth-1',
      caseId: 'case-1',
      documentType: DocumentType.AUTHORITY_REPORT,
      fileName: 'college-report.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: PDF_BYTES.length,
      uploadDate: new Date('2026-12-17T00:00:00.000Z'),
    };
    mockLockCaseAndCountDocuments.mockResolvedValue({
      currentStatus: CaseStatus.COLLEGE_REVIEW,
      currentLevel: CaseStage.COLLEGE,
      documentCount: 0,
    });
    mockCreateDocument.mockResolvedValue(createdDoc);
    mockCaseHistoryCreate.mockResolvedValue({});

    const result = await authorityReportService.uploadAuthorityReport({
      caseId: 'case-1',
      actor: collegeActor,
      file: validFile,
    });

    expect(result).toEqual(createdDoc);
    expect(mockCountByCaseId).toHaveBeenCalledWith('case-1', DocumentType.AUTHORITY_REPORT);
    expect(mockLockCaseAndCountDocuments).toHaveBeenCalledWith(
      expect.anything(),
      'case-1',
      DocumentType.AUTHORITY_REPORT,
    );
    expect(mockCreateDocument).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({
        caseId: 'case-1',
        uploadedById: 'college-1',
        documentType: DocumentType.AUTHORITY_REPORT,
      }),
    );
    expect(mockCaseHistoryCreate).toHaveBeenCalledWith({
      data: {
        caseId: 'case-1',
        userId: 'college-1',
        activityDescription: 'DOCUMENT_UPLOADED: College uploaded an authority report.',
        previousStatus: CaseStatus.COLLEGE_REVIEW,
        newStatus: CaseStatus.COLLEGE_REVIEW,
      },
    });
  });

  it('rejects non-authority roles (IAC) and cross-department uploads with 403', async () => {
    await expect(
      authorityReportService.uploadAuthorityReport({
        caseId: 'case-1',
        actor: iacActor,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    mockFindUnique.mockResolvedValue({
      id: 'case-1',
      studentId: 'student-1',
      departmentId: 'dept-cs',
      currentStatus: CaseStatus.DEPARTMENT_REVIEW,
      currentLevel: CaseStage.DEPARTMENT,
    });

    await expect(
      authorityReportService.uploadAuthorityReport({
        caseId: 'case-1',
        actor: deptActor,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
  });

  it('rejects uploads when the case is no longer at the caller stage and cleans up storage', async () => {
    mockLockCaseAndCountDocuments.mockResolvedValue({
      currentStatus: CaseStatus.ESCALATED_TO_AVP,
      currentLevel: CaseStage.ACADEMIC_VICE_PRESIDENT,
      documentCount: 0,
    });

    await expect(
      authorityReportService.uploadAuthorityReport({
        caseId: 'case-1',
        actor: collegeActor,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

    expect(mockRemoveFile).toHaveBeenCalledWith('cases/case-1/uuid-college-report.pdf');
    expect(mockCaseHistoryCreate).not.toHaveBeenCalled();
  });
});

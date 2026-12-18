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
    decision: { count: vi.fn().mockResolvedValue(0) },
    caseEscalation: { count: vi.fn().mockResolvedValue(0) },
    courtReferral: { count: vi.fn().mockResolvedValue(0) },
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

import { canDownloadDocumentWithHistory } from '../../src/services/authorization.service';
import { courtDocumentService } from '../../src/services/court-document.service';

const validFile = {
  originalname: 'court-ruling.pdf',
  mimetype: 'application/pdf',
  size: PDF_BYTES.length,
  buffer: PDF_BYTES,
};

const presidentActor: AuthenticatedUser = {
  id: 'president-1',
  role: RoleName.PRESIDENT,
  departmentId: null,
};

const adminActor: AuthenticatedUser = {
  id: 'admin-1',
  role: RoleName.SYSTEM_ADMIN,
  departmentId: null,
};

const studentOwner: AuthenticatedUser = {
  id: 'student-owner',
  role: RoleName.STUDENT,
  departmentId: 'dept-se',
};

const otherStudent: AuthenticatedUser = {
  id: 'student-other',
  role: RoleName.STUDENT,
  departmentId: 'dept-se',
};

describe('courtDocumentService (Unit)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFindUnique.mockResolvedValue({
      id: 'case-1',
      currentStatus: CaseStatus.REFERRED_TO_COURT,
      currentLevel: CaseStage.COURT,
    });
    mockCountByCaseId.mockResolvedValue(0);
    mockUploadFile.mockResolvedValue(undefined);
    mockRemoveFile.mockResolvedValue(undefined);
    mockTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({ caseHistory: { create: mockCaseHistoryCreate } }),
    );
  });

  it('uploads a COURT_DOCUMENT for President during REFERRED_TO_COURT or COURT_OUTCOME_RECORDED and logs CaseHistory', async () => {
    for (const status of [CaseStatus.REFERRED_TO_COURT, CaseStatus.COURT_OUTCOME_RECORDED]) {
      vi.clearAllMocks();
      mockFindUnique.mockResolvedValue({
        id: 'case-1',
        currentStatus: status,
        currentLevel: CaseStage.COURT,
      });
      mockCountByCaseId.mockResolvedValue(0);
      mockUploadFile.mockResolvedValue(undefined);
      mockTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
        cb({ caseHistory: { create: mockCaseHistoryCreate } }),
      );
      mockLockCaseAndCountDocuments.mockResolvedValue({
        currentStatus: status,
        currentLevel: CaseStage.COURT,
        documentCount: 0,
      });
      const createdDoc = {
        id: 'doc-court-1',
        caseId: 'case-1',
        documentType: DocumentType.COURT_DOCUMENT,
        fileName: 'court-ruling.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: PDF_BYTES.length,
        uploadDate: new Date(),
      };
      mockCreateDocument.mockResolvedValue(createdDoc);

      const result = await courtDocumentService.uploadCourtDocument({
        caseId: 'case-1',
        actor: presidentActor,
        file: validFile,
      });

      expect(result).toEqual(createdDoc);
      expect(mockCountByCaseId).toHaveBeenCalledWith('case-1', DocumentType.COURT_DOCUMENT);
      expect(mockCaseHistoryCreate).toHaveBeenCalledWith({
        data: {
          caseId: 'case-1',
          userId: presidentActor.id,
          activityDescription: 'External Court document attached (court-ruling.pdf).',
          previousStatus: status,
          newStatus: status,
        },
      });
    }
  });

  it('rejects non-President/Admin roles and rejects closed or non-Court cases', async () => {
    await expect(
      courtDocumentService.uploadCourtDocument({
        caseId: 'case-1',
        actor: studentOwner,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

    mockFindUnique.mockResolvedValueOnce({
      id: 'case-1',
      currentStatus: CaseStatus.RESOLVED_CLOSED,
      currentLevel: CaseStage.CLOSED,
    });
    await expect(
      courtDocumentService.uploadCourtDocument({
        caseId: 'case-1',
        actor: presidentActor,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 400, code: 'CASE_CLOSED' });

    mockFindUnique.mockResolvedValueOnce({
      id: 'case-1',
      currentStatus: CaseStatus.PRESIDENT_REVIEW,
      currentLevel: CaseStage.PRESIDENT,
    });
    await expect(
      courtDocumentService.uploadCourtDocument({
        caseId: 'case-1',
        actor: presidentActor,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });

    mockFindUnique.mockResolvedValueOnce({
      id: 'case-1',
      currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
      currentLevel: CaseStage.COURT,
    });
    await expect(
      courtDocumentService.uploadCourtDocument({
        caseId: 'case-1',
        actor: adminActor,
        file: validFile,
      }),
    ).rejects.toMatchObject({ statusCode: 409, code: 'INVALID_STATE_TRANSITION' });
  });

  it('cleans up the uploaded storage object if the DB transaction fails', async () => {
    mockLockCaseAndCountDocuments.mockRejectedValue(new Error('DB write failure'));

    await expect(
      courtDocumentService.uploadCourtDocument({
        caseId: 'case-1',
        actor: presidentActor,
        file: validFile,
      }),
    ).rejects.toThrow('DB write failure');

    expect(mockRemoveFile).toHaveBeenCalledWith('cases/case-1/uuid-court-ruling.pdf');
  });

  it('allows the case-owning student to download COURT_DOCUMENT but denies other students', async () => {
    const courtDoc = {
      id: 'doc-court-1',
      documentType: DocumentType.COURT_DOCUMENT,
      uploadedById: presidentActor.id,
      case: {
        id: 'case-1',
        studentId: studentOwner.id,
        departmentId: 'dept-se',
        currentStatus: CaseStatus.REFERRED_TO_COURT,
        currentLevel: CaseStage.COURT,
      },
    };

    await expect(canDownloadDocumentWithHistory(studentOwner, courtDoc)).resolves.toBe(true);
    await expect(canDownloadDocumentWithHistory(otherStudent, courtDoc)).resolves.toBe(false);
  });
});

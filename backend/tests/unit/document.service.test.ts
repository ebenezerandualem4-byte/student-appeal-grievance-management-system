import { describe, it, expect, beforeEach, vi } from 'vitest';
import { CaseStage, CaseStatus, DocumentType, RoleName } from '@prisma/client';
import { ApiError } from '../../src/utils/apiError';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');

const mockUploadFile = vi.fn();
const mockRemoveFile = vi.fn();
const mockCreateSignedDownloadUrl = vi.fn();
const mockBuildStoragePath = vi.fn(
  (caseId: string, fileName: string) => `cases/${caseId}/uuid-${fileName}`,
);

const mockFindCaseForUpload = vi.fn();
const mockCountByCaseId = vi.fn();
const mockLockCaseAndCountDocuments = vi.fn();
const mockCreateDocument = vi.fn();
const mockFindByIdWithCase = vi.fn();
const mockTransaction = vi.fn();
const mockHistoryCreate = vi.fn();

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    $transaction: mockTransaction,
  },
}));

vi.mock('../../src/services/storage.service', () => ({
  storageService: {
    buildStoragePath: mockBuildStoragePath,
    uploadFile: mockUploadFile,
    removeFile: mockRemoveFile,
    createSignedDownloadUrl: mockCreateSignedDownloadUrl,
  },
}));

vi.mock('../../src/models/document.model', () => ({
  documentModel: {
    findCaseForUpload: mockFindCaseForUpload,
    countByCaseId: mockCountByCaseId,
    lockCaseAndCountDocuments: mockLockCaseAndCountDocuments,
    create: mockCreateDocument,
    findByIdWithCase: mockFindByIdWithCase,
  },
}));

describe('documentService (Unit)', () => {
  const validFile = {
    originalname: 'evidence.pdf',
    mimetype: 'application/pdf',
    size: PDF_BYTES.length,
    buffer: PDF_BYTES,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockFindCaseForUpload.mockResolvedValue({
      id: 'case-1',
      studentId: 'student-1',
      currentStatus: CaseStatus.SUBMITTED,
    });
    mockCountByCaseId.mockResolvedValue(0);
    mockUploadFile.mockResolvedValue(undefined);
    mockRemoveFile.mockResolvedValue(undefined);
    mockHistoryCreate.mockResolvedValue({});
    mockTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) =>
      cb({ caseHistory: { create: mockHistoryCreate } }),
    );
  });

  describe('uploadStudentEvidence', () => {
    it('uploads to storage and creates Document metadata inside transaction', async () => {
      const createdDoc = {
        id: 'doc-1',
        caseId: 'case-1',
        documentType: DocumentType.EVIDENCE,
        fileName: 'evidence.pdf',
        mimeType: 'application/pdf',
        fileSizeBytes: PDF_BYTES.length,
        uploadDate: new Date('2026-12-14T00:00:00.000Z'),
      };
      mockLockCaseAndCountDocuments.mockResolvedValue({
        currentStatus: CaseStatus.SUBMITTED,
        documentCount: 0,
      });
      mockCreateDocument.mockResolvedValue(createdDoc);

      const { documentService } = await import('../../src/services/document.service');
      const result = await documentService.uploadStudentEvidence({
        caseId: 'case-1',
        studentId: 'student-1',
        file: validFile,
      });

      expect(mockUploadFile).toHaveBeenCalledWith({
        storagePath: 'cases/case-1/uuid-evidence.pdf',
        buffer: PDF_BYTES,
        mimeType: 'application/pdf',
      });
      expect(mockCreateDocument).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          caseId: 'case-1',
          uploadedById: 'student-1',
          documentType: DocumentType.EVIDENCE,
          storagePath: 'cases/case-1/uuid-evidence.pdf',
        }),
      );
      expect(mockHistoryCreate).toHaveBeenCalledWith({
        data: {
          caseId: 'case-1',
          userId: 'student-1',
          activityDescription: 'DOCUMENT_UPLOADED: Student uploaded an EVIDENCE document.',
          previousStatus: CaseStatus.SUBMITTED,
          newStatus: CaseStatus.SUBMITTED,
        },
      });
      expect(result).toEqual(createdDoc);
    });

    it('creates no database record when storage upload fails', async () => {
      mockUploadFile.mockRejectedValue(
        new ApiError(502, 'STORAGE_UPLOAD_FAILED', 'Failed to store uploaded document'),
      );

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
      ).rejects.toMatchObject({ statusCode: 502, code: 'STORAGE_UPLOAD_FAILED' });

      expect(mockTransaction).not.toHaveBeenCalled();
      expect(mockCreateDocument).not.toHaveBeenCalled();
    });

    it('cleans up uploaded storage object if database transaction fails', async () => {
      const dbError = new Error('DB insert failed');
      mockLockCaseAndCountDocuments.mockResolvedValue({
        currentStatus: CaseStatus.SUBMITTED,
        documentCount: 0,
      });
      mockCreateDocument.mockRejectedValue(dbError);

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
      ).rejects.toThrow('DB insert failed');

      expect(mockRemoveFile).toHaveBeenCalledWith('cases/case-1/uuid-evidence.pdf');
    });

    it('cleans up uploaded storage if audit history creation fails', async () => {
      const historyError = new Error('Audit history insert failed');
      mockLockCaseAndCountDocuments.mockResolvedValue({
        currentStatus: CaseStatus.SUBMITTED,
        documentCount: 0,
      });
      mockCreateDocument.mockResolvedValue({ id: 'doc-1' });
      mockHistoryCreate.mockRejectedValue(historyError);

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
      ).rejects.toBe(historyError);

      expect(mockRemoveFile).toHaveBeenCalledWith('cases/case-1/uuid-evidence.pdf');
    });

    it('preserves original database error and logs when storage cleanup also fails', async () => {
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      const dbError = new Error('Original DB error');
      mockLockCaseAndCountDocuments.mockResolvedValue({
        currentStatus: CaseStatus.SUBMITTED,
        documentCount: 0,
      });
      mockCreateDocument.mockRejectedValue(dbError);
      mockRemoveFile.mockRejectedValue(new Error('Storage cleanup failed'));

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
      ).rejects.toThrow('Original DB error');

      expect(consoleSpy).toHaveBeenCalled();
      consoleSpy.mockRestore();
    });

    it('rejects non-owner student with 403 FORBIDDEN', async () => {
      mockFindCaseForUpload.mockResolvedValue({
        id: 'case-1',
        studentId: 'student-other',
        currentStatus: CaseStatus.SUBMITTED,
      });

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects closed cases based on Case.currentStatus', async () => {
      for (const closedStatus of [CaseStatus.RESOLVED_CLOSED, CaseStatus.COURT_OUTCOME_RECORDED]) {
        mockFindCaseForUpload.mockResolvedValue({
          id: 'case-1',
          studentId: 'student-1',
          currentStatus: closedStatus,
        });

        const { documentService } = await import('../../src/services/document.service');

        await expect(
          documentService.uploadStudentEvidence({
            caseId: 'case-1',
            studentId: 'student-1',
            file: validFile,
          }),
        ).rejects.toMatchObject({ statusCode: 400, code: 'CASE_CLOSED' });
      }
      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects non-EVIDENCE documentType from students', async () => {
      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          requestedDocumentType: DocumentType.INVESTIGATION_REPORT,
          file: validFile,
        }),
      ).rejects.toMatchObject({ statusCode: 400, code: 'INVALID_DOCUMENT_TYPE' });

      expect(mockUploadFile).not.toHaveBeenCalled();
    });

    it('rejects sixth attachment and enforces 5-document cap under concurrent uploads', async () => {
      let persistedCount = 4;
      mockCountByCaseId.mockImplementation(async () => persistedCount);

      // Simulate PostgreSQL row-level FOR UPDATE serialization inside $transaction
      let lockQueue = Promise.resolve();
      mockTransaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
        const prev = lockQueue;
        let release!: () => void;
        lockQueue = new Promise<void>((res) => {
          release = res;
        });
        await prev;
        try {
          return await cb({ caseHistory: { create: mockHistoryCreate } });
        } finally {
          release();
        }
      });

      mockLockCaseAndCountDocuments.mockImplementation(async () => ({
        currentStatus: CaseStatus.SUBMITTED,
        documentCount: persistedCount,
      }));
      mockCreateDocument.mockImplementation(async () => {
        persistedCount += 1;
        return {
          id: `doc-${persistedCount}`,
          caseId: 'case-1',
          documentType: DocumentType.EVIDENCE,
          fileName: 'evidence.pdf',
          mimeType: 'application/pdf',
          fileSizeBytes: PDF_BYTES.length,
          uploadDate: new Date(),
        };
      });

      const { documentService } = await import('../../src/services/document.service');

      const [first, second] = await Promise.allSettled([
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
        documentService.uploadStudentEvidence({
          caseId: 'case-1',
          studentId: 'student-1',
          file: validFile,
        }),
      ]);

      expect(persistedCount).toBe(5);
      const fulfilled = [first, second].filter((r) => r.status === 'fulfilled');
      const rejected = [first, second].filter((r) => r.status === 'rejected');
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason).toMatchObject({
        statusCode: 400,
        code: 'ATTACHMENT_LIMIT_EXCEEDED',
      });
      // Rejected concurrent upload cleaned up its storage object
      expect(mockRemoveFile).toHaveBeenCalledTimes(1);
    });
  });

  describe('getSignedDownloadUrl', () => {
    const studentUser = {
      id: 'student-1',
      role: RoleName.STUDENT,
      departmentId: 'dept-1',
    };

    const ownedEvidenceDoc = {
      id: 'doc-1',
      caseId: 'case-1',
      documentType: DocumentType.EVIDENCE,
      uploadedById: 'student-1',
      fileName: 'evidence.pdf',
      mimeType: 'application/pdf',
      fileSizeBytes: 100,
      storagePath: 'cases/case-1/uuid-evidence.pdf',
      uploadDate: new Date(),
      case: {
        id: 'case-1',
        studentId: 'student-1',
        departmentId: 'dept-1',
        currentStatus: CaseStatus.SUBMITTED,
        currentLevel: CaseStage.INITIAL_APPEAL_COMMITTEE,
      },
    };

    it('generates a 60-second signed URL for an authorized student', async () => {
      mockFindByIdWithCase.mockResolvedValue(ownedEvidenceDoc);
      mockCreateSignedDownloadUrl.mockResolvedValue({
        signedUrl: 'https://example.supabase.co/storage/v1/object/sign/case-documents/token',
        expiresInSeconds: 60,
      });

      const { documentService } = await import('../../src/services/document.service');
      const result = await documentService.getSignedDownloadUrl({
        docId: 'doc-1',
        user: studentUser,
      });

      expect(mockCreateSignedDownloadUrl).toHaveBeenCalledWith(ownedEvidenceDoc.storagePath);
      expect(result.expiresInSeconds).toBe(60);
      expect(result).not.toHaveProperty('storagePath');
    });

    it('rejects student downloading another student document or investigation report', async () => {
      mockFindByIdWithCase.mockResolvedValue({
        ...ownedEvidenceDoc,
        case: { ...ownedEvidenceDoc.case, studentId: 'student-other' },
      });

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.getSignedDownloadUrl({ docId: 'doc-1', user: studentUser }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

      mockFindByIdWithCase.mockResolvedValue({
        ...ownedEvidenceDoc,
        documentType: DocumentType.INVESTIGATION_REPORT,
      });

      await expect(
        documentService.getSignedDownloadUrl({ docId: 'doc-1', user: studentUser }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });

      mockFindByIdWithCase.mockResolvedValue({
        ...ownedEvidenceDoc,
        documentType: DocumentType.AUTHORITY_REPORT,
      });

      await expect(
        documentService.getSignedDownloadUrl({ docId: 'doc-1', user: studentUser }),
      ).rejects.toMatchObject({ statusCode: 403, code: 'FORBIDDEN' });
    });

    it('returns 404 when document does not exist and propagates storage URL failures', async () => {
      mockFindByIdWithCase.mockResolvedValue(null);

      const { documentService } = await import('../../src/services/document.service');

      await expect(
        documentService.getSignedDownloadUrl({ docId: 'missing-doc', user: studentUser }),
      ).rejects.toMatchObject({ statusCode: 404, code: 'DOCUMENT_NOT_FOUND' });

      mockFindByIdWithCase.mockResolvedValue(ownedEvidenceDoc);
      mockCreateSignedDownloadUrl.mockRejectedValue(
        new ApiError(502, 'STORAGE_URL_FAILED', 'Failed to generate signed download URL'),
      );

      await expect(
        documentService.getSignedDownloadUrl({ docId: 'doc-1', user: studentUser }),
      ).rejects.toMatchObject({ statusCode: 502, code: 'STORAGE_URL_FAILED' });
    });
  });
});

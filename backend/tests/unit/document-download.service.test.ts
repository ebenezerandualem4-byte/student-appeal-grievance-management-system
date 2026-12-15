import { RoleName } from '@prisma/client';
import type { AuthenticatedUser } from '../../src/types/express';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findDocument: vi.fn(),
  createSignedUrl: vi.fn(),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    document: {
      findUnique: mocks.findDocument,
    },
  },
}));

vi.mock('../../src/config/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(() => ({
        createSignedUrl: mocks.createSignedUrl,
      })),
    },
  },
}));

vi.mock('../../src/config/env', () => ({
  env: {
    SUPABASE_STORAGE_BUCKET: 'case-documents',
  },
}));

import { createDocumentDownloadUrl } from '../../src/services/document-download.service';

const studentUser: AuthenticatedUser = {
  id: 'user-123',
  role: RoleName.STUDENT,
  departmentId: null,
};

const anotherStudent: AuthenticatedUser = {
  id: 'another-user',
  role: RoleName.STUDENT,
  departmentId: null,
};

describe('Document Download Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findDocument.mockResolvedValue({
      id: 'document-123',
      documentType: 'EVIDENCE',
      uploadedById: 'user-123',
      fileName: 'evidence.pdf',
      storagePath: 'case-123/file-123.pdf',
      mimeType: 'application/pdf',
      case: {
        id: 'case-123',
        studentId: 'user-123',
        departmentId: 'department-123',
        currentStatus: 'SUBMITTED',
        currentLevel: 'INITIAL_APPEAL_COMMITTEE',
      },
    });

    mocks.createSignedUrl.mockResolvedValue({
      data: {
        signedUrl: 'https://example.com/signed-document-url',
      },
      error: null,
    });
  });

  it('generates a signed download URL for an authorized student', async () => {
    const result = await createDocumentDownloadUrl(
      'document-123',
      studentUser,
    );

    expect(mocks.findDocument).toHaveBeenCalledWith({
      where: { id: 'document-123' },
      select: {
        id: true,
        documentType: true,
        uploadedById: true,
        fileName: true,
        storagePath: true,
        mimeType: true,
        case: {
          select: {
            id: true,
            studentId: true,
            departmentId: true,
            currentStatus: true,
            currentLevel: true,
          },
        },
      },
    });

    expect(mocks.createSignedUrl).toHaveBeenCalledWith(
      'case-123/file-123.pdf',
      60,
      { download: 'evidence.pdf' },
    );

    expect(result).toEqual({
      documentId: 'document-123',
      fileName: 'evidence.pdf',
      mimeType: 'application/pdf',
      signedUrl: 'https://example.com/signed-document-url',
      expiresInSeconds: 60,
    });
  });

  it('rejects a student who does not own the case', async () => {
    await expect(
      createDocumentDownloadUrl('document-123', anotherStudent),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  it('prevents students from downloading investigation reports', async () => {
    mocks.findDocument.mockResolvedValue({
      id: 'document-123',
      documentType: 'INVESTIGATION_REPORT',
      uploadedById: 'user-123',
      fileName: 'investigation-report.pdf',
      storagePath: 'case-123/report-123.pdf',
      mimeType: 'application/pdf',
      case: {
        id: 'case-123',
        studentId: 'user-123',
        departmentId: 'department-123',
        currentStatus: 'SUBMITTED',
        currentLevel: 'INITIAL_APPEAL_COMMITTEE',
      },
    });

    await expect(
      createDocumentDownloadUrl('document-123', studentUser),
    ).rejects.toMatchObject({
      statusCode: 403,
      code: 'FORBIDDEN',
    });

    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  it('rejects when the document does not exist', async () => {
    mocks.findDocument.mockResolvedValue(null);

    await expect(
      createDocumentDownloadUrl('missing-document', studentUser),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'DOCUMENT_NOT_FOUND',
    });

    expect(mocks.createSignedUrl).not.toHaveBeenCalled();
  });

  it('rejects when Supabase cannot generate a signed URL', async () => {
    mocks.createSignedUrl.mockResolvedValue({
      data: null,
      error: { message: 'Storage error' },
    });

    await expect(
      createDocumentDownloadUrl('document-123', studentUser),
    ).rejects.toMatchObject({
      statusCode: 500,
      code: 'DOCUMENT_DOWNLOAD_FAILED',
    });
  });
});

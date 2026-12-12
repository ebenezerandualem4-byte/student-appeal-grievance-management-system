
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  findCase: vi.fn(),
  createDocument: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: {
    case: {
      findUnique: mocks.findCase,
    },
    document: {
      create: mocks.createDocument,
    },
  },
}));

vi.mock('../../src/config/supabase', () => ({
  supabase: {
    storage: {
      from: vi.fn(() => ({
        upload: mocks.upload,
        remove: mocks.remove,
      })),
    },
  },
}));

vi.mock('../../src/config/env', () => ({
  env: {
    SUPABASE_STORAGE_BUCKET: 'case-documents',
  },
}));

import { uploadDocument } from '../../src/services/document.service';

function createPdfFile(): Express.Multer.File {
  const buffer = Buffer.from('%PDF-1.7\n');

  return {
    buffer,
    size: buffer.length,
    mimetype: 'application/pdf',
    originalname: 'evidence.pdf',
  } as Express.Multer.File;
}

describe('Document Upload Service', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findCase.mockResolvedValue({ id: 'case-123' });

    mocks.upload.mockResolvedValue({ error: null });

    mocks.createDocument.mockResolvedValue({
      id: 'document-123',
      caseId: 'case-123',
      fileName: 'evidence.pdf',
      mimeType: 'application/pdf',
    });

    mocks.remove.mockResolvedValue({ error: null });
  });

  it('uploads a document and saves its metadata', async () => {
    const result = await uploadDocument({
      caseId: 'case-123',
      uploadedById: 'user-123',
      file: createPdfFile(),
    });

    expect(mocks.findCase).toHaveBeenCalledWith({
      where: { id: 'case-123' },
      select: { id: true },
    });

    expect(mocks.upload).toHaveBeenCalledTimes(1);

    expect(mocks.createDocument).toHaveBeenCalledWith({
      data: expect.objectContaining({
        caseId: 'case-123',
        uploadedById: 'user-123',
        documentType: 'EVIDENCE',
        fileName: 'evidence.pdf',
        mimeType: 'application/pdf',
      }),
    });

    expect(result.id).toBe('document-123');
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('sanitizes directory paths from the original filename', async () => {
    const file = createPdfFile();

    file.originalname = '../../private\\evidence.pdf';

    await uploadDocument({
      caseId: 'case-123',
      uploadedById: 'user-123',
      file,
    });

    expect(mocks.createDocument).toHaveBeenCalledWith({
      data: expect.objectContaining({
        fileName: 'evidence.pdf',
      }),
    });
  });

  it('rejects an upload when the case does not exist', async () => {
    mocks.findCase.mockResolvedValue(null);

    await expect(
      uploadDocument({
        caseId: 'missing-case',
        uploadedById: 'user-123',
        file: createPdfFile(),
      }),
    ).rejects.toMatchObject({
      statusCode: 404,
      code: 'CASE_NOT_FOUND',
    });

    expect(mocks.upload).not.toHaveBeenCalled();
    expect(mocks.createDocument).not.toHaveBeenCalled();
  });

  it('rejects when Supabase upload fails', async () => {
    mocks.upload.mockResolvedValue({
      error: { message: 'Storage error' },
    });

    await expect(
      uploadDocument({
        caseId: 'case-123',
        uploadedById: 'user-123',
        file: createPdfFile(),
      }),
    ).rejects.toMatchObject({
      statusCode: 500,
      code: 'DOCUMENT_UPLOAD_FAILED',
    });

    expect(mocks.createDocument).not.toHaveBeenCalled();
  });

  it('removes the uploaded object when metadata creation fails', async () => {
    mocks.createDocument.mockRejectedValue(
      new Error('Database error'),
    );

    await expect(
      uploadDocument({
        caseId: 'case-123',
        uploadedById: 'user-123',
        file: createPdfFile(),
      }),
    ).rejects.toMatchObject({
      statusCode: 500,
      code: 'DOCUMENT_METADATA_FAILED',
    });

    expect(mocks.remove).toHaveBeenCalledTimes(1);

    const uploadedPath = mocks.upload.mock.calls[0][0];
    const removedPaths = mocks.remove.mock.calls[0][0];

    expect(removedPaths).toEqual([uploadedPath]);
  });
});

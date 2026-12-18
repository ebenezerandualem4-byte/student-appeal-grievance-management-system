import type { Request, Response } from 'express';
import { ZodError } from 'zod';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const { uploadStudentEvidenceMock, getSignedDownloadUrlMock } = vi.hoisted(() => ({
  uploadStudentEvidenceMock: vi.fn(),
  getSignedDownloadUrlMock: vi.fn(),
}));

vi.mock('../../src/services/document.service', () => ({
  documentService: {
    uploadStudentEvidence: uploadStudentEvidenceMock,
    getSignedDownloadUrl: getSignedDownloadUrlMock,
  },
}));

import { documentController } from '../../src/controllers/document.controller';

function requestDouble(params: Record<string, string>) {
  return {
    params,
    user: { id: 'student-1' },
    body: {},
  } as unknown as Request;
}

function responseDouble() {
  return {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as unknown as Response;
}

describe('document controller resource IDs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('rejects malformed case IDs for evidence uploads with a field-specific Zod error', async () => {
    const next = vi.fn();

    await documentController.uploadEvidence(
      requestDouble({ id: 'bad case id' }),
      responseDouble(),
      next,
    );

    const error = next.mock.calls[0]?.[0];
    expect(error).toBeInstanceOf(ZodError);
    expect(error.issues[0]?.path).toEqual(['caseId']);
    expect(uploadStudentEvidenceMock).not.toHaveBeenCalled();
  });

  it('rejects malformed document IDs for downloads with a field-specific Zod error', async () => {
    const next = vi.fn();

    await documentController.downloadDocument(
      requestDouble({ docId: '../document' }),
      responseDouble(),
      next,
    );

    const error = next.mock.calls[0]?.[0];
    expect(error).toBeInstanceOf(ZodError);
    expect(error.issues[0]?.path).toEqual(['docId']);
    expect(getSignedDownloadUrlMock).not.toHaveBeenCalled();
  });
});

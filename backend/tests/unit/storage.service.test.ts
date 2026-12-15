import { describe, it, expect, beforeEach, vi } from 'vitest';
import { ApiError } from '../../src/utils/apiError';

const mockUpload = vi.fn();
const mockRemove = vi.fn();
const mockCreateSignedUrl = vi.fn();

vi.mock('../../src/config/supabase', () => ({
  STORAGE_BUCKET: 'case-documents',
  supabaseAdmin: {
    storage: {
      from: vi.fn(() => ({
        upload: mockUpload,
        remove: mockRemove,
        createSignedUrl: mockCreateSignedUrl,
      })),
    },
  },
}));

describe('storageService.uploadFile diagnostic logging (Unit)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('logs safe diagnostic metadata and throws 502 STORAGE_UPLOAD_FAILED without leaking secrets or storagePath', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secretPath = 'cases/student-case-123/secret-uuid-evidence.pdf';
    const pdfBuffer = Buffer.from('%PDF-1.4\nsecret-file-body\n');

    mockUpload.mockResolvedValue({
      data: null,
      error: {
        name: 'StorageApiError',
        message: 'new row violates row-level security policy',
        status: 400,
        statusCode: '403',
      },
    });

    const { storageService } = await import('../../src/services/storage.service');

    await expect(
      storageService.uploadFile({
        storagePath: secretPath,
        buffer: pdfBuffer,
        mimeType: 'application/pdf',
      }),
    ).rejects.toMatchObject({
      statusCode: 502,
      code: 'STORAGE_UPLOAD_FAILED',
      message: 'Failed to store uploaded document',
    } satisfies Partial<ApiError>);

    expect(consoleSpy).toHaveBeenCalledTimes(1);
    const loggedArgs = consoleSpy.mock.calls[0];
    expect(loggedArgs?.[1]).toEqual({
      operation: 'storage.upload',
      name: 'StorageApiError',
      message: 'new row violates row-level security policy',
      status: 400,
      statusCode: '403',
    });

    const serializedLog = JSON.stringify(loggedArgs);
    expect(serializedLog).not.toContain(secretPath);
    expect(serializedLog).not.toContain('secret-file-body');

    consoleSpy.mockRestore();
  });

  it('does not log errors when upload succeeds', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    mockUpload.mockResolvedValue({ data: { path: 'ok' }, error: null });

    const { storageService } = await import('../../src/services/storage.service');

    await expect(
      storageService.uploadFile({
        storagePath: 'cases/case-1/uuid-doc.pdf',
        buffer: Buffer.from('%PDF-1.4\n'),
        mimeType: 'application/pdf',
      }),
    ).resolves.toBeUndefined();

    expect(consoleSpy).not.toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});

import { randomUUID } from 'crypto';
import { STORAGE_BUCKET, supabaseAdmin } from '../config/supabase';
import { ApiError } from '../utils/apiError';

export const SIGNED_URL_EXPIRY_SECONDS = 60;

export const storageService = {
  buildStoragePath(caseId: string, sanitizedFileName: string): string {
    return `cases/${caseId}/${randomUUID()}-${sanitizedFileName}`;
  },

  async uploadFile(params: {
    storagePath: string;
    buffer: Buffer;
    mimeType: string;
  }): Promise<void> {
    const { error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .upload(params.storagePath, params.buffer, {
        contentType: params.mimeType,
        upsert: false,
      });

    if (error) {
      const storageErr = error as {
        name?: unknown;
        message?: unknown;
        status?: unknown;
        statusCode?: unknown;
      };
      console.error('Supabase storage error:', {
        operation: 'storage.upload',
        name: typeof storageErr.name === 'string' ? storageErr.name : undefined,
        message: typeof storageErr.message === 'string' ? storageErr.message : 'Unknown error',
        status: storageErr.status,
        statusCode: storageErr.statusCode,
      });
      throw new ApiError(502, 'STORAGE_UPLOAD_FAILED', 'Failed to store uploaded document');
    }
  },

  async removeFile(storagePath: string): Promise<void> {
    const { error } = await supabaseAdmin.storage.from(STORAGE_BUCKET).remove([storagePath]);
    if (error) {
      throw new Error(error.message);
    }
  },

  async createSignedDownloadUrl(
    storagePath: string,
    expiresInSeconds: number = SIGNED_URL_EXPIRY_SECONDS,
  ): Promise<{ signedUrl: string; expiresInSeconds: number }> {
    const { data, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .createSignedUrl(storagePath, expiresInSeconds);

    if (error || !data?.signedUrl) {
      const msg = error?.message?.toLowerCase() ?? '';
      if (msg.includes('not found') || msg.includes('object not found')) {
        throw new ApiError(404, 'STORAGE_OBJECT_NOT_FOUND', 'Document file not found in storage');
      }

      throw new ApiError(502, 'STORAGE_URL_FAILED', 'Failed to generate signed download URL');
    }

    return {
      signedUrl: data.signedUrl,
      expiresInSeconds,
    };
  },
};

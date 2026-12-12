
import { ApiError } from '../utils/apiError';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
] as const;

export type AllowedMimeType =
  (typeof ALLOWED_MIME_TYPES)[number];

export interface ValidatedDocument {
  mimeType: AllowedMimeType;
  extension: 'pdf' | 'jpg' | 'png';
}

export async function validateDocumentFile(
  file: Express.Multer.File,
): Promise<ValidatedDocument> {
  if (!file || !Buffer.isBuffer(file.buffer)) {
    throw new ApiError(
      400,
      'INVALID_FILE',
      'A valid file is required.',
    );
  }

  if (file.size <= 0 || file.size > MAX_FILE_SIZE) {
    throw new ApiError(
      400,
      'INVALID_FILE_SIZE',
      'File must be greater than 0 bytes and no larger than 10 MB.',
    );
  }

  if (
    !ALLOWED_MIME_TYPES.includes(
      file.mimetype as AllowedMimeType,
    )
  ) {
    throw new ApiError(
      400,
      'UNSUPPORTED_FILE_TYPE',
      'Only PDF, JPEG, and PNG files are allowed.',
    );
  }

  // Detect the real file type from its content.
  const { fileTypeFromBuffer } = await import('file-type');

  const detected = await fileTypeFromBuffer(file.buffer);

  if (!detected) {
    throw new ApiError(
      400,
      'INVALID_FILE_CONTENT',
      'The uploaded file content is not a supported file.',
    );
  }

  const expectedTypes: Record<
    AllowedMimeType,
    { mime: string; extension: 'pdf' | 'jpg' | 'png' }
  > = {
    'application/pdf': {
      mime: 'application/pdf',
      extension: 'pdf',
    },
    'image/jpeg': {
      mime: 'image/jpeg',
      extension: 'jpg',
    },
    'image/png': {
      mime: 'image/png',
      extension: 'png',
    },
  };

  const expected =
    expectedTypes[file.mimetype as AllowedMimeType];

  if (
    detected.mime !== expected.mime ||
    detected.ext !== expected.extension
  ) {
    throw new ApiError(
      400,
      'FILE_CONTENT_MISMATCH',
      'The file content does not match its declared MIME type.',
    );
  }

  return {
    mimeType: expected.mime as AllowedMimeType,
    extension: expected.extension,
  };
}

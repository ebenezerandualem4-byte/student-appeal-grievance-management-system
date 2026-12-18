
import { ApiError } from '../utils/apiError';
import { fromBuffer } from 'file-type';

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

const EXPECTED_TYPES: Record<
  AllowedMimeType,
  {
    mime: AllowedMimeType;
    extension: 'pdf' | 'jpg' | 'png';
  }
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

export async function validateDocumentFile(
  file: Express.Multer.File,
): Promise<ValidatedDocument> {
  if (!file) {
    throw new ApiError(
      400,
      'FILE_REQUIRED',
      'A supporting evidence file is required.',
    );
  }

  if (
    typeof file.originalname !== 'string' ||
    !file.originalname.trim() ||
    typeof file.mimetype !== 'string' ||
    !file.mimetype.trim() ||
    !Number.isSafeInteger(file.size) ||
    file.size < 0 ||
    !Buffer.isBuffer(file.buffer)
  ) {
    throw new ApiError(
      400,
      'INVALID_FILE_METADATA',
      'Uploaded file metadata is invalid.',
    );
  }

  if (file.size > MAX_FILE_SIZE || file.buffer.length > MAX_FILE_SIZE) {
    throw new ApiError(
      413,
      'FILE_TOO_LARGE',
      'File size must not exceed 10 MB.',
    );
  }

  if (file.size !== file.buffer.length) {
    throw new ApiError(
      400,
      'INVALID_FILE_METADATA',
      'Uploaded file metadata is invalid.',
    );
  }

  if (file.buffer.length === 0) {
    throw new ApiError(400, 'EMPTY_FILE', 'Uploaded file must not be empty.');
  }

  if (!ALLOWED_MIME_TYPES.includes(file.mimetype as AllowedMimeType)) {
    throw new ApiError(
      415,
      'UNSUPPORTED_FILE_TYPE',
      'Only PDF, JPEG, and PNG files are allowed.',
    );
  }

  const originalExtension = file.originalname
    .toLowerCase()
    .match(/\.[^.]+$/)?.[0];
  const expectedExtension =
    EXPECTED_TYPES[file.mimetype as AllowedMimeType].extension;
  const allowedExtensions =
    expectedExtension === 'jpg'
      ? ['.jpg', '.jpeg']
      : [`.${expectedExtension}`];

  if (
    !originalExtension ||
    !allowedExtensions.includes(originalExtension)
  ) {
    throw new ApiError(
      415,
      'FILE_EXTENSION_MISMATCH',
      'The file extension does not match its declared MIME type.',
    );
  }

  // Detect the actual file type from its binary content.
  let detected;

  try {
    detected = await fromBuffer(file.buffer);
  } catch {
    throw new ApiError(
      415,
      'INVALID_FILE_CONTENT',
      'The uploaded file content is invalid or incomplete.',
    );
  }

  if (!detected) {
    throw new ApiError(
      415,
      'INVALID_FILE_CONTENT',
      'The uploaded file content is not a supported file.',
    );
  }

  const expected =
    EXPECTED_TYPES[file.mimetype as AllowedMimeType];

  if (
    detected.mime !== expected.mime ||
    detected.ext !== expected.extension
  ) {
    throw new ApiError(
      415,
      'FILE_CONTENT_MISMATCH',
      'The file content does not match its declared MIME type.',
    );
  }

  return {
    mimeType: file.mimetype as AllowedMimeType,
    extension: expected.extension,
  };
}

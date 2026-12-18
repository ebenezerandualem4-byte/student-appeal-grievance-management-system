import path from 'path';
import { fromBuffer } from 'file-type';
import { ApiError } from './apiError';

export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_CASE_ATTACHMENTS = 5;

export type AllowedMimeType = 'application/pdf' | 'image/jpeg' | 'image/png';

interface FileFormatSpec {
  mimeType: AllowedMimeType;
  extensions: readonly string[];
  detectedExtension: string;
}

const FILE_FORMAT_SPECS: readonly FileFormatSpec[] = [
  {
    mimeType: 'application/pdf',
    extensions: ['.pdf'],
    detectedExtension: 'pdf',
  },
  {
    mimeType: 'image/jpeg',
    extensions: ['.jpg', '.jpeg'],
    detectedExtension: 'jpg',
  },
  {
    mimeType: 'image/png',
    extensions: ['.png'],
    detectedExtension: 'png',
  },
];

const ALLOWED_EXTENSIONS = new Set(FILE_FORMAT_SPECS.flatMap((s) => s.extensions));
const ALLOWED_MIME_TYPES = new Set<string>(FILE_FORMAT_SPECS.map((s) => s.mimeType));

export interface ValidatedFile {
  sanitizedFileName: string;
  mimeType: AllowedMimeType;
  fileSizeBytes: number;
  buffer: Buffer;
}

export function sanitizeFileName(originalName: string): string {
  const baseName = path.basename((originalName || '').replace(/\\/g, '/')).trim();
  const sanitized = baseName
    .replace(/[^a-zA-Z0-9._-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^[._-]+/, '');

  if (!sanitized) {
    return 'evidence';
  }

  return sanitized.slice(0, 120);
}

export async function validateUploadedFile(
  file:
    | {
        originalname: string;
        mimetype: string;
        size: number;
        buffer: Buffer;
      }
    | undefined,
): Promise<ValidatedFile> {
  if (!file) {
    throw new ApiError(400, 'FILE_REQUIRED', 'A supporting evidence file is required');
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
    throw new ApiError(400, 'INVALID_FILE_METADATA', 'Uploaded file metadata is invalid.');
  }

  if (file.size > MAX_FILE_SIZE_BYTES || file.buffer.length > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(413, 'FILE_TOO_LARGE', 'File size must not exceed 10 MB');
  }

  if (file.size !== file.buffer.length) {
    throw new ApiError(400, 'INVALID_FILE_METADATA', 'Uploaded file metadata is invalid.');
  }

  if (file.buffer.length === 0) {
    throw new ApiError(400, 'EMPTY_FILE', 'Uploaded file must not be empty');
  }

  const ext = path.extname(file.originalname.replace(/\\/g, '/')).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(ext)) {
    throw new ApiError(
      415,
      'UNSUPPORTED_FILE_TYPE',
      'Unsupported file extension. Only PDF, JPEG, and PNG files are allowed',
    );
  }

  const mime = file.mimetype.toLowerCase();
  if (!ALLOWED_MIME_TYPES.has(mime)) {
    throw new ApiError(
      415,
      'UNSUPPORTED_FILE_TYPE',
      'Unsupported MIME type. Only PDF, JPEG, and PNG files are allowed',
    );
  }

  const formatSpec = FILE_FORMAT_SPECS.find((spec) => spec.mimeType === mime);
  if (!formatSpec || !formatSpec.extensions.includes(ext)) {
    throw new ApiError(
      415,
      'FILE_TYPE_MISMATCH',
      'File extension does not match the declared MIME type',
    );
  }

  let detected: Awaited<ReturnType<typeof fromBuffer>>;
  try {
    detected = await fromBuffer(file.buffer);
  } catch {
    throw new ApiError(
      415,
      'INVALID_FILE_SIGNATURE',
      'File content signature does not match the declared file type',
    );
  }

  if (!detected) {
    throw new ApiError(
      415,
      'INVALID_FILE_SIGNATURE',
      'File content signature does not match the declared file type',
    );
  }

  if (
    detected.mime !== formatSpec.mimeType ||
    detected.ext !== formatSpec.detectedExtension
  ) {
    throw new ApiError(
      415,
      'FILE_CONTENT_MISMATCH',
      'The file content does not match its declared MIME type',
    );
  }

  return {
    sanitizedFileName: sanitizeFileName(file.originalname),
    mimeType: formatSpec.mimeType,
    fileSizeBytes: file.buffer.length,
    buffer: file.buffer,
  };
}

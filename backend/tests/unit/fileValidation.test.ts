import { describe, it, expect } from 'vitest';
import { ApiError } from '../../src/utils/apiError';
import {
  MAX_FILE_SIZE_BYTES,
  sanitizeFileName,
  validateUploadedFile,
} from '../../src/utils/fileValidation';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00]);

describe('fileValidation utility (Unit)', () => {
  it('accepts valid PDF, JPEG, and PNG files and sanitizes filenames', () => {
    const pdf = validateUploadedFile({
      originalname: '../my grade sheet (1).pdf',
      mimetype: 'application/pdf',
      size: PDF_BYTES.length,
      buffer: PDF_BYTES,
    });
    expect(pdf.mimeType).toBe('application/pdf');
    expect(pdf.sanitizedFileName).toBe('my_grade_sheet_1_.pdf');
    expect(pdf.fileSizeBytes).toBe(PDF_BYTES.length);

    const jpg = validateUploadedFile({
      originalname: 'photo.JPG',
      mimetype: 'image/jpeg',
      size: JPEG_BYTES.length,
      buffer: JPEG_BYTES,
    });
    expect(jpg.mimeType).toBe('image/jpeg');

    const png = validateUploadedFile({
      originalname: 'screenshot.png',
      mimetype: 'image/png',
      size: PNG_BYTES.length,
      buffer: PNG_BYTES,
    });
    expect(png.mimeType).toBe('image/png');
    expect(sanitizeFileName('../../../')).toBe('evidence');
  });

  it('rejects missing and empty files', () => {
    expect(() => validateUploadedFile(undefined)).toThrowError(ApiError);
    try {
      validateUploadedFile(undefined);
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 400, code: 'FILE_REQUIRED' });
    }

    try {
      validateUploadedFile({
        originalname: 'empty.pdf',
        mimetype: 'application/pdf',
        size: 0,
        buffer: Buffer.alloc(0),
      });
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 400, code: 'EMPTY_FILE' });
    }
  });

  it('rejects files exceeding 10 MB with 413 FILE_TOO_LARGE', () => {
    try {
      validateUploadedFile({
        originalname: 'large.pdf',
        mimetype: 'application/pdf',
        size: MAX_FILE_SIZE_BYTES + 1,
        buffer: PDF_BYTES,
      });
      expect.unreachable('Should have thrown FILE_TOO_LARGE');
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 413, code: 'FILE_TOO_LARGE' });
    }
  });

  it('rejects missing or inconsistent file metadata before content validation', () => {
    try {
      validateUploadedFile({
        originalname: 'evidence.pdf',
        mimetype: 'application/pdf',
        size: PDF_BYTES.length + 1,
        buffer: PDF_BYTES,
      });
      expect.unreachable('Should have thrown INVALID_FILE_METADATA');
    } catch (err) {
      expect(err).toMatchObject({
        statusCode: 400,
        code: 'INVALID_FILE_METADATA',
      });
    }

    try {
      validateUploadedFile({
        originalname: '   ',
        mimetype: 'application/pdf',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      });
      expect.unreachable('Should have thrown INVALID_FILE_METADATA');
    } catch (err) {
      expect(err).toMatchObject({
        statusCode: 400,
        code: 'INVALID_FILE_METADATA',
      });
    }
  });

  it('rejects unsupported extensions and unsupported MIME types', () => {
    try {
      validateUploadedFile({
        originalname: 'script.exe',
        mimetype: 'application/pdf',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      });
      expect.unreachable('Should have thrown UNSUPPORTED_FILE_TYPE');
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_FILE_TYPE' });
    }

    try {
      validateUploadedFile({
        originalname: 'notes.pdf',
        mimetype: 'text/plain',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      });
      expect.unreachable('Should have thrown UNSUPPORTED_FILE_TYPE');
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 415, code: 'UNSUPPORTED_FILE_TYPE' });
    }
  });

  it('rejects extension and MIME type mismatches', () => {
    try {
      validateUploadedFile({
        originalname: 'fake.pdf',
        mimetype: 'image/png',
        size: PNG_BYTES.length,
        buffer: PNG_BYTES,
      });
      expect.unreachable('Should have thrown FILE_TYPE_MISMATCH');
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 415, code: 'FILE_TYPE_MISMATCH' });
    }
  });

  it('rejects invalid magic-byte signatures', () => {
    try {
      validateUploadedFile({
        originalname: 'spoofed.pdf',
        mimetype: 'application/pdf',
        size: PNG_BYTES.length,
        buffer: PNG_BYTES,
      });
      expect.unreachable('Should have thrown INVALID_FILE_SIGNATURE');
    } catch (err) {
      expect(err).toMatchObject({ statusCode: 415, code: 'INVALID_FILE_SIGNATURE' });
    }
  });
});

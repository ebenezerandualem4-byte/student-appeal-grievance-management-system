import { describe, it, expect } from 'vitest';
import {
  MAX_FILE_SIZE_BYTES,
  sanitizeFileName,
  validateUploadedFile,
} from '../../src/utils/fileValidation';

const PDF_BYTES = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n');
const JPEG_BYTES = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);
const PNG_BYTES = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
  0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
  0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
  0x08, 0x02, 0x00, 0x00, 0x00, 0x90, 0x77, 0x53,
  0xde,
]);

describe('fileValidation utility (Unit)', () => {
  it('accepts valid PDF, JPEG, and PNG files and sanitizes filenames', async () => {
    const pdf = await validateUploadedFile({
      originalname: '../my grade sheet (1).pdf',
      mimetype: 'application/pdf',
      size: PDF_BYTES.length,
      buffer: PDF_BYTES,
    });
    expect(pdf.mimeType).toBe('application/pdf');
    expect(pdf.sanitizedFileName).toBe('my_grade_sheet_1_.pdf');
    expect(pdf.fileSizeBytes).toBe(PDF_BYTES.length);

    const jpg = await validateUploadedFile({
      originalname: 'photo.JPG',
      mimetype: 'image/jpeg',
      size: JPEG_BYTES.length,
      buffer: JPEG_BYTES,
    });
    expect(jpg.mimeType).toBe('image/jpeg');

    const png = await validateUploadedFile({
      originalname: 'screenshot.png',
      mimetype: 'image/png',
      size: PNG_BYTES.length,
      buffer: PNG_BYTES,
    });
    expect(png.mimeType).toBe('image/png');
    expect(sanitizeFileName('../../../')).toBe('evidence');
    expect(sanitizeFileName('..\\..\\private\\proof.pdf')).toBe('proof.pdf');
  });

  it('rejects missing and empty files', async () => {
    await expect(validateUploadedFile(undefined)).rejects.toMatchObject({
      statusCode: 400,
      code: 'FILE_REQUIRED',
    });

    await expect(
      validateUploadedFile({
        originalname: 'empty.pdf',
        mimetype: 'application/pdf',
        size: 0,
        buffer: Buffer.alloc(0),
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'EMPTY_FILE',
    });
  });

  it('rejects files exceeding 10 MB with 413 FILE_TOO_LARGE', async () => {
    await expect(
      validateUploadedFile({
        originalname: 'large.pdf',
        mimetype: 'application/pdf',
        size: MAX_FILE_SIZE_BYTES + 1,
        buffer: PDF_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 413,
      code: 'FILE_TOO_LARGE',
    });
  });

  it('rejects invalid file metadata', async () => {
    await expect(
      validateUploadedFile({
        originalname: 'evidence.pdf',
        mimetype: 'application/pdf',
        size: PDF_BYTES.length + 1,
        buffer: PDF_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_FILE_METADATA',
    });

    await expect(
      validateUploadedFile({
        originalname: '   ',
        mimetype: 'application/pdf',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_FILE_METADATA',
    });
  });

  it('rejects unsupported extensions and unsupported MIME types', async () => {
    await expect(
      validateUploadedFile({
        originalname: 'script.exe',
        mimetype: 'application/pdf',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'UNSUPPORTED_FILE_TYPE',
    });

    await expect(
      validateUploadedFile({
        originalname: 'notes.pdf',
        mimetype: 'text/plain',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'UNSUPPORTED_FILE_TYPE',
    });
  });

  it('rejects extension/MIME and binary/MIME mismatches', async () => {
    await expect(
      validateUploadedFile({
        originalname: 'fake.pdf',
        mimetype: 'image/png',
        size: PNG_BYTES.length,
        buffer: PNG_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'FILE_TYPE_MISMATCH',
    });

    await expect(
      validateUploadedFile({
        originalname: 'fake.png',
        mimetype: 'image/png',
        size: PDF_BYTES.length,
        buffer: PDF_BYTES,
      }),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'FILE_CONTENT_MISMATCH',
    });
  });

  it('rejects unsupported binary content even with an allowed extension and MIME type', async () => {
    await expect(
      validateUploadedFile({
        originalname: 'spoofed.pdf',
        mimetype: 'application/pdf',
        size: Buffer.byteLength('not a pdf'),
        buffer: Buffer.from('not a pdf'),
      }),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'INVALID_FILE_SIGNATURE',
    });
  });
});

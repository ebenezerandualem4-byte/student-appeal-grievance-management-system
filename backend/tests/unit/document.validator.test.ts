
import { describe, it, expect } from 'vitest';
import { validateDocumentFile } from '../../src/validators/document.validator';

function createFile(
  buffer: Buffer,
  mimetype: string,
): Express.Multer.File {
  const extension =
    mimetype === 'application/pdf'
      ? 'pdf'
      : mimetype === 'image/jpeg'
        ? 'jpg'
        : 'png';

  return {
    buffer,
    size: buffer.length,
    mimetype,
    originalname: `evidence.${extension}`,
  } as Express.Multer.File;
}

describe('Document Validator', () => {
  it('accepts a valid PDF file', async () => {
    const buffer = Buffer.from('%PDF-1.7\n');

    const result = await validateDocumentFile(
      createFile(buffer, 'application/pdf'),
    );

    expect(result).toEqual({
      mimeType: 'application/pdf',
      extension: 'pdf',
    });
  });

  it('accepts a valid JPEG file signature', async () => {
    const buffer = Buffer.from([
      0xff, 0xd8, 0xff, 0xdb,
    ]);

    const result = await validateDocumentFile(
      createFile(buffer, 'image/jpeg'),
    );

    expect(result).toEqual({
      mimeType: 'image/jpeg',
      extension: 'jpg',
    });
  });

  it('accepts a valid PNG file signature', async () => {
    const buffer = Buffer.from([
      0x89, 0x50, 0x4e, 0x47,
      0x0d, 0x0a, 0x1a, 0x0a,
      0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52,
      0x00, 0x00, 0x00, 0x01,
      0x00, 0x00, 0x00, 0x01,
      0x08, 0x02, 0x00, 0x00,
      0x00, 0x90, 0x77, 0x53,
      0xde,
    ]);

    const result = await validateDocumentFile(
      createFile(buffer, 'image/png'),
    );

    expect(result).toEqual({
      mimeType: 'image/png',
      extension: 'png',
    });
  });

  it('rejects unsupported MIME types', async () => {
    const file = createFile(
      Buffer.from('sample text'),
      'text/plain',
    );

    await expect(
      validateDocumentFile(file),
    ).rejects.toMatchObject({
      code: 'UNSUPPORTED_FILE_TYPE',
    });
  });

  it('rejects files larger than 10 MB', async () => {
    const buffer = Buffer.alloc(
      10 * 1024 * 1024 + 1,
    );

    const file = createFile(buffer, 'application/pdf');

    await expect(
      validateDocumentFile(file),
    ).rejects.toMatchObject({
      statusCode: 413,
      code: 'FILE_TOO_LARGE',
    });
  });

  it('rejects empty files', async () => {
    const file = createFile(
      Buffer.alloc(0),
      'application/pdf',
    );

    await expect(
      validateDocumentFile(file),
    ).rejects.toMatchObject({
      statusCode: 400,
      code: 'EMPTY_FILE',
    });
  });

  it('rejects inconsistent uploaded-file metadata', async () => {
    const file = createFile(Buffer.from('%PDF-1.7\n'), 'application/pdf');
    file.size += 1;

    await expect(validateDocumentFile(file)).rejects.toMatchObject({
      statusCode: 400,
      code: 'INVALID_FILE_METADATA',
    });
  });

  it('rejects content that does not match the declared MIME type', async () => {
    const buffer = Buffer.from('%PDF-1.7\n');

    const file = createFile(buffer, 'image/png');

    await expect(
      validateDocumentFile(file),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'FILE_CONTENT_MISMATCH',
    });
  });

  it('rejects unsupported file content', async () => {
    const file = createFile(
      Buffer.from('this is not a supported document'),
      'application/pdf',
    );

    await expect(
      validateDocumentFile(file),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'INVALID_FILE_SIGNATURE',
    });
  });

  it('rejects an extension that does not match the declared MIME type', async () => {
    const file = createFile(
      Buffer.from('%PDF-1.7\n'),
      'application/pdf',
    );
    file.originalname = 'evidence.txt';

    await expect(
      validateDocumentFile(file),
    ).rejects.toMatchObject({
      statusCode: 415,
      code: 'UNSUPPORTED_FILE_TYPE',
    });
  });
});

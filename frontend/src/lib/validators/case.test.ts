
import { describe, it, expect } from 'vitest';
import { validateEvidenceFiles } from './case';

describe('validateEvidenceFiles', () => {
  it('accepts a valid PDF file', () => {
    const file = new File(['document'], 'evidence.pdf', {
      type: 'application/pdf',
    });

    expect(validateEvidenceFiles([file])).toBeNull();
  });

  it('accepts valid JPEG and PNG files', () => {
    const jpeg = new File(['image'], 'photo.jpg', {
      type: 'image/jpeg',
    });

    const png = new File(['image'], 'photo.png', {
      type: 'image/png',
    });

    expect(validateEvidenceFiles([jpeg, png])).toBeNull();
  });

  it('rejects more than five files', () => {
    const files = Array.from(
      { length: 6 },
      (_, index) =>
        new File(['document'], `file${index}.pdf`, {
          type: 'application/pdf',
        }),
    );

    expect(validateEvidenceFiles(files)).toBe(
      'Choose no more than 5 evidence files.',
    );
  });

  it('rejects unsupported file extensions', () => {
    const file = new File(['content'], 'evidence.docx', {
      type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    });

    expect(validateEvidenceFiles([file])).toBe(
      'Evidence must be a PDF, JPEG, or PNG file.',
    );
  });

  it('rejects mismatched MIME types', () => {
    const file = new File(['content'], 'evidence.pdf', {
      type: 'image/png',
    });

    expect(validateEvidenceFiles([file])).toBe(
      'Evidence must be a PDF, JPEG, or PNG file.',
    );
  });

  it('rejects empty files', () => {
    const file = new File([], 'empty.pdf', {
      type: 'application/pdf',
    });

    expect(validateEvidenceFiles([file])).toBe(
      'empty.pdf is empty. Choose a different file.',
    );
  });

  it('rejects files larger than 10 MB', () => {
    const file = new File(
      [new Uint8Array(10 * 1024 * 1024 + 1)],
      'large.pdf',
      { type: 'application/pdf' },
    );

    expect(validateEvidenceFiles([file])).toBe(
      'large.pdf is larger than the 10 MB limit.',
    );
  });

  it('accepts a file exactly 10 MB', () => {
    const file = new File(
      [new Uint8Array(10 * 1024 * 1024)],
      'maximum.pdf',
      { type: 'application/pdf' },
    );

    expect(validateEvidenceFiles([file])).toBeNull();
  });

  it('accepts an empty list', () => {
    expect(validateEvidenceFiles([])).toBeNull();
  });
});

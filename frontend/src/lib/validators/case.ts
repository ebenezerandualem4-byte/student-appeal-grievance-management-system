
export const MAX_EVIDENCE_FILES = 5;
const MAX_EVIDENCE_SIZE_BYTES = 10 * 1024 * 1024;

const ALLOWED_FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

export function validateEvidenceFiles(files: File[]): string | null {
  if (files.length > MAX_EVIDENCE_FILES) {
    return `Choose no more than ${MAX_EVIDENCE_FILES} evidence files.`;
  }

  for (const file of files) {
    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const expectedMimeType = ALLOWED_FILE_TYPES[extension];

    if (!expectedMimeType || (file.type && file.type !== expectedMimeType)) {
      return 'Evidence must be a PDF, JPEG, or PNG file.';
    }

    if (file.size === 0) {
      return `${file.name} is empty. Choose a different file.`;
    }

    if (file.size > MAX_EVIDENCE_SIZE_BYTES) {
      return `${file.name} is larger than the 10 MB limit.`;
    }
  }

  return null;
}

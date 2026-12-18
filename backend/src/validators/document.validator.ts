
import { validateUploadedFile, type AllowedMimeType } from '../utils/fileValidation';

export type { AllowedMimeType } from '../utils/fileValidation';

export interface ValidatedDocument {
  mimeType: AllowedMimeType;
  extension: 'pdf' | 'jpg' | 'png';
}

export async function validateDocumentFile(
  file: Express.Multer.File,
): Promise<ValidatedDocument> {
  const validatedFile = await validateUploadedFile(file);
  const extensions: Record<AllowedMimeType, ValidatedDocument['extension']> = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg',
    'image/png': 'png',
  };

  return {
    mimeType: validatedFile.mimeType,
    extension: extensions[validatedFile.mimeType],
  };
}

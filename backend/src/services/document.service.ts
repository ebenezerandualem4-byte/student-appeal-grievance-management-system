
import { randomUUID } from 'crypto';
import path from 'path';
import { prisma } from '../config/prisma';
import { supabase } from '../config/supabase';
import { env } from '../config/env';
import { ApiError } from '../utils/apiError';
import { validateDocumentFile } from '../validators/document.validator';

interface UploadDocumentInput {
  caseId: string;
  uploadedById: string;
  file: Express.Multer.File;
  documentType?: 'EVIDENCE' | 'INVESTIGATION_REPORT';
}

export async function uploadDocument(
  input: UploadDocumentInput,
) {
  const validated = await validateDocumentFile(input.file);

  // Confirm that the case exists before uploading.
  const existingCase = await prisma.case.findUnique({
    where: { id: input.caseId },
    select: { id: true },
  });

  if (!existingCase) {
    throw new ApiError(404, 'CASE_NOT_FOUND', 'Case not found.');
  }

  // Generate a server-controlled storage path.
  const storagePath = [
    input.caseId,
    `${randomUUID()}.${validated.extension}`,
  ].join('/');

  const safeFileName = path.basename(input.file.originalname);

  const { error: uploadError } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .upload(storagePath, input.file.buffer, {
      contentType: validated.mimeType,
      upsert: false,
    });

  if (uploadError) {
    throw new ApiError(
      500,
      'DOCUMENT_UPLOAD_FAILED',
      'The document could not be uploaded.',
    );
  }

  try {
    const document = await prisma.document.create({
      data: {
        caseId: input.caseId,
        uploadedById: input.uploadedById,
        documentType: input.documentType ?? 'EVIDENCE',
        fileName: safeFileName,
        mimeType: validated.mimeType,
        fileSizeBytes: input.file.size,
        storagePath,
      },
    });

    return document;
  } catch {
    // Prevent an orphaned storage object if database saving fails.
    const { error: cleanupError } = await supabase.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .remove([storagePath]);

    if (cleanupError) {
      // Do not log credentials, file contents, or storage URLs.
    }

    throw new ApiError(
      500,
      'DOCUMENT_METADATA_FAILED',
      'The document metadata could not be saved.',
    );
  }
}

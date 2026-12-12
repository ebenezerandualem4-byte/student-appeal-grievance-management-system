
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
  // Validate file size, MIME type, and actual file content.
  const validated = await validateDocumentFile(input.file);

  // Confirm that the case exists before uploading.
  const existingCase = await prisma.case.findUnique({
    where: { id: input.caseId },
    select: { id: true },
  });

  if (!existingCase) {
    throw new ApiError(
      404,
      'CASE_NOT_FOUND',
      'Case not found.',
    );
  }

  // Generate a server-controlled storage path.
  const storagePath = [
    input.caseId,
    `${randomUUID()}.${validated.extension}`,
  ].join('/');

  // Sanitize the original filename for safe display.
  const safeFileName = path
    .basename(input.file.originalname.replace(/\\/g, '/'))
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim()
    .slice(0, 255);

  if (!safeFileName) {
    throw new ApiError(
      400,
      'INVALID_FILE_NAME',
      'The uploaded file must have a valid filename.',
    );
  }

  // Upload the file to the private Supabase bucket.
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
    // Save document metadata in PostgreSQL.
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
    // Remove the uploaded object if database saving fails.
    // This prevents orphaned storage files where cleanup succeeds.
    await supabase.storage
      .from(env.SUPABASE_STORAGE_BUCKET)
      .remove([storagePath]);

    throw new ApiError(
      500,
      'DOCUMENT_METADATA_FAILED',
      'The document metadata could not be saved.',
    );
  }
}
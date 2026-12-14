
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

  const storagePath = [
    input.caseId,
    `${randomUUID()}.${validated.extension}`,
  ].join('/');

  const safeFileName = path
    .basename(input.file.originalname.replace(/\\/g, '/'))
    .replace(/[\u0000-\u001F\u007F]/g, '') // eslint-disable-line no-control-regex
    .trim()
    .slice(0, 255);

  if (!safeFileName) {
    throw new ApiError(
      400,
      'INVALID_FILE_NAME',
      'The uploaded file must have a valid filename.',
    );
  }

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
    // Attempt cleanup without hiding the original database failure.
    try {
      const { error: cleanupError } = await supabase.storage
        .from(env.SUPABASE_STORAGE_BUCKET)
        .remove([storagePath]);

      if (cleanupError) {
        // Do not expose storage details or credentials.
        // A failed cleanup may require later orphan-file reconciliation.
      }
    } catch {
      // Preserve the original metadata failure.
    }

    throw new ApiError(
      500,
      'DOCUMENT_METADATA_FAILED',
      'The document metadata could not be saved.',
    );
  }
}

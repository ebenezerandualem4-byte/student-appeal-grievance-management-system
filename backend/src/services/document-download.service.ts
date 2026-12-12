
import { prisma } from '../config/prisma';
import { supabase } from '../config/supabase';
import { env } from '../config/env';
import { ApiError } from '../utils/apiError';

const SIGNED_URL_EXPIRY_SECONDS = 60;

export async function createDocumentDownloadUrl(
  documentId: string,
) {
  const document = await prisma.document.findUnique({
    where: { id: documentId },
    select: {
      id: true,
      fileName: true,
      storagePath: true,
      mimeType: true,
    },
  });

  if (!document) {
    throw new ApiError(
      404,
      'DOCUMENT_NOT_FOUND',
      'Document not found.',
    );
  }

  const { data, error } = await supabase.storage
    .from(env.SUPABASE_STORAGE_BUCKET)
    .createSignedUrl(
      document.storagePath,
      SIGNED_URL_EXPIRY_SECONDS,
      {
        download: document.fileName,
      },
    );

  if (error || !data?.signedUrl) {
    throw new ApiError(
      500,
      'DOCUMENT_DOWNLOAD_FAILED',
      'A download link could not be generated.',
    );
  }

  return {
    documentId: document.id,
    fileName: document.fileName,
    mimeType: document.mimeType,
    signedUrl: data.signedUrl,
    expiresInSeconds: SIGNED_URL_EXPIRY_SECONDS,
  };
}

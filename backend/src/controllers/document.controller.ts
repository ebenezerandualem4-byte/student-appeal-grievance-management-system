import { Request, Response, NextFunction } from 'express';
import { ApiError } from '../utils/apiError';
import { uploadDocument } from '../services/document.service';
import { createDocumentDownloadUrl } from '../services/document-download.service';

export async function uploadEvidenceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    if (!req.file) {
      throw new ApiError(400, 'INVALID_FILE', 'A valid file is required');
    }

    const caseId = req.params.caseId;
    if (!caseId) {
      throw new ApiError(400, 'BAD_REQUEST', 'Case ID is required');
    }

    const document = await uploadDocument({
      caseId,
      uploadedById: req.user.id,
      file: req.file,
    });

    res.status(201).json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
}

export async function downloadDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const docId = req.params.docId;
    if (!docId) {
      throw new ApiError(400, 'BAD_REQUEST', 'Document ID is required');
    }

    const download = await createDocumentDownloadUrl(docId, req.user);
    res.status(200).json({
      success: true,
      data: download,
    });
  } catch (error) {
    next(error);
  }
}

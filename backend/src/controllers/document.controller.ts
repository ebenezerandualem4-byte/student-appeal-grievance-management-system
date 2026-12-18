import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { documentService } from '../services/document.service';
import { ApiError } from '../utils/apiError';
import { resourceIdSchema } from '../validators/common.validator';

const caseIdSchema = z.object({ caseId: resourceIdSchema }).strict();
const documentIdSchema = z.object({ docId: resourceIdSchema }).strict();

function getSingleParam(value: string | string[] | undefined): string {
  if (Array.isArray(value)) {
    return value[0] ?? '';
  }

  return value ?? '';
}

function getRequestedDocumentType(req: Request): unknown {
  if (req.body && typeof req.body === 'object') {
    return (req.body as { documentType?: unknown }).documentType;
  }

  return undefined;
}

async function uploadEvidenceForCase(
  req: Request,
  res: Response,
  next: NextFunction,
  paramName: 'id' | 'caseId',
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const { caseId } = caseIdSchema.parse({
      caseId: getSingleParam(req.params[paramName]),
    });

    const createdDocument = await documentService.uploadStudentEvidence({
      caseId,
      studentId: req.user.id,
      requestedDocumentType: getRequestedDocumentType(req),
      file: req.file,
    });

    res.status(201).json({
      success: true,
      message: 'Evidence uploaded successfully',
      data: createdDocument,
    });
  } catch (error) {
    next(error);
  }
}

async function downloadDocumentForUser(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    if (!req.user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
    }

    const { docId } = documentIdSchema.parse({
      docId: getSingleParam(req.params.docId),
    });

    const download = await documentService.getSignedDownloadUrl({
      docId,
      user: req.user,
    });

    res.status(200).json({
      success: true,
      data: download,
    });
  } catch (error) {
    next(error);
  }
}

// Main-branch controller interface.
export const documentController = {
  uploadEvidence(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    return uploadEvidenceForCase(req, res, next, 'id');
  },

  downloadDocument(
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> {
    return downloadDocumentForUser(req, res, next);
  },
};

// Issue 09 controller exports retained for compatibility with routes/index.ts.
export function uploadEvidenceHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  return uploadEvidenceForCase(req, res, next, 'caseId');
}

export function downloadDocumentHandler(
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> {
  return downloadDocumentForUser(req, res, next);
}

import type { Request, RequestHandler, Response } from 'express';
import { authorityReportService } from '../services/authority-report.service';
import { ApiError } from '../utils/apiError';
import { caseIdParamsSchema } from '../validators/decision.validator';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

export const authorityReportController = {
  uploadAuthorityReport: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    if (!req.user) {
      throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required.');
    }

    const { id } = caseIdParamsSchema.parse(req.params);
    const document = await authorityReportService.uploadAuthorityReport({
      caseId: id,
      actor: req.user,
      file: req.file,
    });

    res.status(201).json({
      success: true,
      message: 'Authority report uploaded successfully',
      data: document,
    });
  }),
};
import type { Request, RequestHandler } from 'express';
import { caseReportService } from '../services/case-report.service';
import { ApiError } from '../utils/apiError';
import { caseReportQuerySchema } from '../validators/case-report.validator';

function requireUser(req: Request) {
  if (!req.user) {
    throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
  }
  return req.user;
}

export const caseReportController = {
  summary: (async (req, res, next) => {
    try {
      const result = await caseReportService.getSummary(requireUser(req));
      res.status(200).json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  }) satisfies RequestHandler,

  listCases: (async (req, res, next) => {
    try {
      const user = requireUser(req);
      const query = caseReportQuerySchema.parse(req.query);
      const result = await caseReportService.listCases(user, query);

      res.status(200).json({
        success: true,
        data: result.items,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  }) satisfies RequestHandler,
};

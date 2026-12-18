import { NextFunction, Request, RequestHandler, Response } from 'express';
import { caseService, getCaseDetail, listCases } from '../services/case.service';
import { ApiError } from '../utils/apiError';
import {
  caseHistoryQuerySchema,
  caseIdParamsSchema,
  listCasesQuerySchema,
} from '../validators/case.validator';
import { listCaseHistory } from '../services/case-history.service';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

function requireActor(req: Request) {
  if (!req.user) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }

  return req.user;
}

export const listCasesHandler = asyncHandler(async (req: Request, res: Response): Promise<void> => {
  const actor = requireActor(req);
  const query = listCasesQuerySchema.parse(req.query);

  const result = await listCases(actor, query);

  res.status(200).json({
    success: true,
    data: result.items,
    meta: result.meta,
  });
});

export const getCaseDetailHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);

    const detail = await getCaseDetail(actor, id);

    res.status(200).json({
      success: true,
      data: detail,
    });
  },
);

export const getCaseHistoryHandler = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);
    const { page, limit } = caseHistoryQuerySchema.parse(req.query);
    const result = await listCaseHistory(actor, id, page, limit);

    res.status(200).json({
      success: true,
      data: result.events,
      meta: result.pagination,
    });
  },
);

export const caseController = {
  async createCase(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const idempotencyKey = req.get('Idempotency-Key')?.trim() ?? '';
      const result = await caseService.submitCase(req.user.id, req.body, idempotencyKey);

      res.status(result.replayed ? 200 : 201).json({
        success: true,
        message: result.replayed
          ? 'Case already submitted (idempotent replay)'
          : 'Case submitted successfully',
        data: result.case,
      });
    } catch (error) {
      next(error);
    }
  },
};

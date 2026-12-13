import type { Request, RequestHandler, Response } from 'express';
import { getCaseDetail, listCases } from '../services/case.service';
import { ApiError } from '../utils/apiError';
import { caseIdParamsSchema, listCasesQuerySchema } from '../validators/case.validator';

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

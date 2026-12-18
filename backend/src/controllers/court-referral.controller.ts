import type { Request, RequestHandler, Response } from 'express';
import { courtDocumentService } from '../services/court-document.service';
import { courtReferralService } from '../services/court-referral.service';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import {
  caseIdParamsSchema,
  createCourtReferralSchema,
  recordCourtOutcomeSchema,
} from '../validators/court-referral.validator';

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

function requireActor(req: Request): AuthenticatedUser {
  if (!req.user) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }

  return req.user;
}

export const courtReferralController = {
  getCourtReferral: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);

    const referral = await courtReferralService.getCourtReferral(actor, id);

    res.status(200).json({
      success: true,
      message: referral ? 'Court referral retrieved successfully' : 'No Court referral recorded',
      data: referral,
    });
  }),

  referCaseToCourt: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);
    const input = createCourtReferralSchema.parse(req.body);

    const result = await courtReferralService.referCaseToCourt(actor, id, input.referralDetails);

    res.status(201).json({
      success: true,
      message: 'Case referred to external Court successfully',
      data: result,
    });
  }),

  recordCourtOutcome: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);
    const input = recordCourtOutcomeSchema.parse(req.body);

    const result = await courtReferralService.recordCourtOutcome(actor, id, input.courtOutcome);

    res.status(200).json({
      success: true,
      message: 'External Court outcome recorded successfully',
      data: result,
    });
  }),

  uploadCourtDocument: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);

    const document = await courtDocumentService.uploadCourtDocument({
      caseId: id,
      actor,
      file: req.file,
    });

    res.status(201).json({
      success: true,
      message: 'Court document uploaded successfully',
      data: document,
    });
  }),
};

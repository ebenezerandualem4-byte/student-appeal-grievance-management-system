import { AuthorityLevel } from '@prisma/client';
import type { Request, RequestHandler, Response } from 'express';
import { decisionService } from '../services/decision.service';
import type { AuthenticatedUser } from '../types/express';
import { ApiError } from '../utils/apiError';
import {
  caseIdParamsSchema,
  createDecisionSchema,
  escalateCaseSchema,
} from '../validators/decision.validator';

const AUTHORITY_LABELS: Record<AuthorityLevel, string> = {
  [AuthorityLevel.DEPARTMENT]: 'Department',
  [AuthorityLevel.COLLEGE]: 'College',
  [AuthorityLevel.ACADEMIC_VICE_PRESIDENT]: 'Academic Vice President',
  [AuthorityLevel.PRESIDENT]: 'President',
};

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

export const decisionController = {
  recordDecision: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);
    const input = createDecisionSchema.parse(req.body);

    const decision = await decisionService.recordDecision(actor, id, input);

    res.status(201).json({
      success: true,
      message: `${AUTHORITY_LABELS[decision.authorityLevel]} decision recorded successfully`,
      data: decision,
    });
  }),

  escalateCase: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);
    const input = escalateCaseSchema.parse(req.body);

    const result = await decisionService.escalateCase(actor, id, input.reason);

    res.status(200).json({
      success: true,
      message: `Case escalated to ${AUTHORITY_LABELS[result.escalation.toLevel]} successfully`,
      data: result,
    });
  }),

  closeCase: asyncHandler(async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id } = caseIdParamsSchema.parse(req.params);

    const result = await decisionService.closeCase(actor, id);

    res.status(200).json({
      success: true,
      message: 'Case closed successfully',
      data: result,
    });
  }),
};

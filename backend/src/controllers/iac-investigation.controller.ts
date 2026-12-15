import type { Request, RequestHandler, Response } from 'express';
import {
  createReport,
  forwardToDepartment as forwardToDepartmentService,
  listInvestigationReports as listInvestigationReportsService,
  type AuthActor,
} from '../services/iac-investigation.service';
import { ApiError } from '../utils/apiError';
import {
  caseIdParamsSchema,
  createInvestigationReportSchema,
} from '../validators/iac-investigation.validator';

type AuthenticatedRequest = Request & { user?: AuthActor };

function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

function requireActor(req: Request): AuthActor {
  const { user } = req as AuthenticatedRequest;

  if (!user) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }

  return user;
}

export const createInvestigationReport = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id: caseId } = caseIdParamsSchema.parse(req.params);
    const input = createInvestigationReportSchema.parse(req.body);

    const report = await createReport(actor, caseId, input);

    res.status(201).json({
      success: true,
      message: 'Investigation report recorded successfully',
      data: report,
    });
  },
);

export const forwardToDepartment = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id: caseId } = caseIdParamsSchema.parse(req.params);

    const result = await forwardToDepartmentService(actor, caseId);

    res.status(200).json({
      success: true,
      message: 'Case forwarded to department successfully',
      data: result,
    });
  },
);

export const listInvestigationReports = asyncHandler(
  async (req: Request, res: Response): Promise<void> => {
    const actor = requireActor(req);
    const { id: caseId } = caseIdParamsSchema.parse(req.params);

    const reports = await listInvestigationReportsService(actor, caseId);

    res.status(200).json({
      success: true,
      message: 'Investigation reports retrieved successfully',
      data: reports,
    });
  },
);

import type { Request, RequestHandler, Response } from 'express';
import {
  createReport,
  forwardToDepartment as forwardToDepartmentService,
  type AuthActor,
} from '../services/iac-investigation.service';
import { ApiError } from '../utils/apiError';
import {
  caseIdParamsSchema,
  createInvestigationReportSchema,
} from '../validators/iac-investigation.validator';

/**
 * Issue 05 (`authenticate`) will attach `req.user` and declare it on
 * `Express.Request`. Until that lands, the agreed `{ id, role, departmentId }`
 * shape is read through a narrow local type, so this controller needs no
 * rework once the middleware is merged.
 */
type AuthenticatedRequest = Request & { user?: AuthActor };

/**
 * Express 4 does not forward rejected promises from async handlers to
 * `errorHandler` on its own. This wrapper attaches `.catch(next)` so that
 * `ApiError` (403/404/409) and `ZodError` (400) keep their HTTP meaning
 * instead of becoming unhandled rejections.
 *
 * NOTE: extract to a shared `src/utils/asyncHandler.ts` once Issues 12-14
 * need the same wrapper.
 */
function asyncHandler(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => {
    handler(req, res).catch(next);
  };
}

/**
 * The acting user always comes from `req.user` (set by `authenticate`),
 * never from the request body.
 */
function requireActor(req: Request): AuthActor {
  const { user } = req as AuthenticatedRequest;

  if (!user) {
    throw new ApiError(401, 'UNAUTHENTICATED', 'Authentication is required.');
  }

  return user;
}

/**
 * POST /api/v1/cases/:id/investigation-reports
 *
 * SRS FR-11..FR-13: lets the Initial Appeal Committee record findings and
 * prepare an investigation report. All workflow rules (stage, status,
 * transaction, history, student notification) live in the service.
 *
 * NOTE: `validate(...)` (Issue 05) will validate before this handler runs.
 * Parsing here as well keeps the controller safe when mounted without that
 * middleware and guarantees typed `params`/`body`. Zod strips unknown keys,
 * so a client cannot inject `preparedById` or `caseId`.
 */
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

/**
 * POST /api/v1/cases/:id/forward-to-department
 *
 * SRS FR-14 / BR-05: forwards the investigated case to its Department.
 * The request has no body (FR-14); the target is always `case.departmentId`,
 * resolved inside the service, so a client cannot redirect the case.
 */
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

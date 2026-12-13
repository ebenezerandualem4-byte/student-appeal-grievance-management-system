import { Router } from 'express';
import { RoleName } from '@prisma/client';
import {
  createInvestigationReport,
  forwardToDepartment,
} from '../controllers/iac-investigation.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';

const router = Router();

/**
 * POST /api/v1/cases/:id/investigation-reports
 *
 * SRS FR-11..FR-13 — record investigation findings and prepare a report.
 * Middleware order: authenticate -> authorize (role) -> controller.
 * Input validation happens in the controller for now; Issue 05's
 * `validate(...)` can be inserted before the controller later.
 */
router.post(
  '/cases/:id/investigation-reports',
  authenticate,
  authorize(RoleName.INITIAL_APPEAL_COMMITTEE),
  createInvestigationReport,
);

/**
 * POST /api/v1/cases/:id/forward-to-department
 *
 * SRS FR-14 / BR-05 — forward the investigated case to its Department.
 * No request body; the department is derived from the case server-side.
 */
router.post(
  '/cases/:id/forward-to-department',
  authenticate,
  authorize(RoleName.INITIAL_APPEAL_COMMITTEE),
  forwardToDepartment,
);

export default router;

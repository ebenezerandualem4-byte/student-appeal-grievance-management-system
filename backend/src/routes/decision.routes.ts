import { Router } from 'express';
import { RoleName } from '@prisma/client';
import { Permissions } from '../config/permissions';
import { decisionController } from '../controllers/decision.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize, authorizePermission } from '../middlewares/authorize';
import { authorizeCaseAccess } from '../middlewares/scopeGuard';
import { validateBody } from '../middlewares/validate';
import { createDecisionSchema, escalateCaseSchema } from '../validators/decision.validator';

const router = Router();

router.post(
  '/cases/:id/decisions',
  authenticate,
  authorize(
    RoleName.DEPARTMENT,
    RoleName.COLLEGE,
    RoleName.ACADEMIC_VICE_PRESIDENT,
    RoleName.PRESIDENT,
  ),
  authorizePermission(Permissions.DECISION_RECORD),
  authorizeCaseAccess('id'),
  validateBody(createDecisionSchema),
  decisionController.recordDecision,
);

router.post(
  '/cases/:id/escalate',
  authenticate,
  authorize(
    RoleName.DEPARTMENT,
    RoleName.COLLEGE,
    RoleName.ACADEMIC_VICE_PRESIDENT,
  ),
  authorizePermission(Permissions.CASE_ESCALATE),
  authorizeCaseAccess('id'),
  validateBody(escalateCaseSchema),
  decisionController.escalateCase,
);

router.post(
  '/cases/:id/close',
  authenticate,
  authorize(
    RoleName.DEPARTMENT,
    RoleName.COLLEGE,
    RoleName.ACADEMIC_VICE_PRESIDENT,
    RoleName.PRESIDENT,
  ),
  authorizePermission(Permissions.CASE_CLOSE),
  authorizeCaseAccess('id'),
  decisionController.closeCase,
);

export default router;

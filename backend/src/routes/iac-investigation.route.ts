import { Router } from 'express';
import { RoleName } from '@prisma/client';
import {
  createInvestigationReport,
  forwardToDepartment,
  listInvestigationReports,
} from '../controllers/iac-investigation.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';

const router = Router();

router.get(
  '/cases/:id/investigation-reports',
  authenticate,
  authorize(
    RoleName.INITIAL_APPEAL_COMMITTEE,
    RoleName.DEPARTMENT,
    RoleName.COLLEGE,
    RoleName.ACADEMIC_VICE_PRESIDENT,
    RoleName.PRESIDENT,
  ),
  listInvestigationReports,
);

router.post(
  '/cases/:id/investigation-reports',
  authenticate,
  authorize(RoleName.INITIAL_APPEAL_COMMITTEE),
  createInvestigationReport,
);

router.post(
  '/cases/:id/forward-to-department',
  authenticate,
  authorize(RoleName.INITIAL_APPEAL_COMMITTEE),
  forwardToDepartment,
);

export default router;

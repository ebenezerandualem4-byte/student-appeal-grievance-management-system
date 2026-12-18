import { Router } from 'express';
import { RoleName } from '@prisma/client';
import { Permissions } from '../config/permissions';
import { courtReferralController } from '../controllers/court-referral.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize, authorizePermission } from '../middlewares/authorize';
import { authorizeCaseAccess } from '../middlewares/scopeGuard';
import { uploadSingleEvidence } from '../middlewares/upload';
import { validateBody } from '../middlewares/validate';
import {
  createCourtReferralSchema,
  recordCourtOutcomeSchema,
} from '../validators/court-referral.validator';
import { emptyMultipartFieldsSchema } from '../validators/upload.validator';

const router = Router();

router.get(
  '/cases/:id/court-referral',
  authenticate,
  authorizeCaseAccess('id'),
  courtReferralController.getCourtReferral,
);

router.post(
  '/cases/:id/court-referral',
  authenticate,
  authorize(RoleName.PRESIDENT),
  authorizePermission(Permissions.COURT_REFERRAL_RECORD),
  authorizeCaseAccess('id'),
  validateBody(createCourtReferralSchema),
  courtReferralController.referCaseToCourt,
);

router.patch(
  '/cases/:id/court-outcome',
  authenticate,
  authorize(RoleName.PRESIDENT, RoleName.SYSTEM_ADMIN),
  authorizePermission(Permissions.COURT_OUTCOME_RECORD),
  validateBody(recordCourtOutcomeSchema),
  courtReferralController.recordCourtOutcome,
);

router.post(
  '/cases/:id/court-documents',
  authenticate,
  authorize(RoleName.PRESIDENT, RoleName.SYSTEM_ADMIN),
  uploadSingleEvidence,
  validateBody(emptyMultipartFieldsSchema),
  courtReferralController.uploadCourtDocument,
);

export default router;

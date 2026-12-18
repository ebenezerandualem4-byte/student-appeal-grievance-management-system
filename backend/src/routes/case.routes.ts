import { Router } from 'express';
import { RoleName } from '@prisma/client';
import { authorityReportController } from '../controllers/authority-report.controller';
import {
  caseController,
  getCaseDetailHandler,
  getCaseHistoryHandler,
  listCasesHandler,
} from '../controllers/case.controller';
import { documentController } from '../controllers/document.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { authorizeCaseAccess } from '../middlewares/scopeGuard';
import { uploadSingleEvidence } from '../middlewares/upload';
import { validateBody } from '../middlewares/validate';
import { createCaseSchema, validateIdempotencyKey } from '../validators/case.validator';
import {
  emptyMultipartFieldsSchema,
  evidenceUploadFieldsSchema,
} from '../validators/upload.validator';

const caseRouter = Router();

caseRouter.get('/', authenticate, listCasesHandler);
caseRouter.get('/:id/history', authenticate, getCaseHistoryHandler);
caseRouter.get('/:id', authenticate, getCaseDetailHandler);

caseRouter.post(
  '/',
  authenticate,
  authorize(RoleName.STUDENT),
  validateIdempotencyKey,
  validateBody(createCaseSchema),
  caseController.createCase,
);

caseRouter.post(
  '/:id/documents',
  authenticate,
  authorize(RoleName.STUDENT),
  authorizeCaseAccess('id'),
  uploadSingleEvidence,
  validateBody(evidenceUploadFieldsSchema),
  documentController.uploadEvidence,
);

caseRouter.post(
  '/:id/authority-reports',
  authenticate,
  authorize(
    RoleName.DEPARTMENT,
    RoleName.COLLEGE,
    RoleName.ACADEMIC_VICE_PRESIDENT,
    RoleName.PRESIDENT,
  ),
  authorizeCaseAccess('id'),
  uploadSingleEvidence,
  validateBody(emptyMultipartFieldsSchema),
  authorityReportController.uploadAuthorityReport,
);

export default caseRouter;

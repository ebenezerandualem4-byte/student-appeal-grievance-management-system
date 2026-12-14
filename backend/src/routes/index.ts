import { Router } from 'express';
import { env } from '../config/env';
import { authenticate } from '../middlewares/authenticate';
import {
  authorizeCaseAccess,
  authorizeDocumentAccess,
} from '../middlewares/scopeGuard';
import { documentUpload } from '../middlewares/document-upload.middleware';
import {
  downloadDocumentHandler,
  uploadEvidenceHandler,
} from '../controllers/document.controller';
import authRouter from './auth.routes';
import referenceRouter from './reference.routes';
import userRouter from './user.routes';

const router = Router();

router.get('/health', (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      status: 'ok',
      service: 'sagms-backend',
      environment: env.NODE_ENV,
      timestamp: new Date().toISOString(),
    },
  });
});

// Authentication, user, and reference routes
router.use('/auth', authRouter);
router.use('/users', userRouter);
router.use(referenceRouter);

// Issue 09: Private evidence upload
router.post(
  '/cases/:caseId/documents',
  authenticate,
  authorizeCaseAccess('caseId'),
  documentUpload.single('file'),
  uploadEvidenceHandler,
);

router.post(
  '/cases/:caseId/documents/upload',
  authenticate,
  authorizeCaseAccess('caseId'),
  documentUpload.single('file'),
  uploadEvidenceHandler,
);

// Issue 09: Authorized document download
router.get(
  '/documents/:docId/download',
  authenticate,
  authorizeDocumentAccess('docId'),
  downloadDocumentHandler,
);

export default router;

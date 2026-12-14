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

router.get(
  '/documents/:docId/download',
  authenticate,
  authorizeDocumentAccess('docId'),
  downloadDocumentHandler,
);

export default router;

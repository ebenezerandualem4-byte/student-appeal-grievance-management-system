import { Router } from 'express';
import { documentController } from '../controllers/document.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorizeDocumentAccess } from '../middlewares/scopeGuard';

const documentRouter = Router();

documentRouter.get(
  '/:docId/download',
  authenticate,
  authorizeDocumentAccess('docId'),
  documentController.downloadDocument,
);

export default documentRouter;

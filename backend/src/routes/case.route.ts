import { Router } from 'express';
import { getCaseDetailHandler, listCasesHandler } from '../controllers/case.controller';
import { authenticate } from '../middlewares/authenticate';

const router = Router();

router.get('/cases', authenticate, listCasesHandler);
router.get('/cases/:id', authenticate, getCaseDetailHandler);

export default router;

import { Router } from 'express';
import { Permissions } from '../config/permissions';
import { caseReportController } from '../controllers/case-report.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorizePermission } from '../middlewares/authorize';

const router = Router();

router.use(authenticate, authorizePermission(Permissions.REPORT_VIEW));
router.get('/summary', caseReportController.summary);
router.get('/cases', caseReportController.listCases);

export default router;

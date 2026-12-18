import { Router } from 'express';
import { env } from '../config/env';
import authRouter from './auth.routes';
import adminRouter from './admin.routes';
import caseRouter from './case.routes';
import documentRouter from './document.routes';
import referenceRouter from './reference.routes';
import userRouter from './user.routes';
import iacInvestigationRouter from './iac-investigation.route';
import decisionRouter from './decision.routes';
import courtReferralRouter from './court-referral.routes';
import notificationRouter from './notification.routes';
import caseReportRouter from './case-report.routes';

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

// Authentication, user, case, document, and reference routes
router.use('/auth', authRouter);
router.use('/admin', adminRouter);
router.use('/users', userRouter);
router.use('/cases', caseRouter);
router.use('/documents', documentRouter);
router.use(referenceRouter);
router.use(iacInvestigationRouter);
router.use(decisionRouter);
router.use(courtReferralRouter);
router.use('/notifications', notificationRouter);
router.use('/reports', caseReportRouter);

export default router;

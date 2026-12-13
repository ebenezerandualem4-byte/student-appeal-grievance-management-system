import { Router } from 'express';
import { env } from '../config/env';
import authRouter from './auth.routes';
import caseRouter from './case.route';
import iacInvestigationRouter from './iac-investigation.route';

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

router.use('/auth', authRouter);
router.use(caseRouter);
router.use(iacInvestigationRouter);

export default router;

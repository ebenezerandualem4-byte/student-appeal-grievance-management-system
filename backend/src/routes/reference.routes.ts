import { Router } from 'express';
import { referenceController } from '../controllers/reference.controller';
import { authenticate } from '../middlewares/authenticate';

const referenceRouter = Router();

referenceRouter.get('/departments', referenceController.getDepartments);
referenceRouter.get('/categories', authenticate, referenceController.getCategories);

export default referenceRouter;

import { Router } from 'express';
import { RoleName } from '@prisma/client';
import { userController } from '../controllers/user.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody } from '../middlewares/validate';
import { updateProfileSchema } from '../validators/user.validator';

const userRouter = Router();

userRouter.get('/profile', authenticate, authorize(RoleName.STUDENT), userController.getProfile);
userRouter.patch(
  '/profile',
  authenticate,
  authorize(RoleName.STUDENT),
  validateBody(updateProfileSchema),
  userController.updateProfile,
);

export default userRouter;

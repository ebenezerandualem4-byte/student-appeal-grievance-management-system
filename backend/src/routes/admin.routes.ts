import { Router } from 'express';
import { RoleName } from '@prisma/client';
import { adminController } from '../controllers/admin.controller';
import { authenticate } from '../middlewares/authenticate';
import { authorize } from '../middlewares/authorize';
import { validateBody } from '../middlewares/validate';
import {
  adminCreateDepartmentSchema,
  adminCreateUserSchema,
  adminUpdateCategorySchema,
  adminUpdateDepartmentSchema,
  adminUpdateRoleSchema,
  adminUpdateStatusSchema,
  adminUpdateUserSchema,
} from '../validators/admin.validator';

const adminRouter = Router();

// All /api/v1/admin/* endpoints are strictly restricted to SYSTEM_ADMIN
adminRouter.use(authenticate, authorize(RoleName.SYSTEM_ADMIN));

// Roles
adminRouter.get('/roles', adminController.listRoles);

// Users
adminRouter.get('/users', adminController.listUsers);
adminRouter.get('/users/:id', adminController.getUserById);
adminRouter.post('/users', validateBody(adminCreateUserSchema), adminController.createUser);
adminRouter.patch('/users/:id', validateBody(adminUpdateUserSchema), adminController.updateUser);
adminRouter.patch(
  '/users/:id/role',
  validateBody(adminUpdateRoleSchema),
  adminController.updateUserRole,
);
adminRouter.patch(
  '/users/:id/status',
  validateBody(adminUpdateStatusSchema),
  adminController.updateUserStatus,
);

// Departments
adminRouter.get('/departments', adminController.listDepartments);
adminRouter.post(
  '/departments',
  validateBody(adminCreateDepartmentSchema),
  adminController.createDepartment,
);
adminRouter.patch(
  '/departments/:id',
  validateBody(adminUpdateDepartmentSchema),
  adminController.updateDepartment,
);

// Grievance Categories (SRS 2.3 scope: list & toggle/update description)
adminRouter.get('/categories', adminController.listCategories);
adminRouter.patch(
  '/categories/:id',
  validateBody(adminUpdateCategorySchema),
  adminController.updateCategory,
);

export default adminRouter;

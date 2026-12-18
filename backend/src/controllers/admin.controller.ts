import { NextFunction, Request, Response } from 'express';
import { adminService } from '../services/admin.service';
import {
  adminIdParamsSchema,
  adminListUsersQuerySchema,
} from '../validators/admin.validator';

function getParamId(req: Request): string {
  const id = req.params.id;
  return adminIdParamsSchema.parse({
    id: Array.isArray(id) ? id[0] : id,
  }).id;
}

export const adminController = {
  async listRoles(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const roles = await adminService.listRoles();
      res.status(200).json({ success: true, data: roles });
    } catch (error) {
      next(error);
    }
  },

  async listUsers(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const parsedQuery = adminListUsersQuerySchema.safeParse(req.query);
      if (!parsedQuery.success) {
        next(parsedQuery.error);
        return;
      }

      const result = await adminService.listUsers(parsedQuery.data);
      res.status(200).json({
        success: true,
        data: result.items,
        meta: result.meta,
      });
    } catch (error) {
      next(error);
    }
  },

  async getUserById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const user = await adminService.getUserById(getParamId(req));
      res.status(200).json({ success: true, data: user });
    } catch (error) {
      next(error);
    }
  },

  async createUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const created = await adminService.createUser(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'User account provisioned successfully',
        data: created,
      });
    } catch (error) {
      next(error);
    }
  },

  async updateUser(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await adminService.updateUser(req.user!.id, getParamId(req), req.body);
      res.status(200).json({
        success: true,
        message: 'User account updated successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  },

  async updateUserRole(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await adminService.updateUserRole(req.user!.id, getParamId(req), req.body);
      res.status(200).json({
        success: true,
        message: 'User role updated successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  },

  async updateUserStatus(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await adminService.updateUserStatus(
        req.user!.id,
        getParamId(req),
        req.body.accountStatus,
      );
      res.status(200).json({
        success: true,
        message: 'User account status updated successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  },

  async listDepartments(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const departments = await adminService.listDepartments();
      res.status(200).json({ success: true, data: departments });
    } catch (error) {
      next(error);
    }
  },

  async createDepartment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const created = await adminService.createDepartment(req.user!.id, req.body);
      res.status(201).json({
        success: true,
        message: 'Department created successfully',
        data: created,
      });
    } catch (error) {
      next(error);
    }
  },

  async updateDepartment(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await adminService.updateDepartment(
        req.user!.id,
        getParamId(req),
        req.body,
      );
      res.status(200).json({
        success: true,
        message: 'Department updated successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  },

  async listCategories(_req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const categories = await adminService.listCategories();
      res.status(200).json({ success: true, data: categories });
    } catch (error) {
      next(error);
    }
  },

  async updateCategory(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const updated = await adminService.updateCategory(
        req.user!.id,
        getParamId(req),
        req.body,
      );
      res.status(200).json({
        success: true,
        message: 'Grievance category updated successfully',
        data: updated,
      });
    } catch (error) {
      next(error);
    }
  },
};

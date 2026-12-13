import { NextFunction, Request, RequestHandler, Response } from 'express';
import { RoleName } from '@prisma/client';
import { hasPermission, Permission } from '../config/permissions';
import { ApiError } from '../utils/apiError';

/**
 * Restricts route access to users with one of the specified roles.
 */
export function authorize(...roles: RoleName[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    if (!roles.includes(req.user.role)) {
      next(
        new ApiError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action',
        ),
      );
      return;
    }

    next();
  };
}

/**
 * Restricts route access to users whose role grants all specified permissions.
 */
export function authorizePermission(...requiredPermissions: Permission[]): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    const allowed = requiredPermissions.every((perm) => hasPermission(req.user!.role, perm));
    if (!allowed) {
      next(
        new ApiError(
          403,
          'FORBIDDEN',
          'You do not have permission to perform this action',
        ),
      );
      return;
    }

    next();
  };
}

/**
 * Prevents IDOR on user records: allows access only if the target :id matches
 * the authenticated user's ID, or if the user is a SYSTEM_ADMIN.
 */
export function authorizeSelfOrAdmin(paramKey = 'id'): RequestHandler {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new ApiError(401, 'UNAUTHORIZED', 'Authentication required'));
      return;
    }

    const targetId = req.params[paramKey];
    if (req.user.role !== RoleName.SYSTEM_ADMIN && targetId !== req.user.id) {
      next(
        new ApiError(
          403,
          'FORBIDDEN',
          'You cannot access or modify another user account',
        ),
      );
      return;
    }

    next();
  };
}

import { NextFunction, Request, RequestHandler, Response } from 'express';
import { RoleName } from '@prisma/client';
import { ApiError } from '../utils/apiError';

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

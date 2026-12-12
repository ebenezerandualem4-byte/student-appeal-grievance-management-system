import { NextFunction, Request, Response } from 'express';
import { AccountStatus } from '@prisma/client';
import { userModel } from '../models/user.model';
import { ApiError } from '../utils/apiError';
import { verifyAccessToken } from '../utils/jwt';

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> {
  try {
    const token = req.cookies?.accessToken as string | undefined;
    if (!token) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authentication token is missing');
    }

    let decoded;
    try {
      decoded = verifyAccessToken(token);
    } catch {
      throw new ApiError(401, 'INVALID_TOKEN', 'Authentication token is invalid or expired');
    }

    const user = await userModel.findById(decoded.sub);
    if (!user) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Authenticated user no longer exists');
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new ApiError(403, 'ACCOUNT_INACTIVE', 'Account is inactive or suspended');
    }

    req.user = {
      id: user.id,
      role: user.role.name,
      departmentId: user.departmentId,
    };

    next();
  } catch (error) {
    next(error);
  }
}

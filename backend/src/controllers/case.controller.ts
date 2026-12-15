import { NextFunction, Request, Response } from 'express';
import { caseService } from '../services/case.service';
import { ApiError } from '../utils/apiError';

export const caseController = {
  async createCase(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      if (!req.user) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Authentication required');
      }

      const idempotencyKey = req.get('Idempotency-Key')?.trim() ?? '';
      const result = await caseService.submitCase(req.user.id, req.body, idempotencyKey);

      res.status(result.replayed ? 200 : 201).json({
        success: true,
        message: result.replayed
          ? 'Case already submitted (idempotent replay)'
          : 'Case submitted successfully',
        data: result.case,
      });
    } catch (error) {
      next(error);
    }
  },
};


import {
  NextFunction,
  Request,
  Response,
} from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { ApiError } from '../utils/apiError';
import { env } from '../config/env';

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(
    new ApiError(
      404,
      'ROUTE_NOT_FOUND',
      `Route ${req.method} ${req.originalUrl} not found`,
    ),
  );
}

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: err.issues.map((issue) => ({
          field: issue.path.join('.'),
          message: issue.message,
        })),
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const isFileTooLarge = err.code === 'LIMIT_FILE_SIZE';

    res.status(400).json({
      success: false,
      error: {
        code: isFileTooLarge
          ? 'INVALID_FILE_SIZE'
          : 'FILE_UPLOAD_ERROR',
        message: isFileTooLarge
          ? 'File must be no larger than 10 MB.'
          : 'The file upload could not be processed.',
        details: [],
      },
    });
    return;
  }

  if (env.NODE_ENV !== 'test') {
    console.error(
      'Unhandled error:',
      err instanceof Error ? err.message : 'Unknown error',
    );
  }

  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      details: [],
    },
  });
}

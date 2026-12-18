
import {
  NextFunction,
  Request,
  Response,
} from 'express';
import { ZodError } from 'zod';
import multer from 'multer';
import { ApiError } from '../utils/apiError';

function getErrorType(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('type' in error)) {
    return undefined;
  }

  return typeof error.type === 'string' ? error.type : undefined;
}

function sendInternalServerError(res: Response): void {
  if (process.env.NODE_ENV !== 'test') {
    console.error('Unhandled server error');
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

export function notFoundHandler(
  req: Request,
  _res: Response,
  next: NextFunction,
): void {
  next(
    new ApiError(
      404,
      'ROUTE_NOT_FOUND',
      `Route ${req.method} ${req.path} not found`,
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
    if (err.statusCode === 500) {
      sendInternalServerError(res);
      return;
    }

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

  if (getErrorType(err) === 'entity.parse.failed') {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid JSON request body',
        details: [{ field: 'body', message: 'Request body must contain valid JSON.' }],
      },
    });
    return;
  }

  if (getErrorType(err) === 'entity.too.large') {
    res.status(413).json({
      success: false,
      error: {
        code: 'REQUEST_TOO_LARGE',
        message: 'Request body must not exceed 1 MB.',
        details: [],
      },
    });
    return;
  }

  if (err instanceof URIError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request path',
        details: [{ field: 'path', message: 'Path contains malformed encoding.' }],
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
        details: err.issues.flatMap((issue) => {
          if (issue.code === 'unrecognized_keys') {
            return issue.keys.map((key) => ({
              field: [...issue.path, key].join('.'),
              message: `Unrecognized field: ${key}`,
            }));
          }

          return [{
            field: issue.path.join('.'),
            message: issue.message,
          }];
        }),
      },
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const isFileTooLarge = err.code === 'LIMIT_FILE_SIZE';

    res.status(isFileTooLarge ? 413 : 400).json({
      success: false,
      error: {
        code: isFileTooLarge
          ? 'FILE_TOO_LARGE'
          : 'FILE_UPLOAD_ERROR',
        message: isFileTooLarge
          ? 'File must not exceed 10 MB.'
          : 'The file upload could not be processed.',
        details: [],
      },
    });
    return;
  }

  sendInternalServerError(res);
}

import type { Request, Response } from 'express';
import multer from 'multer';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { errorHandler } from '../../src/middlewares/errorHandler';
import { ApiError } from '../../src/utils/apiError';

function responseDouble() {
  const mocks = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };
  return {
    response: mocks as unknown as Response,
    status: mocks.status,
    json: mocks.json,
  };
}

function handle(error: unknown) {
  const res = responseDouble();
  errorHandler(error, {} as Request, res.response, vi.fn());
  return res;
}

describe('errorHandler', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('returns field-specific Zod validation details as 400', () => {
    const parsed = z.object({ email: z.string().email() }).safeParse({ email: 'invalid' });
    if (parsed.success) {
      throw new Error('Expected invalid email to fail validation.');
    }

    const res = handle(parsed.error);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid request payload',
        details: [expect.objectContaining({ field: 'email' })],
      },
    });
  });

  it('identifies each unexpected strict-body field in validation details', () => {
    const parsed = z.object({ email: z.string().email() }).strict().safeParse({
      email: 'user@example.invalid',
      secret: 'unexpected',
    });
    if (parsed.success) {
      throw new Error('Expected the unexpected field to fail validation.');
    }

    const res = handle(parsed.error);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({
          details: [{ field: 'secret', message: 'Unrecognized field: secret' }],
        }),
      }),
    );
  });

  it.each([
    [401, 'UNAUTHORIZED'],
    [403, 'FORBIDDEN'],
    [404, 'NOT_FOUND'],
    [409, 'CONFLICT'],
  ])('preserves ApiError status %s rather than converting it to validation error', (status, code) => {
    const res = handle(new ApiError(status, code, 'Request rejected.'));

    expect(res.status).toHaveBeenCalledWith(status);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: { code, message: 'Request rejected.', details: [] },
    });
  });

  it('returns 400 for malformed JSON without echoing parser details', () => {
    const parseError = Object.assign(new SyntaxError('secret token in parser detail'), {
      type: 'entity.parse.failed',
    });

    const res = handle(parseError);
    const response = JSON.stringify(res.json.mock.calls[0]?.[0]);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(response).toContain('Request body must contain valid JSON.');
    expect(response).not.toContain('secret token');
  });

  it('returns 413 for a Multer size error and hides raw upload errors', () => {
    const tooLarge = handle(new multer.MulterError('LIMIT_FILE_SIZE'));
    expect(tooLarge.status).toHaveBeenCalledWith(413);
    expect(tooLarge.json).toHaveBeenCalledWith(
      expect.objectContaining({
        error: expect.objectContaining({ code: 'FILE_TOO_LARGE' }),
      }),
    );

    const invalidField = handle(new multer.MulterError('LIMIT_UNEXPECTED_FILE', 'secret-field'));
    const response = JSON.stringify(invalidField.json.mock.calls[0]?.[0]);
    expect(invalidField.status).toHaveBeenCalledWith(400);
    expect(response).not.toContain('secret-field');
  });

  it('returns a generic 500 and logs no exception details', () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const error = new Error(
      'postgres://user:password@db.internal/app?token=secret-token at C:\\private\\server.ts',
    );
    let res: ReturnType<typeof handle>;
    try {
      res = handle(error);
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
    }
    const response = JSON.stringify(res.json.mock.calls[0]?.[0]);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      error: {
        code: 'INTERNAL_SERVER_ERROR',
        message: 'An unexpected error occurred',
        details: [],
      },
    });
    expect(response).not.toContain('password');
    expect(response).not.toContain('secret-token');
    expect(response).not.toContain('private');
    expect(response).not.toContain('stack');
    expect(log).toHaveBeenCalledWith('Unhandled server error');
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining('password'));
  });

  it('sanitizes ApiError 500 messages as well', () => {
    const res = handle(new ApiError(500, 'INTERNAL_ERROR', 'database://secret'));

    expect(res.status).toHaveBeenCalledWith(500);
    expect(JSON.stringify(res.json.mock.calls[0]?.[0])).not.toContain('database://secret');
  });
});

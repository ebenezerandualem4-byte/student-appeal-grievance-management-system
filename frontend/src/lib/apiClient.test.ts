import { describe, it, expect } from 'vitest';
import {
  ApiClientError,
  getUserFacingApiError,
} from './apiClient';

describe('ApiClientError', () => {
  it('stores the status, code and message', () => {
    const error = new ApiClientError(
      400,
      'VALIDATION_ERROR',
      'Invalid input',
    );

    expect(error.status).toBe(400);
    expect(error.code).toBe('VALIDATION_ERROR');
    expect(error.message).toBe('Invalid input');
  });

  it('maps backend field errors correctly', () => {
    const error = new ApiClientError(
      400,
      'VALIDATION_ERROR',
      'Invalid input',
      [
        { field: 'email', message: 'Invalid email' },
        { field: 'password', message: 'Password required' },
      ],
    );

    expect(error.getFieldErrors()).toEqual({
      email: 'Invalid email',
      password: 'Password required',
    });
  });

  it('keeps the first error for duplicate fields', () => {
    const error = new ApiClientError(
      400,
      'VALIDATION_ERROR',
      'Invalid input',
      [
        { field: 'email', message: 'First error' },
        { field: 'email', message: 'Second error' },
      ],
    );

    expect(error.getFieldErrors().email).toBe('First error');
  });

  it('ignores details without a field', () => {
    const error = new ApiClientError(
      400,
      'VALIDATION_ERROR',
      'Invalid input',
      [{ field: '', message: 'General error' }],
    );

    expect(error.getFieldErrors()).toEqual({});
  });
});

describe('getUserFacingApiError', () => {
  const fallback = 'Something went wrong.';

  it('handles expired sessions', () => {
    const error = new ApiClientError(401, 'UNAUTHORIZED', 'Unauthorized');

    expect(getUserFacingApiError(error, fallback)).toContain(
      'session has expired',
    );
  });

  it('handles forbidden requests', () => {
    const error = new ApiClientError(403, 'FORBIDDEN', 'Forbidden');

    expect(getUserFacingApiError(error, fallback)).toBe(
      'You are not authorized to perform this action.',
    );
  });

  it('handles missing records', () => {
    const error = new ApiClientError(404, 'NOT_FOUND', 'Not found');

    expect(getUserFacingApiError(error, fallback)).toBe(
      'The requested item could not be found.',
    );
  });

  it('handles conflicting requests', () => {
    const error = new ApiClientError(409, 'CONFLICT', 'Conflict');

    expect(getUserFacingApiError(error, fallback)).toContain(
      'conflicts with an existing record',
    );
  });

  it('handles server errors', () => {
    const error = new ApiClientError(
      500,
      'INTERNAL_SERVER_ERROR',
      'Internal error',
    );

    expect(getUserFacingApiError(error, fallback)).toContain(
      'service encountered a problem',
    );
  });

  it('handles network errors', () => {
    const error = new ApiClientError(
      0,
      'NETWORK_ERROR',
      'Network error',
    );

    expect(getUserFacingApiError(error, fallback)).toContain(
      'could not be reached',
    );
  });

  it('handles validation errors', () => {
    const error = new ApiClientError(
      400,
      'VALIDATION_ERROR',
      'Invalid input',
    );

    expect(getUserFacingApiError(error, fallback)).toContain(
      'information needs review',
    );
  });

  it('uses the fallback for unknown API errors', () => {
    const error = new ApiClientError(400, 'UNKNOWN_ERROR', 'Unknown');

    expect(getUserFacingApiError(error, fallback)).toBe(fallback);
  });

  it('uses the fallback for ordinary JavaScript errors', () => {
    expect(
      getUserFacingApiError(new Error('Internal details'), fallback),
    ).toBe(fallback);
  });
});
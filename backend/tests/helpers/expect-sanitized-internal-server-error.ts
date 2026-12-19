import { expect } from 'vitest';

interface ErrorResponse {
  status: number;
  body: unknown;
}

export function expectSanitizedInternalServerError(
  response: ErrorResponse,
  sensitiveValue: string,
): void {
  expect(response.status).toBe(500);
  expect(response.body).toEqual({
    success: false,
    error: {
      code: 'INTERNAL_SERVER_ERROR',
      message: 'An unexpected error occurred',
      details: [],
    },
  });
  expect(JSON.stringify(response.body)).not.toContain(sensitiveValue);
}

import { describe, it, expect, beforeAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';

let app: Express;

beforeAll(async () => {
  process.env.NODE_ENV = 'test';
  process.env.PORT = '5000';
  process.env.CORS_ORIGIN = 'http://localhost:3000';
  process.env.DATABASE_URL = 'postgresql://postgres:test@localhost:6543/postgres?pgbouncer=true';
  process.env.DIRECT_URL = 'postgresql://postgres:test@localhost:5432/postgres';
  process.env.SUPABASE_URL = 'https://example.supabase.co';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-service-role-key';
  process.env.SUPABASE_STORAGE_BUCKET = 'case-documents';
  process.env.JWT_ACCESS_SECRET = 'test-access-secret-16chars';
  process.env.JWT_REFRESH_SECRET = 'test-refresh-secret-16chars';

  const mod = await import('../../src/app');
  app = mod.default;
});

describe('Backend Foundation', () => {
  it('GET /api/v1/health returns 200 without exposing secrets', async () => {
    const res = await request(app).get('/api/v1/health');

    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data.status).toBe('ok');
    expect(res.body.data.service).toBe('sagms-backend');
    expect(JSON.stringify(res.body)).not.toContain('test-access-secret');
    expect(JSON.stringify(res.body)).not.toContain('test-service-role-key');
  });

  it('GET /health returns 200', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
  });

  it('Unknown route returns standardized 404 JSON error', async () => {
    const res = await request(app).get('/api/v1/nonexistent');

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      success: false,
      error: {
        code: 'ROUTE_NOT_FOUND',
        message: 'Route GET /api/v1/nonexistent not found',
        details: [],
      },
    });
  });

  it('Unknown route does not echo query-string credentials in its 404 response', async () => {
    const res = await request(app).get('/api/v1/nonexistent?access_token=secret-token');

    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Route GET /api/v1/nonexistent not found');
    expect(JSON.stringify(res.body)).not.toContain('secret-token');
  });

  it('parseEnv throws a clear error when required env vars are missing', async () => {
    const { parseEnv } = await import('../../src/config/env');
    expect(() => parseEnv({})).toThrowError(/Invalid environment configuration/);
  });
});

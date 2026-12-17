import { beforeAll, beforeEach, vi } from 'vitest';
import type { Express } from 'express';
import { CaseStage, CaseStatus } from '@prisma/client';
import {
  activeDepartmentUser,
  buildRouteCaseRecord,
  configureTestEnvironment,
} from './decision-route-fixtures';

/**
 * Shared mock handles for the decision route integration tests.
 * Split route test files import these through the helpers below so the
 * HTTP/auth setup stays in one place instead of repeating it in every file.
 */
const routeMocks = vi.hoisted(() => ({
  findById: vi.fn(),
  findCase: vi.fn(),
  recordDecision: vi.fn(),
  escalateCase: vi.fn(),
  closeCase: vi.fn(),
}));

export { routeMocks };

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: routeMocks.findById },
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: { case: { findUnique: routeMocks.findCase } },
}));

vi.mock('../../src/services/decision.service', () => ({
  decisionService: {
    recordDecision: routeMocks.recordDecision,
    escalateCase: routeMocks.escalateCase,
    closeCase: routeMocks.closeCase,
  },
}));

let app: Express;

export function setRouteCase(
  stage: CaseStage,
  status: CaseStatus,
  overrides: Record<string, unknown> = {},
): void {
  routeMocks.findCase.mockResolvedValue(buildRouteCaseRecord(stage, status, overrides));
}

/**
 * Registers the app bootstrap and default per-test route state.
 * Call once at the top level of each decision route test file.
 */
export function setupDecisionRouteSuite(): void {
  beforeAll(async () => {
    configureTestEnvironment();
    app = (await import('../../src/app')).default;
  });

  beforeEach(() => {
    vi.resetAllMocks();
    routeMocks.findById.mockResolvedValue(activeDepartmentUser);
    setRouteCase(CaseStage.DEPARTMENT, CaseStatus.FORWARDED_TO_DEPARTMENT);
  });
}

export function getTestApp(): Express {
  return app;
}

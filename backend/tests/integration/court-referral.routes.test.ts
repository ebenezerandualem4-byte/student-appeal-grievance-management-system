import request from 'supertest';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Express } from 'express';
import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
import {
  activeAdminUser,
  activeCollegeUser,
  activeDepartmentUser,
  activePresidentUser,
  activeStudentUser,
  buildRouteCaseRecord,
  caseId,
  configureTestEnvironment,
  cookieFor,
} from '../helpers/decision-route-fixtures';
import { expectSanitizedInternalServerError } from '../helpers/expect-sanitized-internal-server-error';

const routeMocks = vi.hoisted(() => ({
  findById: vi.fn(),
  findCase: vi.fn(),
  getCourtReferral: vi.fn(),
  referCaseToCourt: vi.fn(),
  recordCourtOutcome: vi.fn(),
  uploadCourtDocument: vi.fn(),
}));

vi.mock('../../src/models/user.model', () => ({
  userModel: { findById: routeMocks.findById },
}));

vi.mock('../../src/config/prisma', () => ({
  prisma: { case: { findUnique: routeMocks.findCase } },
}));

vi.mock('../../src/services/court-referral.service', () => ({
  courtReferralService: {
    getCourtReferral: routeMocks.getCourtReferral,
    referCaseToCourt: routeMocks.referCaseToCourt,
    recordCourtOutcome: routeMocks.recordCourtOutcome,
  },
}));

vi.mock('../../src/services/court-document.service', () => ({
  courtDocumentService: {
    uploadCourtDocument: routeMocks.uploadCourtDocument,
  },
}));

let app: Express;

beforeAll(async () => {
  configureTestEnvironment();
  app = (await import('../../src/app')).default;
});

beforeEach(() => {
  vi.resetAllMocks();
  routeMocks.findById.mockResolvedValue(activePresidentUser);
  routeMocks.findCase.mockResolvedValue(
    buildRouteCaseRecord(CaseStage.PRESIDENT, CaseStatus.PRESIDENT_REVIEW),
  );
});

describe('Court referral routes', () => {
  it('POST /api/v1/cases/:id/court-referral allows President and rejects non-President roles', async () => {
    routeMocks.referCaseToCourt.mockResolvedValue({
      case: {
        id: caseId,
        currentStatus: CaseStatus.REFERRED_TO_COURT,
        currentLevel: CaseStage.COURT,
      },
      courtReferral: { id: 'ref-1', status: 'PENDING' },
    });

    const okRes = await request(app)
      .post(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .send({ referralDetails: 'Referred to Zonal Court.' });

    expect(okRes.status).toBe(201);
    expect(okRes.body.success).toBe(true);
    expect(routeMocks.referCaseToCourt).toHaveBeenCalledWith(
      { id: activePresidentUser.id, role: RoleName.PRESIDENT, departmentId: null },
      caseId,
      'Referred to Zonal Court.',
    );

    for (const user of [
      activeStudentUser,
      activeDepartmentUser,
      activeCollegeUser,
      activeAdminUser,
    ]) {
      routeMocks.findById.mockResolvedValue(user);
      const denied = await request(app)
        .post(`/api/v1/cases/${caseId}/court-referral`)
        .set('Cookie', cookieFor(user.id))
        .send({ referralDetails: 'Unauthorized referral' });

      expect(denied.status).toBe(403);
    }
  });

  it('POST /api/v1/cases/:id/court-referral rejects blank body or client-injected actor fields', async () => {
    const blankRes = await request(app)
      .post(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .send({ referralDetails: '   ' });
    expect(blankRes.status).toBe(400);

    const extraFieldRes = await request(app)
      .post(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .send({ referralDetails: 'Valid details', referredById: 'spoofed-id' });
    expect(extraFieldRes.status).toBe(400);
    expect(routeMocks.referCaseToCourt).not.toHaveBeenCalled();
  });

  it('PATCH /api/v1/cases/:id/court-outcome allows President and System Admin and rejects others', async () => {
    routeMocks.recordCourtOutcome.mockResolvedValue({
      case: {
        id: caseId,
        currentStatus: CaseStatus.COURT_OUTCOME_RECORDED,
        currentLevel: CaseStage.COURT,
      },
      courtReferral: { id: 'ref-1', status: 'RECORDED' },
    });

    for (const user of [activePresidentUser, activeAdminUser]) {
      routeMocks.findById.mockResolvedValue(user);
      const res = await request(app)
        .patch(`/api/v1/cases/${caseId}/court-outcome`)
        .set('Cookie', cookieFor(user.id))
        .send({ courtOutcome: 'Appeal upheld by Court.' });

      expect(res.status).toBe(200);
      expect(res.body.success).toBe(true);
    }

    for (const user of [activeStudentUser, activeDepartmentUser, activeCollegeUser]) {
      routeMocks.findById.mockResolvedValue(user);
      const denied = await request(app)
        .patch(`/api/v1/cases/${caseId}/court-outcome`)
        .set('Cookie', cookieFor(user.id))
        .send({ courtOutcome: 'Unauthorized outcome' });

      expect(denied.status).toBe(403);
    }
  });

  it('GET /api/v1/cases/:id/court-referral returns referral status for authorized viewers and rejects Admin', async () => {
    routeMocks.findCase.mockResolvedValue(
      buildRouteCaseRecord(CaseStage.COURT, CaseStatus.REFERRED_TO_COURT),
    );
    routeMocks.getCourtReferral.mockResolvedValue({ id: 'ref-1', status: 'PENDING' });

    routeMocks.findById.mockResolvedValue(activeStudentUser);
    const studentRes = await request(app)
      .get(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activeStudentUser.id));
    expect(studentRes.status).toBe(200);
    expect(studentRes.body.data.status).toBe('PENDING');

    routeMocks.findById.mockResolvedValue(activeAdminUser);
    const adminRes = await request(app)
      .get(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activeAdminUser.id));
    expect(adminRes.status).toBe(403);
  });

  it('POST /api/v1/cases/:id/court-documents allows President/Admin and rejects other roles', async () => {
    routeMocks.uploadCourtDocument.mockResolvedValue({
      id: 'doc-court-1',
      caseId,
      documentType: 'COURT_DOCUMENT',
      fileName: 'ruling.pdf',
    });

    routeMocks.findById.mockResolvedValue(activePresidentUser);
    const extraFieldRes = await request(app)
      .post(`/api/v1/cases/${caseId}/court-documents`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .field('description', 'not an accepted upload field')
      .attach('file', Buffer.from('%PDF-1.4\n'), {
        filename: 'ruling.pdf',
        contentType: 'application/pdf',
      });

    expect(extraFieldRes.status).toBe(400);
    expect(extraFieldRes.body.error.code).toBe('VALIDATION_ERROR');
    expect(routeMocks.uploadCourtDocument).not.toHaveBeenCalled();

    for (const user of [activePresidentUser, activeAdminUser]) {
      routeMocks.findById.mockResolvedValue(user);
      const res = await request(app)
        .post(`/api/v1/cases/${caseId}/court-documents`)
        .set('Cookie', cookieFor(user.id))
        .attach('file', Buffer.from('%PDF-1.4\n'), {
          filename: 'ruling.pdf',
          contentType: 'application/pdf',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);
    }

    for (const user of [activeStudentUser, activeDepartmentUser, activeCollegeUser]) {
      routeMocks.findById.mockResolvedValue(user);
      const denied = await request(app)
        .post(`/api/v1/cases/${caseId}/court-documents`)
        .set('Cookie', cookieFor(user.id))
        .attach('file', Buffer.from('%PDF-1.4\n'), {
          filename: 'ruling.pdf',
          contentType: 'application/pdf',
        });

      expect(denied.status).toBe(403);
    }
  });

  it('sanitizes unexpected failures from court referral, outcome, status, and document services', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; COURT_API_KEY=private-token';

    routeMocks.referCaseToCourt.mockRejectedValueOnce(new Error(internalError));
    const referralResponse = await request(app)
      .post(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .send({ referralDetails: 'Referred to Zonal Court.' });
    expectSanitizedInternalServerError(referralResponse, internalError);

    routeMocks.recordCourtOutcome.mockRejectedValueOnce(new Error(internalError));
    const outcomeResponse = await request(app)
      .patch(`/api/v1/cases/${caseId}/court-outcome`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .send({ courtOutcome: 'Appeal upheld by Court.' });
    expectSanitizedInternalServerError(outcomeResponse, internalError);

    routeMocks.findCase.mockResolvedValue(
      buildRouteCaseRecord(CaseStage.COURT, CaseStatus.REFERRED_TO_COURT),
    );
    routeMocks.getCourtReferral.mockRejectedValueOnce(new Error(internalError));
    const statusResponse = await request(app)
      .get(`/api/v1/cases/${caseId}/court-referral`)
      .set('Cookie', cookieFor(activePresidentUser.id));
    expectSanitizedInternalServerError(statusResponse, internalError);

    routeMocks.uploadCourtDocument.mockRejectedValueOnce(new Error(internalError));
    const documentResponse = await request(app)
      .post(`/api/v1/cases/${caseId}/court-documents`)
      .set('Cookie', cookieFor(activePresidentUser.id))
      .attach('file', Buffer.from('%PDF-1.4\n'), {
        filename: 'ruling.pdf',
        contentType: 'application/pdf',
      });
    expectSanitizedInternalServerError(documentResponse, internalError);
  });
});

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthorityLevel, CaseStage, CaseStatus, RoleName } from '@prisma/client';
import { expectSanitizedInternalServerError } from '../../helpers/expect-sanitized-internal-server-error';
import {
  activeAvpUser,
  activeCollegeUser,
  activePresidentUser,
  caseId,
  cookieFor,
  departmentId,
  departmentUserId,
  nonAuthorityUsers,
  presidentUserId,
} from '../../helpers/decision-route-fixtures';
import {
  getTestApp,
  routeMocks,
  setRouteCase,
  setupDecisionRouteSuite,
} from '../../helpers/decision-route-app';

setupDecisionRouteSuite();

describe('POST /api/v1/cases/:id/escalate', () => {
  const url = `/api/v1/cases/${caseId}/escalate`;

  it('requires an escalation reason', async () => {
    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(routeMocks.escalateCase).not.toHaveBeenCalled();
  });

  it('escalates from Department using only the server-derived target', async () => {
    routeMocks.escalateCase.mockResolvedValue({
      case: { id: caseId },
      escalation: { id: 'escalation-1', toLevel: AuthorityLevel.COLLEGE },
    });

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ reason: '  Needs College review.  ' });

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Case escalated to College successfully');
    expect(routeMocks.escalateCase).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
      'Needs College review.',
    );
  });

  it.each([
    {
      label: 'College',
      user: activeCollegeUser,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.COLLEGE_REVIEW,
      toLevel: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      message: 'Case escalated to Academic Vice President successfully',
    },
    {
      label: 'Academic Vice President',
      user: activeAvpUser,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.AVP_REVIEW,
      toLevel: AuthorityLevel.PRESIDENT,
      message: 'Case escalated to President successfully',
    },
  ])(
    'escalates from $label only to the next authority in the hierarchy',
    async ({ user, stage, status, toLevel, message }) => {
      routeMocks.findById.mockResolvedValue(user);
      setRouteCase(stage, status);
      routeMocks.escalateCase.mockResolvedValue({
        case: { id: caseId },
        escalation: { id: 'escalation-1', toLevel },
      });

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ reason: '  Needs further review.  ' });

      expect(res.status).toBe(200);
      expect(res.body.message).toBe(message);
      expect(routeMocks.escalateCase).toHaveBeenCalledWith(
        { id: user.id, role: user.role.name, departmentId: null },
        caseId,
        'Needs further review.',
      );
    },
  );

  it('rejects President escalation beyond the final university-level stage', async () => {
    routeMocks.findById.mockResolvedValue(activePresidentUser);
    setRouteCase(CaseStage.PRESIDENT, CaseStatus.PRESIDENT_REVIEW);

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(presidentUserId))
      .send({ reason: 'No higher internal authority exists.' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(routeMocks.escalateCase).not.toHaveBeenCalled();
  });

  it('rejects roles without escalation authority', async () => {
    for (const user of nonAuthorityUsers) {
      routeMocks.findById.mockResolvedValue(user);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ reason: 'Needs review.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(routeMocks.escalateCase).not.toHaveBeenCalled();
  });

  it('rejects escalation by an upper authority on a case outside its stage', async () => {
    const crossStageCases = [
      {
        user: activeCollegeUser,
        stage: CaseStage.DEPARTMENT,
        status: CaseStatus.DEPARTMENT_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.COLLEGE,
        status: CaseStatus.COLLEGE_REVIEW,
      },
      {
        user: activeAvpUser,
        stage: CaseStage.PRESIDENT,
        status: CaseStatus.PRESIDENT_REVIEW,
      },
    ];

    for (const entry of crossStageCases) {
      routeMocks.findById.mockResolvedValue(entry.user);
      setRouteCase(entry.stage, entry.status);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(entry.user.id))
        .send({ reason: 'Out-of-stage escalation.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(routeMocks.escalateCase).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied escalation target', async () => {
    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ reason: 'Needs College review.', toLevel: 'PRESIDENT' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(routeMocks.escalateCase).not.toHaveBeenCalled();
  });

  it('sanitizes an unexpected escalation service error', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    routeMocks.escalateCase.mockRejectedValueOnce(new Error(internalError));

    const response = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ reason: 'Needs further review.' });

    expectSanitizedInternalServerError(response, internalError);
    expect(routeMocks.escalateCase).toHaveBeenCalledOnce();
  });
});

import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { AuthorityLevel, CaseStage, CaseStatus, DecisionOutcome, RoleName } from '@prisma/client';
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

describe('POST /api/v1/cases/:id/decisions', () => {
  const url = `/api/v1/cases/${caseId}/decisions`;

  it('records a Department decision from validated input', async () => {
    const decision = {
      id: 'decision-1',
      caseId,
      authorityLevel: 'DEPARTMENT',
      outcome: DecisionOutcome.RESOLVED,
      description: 'Reviewed.',
      recommendation: null,
    };
    routeMocks.recordDecision.mockResolvedValue(decision);

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({
        outcome: DecisionOutcome.RESOLVED,
        description: '  Reviewed.  ',
        recommendation: '  Approve.  ',
      });

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      success: true,
      message: 'Department decision recorded successfully',
      data: decision,
    });
    expect(routeMocks.recordDecision).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
      {
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
        recommendation: 'Approve.',
      },
    );
  });

  it.each([
    {
      label: 'College',
      user: activeCollegeUser,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.ESCALATED_TO_COLLEGE,
      level: AuthorityLevel.COLLEGE,
      message: 'College decision recorded successfully',
    },
    {
      label: 'Academic Vice President',
      user: activeAvpUser,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.ESCALATED_TO_AVP,
      level: AuthorityLevel.ACADEMIC_VICE_PRESIDENT,
      message: 'Academic Vice President decision recorded successfully',
    },
    {
      label: 'President',
      user: activePresidentUser,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.ESCALATED_TO_PRESIDENT,
      level: AuthorityLevel.PRESIDENT,
      message: 'President decision recorded successfully',
    },
  ])(
    'records a $label decision only while the case is at the $label stage',
    async ({ user, stage, status, level, message }) => {
      routeMocks.findById.mockResolvedValue(user);
      setRouteCase(stage, status);
      const decision = {
        id: `${level.toLowerCase()}-decision`,
        caseId,
        authorityId: user.id,
        authorityLevel: level,
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
        recommendation: null,
      };
      routeMocks.recordDecision.mockResolvedValue(decision);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ outcome: DecisionOutcome.RESOLVED, description: '  Reviewed.  ' });

      expect(res.status).toBe(201);
      expect(res.body).toEqual({ success: true, message, data: decision });
      expect(routeMocks.recordDecision).toHaveBeenCalledWith(
        { id: user.id, role: user.role.name, departmentId: null },
        caseId,
        { outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' },
      );
    },
  );

  it('rejects roles without decision authority', async () => {
    for (const user of nonAuthorityUsers) {
      routeMocks.findById.mockResolvedValue(user);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(user.id))
        .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(routeMocks.recordDecision).not.toHaveBeenCalled();
  });

  it('rejects upper authorities acting on a case outside their own stage', async () => {
    const crossStageCases = [
      {
        user: activeCollegeUser,
        stage: CaseStage.DEPARTMENT,
        status: CaseStatus.DEPARTMENT_REVIEW,
      },
      {
        user: activeCollegeUser,
        stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
        status: CaseStatus.AVP_REVIEW,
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
      {
        user: activePresidentUser,
        stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
        status: CaseStatus.AVP_REVIEW,
      },
      {
        user: activePresidentUser,
        stage: CaseStage.COLLEGE,
        status: CaseStatus.COLLEGE_REVIEW,
      },
    ];

    for (const entry of crossStageCases) {
      routeMocks.findById.mockResolvedValue(entry.user);
      setRouteCase(entry.stage, entry.status);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(entry.user.id))
        .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(routeMocks.recordDecision).not.toHaveBeenCalled();
  });

  it('rejects a case from another department', async () => {
    setRouteCase(CaseStage.DEPARTMENT, CaseStatus.FORWARDED_TO_DEPARTMENT, {
      departmentId: 'dept-2',
    });

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(routeMocks.recordDecision).not.toHaveBeenCalled();
  });

  it('rejects an outcome only available to higher authorities', async () => {
    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ outcome: DecisionOutcome.REFER_TO_COURT, description: 'Refer.' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(routeMocks.recordDecision).not.toHaveBeenCalled();
  });

  it('rejects REFER_TO_COURT from the President decision endpoint', async () => {
    routeMocks.findById.mockResolvedValue(activePresidentUser);
    setRouteCase(CaseStage.PRESIDENT, CaseStatus.ESCALATED_TO_PRESIDENT);

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(presidentUserId))
      .send({ outcome: DecisionOutcome.REFER_TO_COURT, description: 'Refer.' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(routeMocks.recordDecision).not.toHaveBeenCalled();
  });

  it('rejects a client-supplied authority level', async () => {
    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({
        outcome: DecisionOutcome.RESOLVED,
        description: 'Reviewed.',
        authorityLevel: 'PRESIDENT',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(routeMocks.recordDecision).not.toHaveBeenCalled();
  });

  it('sanitizes an unexpected decision-recording service error', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    routeMocks.recordDecision.mockRejectedValueOnce(new Error(internalError));

    const response = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId))
      .send({ outcome: DecisionOutcome.RESOLVED, description: 'Reviewed.' });

    expectSanitizedInternalServerError(response, internalError);
    expect(routeMocks.recordDecision).toHaveBeenCalledOnce();
  });
});

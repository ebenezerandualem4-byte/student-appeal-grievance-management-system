import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { CaseStage, CaseStatus, RoleName } from '@prisma/client';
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
} from '../../helpers/decision-route-fixtures';
import {
  getTestApp,
  routeMocks,
  setRouteCase,
  setupDecisionRouteSuite,
} from '../../helpers/decision-route-app';

setupDecisionRouteSuite();

describe('POST /api/v1/cases/:id/close', () => {
  const url = `/api/v1/cases/${caseId}/close`;

  it('closes a case after a resolved Department decision', async () => {
    routeMocks.closeCase.mockResolvedValue({ case: { id: caseId }, decisionId: 'decision-1' });

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      success: true,
      message: 'Case closed successfully',
      data: { case: { id: caseId }, decisionId: 'decision-1' },
    });
    expect(routeMocks.closeCase).toHaveBeenCalledWith(
      { id: departmentUserId, role: RoleName.DEPARTMENT, departmentId },
      caseId,
    );
  });

  it.each([
    {
      label: 'College',
      user: activeCollegeUser,
      stage: CaseStage.COLLEGE,
      status: CaseStatus.COLLEGE_REVIEW,
    },
    {
      label: 'Academic Vice President',
      user: activeAvpUser,
      stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
      status: CaseStatus.AVP_REVIEW,
    },
    {
      label: 'President',
      user: activePresidentUser,
      stage: CaseStage.PRESIDENT,
      status: CaseStatus.PRESIDENT_REVIEW,
    },
  ])('closes a case after a resolved $label decision', async ({ user, stage, status }) => {
    routeMocks.findById.mockResolvedValue(user);
    setRouteCase(stage, status);
    routeMocks.closeCase.mockResolvedValue({ case: { id: caseId }, decisionId: 'decision-1' });

    const res = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(user.id));

    expect(res.status).toBe(200);
    expect(res.body.message).toBe('Case closed successfully');
    expect(routeMocks.closeCase).toHaveBeenCalledWith(
      { id: user.id, role: user.role.name, departmentId: null },
      caseId,
    );
  });

  it('rejects roles without closure authority', async () => {
    for (const user of nonAuthorityUsers) {
      routeMocks.findById.mockResolvedValue(user);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(user.id));

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(routeMocks.closeCase).not.toHaveBeenCalled();
  });

  it('rejects closure by an upper authority on a case outside its stage', async () => {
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
        user: activePresidentUser,
        stage: CaseStage.ACADEMIC_VICE_PRESIDENT,
        status: CaseStatus.AVP_REVIEW,
      },
    ];

    for (const entry of crossStageCases) {
      routeMocks.findById.mockResolvedValue(entry.user);
      setRouteCase(entry.stage, entry.status);

      const res = await request(getTestApp())
        .post(url)
        .set('Cookie', cookieFor(entry.user.id));

      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe('FORBIDDEN');
    }

    expect(routeMocks.closeCase).not.toHaveBeenCalled();
  });

  it('sanitizes an unexpected closure service error', async () => {
    const internalError =
      'postgres://private-user:db-password@internal/db; JWT_SECRET=private-token';
    routeMocks.closeCase.mockRejectedValueOnce(new Error(internalError));

    const response = await request(getTestApp())
      .post(url)
      .set('Cookie', cookieFor(departmentUserId));

    expectSanitizedInternalServerError(response, internalError);
    expect(routeMocks.closeCase).toHaveBeenCalledOnce();
  });
});

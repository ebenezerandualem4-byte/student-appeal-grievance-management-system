import { closeCase } from './decisions/case-closure.service';
import { escalateCase } from './decisions/case-escalation.service';
import { recordDecision } from './decisions/decision-recording.service';

export type { ClosedCaseResult } from './decisions/case-closure.service';
export type { EscalatedCaseResult } from './decisions/case-escalation.service';

/**
 * Facade for the university authority decision workflow.
 * Implementation lives in smaller modules under `services/decisions/`.
 */
export const decisionService = {
  recordDecision,
  closeCase,
  escalateCase,
};

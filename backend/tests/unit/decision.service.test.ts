import { describe, expect, it } from 'vitest';
import { decisionService } from '../../src/services/decision.service';
import { closeCase } from '../../src/services/decisions/case-closure.service';
import { escalateCase } from '../../src/services/decisions/case-escalation.service';
import { recordDecision } from '../../src/services/decisions/decision-recording.service';

describe('decisionService', () => {
  it('exposes the split workflow services through one stable facade', () => {
    expect(decisionService).toEqual({ recordDecision, closeCase, escalateCase });
  });
});

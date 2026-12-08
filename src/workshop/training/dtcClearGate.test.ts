import { describe, expect, it } from 'vitest';
import { evaluateDtcClearGate, type DtcClearConditions } from './dtcClearGate';

const healthy: DtcClearConditions = {
  storedDtcCount: 0,
  hasElectricalFault: false,
  hasMechanicalFault: false,
  hasEmsFault: false,
  disconnectedConnectorCount: 0,
  injectedFaultCount: 0,
};

describe('evaluateDtcClearGate', () => {
  it('allows clearing when every physical fault has been repaired', () => {
    const decision = evaluateDtcClearGate(healthy);
    expect(decision.canClear).toBe(true);
    expect(decision.blockers).toHaveLength(0);
  });

  it.each<[string, Partial<DtcClearConditions>]>([
    ['stored DTCs', { storedDtcCount: 2 }],
    ['electrical fault', { hasElectricalFault: true }],
    ['mechanical fault', { hasMechanicalFault: true }],
    ['engine management fault', { hasEmsFault: true }],
    ['disconnected connector', { disconnectedConnectorCount: 1 }],
    ['unrepaired injected fault', { injectedFaultCount: 1 }],
  ])('blocks clearing while there is an %s', (_label, override) => {
    const decision = evaluateDtcClearGate({ ...healthy, ...override });
    expect(decision.canClear).toBe(false);
    expect(decision.blockers.length).toBeGreaterThan(0);
  });

  it('reports every blocker at once', () => {
    const decision = evaluateDtcClearGate({
      storedDtcCount: 1,
      hasElectricalFault: true,
      hasMechanicalFault: true,
      hasEmsFault: false,
      disconnectedConnectorCount: 2,
      injectedFaultCount: 1,
    });
    expect(decision.canClear).toBe(false);
    expect(decision.blockers).toHaveLength(5);
  });
});

/**
 * OBD-II DTC clearing gate.
 *
 * A scan tool must never permanently clear a diagnostic trouble code while
 * the underlying physical fault is still present - the ECU would simply
 * re-trip the code. This pure function is shared by the workshop UI and its
 * unit tests so the rule is verified independently of React.
 */
export interface DtcClearConditions {
  storedDtcCount: number;
  hasElectricalFault: boolean;
  hasMechanicalFault: boolean;
  hasEmsFault: boolean;
  disconnectedConnectorCount: number;
  injectedFaultCount: number;
}

export interface DtcClearDecision {
  canClear: boolean;
  blockers: string[];
}

export function evaluateDtcClearGate(conditions: DtcClearConditions): DtcClearDecision {
  const blockers: string[] = [];
  if (conditions.storedDtcCount > 0) {
    blockers.push(`${conditions.storedDtcCount} stored DTC(s) still active`);
  }
  if (conditions.hasElectricalFault) blockers.push('Active electrical circuit fault');
  if (conditions.hasMechanicalFault) blockers.push('Active mechanical / fluid fault');
  if (conditions.hasEmsFault) blockers.push('Active engine-management fault');
  if (conditions.disconnectedConnectorCount > 0) {
    blockers.push(`${conditions.disconnectedConnectorCount} disconnected connector(s)`);
  }
  if (conditions.injectedFaultCount > 0) {
    blockers.push(`${conditions.injectedFaultCount} injected fault(s) not repaired`);
  }
  return { canClear: blockers.length === 0, blockers };
}

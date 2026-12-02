import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  solveElectricalCircuit,
  measureCircuitWithMultimeter,
  COMPONENT_TO_DEFAULT_NODES,
} from './circuit';
import {
  FAULT_SCENARIOS,
  LAB_MODULES_REGISTRY,
  PRACTICAL_TASKS,
  WORKSHOP_COMPONENTS,
  computeMeasurementReading,
} from '../trades/automotiveData';
import type { ComponentId, FaultScenarioId, LiveTelemetry } from '../trades/types';

// Mock Appwrite client modules so we can verify real labService createRow + getRow read-back logic
const mockAccountGet = vi.fn();
const mockCreateRow = vi.fn();
const mockGetRow = vi.fn();
const mockListRows = vi.fn();

vi.mock('../../lib/appwrite', () => ({
  DATABASE_ID: 'autofix-ai-db',
  LAB_ATTEMPTS_TABLE_ID: '6b08396d0033f89c9fc8',
  ID: { unique: () => 'attempt-row-001' },
  Query: {
    equal: (field: string, value: string) => `equal(${field},${value})`,
    orderDesc: (field: string) => `orderDesc(${field})`,
    limit: (n: number) => `limit(${n})`,
  },
  account: {
    get: (...args: unknown[]) => mockAccountGet(...args),
  },
  tablesDB: {
    createRow: (...args: unknown[]) => mockCreateRow(...args),
    getRow: (...args: unknown[]) => mockGetRow(...args),
    listRows: (...args: unknown[]) => mockListRows(...args),
  },
}));

import { labService } from '../../services/lab/labService';

function ensureMockLocalStorage() {
  if (typeof globalThis.localStorage !== 'undefined') return;
  const store = new Map<string, string>();
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: {
      getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
      setItem: (k: string, v: string) => {
        store.set(k, String(v));
      },
      removeItem: (k: string) => {
        store.delete(k);
      },
      clear: () => {
        store.clear();
      },
    },
  });
}

describe('Workshop electrical integration workflow', () => {
  it('propagates fault injection, dismantle, repair, key states, and multimeter probes end-to-end', () => {
    // 1. Healthy baseline with key RUN and engine running
    const healthy = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set<ComponentId>(),
    });
    expect(healthy.batteryTerminalVoltageV).toBeGreaterThanOrEqual(13.8);
    expect(healthy.mainFuseIntact).toBe(true);
    expect(healthy.nodeVoltages.OBD_PIN16).toBeGreaterThan(13.5);

    // 2. Inject open main fuse fault -> downstream ignition/OBD rail drops to 0V & engine stops
    const fuseFaulted = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set<ComponentId>(),
      injectedFaults: { openMainFuse: true },
    });
    expect(fuseFaulted.mainFuseIntact).toBe(false);
    expect(fuseFaulted.engineRunning).toBe(false);
    expect(fuseFaulted.nodeVoltages.MAIN_FUSE_OUT).toBe(0);
    expect(fuseFaulted.nodeVoltages.OBD_PIN16).toBe(0);

    // 3. Attempting continuity check while battery is connected triggers LIVE! safety lockout
    const liveLockout = measureCircuitWithMultimeter({
      circuit: fuseFaulted,
      mode: 'continuity',
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
      componentId: 'main_fuse',
      removedComponents: new Set<ComponentId>(),
    });
    expect(liveLockout.safetyBlocked).toBe(true);
    expect(liveLockout.value).toBe('LIVE!');

    // 4. Disconnecting battery_neg isolates circuit so continuity check safely detects OL across fuse
    const isolated = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'OFF',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set<ComponentId>(['battery_neg']),
      injectedFaults: { openMainFuse: true },
    });
    const safeFuseCheck = measureCircuitWithMultimeter({
      circuit: isolated,
      mode: 'continuity',
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
      componentId: 'main_fuse',
      removedComponents: new Set<ComponentId>(['battery_neg']),
    });
    expect(safeFuseCheck.safetyBlocked).toBeUndefined();
    expect(safeFuseCheck.value).toBe('OL');

    // 5. Repair main fuse & reconnect negative terminal -> crank starts cleanly
    const crankAfterRepair = solveElectricalCircuit({
      faultScenario: 'open_fuse',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set<ComponentId>(),
      repairedComponents: new Set<ComponentId>(['main_fuse']),
    });
    expect(crankAfterRepair.crankOutcome).toBe('started');
    expect(crankAfterRepair.starterCurrentA).toBeGreaterThan(150);

    // 6. Verify computeMeasurementReading honors live CircuitState and Red/Black probe nodes
    const telemetry: LiveTelemetry = {
      rpm: 820,
      speedKmh: 0,
      coolantTemp: 90,
      batteryVoltage: healthy.batteryTerminalVoltageV,
      oilPressurePsi: 42,
      fuelLevel: 76,
      warningLights: healthy.warningLights,
      dtcCodes: healthy.dtcCodes,
    };
    const defaultPair = COMPONENT_TO_DEFAULT_NODES.alternator!;
    const altForward = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'dc_volts',
      componentId: 'alternator',
      telemetry,
      faultScenario: 'healthy',
      removedComponents: new Set<ComponentId>(),
      circuit: healthy,
      redNodeId: defaultPair.red,
      blackNodeId: defaultPair.black,
    });
    expect(Number(altForward.value)).toBeGreaterThan(13.8);
    expect(altForward.status).toBe('pass');

    // Swapped probes negate DC voltage
    const altReversed = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'dc_volts',
      componentId: 'alternator',
      telemetry,
      faultScenario: 'healthy',
      removedComponents: new Set<ComponentId>(),
      circuit: healthy,
      redNodeId: defaultPair.black,
      blackNodeId: defaultPair.red,
    });
    expect(Number(altReversed.value)).toBeLessThan(-13.8);
    expect(altReversed.status).toBe('fault');
  });
});

describe('labService Appwrite persistence & server read-back verification', () => {
  beforeEach(() => {
    ensureMockLocalStorage();
    localStorage.clear();
    vi.clearAllMocks();
  });

  const sampleAttempt = {
    userId: 'user-123',
    moduleId: 'starting-circuit-diag',
    exerciseId: 'workshop-3d-starting-circuit-diag',
    score: 90,
    durationSec: 185,
    mistakes: 1,
    passed: true,
    completedAt: '2026-12-01T08:00:00.000Z',
  };

  it('writes row with Role.user permission and verifies server read-back via getRow', async () => {
    mockAccountGet.mockResolvedValue({ $id: 'user-123' });
    mockCreateRow.mockResolvedValue({ $id: 'attempt-row-001', ...sampleAttempt });
    mockGetRow.mockResolvedValue({ $id: 'attempt-row-001', ...sampleAttempt });

    const res = await labService.saveLabAttempt(sampleAttempt);

    expect(res.saved).toBe(true);
    expect(res.verifiedOnline).toBe(true);
    expect(res.offline).toBe(false);
    expect(res.row?.$id).toBe('attempt-row-001');
    expect(mockCreateRow).toHaveBeenCalledTimes(1);
    expect(mockGetRow).toHaveBeenCalledWith({
      databaseId: 'autofix-ai-db',
      tableId: '6b08396d0033f89c9fc8',
      rowId: 'attempt-row-001',
    });
  });

  it('falls back honestly to offline when read-back verification mismatches or write fails', async () => {
    mockAccountGet.mockResolvedValue({ $id: 'user-123' });
    mockCreateRow.mockResolvedValue({ $id: 'attempt-row-001', ...sampleAttempt });
    // Simulate corrupted/mismatched read-back score
    mockGetRow.mockResolvedValue({ $id: 'attempt-row-001', ...sampleAttempt, score: 0 });

    const res = await labService.saveLabAttempt(sampleAttempt);

    expect(res.saved).toBe(true);
    expect(res.verifiedOnline).toBe(false);
    expect(res.offline).toBe(true);
    expect(res.error).toContain('read-back verification failed');
    expect(labService.getOfflineAttempts()).toHaveLength(1);
  });

  it('rejects attempts when userId does not match authenticated Appwrite user', async () => {
    mockAccountGet.mockResolvedValue({ $id: 'different-user-999' });

    await expect(labService.saveLabAttempt(sampleAttempt)).rejects.toThrow(
      'does not match the signed-in account'
    );
    expect(mockCreateRow).not.toHaveBeenCalled();
  });

  it('falls back cleanly when Appwrite session is unavailable and merges progress', async () => {
    mockAccountGet.mockRejectedValue(new Error('No active session'));

    const saved = await labService.saveLabAttempt(sampleAttempt);
    expect(saved.saved).toBe(true);
    expect(saved.verifiedOnline).toBe(false);
    expect(saved.offline).toBe(true);

    const progress = await labService.getModuleLabProgress('user-123', 'starting-circuit-diag');
    expect(progress.completed).toBe(1);
    expect(progress.bestScore).toBe(90);
    expect(progress.passed).toBe(true);
    expect(progress.offline).toBe(true);
  });
});

describe('Curriculum & dataset integrity regressions', () => {
  it('marks only implemented lab modules as active and clearly marks unbuilt ones as planned', () => {
    const active = LAB_MODULES_REGISTRY.filter((m) => m.status === 'active');
    const planned = LAB_MODULES_REGISTRY.filter((m) => m.status === 'planned');
    expect(active.map((m) => m.id)).toContain('battery-starting-charging');
    expect(planned.length).toBeGreaterThanOrEqual(5);
  });

  it('includes metadata, fault scenarios, and valid task component references across all electrical parts', () => {
    const electricalScenarios: FaultScenarioId[] = [
      'healthy',
      'weak_battery_p0562',
      'discharged_battery',
      'high_resistance_terminal',
      'loose_ground',
      'open_fuse',
      'broken_wire',
      'starter_circuit_fault',
      'alternator_undercharging',
      'alternator_overcharging',
      'charging_circuit_voltage_drop',
    ];
    for (const sc of electricalScenarios) {
      expect(FAULT_SCENARIOS[sc]).toBeDefined();
    }

    for (const task of PRACTICAL_TASKS) {
      expect(task.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of task.steps) {
        expect(WORKSHOP_COMPONENTS[step.targetComponentId]).toBeDefined();
      }
    }
  });
});

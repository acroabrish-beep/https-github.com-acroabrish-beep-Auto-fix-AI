export {
  createInitialTourProgress,
  ENGINE_BAY_TOUR,
  getPartsBySystem,
  loadTourProgress,
  saveTourProgress,
  TOUR_STORAGE_KEY,
  validateTourPick,
  VITZ_CAMERA_PRESETS,
  VITZ_PARTS,
  VITZ_SYSTEMS,
  type EngineBayTourStep,
  type TourProgressSnapshot,
  type VitzCameraPreset,
  type VitzDataSource,
  type VitzFaultMode,
  type VitzPartId,
  type VitzPartSpec,
  type VitzSystemCategory,
  type VitzSystemMeta,
} from './vitzCatalog';

import type { VitzFaultMode } from './vitzCatalog';

export interface VitzFaultDef {
  id: VitzFaultMode;
  label: string;
  dtcCode: string | null;
  statusLabel: string;
  severity: 'healthy' | 'warning' | 'critical';
  description: string;
}

export interface VitzTelemetry {
  rpm: number;
  coolantTempC: number;
  batteryVoltageV: number;
  shortFuelTrimPct: number;
  mafGramsPerSec: number;
  dtcCode: string | null;
  coolingFanActive: boolean;
}

export const VITZ_FAULTS: VitzFaultDef[] = [
  {
    id: 'healthy',
    label: 'Healthy Baseline (No DTCs)',
    dtcCode: null,
    statusLabel: 'SYSTEM STATUS: HEALTHY (NO DTCs)',
    severity: 'healthy',
    description:
      'All 1NR-FE 1.3L Dual VVT-i systems operate inside simulated baseline specifications.',
  },
  {
    id: 'clogged_air_filter',
    label: 'Clogged Air Filter',
    dtcCode: 'P0101',
    statusLabel: 'FAULT ACTIVE: P0101 (MAF / INTAKE)',
    severity: 'warning',
    description:
      'Restricted air filter reduces MAF airflow under throttle and drives Short-Term Fuel Trim negative (rich condition).',
  },
  {
    id: 'bad_ignition_coil',
    label: 'Faulty Ignition Coil #2',
    dtcCode: 'P0302',
    statusLabel: 'FAULT ACTIVE: P0302 (CYL 2 MISFIRE)',
    severity: 'critical',
    description:
      'Intermittent spark on Cylinder 2 causes rough idle oscillation, elevated engine vibration, and positive fuel trim.',
  },
  {
    id: 'overheating_thermostat',
    label: 'Stuck Closed Thermostat',
    dtcCode: 'P0128',
    statusLabel: 'FAULT ACTIVE: P0117 / OVERHEAT RISK',
    severity: 'critical',
    description:
      'Thermostat fails to open at 82°C; coolant rapidly rises past 104°C with continuous high-speed cooling fan.',
  },
  {
    id: 'weak_battery',
    label: 'Weak 12V Battery / Charging',
    dtcCode: 'P0562',
    statusLabel: 'FAULT ACTIVE: P0562 (LOW VOLTAGE)',
    severity: 'warning',
    description:
      'Resting voltage drops below 11.8V and alternator regulation sags below 12.9V under load.',
  },
];

export function evaluateClearDtcs(faultMode: VitzFaultMode): {
  cleared: boolean;
  remainingDtc: string | null;
  message: string;
} {
  const faultDef = VITZ_FAULTS.find((f) => f.id === faultMode) || VITZ_FAULTS[0];
  if (!faultDef.dtcCode) {
    return {
      cleared: true,
      remainingDtc: null,
      message: 'SIMULATED: No active DTCs stored. Readiness monitor baseline clean.',
    };
  }
  return {
    cleared: false,
    remainingDtc: faultDef.dtcCode,
    message: `SIMULATED: Clear sent, but ${faultDef.dtcCode} remains active because "${faultDef.label}" is still injected. Switch Scenario to "Healthy Baseline" to resolve it.`,
  };
}

export function computeVitzTelemetryStep(params: {
  engineRunning: boolean;
  throttlePct: number;
  faultMode: VitzFaultMode;
  currentRpm: number;
  coolantTempC: number;
  deltaSec: number;
  elapsedSec: number;
}): VitzTelemetry & { nextRpm: number; nextTempC: number } {
  const { engineRunning, throttlePct, faultMode, currentRpm, coolantTempC, deltaSec, elapsedSec } =
    params;

  const clampedThrottle = Math.max(0, Math.min(100, throttlePct));
  const faultDef = VITZ_FAULTS.find((f) => f.id === faultMode) || VITZ_FAULTS[0];

  const baseIdle = faultMode === 'bad_ignition_coil' ? 680 + Math.sin(elapsedSec * 14) * 95 : 750;
  const maxThrottleGain = faultMode === 'clogged_air_filter' ? 36.0 : 47.5;
  const targetRpm = engineRunning ? baseIdle + clampedThrottle * maxThrottleGain : 0;
  const alpha = 1 - Math.exp(-deltaSec * 6);
  const nextRpm = currentRpm + (targetRpm - currentRpm) * alpha;

  const targetTemp = engineRunning
    ? faultMode === 'overheating_thermostat'
      ? 109.5
      : 88.0
    : 28.0;
  const tempRate = engineRunning
    ? faultMode === 'overheating_thermostat'
      ? 3.2
      : 1.8
    : 0.5;
  let nextTempC = coolantTempC;
  if (coolantTempC < targetTemp) {
    nextTempC = Math.min(targetTemp, coolantTempC + deltaSec * tempRate);
  } else if (coolantTempC > targetTemp) {
    nextTempC = Math.max(targetTemp, coolantTempC - deltaSec * tempRate);
  }

  let batteryVoltageV = engineRunning ? 14.1 : 12.6;
  if (faultMode === 'weak_battery') {
    batteryVoltageV = engineRunning ? 12.5 : 11.4;
  } else if (engineRunning) {
    batteryVoltageV = 14.08 + Math.sin(elapsedSec * 3.1) * 0.04;
  }

  let shortFuelTrimPct = 0;
  if (engineRunning) {
    if (faultMode === 'clogged_air_filter') {
      shortFuelTrimPct = -11.8 - clampedThrottle * 0.04 + Math.sin(elapsedSec * 2.5) * 1.4;
    } else if (faultMode === 'bad_ignition_coil') {
      shortFuelTrimPct = 9.6 + Math.sin(elapsedSec * 5.2) * 2.3;
    } else {
      shortFuelTrimPct = Math.sin(elapsedSec * 2) * 1.5;
    }
  }

  const mafBase = engineRunning ? 2.1 + clampedThrottle * 0.36 : 0;
  const mafGramsPerSec = faultMode === 'clogged_air_filter' ? mafBase * 0.64 : mafBase;

  const coolingFanActive =
    engineRunning && (nextTempC >= 84 || faultMode === 'overheating_thermostat');

  return {
    nextRpm,
    nextTempC,
    rpm: engineRunning ? Math.round(nextRpm) : 0,
    coolantTempC: nextTempC,
    batteryVoltageV,
    shortFuelTrimPct,
    mafGramsPerSec,
    dtcCode: faultDef.dtcCode,
    coolingFanActive,
  };
}

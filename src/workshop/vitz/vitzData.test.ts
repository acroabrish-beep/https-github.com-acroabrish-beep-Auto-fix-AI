import { describe, expect, it } from 'vitest';
import { computeVitzTelemetryStep, evaluateClearDtcs, VITZ_PARTS } from './vitzData';

describe('Toyota Vitz XP130 1NR-FE telemetry simulation', () => {
  it('returns healthy resting baseline when engine is off', () => {
    const res = computeVitzTelemetryStep({
      engineRunning: false,
      throttlePct: 0,
      faultMode: 'healthy',
      currentRpm: 0,
      coolantTempC: 28,
      deltaSec: 0.1,
      elapsedSec: 1,
    });

    expect(res.rpm).toBe(0);
    expect(res.coolantTempC).toBeCloseTo(28, 1);
    expect(res.batteryVoltageV).toBeCloseTo(12.6, 1);
    expect(res.shortFuelTrimPct).toBe(0);
    expect(res.dtcCode).toBeNull();
    expect(res.coolingFanActive).toBe(false);
  });

  it('reaches healthy 1NR-FE idle, charging voltage, coolant warmup, and tight STFT', () => {
    let rpm = 0;
    let temp = 28;
    let last = computeVitzTelemetryStep({
      engineRunning: true,
      throttlePct: 0,
      faultMode: 'healthy',
      currentRpm: rpm,
      coolantTempC: temp,
      deltaSec: 0.5,
      elapsedSec: 0.5,
    });

    for (let i = 1; i <= 40; i++) {
      last = computeVitzTelemetryStep({
        engineRunning: true,
        throttlePct: 0,
        faultMode: 'healthy',
        currentRpm: last.nextRpm,
        coolantTempC: last.nextTempC,
        deltaSec: 1.0,
        elapsedSec: i,
      });
    }

    expect(last.rpm).toBeGreaterThanOrEqual(745);
    expect(last.rpm).toBeLessThanOrEqual(755);
    expect(last.coolantTempC).toBeCloseTo(88, 1);
    expect(last.batteryVoltageV).toBeGreaterThan(13.9);
    expect(last.batteryVoltageV).toBeLessThan(14.3);
    expect(Math.abs(last.shortFuelTrimPct)).toBeLessThanOrEqual(1.6);
    expect(last.coolingFanActive).toBe(true);
    expect(last.dtcCode).toBeNull();
  });

  it('scales RPM up to 5500 at full throttle', () => {
    let rpm = 750;
    let temp = 88;
    for (let i = 0; i < 20; i++) {
      const next = computeVitzTelemetryStep({
        engineRunning: true,
        throttlePct: 100,
        faultMode: 'healthy',
        currentRpm: rpm,
        coolantTempC: temp,
        deltaSec: 0.25,
        elapsedSec: i * 0.25,
      });
      rpm = next.nextRpm;
      temp = next.nextTempC;
    }
    expect(rpm).toBeGreaterThan(5300);
    expect(rpm).toBeLessThanOrEqual(5550);
  });

  it('models fault DTCs accurately and registers all core clickable parts', () => {
    const clogged = computeVitzTelemetryStep({
      engineRunning: true,
      throttlePct: 20,
      faultMode: 'clogged_air_filter',
      currentRpm: 1500,
      coolantTempC: 88,
      deltaSec: 0.1,
      elapsedSec: 1,
    });
    expect(clogged.dtcCode).toBe('P0101');
    expect(clogged.shortFuelTrimPct).toBeLessThan(-8);

    const coil = computeVitzTelemetryStep({
      engineRunning: true,
      throttlePct: 0,
      faultMode: 'bad_ignition_coil',
      currentRpm: 720,
      coolantTempC: 88,
      deltaSec: 0.1,
      elapsedSec: 1,
    });
    expect(coil.dtcCode).toBe('P0302');
    expect(coil.shortFuelTrimPct).toBeGreaterThan(6);

    const overheat = computeVitzTelemetryStep({
      engineRunning: true,
      throttlePct: 0,
      faultMode: 'overheating_thermostat',
      currentRpm: 750,
      coolantTempC: 104,
      deltaSec: 2,
      elapsedSec: 1,
    });
    expect(overheat.dtcCode).toBe('P0128');
    expect(overheat.coolantTempC).toBeGreaterThan(104);
    expect(overheat.coolingFanActive).toBe(true);

    const batteryFault = computeVitzTelemetryStep({
      engineRunning: true,
      throttlePct: 0,
      faultMode: 'weak_battery',
      currentRpm: 750,
      coolantTempC: 88,
      deltaSec: 0.1,
      elapsedSec: 1,
    });
    expect(batteryFault.dtcCode).toBe('P0562');
    expect(batteryFault.batteryVoltageV).toBeLessThan(13);

    expect(VITZ_PARTS.engine_block).toBeDefined();
    expect(VITZ_PARTS.battery).toBeDefined();
    expect(VITZ_PARTS.air_box).toBeDefined();
    expect(VITZ_PARTS.radiator).toBeDefined();
    expect(VITZ_PARTS.oil_cap).toBeDefined();
    expect(VITZ_PARTS.oil_dipstick).toBeDefined();
    expect(VITZ_PARTS.oil_filter).toBeDefined();
    expect(VITZ_PARTS.oil_drain_plug).toBeDefined();
    expect(VITZ_PARTS.wheel_fl).toBeDefined();
    expect(VITZ_PARTS.wheel_rr).toBeDefined();

    for (const part of Object.values(VITZ_PARTS)) {
      expect(part.inspectionAdvice.trim().length).toBeGreaterThan(10);
      expect(part.safetyNote.trim().length).toBeGreaterThan(10);
    }

    const clearedHealthy = evaluateClearDtcs('healthy');
    expect(clearedHealthy.cleared).toBe(true);
    expect(clearedHealthy.remainingDtc).toBeNull();
    expect(clearedHealthy.message).toContain('SIMULATED');

    const clearedFault = evaluateClearDtcs('bad_ignition_coil');
    expect(clearedFault.cleared).toBe(false);
    expect(clearedFault.remainingDtc).toBe('P0302');
    expect(clearedFault.message).toContain('P0302');
    expect(clearedFault.message).toContain('SIMULATED');
  });
});

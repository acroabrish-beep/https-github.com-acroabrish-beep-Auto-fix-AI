import { describe, expect, it } from 'vitest';
import {
  computeBatteryOcv,
  measureCircuitWithMultimeter,
  solveElectricalCircuit,
} from './circuit';
import type { ComponentId, FaultScenarioId } from '../trades/types';

const none = () => new Set<ComponentId>();

describe('solveElectricalCircuit — physics & Kirchhoff guarantees', () => {
  it('computes realistic battery OCV from SoC and prevents alternator charging when engine is OFF', () => {
    expect(computeBatteryOcv(100)).toBeCloseTo(12.68, 2);
    expect(computeBatteryOcv(15)).toBeCloseTo(11.45, 2);

    const keyOff = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'OFF',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });
    expect(keyOff.alternatorOutputV).toBe(0);
    expect(keyOff.alternatorCurrentA).toBe(0);
    expect(keyOff.batteryTerminalVoltageV).toBeGreaterThan(12.5);
    expect(keyOff.parasiticCurrentA).toBeCloseTo(0.03, 2);

    // Impossible state prevention: even if engineRunning=true is mistakenly passed with keyState='OFF',
    // the physics engine enforces engineRunning=false and alternatorOutputV=0
    const impossibleGuard = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'OFF',
      engineRunning: true,
      rpm: 800,
      removedComponents: none(),
    });
    expect(impossibleGuard.engineRunning).toBe(false);
    expect(impossibleGuard.rpm).toBe(0);
    expect(impossibleGuard.alternatorOutputV).toBe(0);
  });

  it('models starter cranking current draw and battery terminal voltage sag via R_int', () => {
    const healthyCrank = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });
    expect(healthyCrank.crankOutcome).toBe('started');
    expect(healthyCrank.starterCurrentA).toBeGreaterThan(150);
    // Healthy battery drops from ~12.6V to ~9.5-11.2V during cranking
    expect(healthyCrank.batteryTerminalVoltageV).toBeGreaterThan(9.2);
    expect(healthyCrank.batteryTerminalVoltageV).toBeLessThan(11.8);

    const weakCrank = solveElectricalCircuit({
      faultScenario: 'weak_battery_p0562',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });
    expect(weakCrank.batteryTerminalVoltageV).toBeLessThan(8.5);
    expect(weakCrank.crankOutcome).not.toBe('started');
  });

  it('covers all 11 electrical fault scenarios with physically accurate measurements and DTCs', () => {
    const scenarios: FaultScenarioId[] = [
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

    const results = Object.fromEntries(
      scenarios.map((sc) => [
        sc,
        solveElectricalCircuit({
          faultScenario: sc,
          keyState: 'RUN',
          engineRunning: sc !== 'open_fuse' && sc !== 'discharged_battery',
          rpm: sc === 'open_fuse' || sc === 'discharged_battery' ? 0 : 850,
          accessoryLoadOn: true,
          removedComponents: none(),
        }),
      ])
    );

    // 1. Healthy charging
    expect(results.healthy.batteryTerminalVoltageV).toBeGreaterThanOrEqual(13.8);
    expect(results.healthy.dtcCodes).toHaveLength(0);

    // 2. Weak battery
    expect(results.weak_battery_p0562.batteryInternalResistanceOhm).toBeGreaterThan(0.04);
    expect(results.weak_battery_p0562.dtcCodes.some((d) => d.code === 'P0562')).toBe(true);

    // 3. Discharged battery
    expect(results.discharged_battery.batteryOcv).toBeLessThan(11.6);
    expect(results.discharged_battery.dtcCodes.some((d) => d.code === 'P0562')).toBe(true);

    // 4. High resistance positive terminal causes voltage drop between BAT_POS and MAIN_FUSE_IN
    const posDrop =
      results.high_resistance_terminal.nodeVoltages.BAT_POS -
      results.high_resistance_terminal.nodeVoltages.MAIN_FUSE_IN;
    expect(posDrop).toBeGreaterThan(1.0);

    // 5. Loose ground causes chassis ground elevation relative to BAT_NEG
    expect(results.loose_ground.nodeVoltages.CHASSIS_GND).toBeGreaterThan(1.0);

    // 6. Open main fuse cuts power downstream and stops engine/OBD pin 16
    expect(results.open_fuse.mainFuseIntact).toBe(false);
    expect(results.open_fuse.nodeVoltages.MAIN_FUSE_OUT).toBe(0);
    expect(results.open_fuse.nodeVoltages.OBD_PIN16).toBe(0);
    expect(results.open_fuse.engineRunning).toBe(false);

    // 7 & 8. Broken wire / starter fault generate P0615 and fail crank
    expect(results.broken_wire.dtcCodes.some((d) => d.code === 'P0615')).toBe(true);
    expect(results.starter_circuit_fault.dtcCodes.some((d) => d.code === 'P0615')).toBe(true);
    const crankFail = solveElectricalCircuit({
      faultScenario: 'starter_circuit_fault',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });
    expect(crankFail.crankOutcome).toBe('no_power');
    expect(crankFail.starterCurrentA).toBe(0);

    // 9. Alternator undercharging
    expect(results.alternator_undercharging.alternatorOutputV).toBeLessThan(12.6);
    expect(results.alternator_undercharging.dtcCodes.some((d) => d.code === 'P0562')).toBe(true);

    // 10. Alternator overcharging
    expect(results.alternator_overcharging.alternatorOutputV).toBeGreaterThan(15.4);
    expect(results.alternator_overcharging.dtcCodes.some((d) => d.code === 'P0563')).toBe(true);

    // 11. Charging circuit voltage drop: alternator stud > 14V while battery sees < 13.3V under load
    expect(results.charging_circuit_voltage_drop.nodeVoltages.ALT_B_PLUS).toBeGreaterThan(14.0);
    expect(
      results.charging_circuit_voltage_drop.nodeVoltages.ALT_B_PLUS -
        results.charging_circuit_voltage_drop.nodeVoltages.BAT_POS
    ).toBeGreaterThan(0.5);
  });

  it('clears faults and DTCs after repair and allows clean DTC clearing', () => {
    const beforeRepair = solveElectricalCircuit({
      faultScenario: 'open_fuse',
      keyState: 'RUN',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
      clearedDtcs: true,
    });
    expect(beforeRepair.mainFuseIntact).toBe(false);

    const afterRepair = solveElectricalCircuit({
      faultScenario: 'open_fuse',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: none(),
      repairedComponents: new Set<ComponentId>(['main_fuse']),
      clearedDtcs: true,
    });
    expect(afterRepair.mainFuseIntact).toBe(true);
    expect(afterRepair.hasActiveElectricalFault).toBe(false);
    expect(afterRepair.nodeVoltages.MAIN_FUSE_OUT).toBeGreaterThan(13.5);
    expect(afterRepair.dtcCodes).toHaveLength(0);
  });
});

describe('measureCircuitWithMultimeter — polarity, OL, amps, AC ripple & safety guard', () => {
  it('enforces Red/Black probe polarity in DC Volts mode', () => {
    const circuit = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'OFF',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });

    const forward = measureCircuitWithMultimeter({
      circuit,
      mode: 'dc_volts',
      redNodeId: 'BAT_POS',
      blackNodeId: 'BAT_NEG',
    });
    const reversed = measureCircuitWithMultimeter({
      circuit,
      mode: 'dc_volts',
      redNodeId: 'BAT_NEG',
      blackNodeId: 'BAT_POS',
    });

    expect(Number(forward.value)).toBeGreaterThan(12.4);
    expect(Number(reversed.value)).toBeLessThan(-12.4);
    expect(reversed.status).toBe('fault');
  });

  it('blocks resistance and continuity checks on live energized circuits', () => {
    const liveCircuit = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'OFF',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });

    const blockedOhms = measureCircuitWithMultimeter({
      circuit: liveCircuit,
      mode: 'resistance',
      redNodeId: 'BAT_POS',
      blackNodeId: 'CHASSIS_GND',
    });
    expect(blockedOhms.safetyBlocked).toBe(true);
    expect(blockedOhms.value).toBe('LIVE!');
    expect(blockedOhms.status).toBe('fault');

    // Safely de-energized by removing battery_neg allows fuse continuity check
    const isolatedCircuit = solveElectricalCircuit({
      faultScenario: 'open_fuse',
      keyState: 'OFF',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set<ComponentId>(['battery_neg']),
    });
    const fuseTest = measureCircuitWithMultimeter({
      circuit: isolatedCircuit,
      mode: 'continuity',
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
      componentId: 'main_fuse',
      removedComponents: new Set<ComponentId>(['battery_neg']),
    });
    expect(fuseTest.safetyBlocked).toBeUndefined();
    expect(fuseTest.value).toBe('OL');
    expect(fuseTest.status).toBe('fault');
  });

  it('measures DC Amps charging/cranking current and AC ripple accurately', () => {
    const crankCircuit = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 0,
      removedComponents: none(),
    });
    const crankAmps = measureCircuitWithMultimeter({
      circuit: crankCircuit,
      mode: 'dc_amps',
      redNodeId: 'STARTER_B',
      blackNodeId: 'CHASSIS_GND',
    });
    expect(Number(crankAmps.value)).toBeGreaterThan(150);
    expect(crankAmps.unit).toBe('A DC');

    const overchargeCircuit = solveElectricalCircuit({
      faultScenario: 'alternator_overcharging',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 1800,
      removedComponents: none(),
    });
    const acVolts = measureCircuitWithMultimeter({
      circuit: overchargeCircuit,
      mode: 'ac_volts',
      redNodeId: 'ALT_B_PLUS',
      blackNodeId: 'CHASSIS_GND',
    });
    expect(Number(acVolts.value)).toBeGreaterThan(0.2);
    expect(acVolts.status).toBe('fault');
  });

  it('measures voltage drop in mV and flags a bad ground under load', () => {
    const healthy = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 900,
      removedComponents: none(),
    });
    const cleanGround = measureCircuitWithMultimeter({
      circuit: healthy,
      mode: 'voltage_drop',
      redNodeId: 'CHASSIS_GND',
      blackNodeId: 'BAT_NEG',
    });
    expect(cleanGround.unit).toBe('mV DC');
    expect(cleanGround.modeLabel).toBe('Voltage Drop (mV)');
    expect(Number(cleanGround.value)).toBeLessThanOrEqual(200);
    expect(cleanGround.status).toBe('pass');

    const badGround = solveElectricalCircuit({
      faultScenario: 'loose_ground',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 900,
      removedComponents: none(),
    });
    const dirtyGround = measureCircuitWithMultimeter({
      circuit: badGround,
      mode: 'voltage_drop',
      redNodeId: 'CHASSIS_GND',
      blackNodeId: 'BAT_NEG',
    });
    expect(Number(dirtyGround.value)).toBeGreaterThan(200);
    expect(dirtyGround.status).toBe('fault');
  });
});

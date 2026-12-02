import { describe, expect, it } from 'vitest';
import {
  solveMechanicalState,
  TORQUE_SPEC_NM,
  validateElectudeStepInteraction,
} from './mechanical';
import { solveElectricalCircuit } from './circuit';
import {
  PRACTICAL_TASKS,
  computeMeasurementReading,
} from '../trades/automotiveData';
import type { ComponentId, LiveTelemetry } from '../trades/types';

function makeBaseTelemetry(rpm = 820, coolantTemp = 90, oilPressurePsi = 42): LiveTelemetry {
  return {
    rpm,
    speedKmh: 0,
    coolantTemp,
    batteryVoltage: 14.2,
    oilPressurePsi,
    fuelLevel: 76,
    warningLights: [],
    dtcCodes: [],
  };
}

describe('solveMechanicalState deterministic fluid & mechanical physics', () => {
  it('models oil service progression from degraded oil -> drained dry sump -> fresh refilled 5W-30', () => {
    const degraded = solveMechanicalState({
      faultScenario: 'low_oil',
      engineRunning: true,
      rpm: 820,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'oil-change',
      removedComponents: new Set(),
      repairedComponents: new Set(),
      torquedComponents: {},
    });
    expect(degraded.oilLevelLiters).toBe(2.8);
    expect(degraded.oilClean).toBe(false);
    expect(degraded.oilFilterNew).toBe(false);
    expect(degraded.oilPressurePsi).toBeLessThan(20);
    expect(degraded.hasActiveMechanicalFault).toBe(true);

    // Sump drained -> 0 PSI dry sump
    const drained = solveMechanicalState({
      faultScenario: 'low_oil',
      engineRunning: true,
      rpm: 820,
      hoodOpen: true,
      liftRaised: true,
      oilDraining: true,
      oilRefilled: false,
      activeTaskId: 'oil-change',
      removedComponents: new Set<ComponentId>(['oil_drain_plug', 'oil_filler_cap']),
      repairedComponents: new Set(),
      torquedComponents: {},
    });
    expect(drained.oilLevelLiters).toBe(0.2);
    expect(drained.oilDrained).toBe(true);
    expect(drained.oilPressurePsi).toBe(0);

    // Filter replaced, drain plug torqued (35 Nm), fresh 5W-30 refilled
    const servicedIdle = solveMechanicalState({
      faultScenario: 'low_oil',
      engineRunning: true,
      rpm: 820,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: true,
      activeTaskId: 'oil-change',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['oil_filter', 'oil_drain_plug', 'oil_filler_cap']),
      torquedComponents: { oil_drain_plug: TORQUE_SPEC_NM.oil_drain_plug },
    });
    expect(servicedIdle.oilLevelLiters).toBe(4.2);
    expect(servicedIdle.oilClean).toBe(true);
    expect(servicedIdle.oilFilterNew).toBe(true);
    expect(servicedIdle.oilPressurePsi).toBeGreaterThanOrEqual(40);
    expect(servicedIdle.hasActiveMechanicalFault).toBe(false);

    const servicedRev = solveMechanicalState({
      faultScenario: 'low_oil',
      engineRunning: true,
      rpm: 3800,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: true,
      activeTaskId: 'oil-change',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['oil_filter']),
      torquedComponents: { oil_drain_plug: 35 },
    });
    expect(servicedRev.oilPressurePsi).toBeGreaterThan(servicedIdle.oilPressurePsi);
  });

  it('models two-stage cooling recovery from stuck thermostat (114°C) -> thermostat swap (96°C) -> bled (90°C)', () => {
    const stuck = solveMechanicalState({
      faultScenario: 'overheating_p0117',
      engineRunning: true,
      rpm: 950,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'overheating-diag',
      removedComponents: new Set(),
      repairedComponents: new Set(),
      torquedComponents: {},
    });
    expect(stuck.coolantTempC).toBe(114);
    expect(stuck.thermostatFaulty).toBe(true);
    expect(stuck.thermostatOpenPct).toBeLessThan(15);
    expect(stuck.coolingPressureBar).toBeGreaterThan(1.4);

    const afterThermostat = solveMechanicalState({
      faultScenario: 'overheating_p0117',
      engineRunning: true,
      rpm: 820,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'overheating-diag',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['thermostat_housing']),
      torquedComponents: {},
    });
    expect(afterThermostat.thermostatFaulty).toBe(false);
    expect(afterThermostat.coolantTempC).toBe(96);
    expect(afterThermostat.coolantLevelPct).toBe(72);
    expect(afterThermostat.hasActiveMechanicalFault).toBe(true);

    const afterBleed = solveMechanicalState({
      faultScenario: 'overheating_p0117',
      engineRunning: true,
      rpm: 820,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'overheating-diag',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['thermostat_housing', 'coolant_reservoir']),
      torquedComponents: {},
    });
    expect(afterBleed.coolantTempC).toBe(90);
    expect(afterBleed.coolantLevelPct).toBe(100);
    expect(afterBleed.coolingPressureBar).toBe(1.05);
    expect(afterBleed.hasActiveMechanicalFault).toBe(false);
  });

  it('updates ignition gap/coil ohms/compression, brake pad thickness, and air filter flow upon repair', () => {
    const misfire = solveMechanicalState({
      faultScenario: 'misfire_p0301',
      engineRunning: true,
      rpm: 680,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'spark-plugs',
      removedComponents: new Set(),
      repairedComponents: new Set(),
      torquedComponents: {},
    });
    expect(misfire.sparkPlugGapMm).toBe(1.32);
    expect(misfire.ignitionCoilPrimaryOhm).toBe(3.9);
    expect(misfire.cylinderCompressionPsi[0]).toBe(142);

    const misfireFixed = solveMechanicalState({
      faultScenario: 'misfire_p0301',
      engineRunning: true,
      rpm: 800,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'spark-plugs',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['spark_plugs']),
      torquedComponents: { spark_plugs: 22 },
    });
    expect(misfireFixed.sparkPlugGapMm).toBe(0.8);
    expect(misfireFixed.ignitionCoilPrimaryOhm).toBe(0.85);
    expect(misfireFixed.cylinderCompressionPsi[0]).toBe(176);

    const wornBrakes = solveMechanicalState({
      faultScenario: 'worn_brakes',
      engineRunning: false,
      rpm: 0,
      hoodOpen: false,
      liftRaised: true,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'brake-pads',
      removedComponents: new Set(),
      repairedComponents: new Set(),
      torquedComponents: {},
    });
    expect(wornBrakes.brakePadThicknessMm).toBe(2.1);

    const newBrakes = solveMechanicalState({
      faultScenario: 'worn_brakes',
      engineRunning: false,
      rpm: 0,
      hoodOpen: false,
      liftRaised: true,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'brake-pads',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['brake_pads']),
      torquedComponents: {},
    });
    expect(newBrakes.brakePadThicknessMm).toBe(11.0);

    const cloggedAir = solveMechanicalState({
      faultScenario: 'healthy',
      engineRunning: false,
      rpm: 0,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: false,
      activeTaskId: 'air-filter',
      removedComponents: new Set(),
      repairedComponents: new Set(),
      torquedComponents: {},
    });
    expect(cloggedAir.airFilterFlowPct).toBe(42);
  });
});

describe('validateElectudeStepInteraction safety & sequence guards', () => {
  const healthyCircuit = solveElectricalCircuit({
    faultScenario: 'healthy',
    keyState: 'RUN',
    engineRunning: true,
    rpm: 820,
    removedComponents: new Set(),
  });
  const healthyMech = solveMechanicalState({
    faultScenario: 'healthy',
    engineRunning: true,
    rpm: 820,
    hoodOpen: true,
    liftRaised: false,
    oilDraining: false,
    oilRefilled: false,
    removedComponents: new Set(),
    repairedComponents: new Set(),
    torquedComponents: {},
  });

  it('blocks Positive (+) terminal removal before Negative (-) and Negative (-) reconnection before Positive (+)', () => {
    const batTask = PRACTICAL_TASKS.find((t) => t.id === 'battery-service')!;
    const stepNegRemove = batTask.steps.find((s) => s.id === 'bat-2')!;
    const res1 = validateElectudeStepInteraction({
      step: stepNegRemove,
      clickedComponentId: 'battery_pos',
      activeTool: 'wrench',
      multimeterMode: 'dc_volts',
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set(),
    });
    expect(res1.allowed).toBe(false);
    expect(res1.reason).toContain('Negative (-)');

    const stepPosInstall = batTask.steps.find((s) => s.id === 'bat-5')!;
    const res2 = validateElectudeStepInteraction({
      step: stepPosInstall,
      clickedComponentId: 'battery_neg',
      activeTool: 'wrench',
      multimeterMode: 'dc_volts',
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set<ComponentId>(['battery_neg', 'battery_pos']),
    });
    expect(res2.allowed).toBe(false);
    expect(res2.reason).toContain('Positive (+)');
  });

  it('blocks drain plug before filler cap/lift, spark plugs before coils, and brake pads before caliper/wheel', () => {
    const oilTask = PRACTICAL_TASKS.find((t) => t.id === 'oil-change')!;
    const resCap = validateElectudeStepInteraction({
      step: oilTask.steps[1], // oil-2 oil_filler_cap
      clickedComponentId: 'oil_drain_plug',
      activeTool: 'wrench',
      multimeterMode: 'dc_volts',
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set(),
    });
    expect(resCap.allowed).toBe(false);
    expect(resCap.reason).toContain('Oil Filler Cap');

    const resLift = validateElectudeStepInteraction({
      step: oilTask.steps[2], // oil-3 lift
      clickedComponentId: 'oil_drain_plug',
      activeTool: 'wrench',
      multimeterMode: 'dc_volts',
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set<ComponentId>(['oil_filler_cap']),
    });
    expect(resLift.allowed).toBe(false);
    expect(resLift.reason).toContain('Hydraulic Lift');

    const spTask = PRACTICAL_TASKS.find((t) => t.id === 'spark-plugs')!;
    const resCoils = validateElectudeStepInteraction({
      step: spTask.steps[2], // sp-3 ignition_coils
      clickedComponentId: 'spark_plugs',
      activeTool: 'wrench',
      multimeterMode: 'dc_volts',
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set<ComponentId>(['battery_neg']),
    });
    expect(resCoils.allowed).toBe(false);
    expect(resCoils.reason).toContain('Ignition Coils');

    const brkTask = PRACTICAL_TASKS.find((t) => t.id === 'brake-pads')!;
    const resBrk = validateElectudeStepInteraction({
      step: brkTask.steps[2], // brk-3 brake_caliper
      clickedComponentId: 'brake_pads',
      activeTool: 'inspect',
      multimeterMode: 'dc_volts',
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: true,
      hoodOpen: false,
      removedComponents: new Set<ComponentId>(['wheel_fl']),
    });
    expect(resBrk.allowed).toBe(false);
    expect(resBrk.reason).toContain('Brake Caliper');
  });

  it('blocks live resistance/continuity tests, stationary alternator voltage checks, and unpowered OBD scans', () => {
    const startTask = PRACTICAL_TASKS.find((t) => t.id === 'starting-circuit-diag')!;
    const stepMeasureFuse = startTask.steps[1]; // st-2 measure main_fuse
    const liveLockoutReading = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'continuity',
      componentId: 'main_fuse',
      telemetry: makeBaseTelemetry(),
      faultScenario: 'open_fuse',
      removedComponents: new Set(),
      circuit: healthyCircuit,
      redNodeId: 'MAIN_FUSE_IN',
      blackNodeId: 'MAIN_FUSE_OUT',
    });

    const resOhms = validateElectudeStepInteraction({
      step: stepMeasureFuse,
      clickedComponentId: 'main_fuse',
      activeTool: 'multimeter',
      multimeterMode: 'continuity',
      measurement: liveLockoutReading,
      circuit: healthyCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set(),
    });
    expect(resOhms.allowed).toBe(false);

    const openFuseCircuit = solveElectricalCircuit({
      faultScenario: 'open_fuse',
      keyState: 'RUN',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set(),
    });
    const ovhTask = PRACTICAL_TASKS.find((t) => t.id === 'overheating-diag')!;
    const resObd = validateElectudeStepInteraction({
      step: ovhTask.steps[0], // ovh-1 scan obd_port
      clickedComponentId: 'obd_port',
      activeTool: 'obd_scanner',
      multimeterMode: 'dc_volts',
      circuit: openFuseCircuit,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: false,
      removedComponents: new Set(),
    });
    expect(resObd.allowed).toBe(false);
    expect(resObd.reason).toContain('Pin 16');

    const chgTask = PRACTICAL_TASKS.find((t) => t.id === 'charging-system-diag')!;
    const keyOnEngineOff = solveElectricalCircuit({
      faultScenario: 'charging_circuit_voltage_drop',
      keyState: 'RUN',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set(),
    });
    const resAlt = validateElectudeStepInteraction({
      step: chgTask.steps[1], // chg-2 alternator measure
      clickedComponentId: 'alternator',
      activeTool: 'multimeter',
      multimeterMode: 'dc_volts',
      circuit: keyOnEngineOff,
      mechanical: healthyMech,
      liftRaised: false,
      hoodOpen: true,
      removedComponents: new Set(),
    });
    expect(resAlt.allowed).toBe(false);
    expect(resAlt.reason).toContain('0 RPM');
  });
});

describe('Mechanical <-> Electrical coupling & live gauge readings', () => {
  it('clears mechanical DTCs & warning lamps once mechanical state is repaired', () => {
    const beforeOil = solveElectricalCircuit({
      faultScenario: 'low_oil',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set(),
      oilPressurePsi: 14,
    });
    expect(beforeOil.dtcCodes.some((d) => d.code === 'P0524')).toBe(true);

    const afterOil = solveElectricalCircuit({
      faultScenario: 'low_oil',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['oil_filter']),
      oilPressurePsi: 42,
      clearedDtcs: true,
    });
    expect(afterOil.dtcCodes).toHaveLength(0);

    const repairedMech = solveMechanicalState({
      faultScenario: 'low_oil',
      engineRunning: true,
      rpm: 820,
      hoodOpen: true,
      liftRaised: false,
      oilDraining: false,
      oilRefilled: true,
      activeTaskId: 'oil-change',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['oil_filter']),
      torquedComponents: { oil_drain_plug: 35 },
    });
    const dipstickReading = computeMeasurementReading({
      toolId: 'thickness_gauge',
      multimeterMode: 'dc_volts',
      componentId: 'oil_dipstick',
      telemetry: makeBaseTelemetry(820, 90, 42),
      faultScenario: 'low_oil',
      removedComponents: new Set(),
      repairedComponents: new Set<ComponentId>(['oil_filter']),
      mechanical: repairedMech,
    });
    expect(dipstickReading.value).toBe('FULL');
    expect(dipstickReading.status).toBe('pass');
  });
});

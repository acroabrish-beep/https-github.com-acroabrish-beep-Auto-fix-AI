import { describe, expect, it } from 'vitest';
import {
  measureCircuitWithMultimeter,
  solveElectricalCircuit,
} from './circuit';
import {
  generateOscilloscopeSamples,
  solveEngineManagement,
} from './engineManagement';
import { computeMeasurementReading } from '../trades/automotiveData';
import type { LiveTelemetry } from '../trades/types';

function makeHealthyTelemetry(rpm = 820): LiveTelemetry {
  return {
    rpm,
    speedKmh: 0,
    coolantTemp: 90,
    batteryVoltage: 14.2,
    oilPressurePsi: 42,
    fuelLevel: 76,
    warningLights: [],
    dtcCodes: [],
  };
}

describe('Electude Level 1 Engine Management Simulation', () => {
  it('simulates healthy Engine Management sensors, 3.80+ bar fuel rail, and 12-pin Breakout Box', () => {
    const circuit = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set(),
    });
    const ems = solveEngineManagement({
      faultScenario: 'healthy',
      circuit,
      coolantTempC: 90,
      rpm: 820,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });

    expect(ems.ecmPowered).toBe(true);
    expect(ems.ecm5vRefV).toBe(5.0);
    expect(ems.canStartAndRun).toBe(true);
    expect(ems.fuelRailPressureBar).toBeGreaterThanOrEqual(3.8);
    expect(ems.injectorCoilOhm).toBe(12.4);
    expect(ems.injectorPulseMs).toBeGreaterThan(2.5);
    expect(ems.ckpSignalVpp).toBeGreaterThan(2.5);
    expect(ems.hasActiveEmsFault).toBe(false);
    expect(ems.breakoutPins).toHaveLength(12);
    expect(ems.breakoutPins.find((p) => p.pin === 3)?.voltageV).toBe(5.0);
  });

  it('enforces P0230 Fuel Pump No-Start (0.0 bar pressure, cranks without firing) and recovers on repair', () => {
    const faultCircuit = solveElectricalCircuit({
      faultScenario: 'fuel_pump_no_start',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 260,
      removedComponents: new Set(),
      repairedComponents: new Set(),
    });
    expect(faultCircuit.dtcCodes.some((d) => d.code === 'P0230')).toBe(true);

    const faultEms = solveEngineManagement({
      faultScenario: 'fuel_pump_no_start',
      circuit: faultCircuit,
      coolantTempC: 28,
      rpm: 260,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });
    expect(faultEms.fuelPumpFaulty).toBe(true);
    expect(faultEms.fuelRailPressureBar).toBe(0);
    expect(faultEms.canStartAndRun).toBe(false);

    const gaugeReading = computeMeasurementReading({
      toolId: 'fuel_pressure_gauge',
      multimeterMode: 'dc_volts',
      componentId: 'fuel_pump',
      telemetry: makeHealthyTelemetry(260),
      faultScenario: 'fuel_pump_no_start',
      removedComponents: new Set(),
      repairedComponents: new Set(),
      circuit: faultCircuit,
      ems: faultEms,
    });
    expect(gaugeReading.value).toBe('0.00');
    expect(gaugeReading.status).toBe('fault');

    const repairedCircuit = solveElectricalCircuit({
      faultScenario: 'fuel_pump_no_start',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set(['fuel_pump']),
    });
    const repairedEms = solveEngineManagement({
      faultScenario: 'fuel_pump_no_start',
      circuit: repairedCircuit,
      coolantTempC: 90,
      rpm: 820,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(['fuel_pump']),
      injectedFaults: new Set(),
    });
    expect(repairedEms.fuelPumpFaulty).toBe(false);
    expect(repairedEms.canStartAndRun).toBe(true);
    expect(repairedEms.fuelRailPressureBar).toBeGreaterThanOrEqual(3.8);
    expect(repairedCircuit.dtcCodes).toHaveLength(0);
  });

  it('enforces P0335 CKP Sensor No-Start (0 Vpp on scope, 0 ms injector pulse) and recovers on repair', () => {
    const circuit = solveElectricalCircuit({
      faultScenario: 'ckp_sensor_no_start',
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 260,
      removedComponents: new Set(),
      repairedComponents: new Set(),
    });
    expect(circuit.dtcCodes.some((d) => d.code === 'P0335')).toBe(true);

    const ems = solveEngineManagement({
      faultScenario: 'ckp_sensor_no_start',
      circuit,
      coolantTempC: 28,
      rpm: 260,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });
    expect(ems.ckpFaulty).toBe(true);
    expect(ems.ckpSignalVpp).toBe(0);
    expect(ems.injectorPulseMs).toBe(0);
    expect(ems.canStartAndRun).toBe(false);

    const flatlineCkp = generateOscilloscopeSamples({
      signalId: 'ckp',
      ems,
      circuit,
      rpm: 260,
      windowMs: 60,
      phaseTimeSec: 0,
      sampleCount: 120,
    });
    expect(flatlineCkp.every((v) => v === 0)).toBe(true);

    const repairedCircuit = solveElectricalCircuit({
      faultScenario: 'ckp_sensor_no_start',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set(['ckp_sensor']),
    });
    const repairedEms = solveEngineManagement({
      faultScenario: 'ckp_sensor_no_start',
      circuit: repairedCircuit,
      coolantTempC: 90,
      rpm: 820,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(['ckp_sensor']),
      injectedFaults: new Set(),
    });
    const healthyCkp = generateOscilloscopeSamples({
      signalId: 'ckp',
      ems: repairedEms,
      circuit: repairedCircuit,
      rpm: 1000,
      windowMs: 120,
      phaseTimeSec: 0,
      sampleCount: 240,
    });
    expect(Math.max(...healthyCkp)).toBeGreaterThan(1.5);
    expect(healthyCkp.some((v) => v === 0)).toBe(true); // 60-2 missing tooth gap
  });

  it('captures P0202 injector open coil resistance (OL) vs healthy 12.4 Ohm and 48V flyback spike', () => {
    const offCircuit = solveElectricalCircuit({
      faultScenario: 'injector_open_misfire',
      keyState: 'OFF',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set(['battery_neg']),
      repairedComponents: new Set(),
    });
    const openOhms = measureCircuitWithMultimeter({
      circuit: offCircuit,
      mode: 'resistance',
      redNodeId: 'INJ_PULSE',
      blackNodeId: 'CHASSIS_GND',
      componentId: 'fuel_injectors',
      faultScenario: 'injector_open_misfire',
      removedComponents: new Set(['battery_neg']),
      repairedComponents: new Set(),
    });
    expect(openOhms.value).toBe('OL');
    expect(openOhms.status).toBe('fault');

    const okOhms = measureCircuitWithMultimeter({
      circuit: offCircuit,
      mode: 'resistance',
      redNodeId: 'INJ_PULSE',
      blackNodeId: 'CHASSIS_GND',
      componentId: 'fuel_injectors',
      faultScenario: 'injector_open_misfire',
      removedComponents: new Set(['battery_neg']),
      repairedComponents: new Set(['fuel_injectors']),
    });
    expect(okOhms.value).toBe('12.40');
    expect(okOhms.status).toBe('pass');

    const runCircuit = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 1200,
      removedComponents: new Set(),
      repairedComponents: new Set(),
    });
    const runEms = solveEngineManagement({
      faultScenario: 'healthy',
      circuit: runCircuit,
      coolantTempC: 90,
      rpm: 1200,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });
    const injWave = generateOscilloscopeSamples({
      signalId: 'injector_1',
      ems: runEms,
      circuit: runCircuit,
      rpm: 1200,
      windowMs: 120,
      phaseTimeSec: 0,
      sampleCount: 360,
    });
    expect(Math.max(...injWave)).toBe(48);
    expect(Math.min(...injWave)).toBeLessThan(1.0);
  });

  it('simulates P0118 ECT (-40C / 4.98V), P0122 TPS (0.12V), and harness connector unplug isolation', () => {
    const ectCircuit = solveElectricalCircuit({
      faultScenario: 'ect_sensor_open',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set(),
    });
    const ectEms = solveEngineManagement({
      faultScenario: 'ect_sensor_open',
      circuit: ectCircuit,
      coolantTempC: 90,
      rpm: 820,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });
    expect(ectCircuit.dtcCodes.some((d) => d.code === 'P0118')).toBe(true);
    expect(ectEms.ectTempC).toBe(-40);
    expect(ectEms.ectVoltageV).toBe(4.98);

    const tpsCircuit = solveElectricalCircuit({
      faultScenario: 'tps_signal_fault',
      keyState: 'RUN',
      engineRunning: true,
      rpm: 820,
      removedComponents: new Set(),
      repairedComponents: new Set(),
    });
    const tpsEms = solveEngineManagement({
      faultScenario: 'tps_signal_fault',
      circuit: tpsCircuit,
      coolantTempC: 90,
      rpm: 820,
      disconnectedConnectors: new Set(),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });
    expect(tpsCircuit.dtcCodes.some((d) => d.code === 'P0122')).toBe(true);
    expect(tpsEms.tpsVoltageV).toBe(0.12);
    expect(tpsEms.tpsPct).toBe(0);

    // Unplugging ECM connector kills 5V reference & prevents start
    const unpluggedCircuit = solveElectricalCircuit({
      faultScenario: 'healthy',
      keyState: 'RUN',
      engineRunning: false,
      rpm: 0,
      removedComponents: new Set(),
      repairedComponents: new Set(),
      disconnectedConnectors: new Set(['ecm_ecu']),
    });
    const unpluggedEms = solveEngineManagement({
      faultScenario: 'healthy',
      circuit: unpluggedCircuit,
      coolantTempC: 28,
      rpm: 0,
      disconnectedConnectors: new Set(['ecm_ecu']),
      removedComponents: new Set(),
      repairedComponents: new Set(),
      injectedFaults: new Set(),
    });
    expect(unpluggedEms.ecmPowered).toBe(false);
    expect(unpluggedEms.ecm5vRefV).toBe(0);
    expect(unpluggedEms.canStartAndRun).toBe(false);
  });
});

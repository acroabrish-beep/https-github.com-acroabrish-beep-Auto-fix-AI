import { describe, expect, it } from 'vitest';
import { computeMeasurementReading } from './automotiveData';
import { runLocalChatReply } from '../../lib/localStore';
import type { LiveTelemetry } from './types';

const healthyTelemetry: LiveTelemetry = {
  rpm: 820,
  speedKmh: 0,
  coolantTemp: 90,
  batteryVoltage: 14.2,
  oilPressurePsi: 42,
  fuelLevel: 76,
  warningLights: [],
  dtcCodes: [],
};

const lowBatteryTelemetry: LiveTelemetry = {
  rpm: 0,
  speedKmh: 0,
  coolantTemp: 88,
  batteryVoltage: 11.6,
  oilPressurePsi: 0,
  fuelLevel: 65,
  warningLights: ['battery', 'check_engine'],
  dtcCodes: [],
};

describe('computeMeasurementReading', () => {
  it('measures healthy battery and alternator DC volts', () => {
    const bat = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'dc_volts',
      componentId: 'battery',
      telemetry: healthyTelemetry,
      faultScenario: 'healthy',
      removedComponents: new Set(),
    });
    expect(bat.value).toBe('14.20');
    expect(bat.status).toBe('pass');
    expect(bat.summaryAm).toContain('ጤናማ');

    const weak = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'dc_volts',
      componentId: 'battery',
      telemetry: lowBatteryTelemetry,
      faultScenario: 'weak_battery_p0562',
      removedComponents: new Set(),
    });
    expect(weak.value).toBe('11.60');
    expect(weak.status).toBe('fault');
  });

  it('detects isolated circuit when battery negative terminal is removed', () => {
    const reading = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'dc_volts',
      componentId: 'battery',
      telemetry: healthyTelemetry,
      faultScenario: 'healthy',
      removedComponents: new Set(['battery_neg']),
    });
    expect(reading.value).toBe('0.00');
    expect(reading.status).toBe('warning');
  });

  it('measures ignition coil resistance in misfire vs healthy scenario', () => {
    const faultCoil = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'resistance',
      componentId: 'ignition_coils',
      telemetry: healthyTelemetry,
      faultScenario: 'misfire_p0301',
      removedComponents: new Set(),
    });
    expect(faultCoil.status).toBe('fault');
    expect(faultCoil.unit).toBe('Ω');

    const okCoil = computeMeasurementReading({
      toolId: 'multimeter',
      multimeterMode: 'resistance',
      componentId: 'ignition_coils',
      telemetry: healthyTelemetry,
      faultScenario: 'healthy',
      removedComponents: new Set(),
    });
    expect(okCoil.status).toBe('pass');
  });

  it('measures brake pad thickness and spark plug gap with caliper/feeler gauge', () => {
    const wornPad = computeMeasurementReading({
      toolId: 'thickness_gauge',
      multimeterMode: 'dc_volts',
      componentId: 'brake_pads',
      telemetry: healthyTelemetry,
      faultScenario: 'worn_brakes',
      removedComponents: new Set(),
    });
    expect(wornPad.value).toBe('2.1');
    expect(wornPad.unit).toBe('mm');
    expect(wornPad.status).toBe('fault');

    const okGap = computeMeasurementReading({
      toolId: 'thickness_gauge',
      multimeterMode: 'dc_volts',
      componentId: 'spark_plugs',
      telemetry: healthyTelemetry,
      faultScenario: 'healthy',
      removedComponents: new Set(),
    });
    expect(okGap.value).toBe('0.80');
    expect(okGap.status).toBe('pass');
  });

  it('measures cylinder compression and torque wrench targets', () => {
    const comp = computeMeasurementReading({
      toolId: 'compression_gauge',
      multimeterMode: 'dc_volts',
      componentId: 'engine_block',
      telemetry: healthyTelemetry,
      faultScenario: 'misfire_p0301',
      removedComponents: new Set(),
    });
    expect(comp.unit).toBe('PSI');
    expect(comp.status).toBe('warning');

    const lugTorque = computeMeasurementReading({
      toolId: 'torque_wrench',
      multimeterMode: 'dc_volts',
      componentId: 'wheel_fl',
      telemetry: healthyTelemetry,
      faultScenario: 'healthy',
      removedComponents: new Set(),
    });
    expect(lugTorque.value).toBe('110.0');
    expect(lugTorque.unit).toBe('Nm');
    expect(lugTorque.status).toBe('pass');
  });
});

describe('runLocalChatReply Amharic coaching', () => {
  it('returns topic-specific Amharic coaching for oil, cooling, brakes, and multimeter', () => {
    const oilReply = runLocalChatReply(
      'ስለ ሞተር ዘይት መለወጥ አስተምረኝ',
      'Teaching Language: Amharic'
    );
    expect(oilReply).toContain('35 Nm');
    expect(oilReply).toMatch(/[\u1200-\u137F]/);

    const coolingReply = runLocalChatReply(
      'ሞተሩ በጣም ሞቋል P0128',
      'Teaching Language: Amharic'
    );
    expect(coolingReply).toContain('Thermostat');

    const multimeterReply = runLocalChatReply(
      'Check multimeter reading 11.60V',
      'Teaching Language: Amharic\nLatest Measurement: 12V Battery = 11.60 V DC'
    );
    expect(multimeterReply).toContain('11.60 V DC');
    expect(multimeterReply).toContain('13.8V–14.4V');
  });
});

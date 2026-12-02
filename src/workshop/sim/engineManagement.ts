import type {
  BreakoutPinState,
  CircuitState,
  ComponentId,
  EngineManagementState,
  FaultScenarioId,
  OscilloscopeSignalId,
} from '../trades/types';

export interface EngineManagementInput {
  faultScenario: FaultScenarioId;
  circuit: CircuitState;
  coolantTempC: number;
  rpm: number;
  disconnectedConnectors: Set<ComponentId>;
  removedComponents: Set<ComponentId>;
  repairedComponents: Set<ComponentId>;
  injectedFaults: Set<ComponentId>;
}

const r2 = (n: number) => Math.round(n * 100) / 100;

export const OSCILLOSCOPE_SIGNAL_META: Record<
  OscilloscopeSignalId,
  {
    id: OscilloscopeSignalId;
    label: string;
    shortLabel: string;
    componentId: ComponentId;
    specRange: string;
    defaultVoltsPerDiv: number;
  }
> = {
  ckp: {
    id: 'ckp',
    label: 'CH: CKP Crankshaft Sensor (60-2 Inductive)',
    shortLabel: 'CKP (60-2)',
    componentId: 'ckp_sensor',
    specRange: '2.5–12.0 Vpp AC with missing-tooth sync gap',
    defaultVoltsPerDiv: 2,
  },
  cmp: {
    id: 'cmp',
    label: 'CH: CMP Camshaft Hall Sensor (0–5V)',
    shortLabel: 'CMP (Hall 5V)',
    componentId: 'cmp_sensor',
    specRange: '0.0V / 5.0V crisp square pulse per 2 crank revs',
    defaultVoltsPerDiv: 2,
  },
  injector_1: {
    id: 'injector_1',
    label: 'CH: Fuel Injector #1 Driver Pulse',
    shortLabel: 'Injector #1',
    componentId: 'fuel_injectors',
    specRange: '12V pull-down (2.6–9.5 ms) + 55V inductive spike',
    defaultVoltsPerDiv: 10,
  },
  ignition_1: {
    id: 'ignition_1',
    label: 'CH: Ignition Coil #1 Primary Trigger',
    shortLabel: 'Ign Coil #1',
    componentId: 'ignition_coils',
    specRange: '5V dwell trigger / primary saturation & spark ring',
    defaultVoltsPerDiv: 2,
  },
  tps: {
    id: 'tps',
    label: 'CH: TPS Electronic Throttle Signal',
    shortLabel: 'TPS Signal',
    componentId: 'tps_throttle',
    specRange: '0.55V idle -> 4.45V wide-open throttle',
    defaultVoltsPerDiv: 1,
  },
  o2_lambda: {
    id: 'o2_lambda',
    label: 'CH: O2 Oxygen / Lambda Sensor (B1S1)',
    shortLabel: 'O2 Lambda',
    componentId: 'o2_sensor',
    specRange: '0.10V–0.90V closed-loop switching (~1 Hz)',
    defaultVoltsPerDiv: 0.5,
  },
  alt_ripple: {
    id: 'alt_ripple',
    label: 'CH: Alternator B+ Diode Ripple (AC)',
    shortLabel: 'Alt Ripple',
    componentId: 'alternator',
    specRange: '< 150 mV AC ripple on 14.2V DC bus',
    defaultVoltsPerDiv: 0.2,
  },
};

export function solveEngineManagement(
  input: EngineManagementInput
): EngineManagementState {
  const {
    faultScenario,
    circuit,
    coolantTempC,
    rpm,
    disconnectedConnectors,
    removedComponents,
    repairedComponents,
    injectedFaults,
  } = input;

  const ecmUnplugged =
    disconnectedConnectors.has('ecm_ecu') || removedComponents.has('ecm_ecu');
  const ecmPowered =
    !ecmUnplugged &&
    circuit.mainFuseIntact &&
    !circuit.activeFaults.batteryDisconnected &&
    !circuit.activeFaults.batteryRemoved &&
    (circuit.keyState === 'RUN' || circuit.keyState === 'CRANK') &&
    circuit.nodeVoltages.IGN_RUN >= 8.5;

  const ecmFaulted = injectedFaults.has('ecm_ecu') && !repairedComponents.has('ecm_ecu');
  const ecm5vRefV = ecmPowered && !ecmFaulted ? 5.0 : 0.0;

  // Individual fault & connector status
  const fuelPumpFaulty =
    ((faultScenario === 'fuel_pump_no_start' || injectedFaults.has('fuel_pump')) &&
      !repairedComponents.has('fuel_pump')) ||
    disconnectedConnectors.has('fuel_pump') ||
    removedComponents.has('fuel_pump');

  const ckpFaulty =
    ((faultScenario === 'ckp_sensor_no_start' || injectedFaults.has('ckp_sensor')) &&
      !repairedComponents.has('ckp_sensor')) ||
    disconnectedConnectors.has('ckp_sensor') ||
    removedComponents.has('ckp_sensor');

  const cmpFaulty =
    (injectedFaults.has('cmp_sensor') && !repairedComponents.has('cmp_sensor')) ||
    disconnectedConnectors.has('cmp_sensor') ||
    removedComponents.has('cmp_sensor');

  const injectorFaulty =
    ((faultScenario === 'injector_open_misfire' || injectedFaults.has('fuel_injectors')) &&
      !repairedComponents.has('fuel_injectors')) ||
    disconnectedConnectors.has('fuel_injectors') ||
    removedComponents.has('fuel_injectors');

  const ectFaulty =
    ((faultScenario === 'ect_sensor_open' || injectedFaults.has('ect_sensor')) &&
      !repairedComponents.has('ect_sensor')) ||
    disconnectedConnectors.has('ect_sensor') ||
    removedComponents.has('ect_sensor');

  const tpsFaulty =
    ((faultScenario === 'tps_signal_fault' || injectedFaults.has('tps_throttle')) &&
      !repairedComponents.has('tps_throttle')) ||
    disconnectedConnectors.has('tps_throttle') ||
    removedComponents.has('tps_throttle');

  const mafFaulty =
    (injectedFaults.has('maf_sensor') && !repairedComponents.has('maf_sensor')) ||
    disconnectedConnectors.has('maf_sensor') ||
    removedComponents.has('maf_sensor');

  const o2Faulty =
    (injectedFaults.has('o2_sensor') && !repairedComponents.has('o2_sensor')) ||
    disconnectedConnectors.has('o2_sensor') ||
    removedComponents.has('o2_sensor');

  // Fuel rail pressure (bar)
  const keyActive = circuit.keyState === 'RUN' || circuit.keyState === 'CRANK';
  const fuelRailPressureBar =
    !ecmPowered || !keyActive || fuelPumpFaulty ? 0.0 : r2(3.8 + Math.min(0.35, rpm / 12000));
  const fuelPumpCurrentA = !ecmPowered || !keyActive || fuelPumpFaulty ? 0.0 : 5.2;

  // Engine start/run permission from Engine Management
  let canStartAndRun = ecmPowered;
  let noStartReason: string | undefined;
  if (!ecmPowered) {
    noStartReason = ecmUnplugged
      ? 'ECM 32-pin harness connector unplugged (0.00V)'
      : 'ECM unpowered (Key OFF, open 40A Main Fuse, or Battery disconnected)';
  } else if (fuelPumpFaulty) {
    canStartAndRun = false;
    noStartReason =
      'No Fuel Rail Pressure (0.0 bar): Open Electric Fuel Pump circuit / relay or unplugged pump connector';
  } else if (ckpFaulty) {
    canStartAndRun = false;
    noStartReason =
      'No CKP Crankshaft RPM Sync (0.0 Vpp): ECM sees 0 RPM during cranking and inhibits injector & spark pulses';
  }

  // Sensor telemetry scaled smoothly by RPM & faults
  const effectiveRpm = canStartAndRun ? rpm : circuit.keyState === 'CRANK' ? 260 : 0;
  const throttlePct = tpsFaulty
    ? 0
    : Math.max(4, Math.min(98, Math.round(((Math.max(effectiveRpm, 750) - 750) / 4300) * 88 + 4)));

  const tpsVoltageV = !ecmPowered
    ? 0.0
    : tpsFaulty
      ? 0.12
      : r2(0.55 + (throttlePct / 100) * 3.9);

  const ectTempC = ectFaulty ? -40 : coolantTempC;
  const ectVoltageV = !ecmPowered
    ? 0.0
    : ectFaulty
      ? 4.98 // 5V pull-up open circuit
      : r2(Math.max(0.35, Math.min(4.6, 3.85 - (coolantTempC / 130) * 3.35)));

  const mafGramsPerSec =
    !canStartAndRun || effectiveRpm <= 0 || mafFaulty
      ? 0.0
      : r2(2.9 + (effectiveRpm / 1000) * 6.8);
  const mafVoltageV = !ecmPowered
    ? 0.0
    : mafFaulty
      ? 0.05
      : r2(Math.min(4.75, 0.95 + mafGramsPerSec * 0.072));

  const ckpHz = ckpFaulty || effectiveRpm <= 0 ? 0 : Math.round((effectiveRpm / 60) * 60);
  const ckpSignalVpp =
    ckpFaulty || effectiveRpm <= 0
      ? 0.0
      : r2(Math.min(12.2, 2.2 + (effectiveRpm / 1000) * 2.1));

  const injectorCoilOhm = injectorFaulty ? 9999 : 12.4;
  const injectorPulseMs =
    !canStartAndRun || effectiveRpm <= 0 || ckpFaulty || injectorFaulty
      ? 0.0
      : r2(2.6 + (throttlePct / 100) * 6.8 + (ectFaulty ? 1.8 : 0));

  const o2VoltageV = !ecmPowered
    ? 0.0
    : o2Faulty
      ? 0.45
      : !canStartAndRun || effectiveRpm <= 0
        ? 0.45
        : ectFaulty
          ? 0.84 // rich trim from -40°C ECT fault
          : 0.52;

  const busV = circuit.systemBusVoltageV;
  const injectorAvgV = injectorPulseMs > 0 ? r2(Math.max(0.2, busV - 0.85)) : ecmPowered ? r2(busV) : 0;

  const breakoutPins: BreakoutPinState[] = [
    {
      pin: 1,
      label: 'ECM B+ Main Relay',
      wireColor: 'RED/WHT',
      nodeId: 'IGN_RUN',
      componentId: 'ecm_ecu',
      voltageV: ecmPowered ? r2(busV) : 0.0,
      specText: '12.0–14.4V Key RUN',
      status: ecmPowered ? 'ok' : 'open',
    },
    {
      pin: 2,
      label: 'ECM Power Ground',
      wireColor: 'BRN/BLK',
      nodeId: 'CHASSIS_GND',
      componentId: 'ground_strap',
      voltageV: r2(circuit.chassisGroundOffsetV),
      specText: '< 0.15V drop to BAT(-)',
      status: circuit.chassisGroundOffsetV > 0.2 ? 'fault' : 'ok',
    },
    {
      pin: 3,
      label: '5V Sensor Reference',
      wireColor: 'ORG/BLK',
      nodeId: 'ECM_5V_REF',
      componentId: 'ecm_ecu',
      voltageV: ecm5vRefV,
      specText: '4.95–5.05V regulated',
      status: ecm5vRefV >= 4.9 ? 'ok' : 'fault',
    },
    {
      pin: 4,
      label: 'CKP Crank Signal (+)',
      wireColor: 'BLU/YEL',
      nodeId: 'CKP_SIG',
      componentId: 'ckp_sensor',
      voltageV: ckpFaulty ? 0.0 : r2(ckpSignalVpp / 2),
      specText: '2.5–12.0 Vpp AC crank/run',
      status: ckpFaulty ? 'fault' : effectiveRpm > 0 ? 'pulsing' : 'ok',
      signalId: 'ckp',
    },
    {
      pin: 5,
      label: 'CMP Cam Hall Signal',
      wireColor: 'GRN/WHT',
      nodeId: 'CMP_SIG',
      componentId: 'cmp_sensor',
      voltageV: cmpFaulty ? 0.0 : ecmPowered ? (effectiveRpm > 0 ? 2.5 : 5.0) : 0.0,
      specText: '0–5V square pulse',
      status: cmpFaulty ? 'fault' : effectiveRpm > 0 ? 'pulsing' : 'ok',
      signalId: 'cmp',
    },
    {
      pin: 6,
      label: 'MAF Airflow Signal',
      wireColor: 'YEL/GRN',
      nodeId: 'MAF_SIG',
      componentId: 'maf_sensor',
      voltageV: mafVoltageV,
      specText: '1.1–4.5V vs RPM load',
      status: mafFaulty ? 'fault' : 'ok',
    },
    {
      pin: 7,
      label: 'ECT Coolant Temp',
      wireColor: 'PNK/BLU',
      nodeId: 'ECT_SIG',
      componentId: 'ect_sensor',
      voltageV: ectVoltageV,
      specText: '0.5–3.8V NTC (4.98V = Open)',
      status: ectFaulty ? 'fault' : 'ok',
    },
    {
      pin: 8,
      label: 'TPS Throttle Pos',
      wireColor: 'VIO/WHT',
      nodeId: 'TPS_SIG',
      componentId: 'tps_throttle',
      voltageV: tpsVoltageV,
      specText: '0.55V idle -> 4.45V WOT',
      status: tpsFaulty ? 'fault' : 'ok',
      signalId: 'tps',
    },
    {
      pin: 9,
      label: 'O2 Lambda B1S1',
      wireColor: 'BLK/GRY',
      nodeId: 'O2_SIG',
      componentId: 'o2_sensor',
      voltageV: o2VoltageV,
      specText: '0.10–0.90V switching',
      status: o2Faulty ? 'fault' : effectiveRpm > 0 && canStartAndRun ? 'pulsing' : 'ok',
      signalId: 'o2_lambda',
    },
    {
      pin: 10,
      label: 'Fuel Pump Relay Out',
      wireColor: 'GRY/RED',
      nodeId: 'FUEL_PUMP_CTRL',
      componentId: 'fuel_pump',
      voltageV: !ecmPowered || fuelPumpFaulty ? 0.0 : r2(busV),
      specText: '12V + 3.8 bar rail pressure',
      status: fuelPumpFaulty ? 'fault' : ecmPowered ? 'ok' : 'open',
    },
    {
      pin: 11,
      label: 'Injector #1–4 Driver',
      wireColor: 'TAN/BLK',
      nodeId: 'INJ_PULSE',
      componentId: 'fuel_injectors',
      voltageV: injectorAvgV,
      specText: '12.4Ω coil / 2.8ms pulse',
      status: injectorFaulty ? 'fault' : injectorPulseMs > 0 ? 'pulsing' : 'ok',
      signalId: 'injector_1',
    },
    {
      pin: 12,
      label: 'Ign Coil #1 Trigger',
      wireColor: 'WHT/RED',
      nodeId: 'ECU_IGN_RAIL',
      componentId: 'ignition_coils',
      voltageV: ecmPowered ? r2(busV) : 0.0,
      specText: '0.6–1.2Ω primary / 5V trig',
      status: canStartAndRun && effectiveRpm > 0 ? 'pulsing' : ecmPowered ? 'ok' : 'open',
      signalId: 'ignition_1',
    },
  ];

  const emsFaultMsgs: string[] = [];
  if (fuelPumpFaulty) emsFaultMsgs.push('Electric Fuel Pump circuit open / 0.0 bar pressure (P0230)');
  if (ckpFaulty) emsFaultMsgs.push('CKP Crankshaft Position Sensor open / no RPM sync (P0335)');
  if (injectorFaulty) emsFaultMsgs.push('Cylinder 2 Fuel Injector open winding (P0202)');
  if (ectFaulty) emsFaultMsgs.push('ECT Sensor open circuit (-40°C / 4.98V P0118)');
  if (tpsFaulty) emsFaultMsgs.push('TPS Throttle Position Signal low/faulty (P0122)');
  if (cmpFaulty) emsFaultMsgs.push('CMP Camshaft Sensor unplugged / no Hall pulse');
  if (mafFaulty) emsFaultMsgs.push('MAF Sensor unplugged / 0.0 g/s');
  if (o2Faulty) emsFaultMsgs.push('O2 Lambda Sensor bias fixed at 0.45V');
  if (ecmUnplugged) emsFaultMsgs.push('ECM 32-pin harness connector unplugged');

  return {
    ecmPowered,
    ecm5vRefV,
    canStartAndRun,
    noStartReason,
    fuelRailPressureBar,
    fuelPumpCurrentA,
    fuelPumpFaulty,
    injectorCoilOhm,
    injectorPulseMs,
    injectorFaulty,
    ckpSignalVpp,
    ckpHz,
    ckpFaulty,
    cmpFaulty,
    mafGramsPerSec,
    mafVoltageV,
    ectTempC,
    ectVoltageV,
    ectFaulty,
    tpsPct: throttlePct,
    tpsVoltageV,
    tpsFaulty,
    o2VoltageV,
    breakoutPins,
    disconnectedConnectors: Array.from(disconnectedConnectors),
    hasActiveEmsFault: emsFaultMsgs.length > 0,
    activeFaultSummary: emsFaultMsgs[0] || 'All Engine Management sensors & actuators nominal',
  };
}

/**
 * Generates deterministic oscilloscope voltage samples (V vs t) over a window of `windowMs` ms
 * for any Electude Level 1 Engine Management signal.
 */
export function generateOscilloscopeSamples(params: {
  signalId: OscilloscopeSignalId;
  ems: EngineManagementState;
  circuit: CircuitState;
  rpm: number;
  windowMs: number;
  phaseTimeSec: number;
  sampleCount?: number;
}): number[] {
  const { signalId, ems, circuit, rpm, windowMs, phaseTimeSec, sampleCount = 240 } = params;
  const out: number[] = [];
  const effectiveRpm = ems.canStartAndRun ? rpm : circuit.keyState === 'CRANK' ? 260 : 0;

  for (let i = 0; i < sampleCount; i++) {
    const dtSec = (i / (sampleCount - 1)) * (windowMs / 1000);
    const t = phaseTimeSec + dtSec;

    if (signalId === 'ckp') {
      if (ems.ckpFaulty || effectiveRpm <= 0 || !ems.ecmPowered) {
        out.push(0);
      } else {
        const revHz = effectiveRpm / 60;
        const toothPhase = (t * revHz * 60) % 60;
        const amp = ems.ckpSignalVpp / 2;
        // 60-2 missing tooth trigger wheel
        if (toothPhase >= 58) {
          out.push(0);
        } else {
          out.push(r2(Math.sin(toothPhase * Math.PI * 2) * amp));
        }
      }
      continue;
    }

    if (signalId === 'cmp') {
      if (ems.cmpFaulty || !ems.ecmPowered) {
        out.push(0);
      } else if (effectiveRpm <= 0) {
        out.push(5.0);
      } else {
        const camHz = (effectiveRpm / 60) * 0.5;
        const cyc = (t * camHz * 4) % 1;
        out.push(cyc < 0.35 ? 5.0 : 0.0);
      }
      continue;
    }

    if (signalId === 'injector_1') {
      if (!ems.ecmPowered) {
        out.push(0);
      } else if (ems.injectorFaulty || ems.injectorPulseMs <= 0 || effectiveRpm <= 0) {
        out.push(ems.injectorFaulty ? 0 : r2(circuit.systemBusVoltageV));
      } else {
        const fireHz = (effectiveRpm / 60) * 0.5;
        const periodMs = 1000 / Math.max(1, fireHz);
        const posMs = ((t * 1000) % periodMs);
        const pw = ems.injectorPulseMs;
        if (posMs < pw) {
          out.push(0.2); // ECM grounds injector driver
        } else if (posMs < pw + 0.65) {
          out.push(48); // Inductive flyback voltage spike when solenoid releases
        } else {
          out.push(r2(circuit.systemBusVoltageV));
        }
      }
      continue;
    }

    if (signalId === 'ignition_1') {
      if (!ems.ecmPowered || effectiveRpm <= 0 || !ems.canStartAndRun) {
        out.push(0);
      } else {
        const fireHz = (effectiveRpm / 60) * 0.5;
        const periodMs = 1000 / Math.max(1, fireHz);
        const posMs = (t * 1000) % periodMs;
        if (posMs < 3.2) {
          out.push(5.0); // Dwell trigger high
        } else if (posMs < 3.8) {
          out.push(6.8); // Firing transient
        } else {
          out.push(0.0);
        }
      }
      continue;
    }

    if (signalId === 'tps') {
      out.push(ems.tpsVoltageV);
      continue;
    }

    if (signalId === 'o2_lambda') {
      if (!ems.ecmPowered) {
        out.push(0);
      } else if (!ems.canStartAndRun || effectiveRpm <= 0) {
        out.push(0.45);
      } else if (ems.ectFaulty) {
        out.push(0.84);
      } else {
        out.push(r2(0.48 + 0.38 * Math.sin(t * Math.PI * 2 * 1.4)));
      }
      continue;
    }

    // alt_ripple
    if (!circuit.engineRunning || effectiveRpm <= 0) {
      out.push(0);
    } else {
      const rippleV = circuit.alternatorRippleMv / 1000;
      out.push(r2(Math.sin(t * 280) * rippleV));
    }
  }
  return out;
}

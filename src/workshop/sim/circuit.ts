import type {
  CircuitNodeId,
  ComponentId,
  FaultScenarioId,
  IgnitionKeyState,
  MeasurementReading,
  MultimeterMode,
  ObdCodeDef,
  ObdFreezeFrame,
} from '../trades/types';

export interface CircuitFaultOverrides {
  weakBattery?: boolean;
  dischargedBattery?: boolean;
  highResistanceTerminal?: boolean;
  looseGround?: boolean;
  openMainFuse?: boolean;
  brokenWire?: boolean;
  starterCircuitFault?: boolean;
  alternatorUndercharging?: boolean;
  alternatorOvercharging?: boolean;
  chargingCircuitVoltageDrop?: boolean;
}

export interface CircuitInput {
  faultScenario: FaultScenarioId;
  keyState: IgnitionKeyState;
  engineRunning: boolean;
  rpm: number;
  accessoryLoadOn?: boolean;
  batterySocPct?: number;
  removedComponents: Set<ComponentId>;
  repairedComponents?: Set<ComponentId>;
  injectedFaults?: CircuitFaultOverrides;
  clearedDtcs?: boolean;
  coolantTempC?: number;
  oilPressurePsi?: number;
  fuelLevelPct?: number;
  disconnectedConnectors?: Set<ComponentId>;
  emsNodeOverrides?: Partial<Record<CircuitNodeId, number>>;
}

export interface WireSegmentState {
  id: string;
  label: string;
  from: CircuitNodeId;
  to: CircuitNodeId;
  resistanceOhm: number;
  currentA: number;
  voltageDropV: number;
  powerW: number;
  energized: boolean;
  openCircuit: boolean;
  faulted: boolean;
  componentId?: ComponentId;
}

export type CrankOutcome =
  | 'idle'
  | 'started'
  | 'slow_crank'
  | 'solenoid_chatter'
  | 'no_power';

export interface ActiveElectricalFaultFlags {
  weakBattery: boolean;
  dischargedBattery: boolean;
  highResistanceTerminal: boolean;
  looseGround: boolean;
  openMainFuse: boolean;
  brokenWire: boolean;
  starterCircuitFault: boolean;
  alternatorUndercharging: boolean;
  alternatorOvercharging: boolean;
  chargingCircuitVoltageDrop: boolean;
  batteryDisconnected: boolean;
  batteryRemoved: boolean;
}

export interface CircuitState {
  keyState: IgnitionKeyState;
  engineRunning: boolean;
  rpm: number;
  coolantTempC: number;
  oilPressurePsi: number;
  fuelLevelPct: number;
  batterySocPct: number;
  batteryOcv: number;
  batteryInternalResistanceOhm: number;
  batteryTerminalVoltageV: number;
  systemBusVoltageV: number;
  chassisGroundOffsetV: number;
  alternatorTargetV: number;
  alternatorOutputV: number;
  alternatorRippleMv: number;
  alternatorCurrentA: number;
  batteryCurrentA: number; // + discharging, - charging
  starterCurrentA: number;
  accessoryCurrentA: number;
  ecuCurrentA: number;
  parasiticCurrentA: number;
  totalLoadCurrentA: number;
  totalLoadPowerW: number;
  crankOutcome: CrankOutcome;
  canCrank: boolean;
  mainFuseIntact: boolean;
  fusibleLinkIntact: boolean;
  starterRelayClosed: boolean;
  accessoryLoadOn: boolean;
  nodeVoltages: Record<CircuitNodeId, number>;
  wires: WireSegmentState[];
  activeFaults: ActiveElectricalFaultFlags;
  hasActiveElectricalFault: boolean;
  warningLights: Array<'check_engine' | 'battery' | 'oil' | 'coolant_temp' | 'brake_abs'>;
  dtcCodes: ObdCodeDef[];
  freezeFrames: ObdFreezeFrame[];
}

export const CIRCUIT_NODE_LABELS: Record<CircuitNodeId, { label: string; componentId: ComponentId }> = {
  BAT_POS: { label: 'Battery Positive Post (+)', componentId: 'battery_pos' },
  BAT_NEG: { label: 'Battery Negative Post (-)', componentId: 'battery_neg' },
  CHASSIS_GND: { label: 'Chassis / Engine Ground (GND)', componentId: 'ground_strap' },
  FUSIBLE_LINK_OUT: { label: 'Fusible Link Output (80A)', componentId: 'fusible_link' },
  MAIN_FUSE_IN: { label: 'Main Fuse Input (40A)', componentId: 'main_fuse' },
  MAIN_FUSE_OUT: { label: 'Main Fuse Output (IGN Feed)', componentId: 'main_fuse' },
  IGN_ACC: { label: 'Ignition Switch ACC Terminal', componentId: 'ignition_switch' },
  IGN_RUN: { label: 'Ignition Switch RUN (IG1) Terminal', componentId: 'ignition_switch' },
  IGN_START: { label: 'Ignition Switch START (ST) Terminal', componentId: 'ignition_switch' },
  STARTER_RELAY_OUT: { label: 'Starter Relay Output (Pin 87)', componentId: 'starter_relay' },
  STARTER_B: { label: 'Starter Motor B+ Stud', componentId: 'starter_motor' },
  ALT_B_PLUS: { label: 'Alternator B+ Output Stud', componentId: 'alternator' },
  ECU_IGN_RAIL: { label: 'ECU & Ignition Coil 12V Rail', componentId: 'ignition_coils' },
  OBD_PIN16: { label: 'OBD-II DLC Pin 16 (+12V)', componentId: 'obd_port' },
  ACCESSORY_BUS: { label: 'Accessory Load Bus (Blower/Lamps)', componentId: 'dashboard' },
  ECM_5V_REF: { label: 'ECM 5.00V Sensor Reference (Pin 3)', componentId: 'ecm_ecu' },
  FUEL_PUMP_CTRL: { label: 'Fuel Pump Relay Out (Pin 10)', componentId: 'fuel_pump' },
  INJ_PULSE: { label: 'Fuel Injector #1 Driver (Pin 11)', componentId: 'fuel_injectors' },
  CKP_SIG: { label: 'CKP Crankshaft Signal (Pin 4)', componentId: 'ckp_sensor' },
  CMP_SIG: { label: 'CMP Camshaft Hall Signal (Pin 5)', componentId: 'cmp_sensor' },
  MAF_SIG: { label: 'MAF Airflow Signal (Pin 6)', componentId: 'maf_sensor' },
  ECT_SIG: { label: 'ECT Coolant Temp Signal (Pin 7)', componentId: 'ect_sensor' },
  TPS_SIG: { label: 'TPS Throttle Signal (Pin 8)', componentId: 'tps_throttle' },
  O2_SIG: { label: 'O2 Lambda Signal (Pin 9)', componentId: 'o2_sensor' },
};

export const COMPONENT_TO_DEFAULT_NODES: Partial<
  Record<ComponentId, { red: CircuitNodeId; black: CircuitNodeId }>
> = {
  battery: { red: 'BAT_POS', black: 'BAT_NEG' },
  battery_pos: { red: 'BAT_POS', black: 'MAIN_FUSE_IN' },
  battery_neg: { red: 'CHASSIS_GND', black: 'BAT_NEG' },
  ground_strap: { red: 'CHASSIS_GND', black: 'BAT_NEG' },
  fusible_link: { red: 'FUSIBLE_LINK_OUT', black: 'CHASSIS_GND' },
  main_fuse: { red: 'MAIN_FUSE_OUT', black: 'CHASSIS_GND' },
  ignition_switch: { red: 'IGN_RUN', black: 'CHASSIS_GND' },
  starter_relay: { red: 'STARTER_RELAY_OUT', black: 'CHASSIS_GND' },
  starter_motor: { red: 'STARTER_B', black: 'CHASSIS_GND' },
  alternator: { red: 'ALT_B_PLUS', black: 'CHASSIS_GND' },
  voltage_regulator: { red: 'ALT_B_PLUS', black: 'IGN_RUN' },
  ignition_coils: { red: 'ECU_IGN_RAIL', black: 'CHASSIS_GND' },
  spark_plugs: { red: 'ECU_IGN_RAIL', black: 'CHASSIS_GND' },
  obd_port: { red: 'OBD_PIN16', black: 'CHASSIS_GND' },
  dashboard: { red: 'IGN_RUN', black: 'CHASSIS_GND' },
  thermostat_housing: { red: 'ECU_IGN_RAIL', black: 'CHASSIS_GND' },
  radiator: { red: 'ECU_IGN_RAIL', black: 'CHASSIS_GND' },
  ecm_ecu: { red: 'ECM_5V_REF', black: 'CHASSIS_GND' },
  fuel_pump: { red: 'FUEL_PUMP_CTRL', black: 'CHASSIS_GND' },
  fuel_injectors: { red: 'INJ_PULSE', black: 'CHASSIS_GND' },
  ckp_sensor: { red: 'CKP_SIG', black: 'CHASSIS_GND' },
  cmp_sensor: { red: 'CMP_SIG', black: 'CHASSIS_GND' },
  maf_sensor: { red: 'MAF_SIG', black: 'CHASSIS_GND' },
  ect_sensor: { red: 'ECT_SIG', black: 'CHASSIS_GND' },
  tps_throttle: { red: 'TPS_SIG', black: 'CHASSIS_GND' },
  o2_sensor: { red: 'O2_SIG', black: 'CHASSIS_GND' },
};

export const ELECTRICAL_COMPONENT_CONNECTIONS: Partial<Record<ComponentId, CircuitNodeId[]>> = {
  battery: ['BAT_POS', 'BAT_NEG'],
  battery_pos: ['BAT_POS', 'MAIN_FUSE_IN', 'FUSIBLE_LINK_OUT'],
  battery_neg: ['BAT_NEG', 'CHASSIS_GND'],
  ground_strap: ['CHASSIS_GND', 'BAT_NEG'],
  fusible_link: ['BAT_POS', 'FUSIBLE_LINK_OUT', 'ALT_B_PLUS', 'STARTER_B'],
  main_fuse: ['MAIN_FUSE_IN', 'MAIN_FUSE_OUT', 'OBD_PIN16'],
  ignition_switch: ['MAIN_FUSE_OUT', 'IGN_ACC', 'IGN_RUN', 'IGN_START'],
  starter_relay: ['IGN_START', 'STARTER_RELAY_OUT', 'STARTER_B'],
  starter_motor: ['STARTER_B', 'CHASSIS_GND'],
  alternator: ['ALT_B_PLUS', 'CHASSIS_GND'],
  voltage_regulator: ['ALT_B_PLUS', 'IGN_RUN'],
  ignition_coils: ['ECU_IGN_RAIL', 'CHASSIS_GND'],
  obd_port: ['OBD_PIN16', 'CHASSIS_GND'],
  dashboard: ['IGN_RUN', 'ACCESSORY_BUS', 'CHASSIS_GND'],
  ecm_ecu: ['IGN_RUN', 'ECM_5V_REF', 'CHASSIS_GND'],
  fuel_pump: ['FUEL_PUMP_CTRL', 'CHASSIS_GND'],
  fuel_injectors: ['INJ_PULSE', 'ECU_IGN_RAIL'],
  ckp_sensor: ['CKP_SIG', 'CHASSIS_GND'],
  cmp_sensor: ['CMP_SIG', 'ECM_5V_REF'],
  maf_sensor: ['MAF_SIG', 'ECM_5V_REF'],
  ect_sensor: ['ECT_SIG', 'ECM_5V_REF'],
  tps_throttle: ['TPS_SIG', 'ECM_5V_REF'],
  o2_sensor: ['O2_SIG', 'CHASSIS_GND'],
};

/**
 * Piecewise-linear lead-acid / AGM 12V battery Open-Circuit Voltage vs State of Charge (%)
 */
export function computeBatteryOcv(socPct: number): number {
  const s = Math.max(0, Math.min(100, socPct));
  const curve: Array<[number, number]> = [
    [0, 10.8],
    [15, 11.45],
    [25, 11.88],
    [50, 12.22],
    [75, 12.45],
    [100, 12.68],
  ];
  for (let i = 0; i < curve.length - 1; i++) {
    const [s0, v0] = curve[i];
    const [s1, v1] = curve[i + 1];
    if (s >= s0 && s <= s1) {
      const t = (s - s0) / (s1 - s0);
      return Number((v0 + (v1 - v0) * t).toFixed(3));
    }
  }
  return 12.68;
}

function getDefaultSocForScenario(scenario: FaultScenarioId): number {
  if (scenario === 'discharged_battery') return 15;
  if (scenario === 'weak_battery_p0562') return 42;
  if (scenario === 'alternator_undercharging') return 62;
  return 94;
}

function resolveFaultFlags(input: CircuitInput): ActiveElectricalFaultFlags {
  const repaired = input.repairedComponents || new Set<ComponentId>();
  const ov = input.injectedFaults || {};
  const sc = input.faultScenario;

  const batteryFixed = repaired.has('battery');
  const posFixed = repaired.has('battery_pos');
  const negFixed = repaired.has('battery_neg') || repaired.has('ground_strap');
  const fuseFixed = repaired.has('main_fuse');
  const starterFixed = repaired.has('starter_relay') || repaired.has('starter_motor');
  const altFixed = repaired.has('alternator') || repaired.has('voltage_regulator');
  const wireFixed = repaired.has('fusible_link') || repaired.has('alternator');

  return {
    weakBattery: (ov.weakBattery ?? sc === 'weak_battery_p0562') && !batteryFixed,
    dischargedBattery: (ov.dischargedBattery ?? sc === 'discharged_battery') && !batteryFixed,
    highResistanceTerminal:
      (ov.highResistanceTerminal ?? sc === 'high_resistance_terminal') && !posFixed,
    looseGround: (ov.looseGround ?? sc === 'loose_ground') && !negFixed,
    openMainFuse: (ov.openMainFuse ?? sc === 'open_fuse') && !fuseFixed,
    brokenWire: (ov.brokenWire ?? sc === 'broken_wire') && !starterFixed,
    starterCircuitFault:
      (ov.starterCircuitFault ?? sc === 'starter_circuit_fault') && !starterFixed,
    alternatorUndercharging:
      (ov.alternatorUndercharging ?? sc === 'alternator_undercharging') && !altFixed,
    alternatorOvercharging:
      (ov.alternatorOvercharging ?? sc === 'alternator_overcharging') && !altFixed,
    chargingCircuitVoltageDrop:
      (ov.chargingCircuitVoltageDrop ?? sc === 'charging_circuit_voltage_drop') && !wireFixed,
    batteryDisconnected:
      input.removedComponents.has('battery_neg') ||
      input.removedComponents.has('battery_pos') ||
      input.removedComponents.has('ground_strap'),
    batteryRemoved: input.removedComponents.has('battery'),
  };
}

/**
 * Deterministic physics-based DC automotive electrical network solver.
 * Computes exact node voltages (relative to BAT_NEG = 0V), branch currents,
 * terminal voltage drops, alternator charging current, cranking sag, and DTCs.
 */
export function solveElectricalCircuit(input: CircuitInput): CircuitState {
  const flags = resolveFaultFlags(input);
  const removed = input.removedComponents;

  // Enforce physical impossibility rule: engine cannot run if key is OFF/ACC,
  // battery/ECU rail is unpowered, or ignition coils are removed.
  const canSustainRunKey = input.keyState === 'RUN' || input.keyState === 'CRANK';
  const mainFuseIntact = !flags.openMainFuse && !removed.has('main_fuse');
  const fusibleLinkIntact = !removed.has('fusible_link');
  const negConnected = !removed.has('battery_neg') && !removed.has('ground_strap');
  const posConnected = !removed.has('battery_pos') && !flags.batteryRemoved;

  // Battery parameters
  const socPct =
    input.batterySocPct !== undefined
      ? Math.max(0, Math.min(100, input.batterySocPct))
      : flags.dischargedBattery
        ? 15
        : flags.weakBattery
          ? 42
          : getDefaultSocForScenario(input.faultScenario);

  const batteryOcv = flags.batteryRemoved ? 0 : computeBatteryOcv(socPct);
  const batteryInternalResistanceOhm = flags.dischargedBattery
    ? 0.065
    : flags.weakBattery
      ? 0.048
      : 0.008;

  // Contact / harness / ground resistances
  const rNegClamp = negConnected ? (flags.looseGround ? 0.30 : 0.004) : 1e9;
  const rPosClamp = posConnected ? (flags.highResistanceTerminal ? 0.28 : 0.003) : 1e9;
  const rMainFuse = mainFuseIntact ? 0.004 : 1e9;
  const rFusibleLink = fusibleLinkIntact ? 0.005 : 1e9;
  const rAltCable = flags.chargingCircuitVoltageDrop ? 0.22 : 0.006;

  const isBatteryPathClosed = posConnected && negConnected;

  // Effective engine running state respects key position and ignition supply
  const effectiveEngineRunning =
    Boolean(input.engineRunning) &&
    canSustainRunKey &&
    isBatteryPathClosed &&
    mainFuseIntact &&
    !removed.has('ignition_coils') &&
    !removed.has('spark_plugs');

  const effectiveRpm = effectiveEngineRunning
    ? Math.max(400, input.rpm > 0 ? input.rpm : input.faultScenario === 'misfire_p0301' ? 680 : 800)
    : input.keyState === 'CRANK' && isBatteryPathClosed && mainFuseIntact && !flags.brokenWire && !flags.starterCircuitFault
      ? 240
      : 0;

  // Alternator ONLY generates voltage when engine is physically spinning (rpm > 0 && engineRunning)
  const alternatorInstalled =
    !removed.has('alternator') && !removed.has('voltage_regulator');
  let alternatorTargetV = 0;
  let alternatorRippleMv = 0;

  if (effectiveEngineRunning && effectiveRpm > 0 && alternatorInstalled) {
    const rpmGain = Math.max(0, Math.min(1, (effectiveRpm - 700) / 1800));
    if (flags.alternatorOvercharging) {
      alternatorTargetV = 16.05;
      alternatorRippleMv = 420;
    } else if (flags.alternatorUndercharging) {
      alternatorTargetV = 12.15;
      alternatorRippleMv = 110;
    } else if (flags.chargingCircuitVoltageDrop) {
      alternatorTargetV = 14.42;
      alternatorRippleMv = 75;
    } else {
      alternatorTargetV = Number((14.18 + 0.18 * rpmGain).toFixed(2));
      alternatorRippleMv = 55;
    }
  }

  // Switched load conductances referenced to CHASSIS_GND
  const accessoryLoadOn = Boolean(input.accessoryLoadOn);
  const accPowered =
    (input.keyState === 'ACC' || input.keyState === 'RUN') && mainFuseIntact;
  const runPowered =
    (input.keyState === 'RUN' || input.keyState === 'CRANK') && mainFuseIntact;
  const startSwitchClosed = input.keyState === 'CRANK' && mainFuseIntact;

  // Starter solenoid/motor path
  const starterRelayControlIntact =
    startSwitchClosed &&
    !flags.brokenWire &&
    !removed.has('starter_relay') &&
    !removed.has('ignition_switch');
  const starterMotorIntact =
    starterRelayControlIntact &&
    !flags.starterCircuitFault &&
    !removed.has('starter_motor') &&
    fusibleLinkIntact;

  // Equivalent DC conductances (Siemens = 1 / Ohm)
  const gParasitic = mainFuseIntact ? 1 / 420 : 0; // ~0.03A keep-alive
  const gAcc = accPowered ? (accessoryLoadOn ? 1 / 1.0 : 1 / 24) : 0; // 12A load or 0.5A standby
  const gEcu = runPowered
    ? 1 / (removed.has('ignition_coils') ? 6.0 : 2.4)
    : 0; // ~5A ECU + ignition coils
  const gRelayCoil = starterRelayControlIntact ? 1 / 68 : 0; // ~0.18A relay coil
  const gStarterMotor = starterMotorIntact ? 1 / 0.048 : 0; // ~180–230A starter draw

  // Battery charge-acceptance polarization impedance (higher near full SoC) vs discharge R_int
  const batteryChargeAcceptanceOhm = Math.max(
    batteryInternalResistanceOhm,
    0.045 + (socPct / 100) * 0.05
  );

  // Coupled nodal solver: solve V_gnd and V_bus (upstream of loads, downstream of R_bat_total)
  // Using BAT_NEG = 0V reference:
  let vBatPos = 0;
  let vChassisGnd = 0;
  let vMainIn = 0;
  let vMainOut = 0;
  let vAltBPlus = 0;
  let vFusibleOut = 0;
  let vStarterB = 0;
  let iBat = 0;
  let iAlt = 0;
  let iStarter = 0;
  let iAcc = 0;
  let iEcu = 0;
  let iParasitic = 0;

  if (isBatteryPathClosed) {
    // Conductance of the ground return path (CHASSIS_GND to BAT_NEG)
    const gGnd = 1 / rNegClamp;

    // Positive main distribution conductance from BAT_POS to MAIN_FUSE_OUT
    const rMainPath = rPosClamp + rMainFuse;
    const gMainPath = rMainPath < 1e7 ? 1 / rMainPath : 0;

    // Fusible link + starter heavy feed path
    const rHeavyFeed = rPosClamp * 0.65 + rFusibleLink;
    const gHeavyFeed = rHeavyFeed < 1e7 ? 1 / rHeavyFeed : 0;

    vBatPos = batteryOcv;
    vMainOut = mainFuseIntact ? batteryOcv : 0;
    vStarterB = starterMotorIntact ? batteryOcv : 0;
    vAltBPlus = effectiveEngineRunning ? alternatorTargetV : vBatPos;
    vChassisGnd = 0;

    const rAltPath = rAltCable + (fusibleLinkIntact ? 0.004 : 1e9);
    const gAltPath = alternatorInstalled && effectiveEngineRunning && rAltPath < 1e7 ? 1 / rAltPath : 0;
    const gAltInternal = alternatorInstalled && effectiveEngineRunning ? 1 / 0.004 : 0;

    for (let iter = 0; iter < 50; iter++) {
      // 1. Load currents referenced to CHASSIS_GND
      const iMainLoads =
        (gParasitic + gAcc + gEcu + gRelayCoil) * Math.max(0, vMainOut - vChassisGnd);
      const iStarterLoad = gStarterMotor * Math.max(0, vStarterB - vChassisGnd);

      // 2. Alternator output node (referenced to CHASSIS_GND)
      if (gAltInternal > 0) {
        const altNoLoadV = vChassisGnd + alternatorTargetV;
        const candidateAltV =
          (gAltInternal * altNoLoadV + gAltPath * vBatPos) / (gAltInternal + gAltPath);
        if (candidateAltV > vBatPos) {
          vAltBPlus = candidateAltV;
          iAlt = Math.min(110, (vAltBPlus - vBatPos) * gAltPath);
        } else {
          vAltBPlus = Math.max(vBatPos, altNoLoadV);
          iAlt = 0;
        }
      } else {
        iAlt = 0;
        vAltBPlus = vBatPos;
      }

      // 3. KCL at BAT_POS: I_bat + I_alt = iMainLoads + iStarterLoad
      const totalLoads = iMainLoads + iStarterLoad;
      iBat = totalLoads - iAlt;

      const rEffectiveBat = iBat < 0 ? batteryChargeAcceptanceOhm : batteryInternalResistanceOhm;
      const nextVBatPos = batteryOcv - iBat * rEffectiveBat;
      const nextVGnd = totalLoads / gGnd;

      const nextVMainOut =
        gMainPath > 0
          ? (gMainPath * nextVBatPos + (gParasitic + gAcc + gEcu + gRelayCoil) * nextVGnd) /
            (gMainPath + gParasitic + gAcc + gEcu + gRelayCoil)
          : nextVGnd;

      const nextVStarterB =
        starterMotorIntact && gHeavyFeed > 0
          ? (gHeavyFeed * nextVBatPos + gStarterMotor * nextVGnd) / (gHeavyFeed + gStarterMotor)
          : nextVBatPos;

      // Damped update for guaranteed unconditional numerical stability even with high R_fault
      vBatPos = vBatPos * 0.45 + nextVBatPos * 0.55;
      vChassisGnd = vChassisGnd * 0.45 + nextVGnd * 0.55;
      vMainOut = vMainOut * 0.45 + nextVMainOut * 0.55;
      vStarterB = vStarterB * 0.45 + nextVStarterB * 0.55;
    }

    const vBusOverGnd = Math.max(0, vMainOut - vChassisGnd);
    iParasitic = gParasitic * vBusOverGnd;
    iAcc = gAcc * vBusOverGnd;
    iEcu = gEcu * vBusOverGnd;
    const iRelay = gRelayCoil * vBusOverGnd;
    iStarter = gStarterMotor * Math.max(0, vStarterB - vChassisGnd);

    const iMainBranch = iParasitic + iAcc + iEcu + iRelay;
    vMainIn = posConnected ? Math.max(vChassisGnd, vBatPos - iMainBranch * rPosClamp) : vChassisGnd;
    vFusibleOut = fusibleLinkIntact ? Math.max(vChassisGnd, vBatPos - iStarter * 0.005) : vChassisGnd;

    // Keep starter B node at 0V when starter relay is open (no crank)
    if (!starterMotorIntact) {
      vStarterB = vChassisGnd;
      iStarter = 0;
    }

    // When charging with alternator stopped, ALT_B_PLUS connects through fusible link & B+ cable to BAT_POS
    if (!effectiveEngineRunning) {
      vAltBPlus = fusibleLinkIntact && posConnected ? vBatPos : vChassisGnd;
    }
  } else if (posConnected && !negConnected) {
    // Negative clamp removed: BAT_POS still sits at +OCV relative to BAT_NEG,
    // while CHASSIS_GND floats with no return path (0V difference across loads!).
    vBatPos = batteryOcv;
    vChassisGnd = batteryOcv; // Floating chassis! Difference BAT_POS -> CHASSIS_GND = 0V!
    vMainIn = mainFuseIntact ? batteryOcv : batteryOcv;
    vMainOut = batteryOcv;
    vFusibleOut = batteryOcv;
    vAltBPlus = batteryOcv;
    vStarterB = batteryOcv;
  }

  // Round helper for crisp deterministic digital readings
  const r2 = (n: number) => Number(n.toFixed(2));

  // If negative terminal is disconnected, components referenced to chassis ground see 0.00V potential difference
  const vBatRelative = posConnected && negConnected ? r2(vBatPos - 0) : posConnected ? r2(batteryOcv) : 0;
  const vSysBus = isBatteryPathClosed && mainFuseIntact ? r2(Math.max(0, vMainOut - vChassisGnd)) : 0;

  // Determine Crank Outcome
  let crankOutcome: CrankOutcome = 'idle';
  let canCrank = false;
  if (input.keyState === 'CRANK') {
    const starterAvailableV = isBatteryPathClosed ? Math.max(0, vStarterB - vChassisGnd) : 0;
    if (!isBatteryPathClosed || !mainFuseIntact || flags.brokenWire || flags.starterCircuitFault || !starterMotorIntact) {
      crankOutcome = 'no_power';
    } else if (starterAvailableV >= 9.0) {
      crankOutcome = 'started';
      canCrank = true;
    } else if (starterAvailableV >= 7.2) {
      crankOutcome = 'slow_crank';
    } else {
      crankOutcome = 'solenoid_chatter';
    }
  } else if (
    isBatteryPathClosed &&
    mainFuseIntact &&
    !flags.brokenWire &&
    !flags.starterCircuitFault &&
    !flags.dischargedBattery &&
    !flags.highResistanceTerminal &&
    !flags.looseGround &&
    batteryOcv >= 11.9
  ) {
    canCrank = true;
  }

  // Build Node Voltages map (referenced to BAT_NEG = 0.00V)
  const nodeVoltages: Record<CircuitNodeId, number> = {
    BAT_NEG: 0,
    BAT_POS: r2(vBatPos),
    CHASSIS_GND: r2(vChassisGnd),
    FUSIBLE_LINK_OUT: r2(fusibleLinkIntact && posConnected ? (negConnected ? vFusibleOut : batteryOcv) : 0),
    MAIN_FUSE_IN: r2(posConnected ? (negConnected ? vMainIn : batteryOcv) : 0),
    MAIN_FUSE_OUT: r2(mainFuseIntact && posConnected ? (negConnected ? vMainOut : batteryOcv) : 0),
    IGN_ACC: r2(accPowered && isBatteryPathClosed ? vMainOut : negConnected ? vChassisGnd : batteryOcv),
    IGN_RUN: r2(runPowered && isBatteryPathClosed ? vMainOut : negConnected ? vChassisGnd : batteryOcv),
    IGN_START: r2(
      startSwitchClosed && !flags.brokenWire && isBatteryPathClosed
        ? vMainOut
        : negConnected
          ? vChassisGnd
          : batteryOcv
    ),
    STARTER_RELAY_OUT: r2(
      starterMotorIntact && isBatteryPathClosed ? vMainOut : negConnected ? vChassisGnd : batteryOcv
    ),
    STARTER_B: r2(starterMotorIntact && isBatteryPathClosed ? vStarterB : vChassisGnd),
    ALT_B_PLUS: r2(
      effectiveEngineRunning && alternatorInstalled && isBatteryPathClosed
        ? vAltBPlus
        : fusibleLinkIntact && posConnected
          ? isBatteryPathClosed
            ? vBatPos
            : batteryOcv
          : vChassisGnd
    ),
    ECU_IGN_RAIL: r2(runPowered && isBatteryPathClosed && !removed.has('ignition_coils') ? vMainOut : vChassisGnd),
    OBD_PIN16: r2(mainFuseIntact && posConnected ? (negConnected ? vMainOut : batteryOcv) : 0),
    ACCESSORY_BUS: r2(accPowered && isBatteryPathClosed ? vMainOut : vChassisGnd),
    ECM_5V_REF:
      input.emsNodeOverrides?.ECM_5V_REF ??
      r2(runPowered && isBatteryPathClosed && !input.disconnectedConnectors?.has('ecm_ecu') ? 5.0 : 0),
    FUEL_PUMP_CTRL:
      input.emsNodeOverrides?.FUEL_PUMP_CTRL ??
      r2(
        runPowered &&
          isBatteryPathClosed &&
          !(input.faultScenario === 'fuel_pump_no_start' && !input.repairedComponents?.has('fuel_pump')) &&
          !input.disconnectedConnectors?.has('fuel_pump')
          ? vMainOut
          : 0
      ),
    INJ_PULSE:
      input.emsNodeOverrides?.INJ_PULSE ??
      r2(
        runPowered &&
          isBatteryPathClosed &&
          !(input.faultScenario === 'injector_open_misfire' && !input.repairedComponents?.has('fuel_injectors')) &&
          !input.disconnectedConnectors?.has('fuel_injectors')
          ? vMainOut
          : 0
      ),
    CKP_SIG:
      input.emsNodeOverrides?.CKP_SIG ??
      r2(
        effectiveEngineRunning &&
          !(input.faultScenario === 'ckp_sensor_no_start' && !input.repairedComponents?.has('ckp_sensor')) &&
          !input.disconnectedConnectors?.has('ckp_sensor')
          ? 2.4
          : 0
      ),
    CMP_SIG:
      input.emsNodeOverrides?.CMP_SIG ??
      r2(runPowered && isBatteryPathClosed && !input.disconnectedConnectors?.has('cmp_sensor') ? 2.5 : 0),
    MAF_SIG:
      input.emsNodeOverrides?.MAF_SIG ??
      r2(runPowered && isBatteryPathClosed && !input.disconnectedConnectors?.has('maf_sensor') ? (effectiveEngineRunning ? 1.25 : 0.95) : 0),
    ECT_SIG:
      input.emsNodeOverrides?.ECT_SIG ??
      r2(
        runPowered && isBatteryPathClosed
          ? (input.faultScenario === 'ect_sensor_open' && !input.repairedComponents?.has('ect_sensor')) ||
            input.disconnectedConnectors?.has('ect_sensor')
            ? 4.98
            : 2.15
          : 0
      ),
    TPS_SIG:
      input.emsNodeOverrides?.TPS_SIG ??
      r2(
        runPowered && isBatteryPathClosed
          ? (input.faultScenario === 'tps_signal_fault' && !input.repairedComponents?.has('tps_throttle')) ||
            input.disconnectedConnectors?.has('tps_throttle')
            ? 0.12
            : 0.58
          : 0
      ),
    O2_SIG:
      input.emsNodeOverrides?.O2_SIG ??
      r2(runPowered && isBatteryPathClosed && !input.disconnectedConnectors?.has('o2_sensor') ? 0.52 : 0),
  };

  // Wire Segments with exact Ohm's Law drop & power
  const totalLoadCurrentA = r2(iParasitic + iAcc + iEcu + iStarter);
  const altNetCurrent = r2(iAlt);
  const mainFeedCurrent = r2(iParasitic + iAcc + iEcu);

  const wires: WireSegmentState[] = [
    {
      id: 'w_neg_ground',
      label: 'Battery (-) Ground Strap',
      from: 'BAT_NEG',
      to: 'CHASSIS_GND',
      resistanceOhm: negConnected ? rNegClamp : Infinity,
      currentA: isBatteryPathClosed ? totalLoadCurrentA : 0,
      voltageDropV: isBatteryPathClosed ? r2(vChassisGnd) : 0,
      powerW: isBatteryPathClosed ? r2(vChassisGnd * totalLoadCurrentA) : 0,
      energized: isBatteryPathClosed && totalLoadCurrentA > 0.01,
      openCircuit: !negConnected,
      faulted: flags.looseGround || !negConnected,
      componentId: 'ground_strap',
    },
    {
      id: 'w_pos_main',
      label: 'Battery (+) to Main Fuse Bus',
      from: 'BAT_POS',
      to: 'MAIN_FUSE_IN',
      resistanceOhm: posConnected ? rPosClamp : Infinity,
      currentA: isBatteryPathClosed ? mainFeedCurrent : 0,
      voltageDropV: isBatteryPathClosed ? r2(Math.max(0, vBatPos - vMainIn)) : 0,
      powerW: isBatteryPathClosed ? r2(Math.max(0, vBatPos - vMainIn) * mainFeedCurrent) : 0,
      energized: posConnected && mainFuseIntact,
      openCircuit: !posConnected,
      faulted: flags.highResistanceTerminal || !posConnected,
      componentId: 'battery_pos',
    },
    {
      id: 'w_main_fuse',
      label: '40A Main Fuse Link',
      from: 'MAIN_FUSE_IN',
      to: 'MAIN_FUSE_OUT',
      resistanceOhm: mainFuseIntact ? rMainFuse : Infinity,
      currentA: isBatteryPathClosed && mainFuseIntact ? mainFeedCurrent : 0,
      voltageDropV: isBatteryPathClosed && mainFuseIntact ? r2(Math.max(0, vMainIn - vMainOut)) : 0,
      powerW: 0,
      energized: posConnected && mainFuseIntact,
      openCircuit: !mainFuseIntact,
      faulted: !mainFuseIntact,
      componentId: 'main_fuse',
    },
    {
      id: 'w_ign_switch',
      label: 'Ignition Switch (RUN/START)',
      from: 'MAIN_FUSE_OUT',
      to: input.keyState === 'CRANK' ? 'IGN_START' : 'IGN_RUN',
      resistanceOhm: canSustainRunKey ? 0.01 : Infinity,
      currentA: runPowered && isBatteryPathClosed ? r2(iEcu) : 0,
      voltageDropV: runPowered && isBatteryPathClosed ? r2(0.01 * iEcu) : 0,
      powerW: runPowered && isBatteryPathClosed ? r2(0.01 * iEcu * iEcu) : 0,
      energized: runPowered && isBatteryPathClosed,
      openCircuit: !canSustainRunKey || !mainFuseIntact,
      faulted: false,
      componentId: 'ignition_switch',
    },
    {
      id: 'w_starter_ctrl',
      label: 'Starter Relay & Solenoid Wire',
      from: 'IGN_START',
      to: 'STARTER_B',
      resistanceOhm: starterMotorIntact ? 0.02 : Infinity,
      currentA: r2(iStarter),
      voltageDropV: starterMotorIntact && isBatteryPathClosed ? r2(Math.max(0, vBatPos - vStarterB)) : 0,
      powerW: starterMotorIntact && isBatteryPathClosed ? r2(vStarterB * iStarter) : 0,
      energized: starterMotorIntact && isBatteryPathClosed,
      openCircuit: flags.brokenWire || flags.starterCircuitFault || !starterMotorIntact,
      faulted: flags.brokenWire || flags.starterCircuitFault,
      componentId: 'starter_relay',
    },
    {
      id: 'w_alt_b_plus',
      label: 'Alternator B+ Charging Cable',
      from: 'ALT_B_PLUS',
      to: 'BAT_POS',
      resistanceOhm: fusibleLinkIntact ? rAltCable : Infinity,
      currentA: altNetCurrent,
      voltageDropV:
        effectiveEngineRunning && isBatteryPathClosed && altNetCurrent > 0
          ? r2(Math.max(0, vAltBPlus - vBatPos))
          : 0,
      powerW:
        effectiveEngineRunning && isBatteryPathClosed
          ? r2(Math.max(0, vAltBPlus - vBatPos) * altNetCurrent)
          : 0,
      energized: effectiveEngineRunning && alternatorInstalled && isBatteryPathClosed,
      openCircuit: !fusibleLinkIntact || !alternatorInstalled,
      faulted:
        flags.chargingCircuitVoltageDrop ||
        flags.alternatorUndercharging ||
        flags.alternatorOvercharging,
      componentId: 'alternator',
    },
  ];

  // Fault detection & OBD-II DTC generation
  const hasActiveElectricalFault =
    flags.weakBattery ||
    flags.dischargedBattery ||
    flags.highResistanceTerminal ||
    flags.looseGround ||
    flags.openMainFuse ||
    flags.brokenWire ||
    flags.starterCircuitFault ||
    flags.alternatorUndercharging ||
    flags.alternatorOvercharging ||
    flags.chargingCircuitVoltageDrop ||
    flags.batteryDisconnected ||
    flags.batteryRemoved;

  const warningLights: CircuitState['warningLights'] = [];
  const dtcCodes: ObdCodeDef[] = [];

  // Dashboard bulb check: when key is ON/RUN and engine is NOT running (KOEO), battery & MIL illuminate
  if (isBatteryPathClosed && mainFuseIntact && input.keyState === 'RUN' && !effectiveEngineRunning) {
    warningLights.push('battery', 'oil', 'check_engine');
  }

  // Mechanical faults carried cleanly from scenario if active & not yet repaired
  const repairedSet = input.repairedComponents || new Set<ComponentId>();
  const oilServiced = repairedSet.has('oil_filter') && (input.oilPressurePsi === undefined || input.oilPressurePsi >= 25);
  const misfireFixed = repairedSet.has('spark_plugs');
  const overheatFixed =
    repairedSet.has('thermostat_housing') &&
    repairedSet.has('coolant_reservoir') &&
    (input.coolantTempC === undefined || input.coolantTempC < 102);
  const brakesFixed = repairedSet.has('brake_pads');

  if (isBatteryPathClosed && mainFuseIntact) {
    if ((input.faultScenario === 'low_oil' && !oilServiced) || (effectiveEngineRunning && input.oilPressurePsi !== undefined && input.oilPressurePsi < 20)) {
      if (!warningLights.includes('oil')) warningLights.push('oil');
      dtcCodes.push({
        code: 'P0524',
        description: 'Engine Oil Pressure Too Low — inspect oil level, drain & replace oil and filter.',
        severity: 'critical',
        suspectedComponents: ['oil_filter', 'oil_drain_plug', 'oil_dipstick'],
        recommendedTaskId: 'oil-change',
      });
    } else if (input.faultScenario === 'misfire_p0301' && !misfireFixed) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0301',
        description: 'Cylinder 1 Misfire Detected — inspect and replace spark plugs & coils.',
        severity: 'warning',
        suspectedComponents: ['spark_plugs', 'ignition_coils'],
        recommendedTaskId: 'spark-plugs',
      });
    } else if ((input.faultScenario === 'overheating_p0117' && !overheatFixed) || (input.coolantTempC !== undefined && input.coolantTempC >= 105)) {
      if (!warningLights.includes('coolant_temp')) warningLights.push('coolant_temp');
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0128',
        description: 'Coolant Thermostat / Temperature Above Threshold — check reservoir and thermostat.',
        severity: 'critical',
        suspectedComponents: ['thermostat_housing', 'coolant_reservoir', 'radiator'],
        recommendedTaskId: 'overheating-diag',
      });
    } else if (input.faultScenario === 'worn_brakes' && !brakesFixed) {
      warningLights.push('brake_abs');
      dtcCodes.push({
        code: 'C0035',
        description: 'Front Left Wheel Brake Wear / Sensor Alert — inspect and replace brake pads.',
        severity: 'warning',
        suspectedComponents: ['brake_pads', 'brake_caliper', 'wheel_fl'],
        recommendedTaskId: 'brake-pads',
      });
    } else if (input.faultScenario === 'fuel_pump_no_start' && !repairedSet.has('fuel_pump')) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0230',
        description: 'Fuel Pump Primary Circuit Fault — 0.0 bar rail pressure, engine cranks without starting.',
        severity: 'critical',
        suspectedComponents: ['fuel_pump', 'ecm_ecu', 'main_fuse'],
        recommendedTaskId: 'ems-no-start-fuel',
      });
    } else if (input.faultScenario === 'ckp_sensor_no_start' && !repairedSet.has('ckp_sensor')) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0335',
        description: 'Crankshaft Position (CKP) Sensor A Circuit Open — 0 RPM sync on scope, no fuel/spark pulse.',
        severity: 'critical',
        suspectedComponents: ['ckp_sensor', 'ecm_ecu'],
        recommendedTaskId: 'ems-ckp-scope',
      });
    } else if (input.faultScenario === 'injector_open_misfire' && !repairedSet.has('fuel_injectors')) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0202',
        description: 'Cylinder 2 Fuel Injector Circuit Open — check injector coil Ω (12.4 Ω spec) & driver pulse.',
        severity: 'warning',
        suspectedComponents: ['fuel_injectors', 'ecm_ecu'],
        recommendedTaskId: 'ems-injector-diag',
      });
    } else if (input.faultScenario === 'ect_sensor_open' && !repairedSet.has('ect_sensor')) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0118',
        description: 'Engine Coolant Temp (ECT) Circuit High Input (-40°C / 4.98V) — open sensor or harness.',
        severity: 'warning',
        suspectedComponents: ['ect_sensor', 'ecm_ecu'],
        recommendedTaskId: 'ems-sensor-bench',
      });
    } else if (input.faultScenario === 'tps_signal_fault' && !repairedSet.has('tps_throttle')) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0122',
        description: 'Throttle Position Sensor (TPS) Circuit Low Input (<0.20V) — limp mode active.',
        severity: 'warning',
        suspectedComponents: ['tps_throttle', 'ecm_ecu'],
        recommendedTaskId: 'ems-sensor-bench',
      });
    }

    // Electrical fault DTCs derived from active electrical fault flags
    if (flags.alternatorOvercharging) {
      if (!warningLights.includes('battery')) warningLights.push('battery');
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0563',
        description:
          'System Voltage High (>15.5V) — failed alternator voltage regulator overcharging battery.',
        severity: 'critical',
        suspectedComponents: ['voltage_regulator', 'alternator', 'battery'],
        recommendedTaskId: 'charging-system-diag',
      });
    }

    if (
      flags.weakBattery ||
      flags.dischargedBattery ||
      flags.alternatorUndercharging ||
      flags.chargingCircuitVoltageDrop ||
      flags.highResistanceTerminal ||
      flags.looseGround
    ) {
      if (!warningLights.includes('battery')) warningLights.push('battery');
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0562',
        description: flags.chargingCircuitVoltageDrop
          ? 'System Voltage Low — high resistance B+ charging cable voltage drop between alternator and battery.'
          : flags.looseGround
            ? 'System Voltage Low — loose/corroded chassis ground strap causing excessive negative drop.'
            : flags.highResistanceTerminal
              ? 'System Voltage Low — oxidized/loose positive battery terminal clamp voltage drop.'
              : flags.alternatorUndercharging
                ? 'System Voltage Low — alternator undercharging (<13.0V while engine running).'
                : 'System Voltage Low — weak/discharged 12V battery failing load retention.',
        severity: 'warning',
        suspectedComponents: ['battery', 'battery_neg', 'battery_pos', 'ground_strap', 'alternator'],
        recommendedTaskId: 'electrical-faults',
      });
    }

    if (flags.starterCircuitFault || flags.brokenWire) {
      if (!warningLights.includes('check_engine')) warningLights.push('check_engine');
      dtcCodes.push({
        code: 'P0615',
        description: flags.brokenWire
          ? 'Starter Relay Control Circuit Open — broken wire between ignition switch START and starter relay.'
          : 'Starter Relay / Solenoid Circuit Fault — open relay or starter solenoid coil.',
        severity: 'critical',
        suspectedComponents: ['starter_relay', 'starter_motor', 'ignition_switch'],
        recommendedTaskId: 'starting-circuit-diag',
      });
    }
  }

  // Only allow clearing DTCs when no active fault remains; otherwise active fault keeps/re-trips codes
  const visibleDtcs =
    input.clearedDtcs && dtcCodes.length === 0
      ? []
      : dtcCodes;

  const coolantTempC =
    input.coolantTempC ??
    (input.faultScenario === 'overheating_p0117' && !overheatFixed
      ? 114
      : input.faultScenario === 'low_oil' && !oilServiced
        ? 96
        : effectiveEngineRunning
          ? 90
          : 28);

  const oilPressurePsi = !effectiveEngineRunning
    ? 0
    : input.oilPressurePsi ?? (input.faultScenario === 'low_oil' && !oilServiced ? 14 : 42);

  const fuelLevelPct = input.fuelLevelPct ?? 76;

  const freezeFrames: ObdFreezeFrame[] = visibleDtcs.map((d) => ({
    dtcCode: d.code,
    keyState: input.keyState,
    rpm: Math.round(effectiveRpm),
    coolantTempC,
    systemVoltageV: vBatRelative,
    alternatorVoltageV: effectiveEngineRunning ? r2(vAltBPlus - vChassisGnd) : 0,
    starterCurrentA: r2(iStarter),
    batterySocPct: Math.round(socPct),
    capturedAt: 'Simulated Frame #01',
    simulatedNotice: 'SIMULATED EDUCATIONAL DATA — NOT A REAL VEHICLE ECU',
  }));

  return {
    keyState: input.keyState,
    engineRunning: effectiveEngineRunning,
    rpm: effectiveRpm,
    coolantTempC,
    oilPressurePsi,
    fuelLevelPct,
    batterySocPct: Math.round(socPct),
    batteryOcv,
    batteryInternalResistanceOhm,
    batteryTerminalVoltageV: vBatRelative,
    systemBusVoltageV: vSysBus,
    chassisGroundOffsetV: isBatteryPathClosed ? r2(vChassisGnd) : 0,
    alternatorTargetV,
    alternatorOutputV: effectiveEngineRunning && alternatorInstalled && isBatteryPathClosed
      ? r2(Math.max(0, vAltBPlus - vChassisGnd))
      : 0,
    alternatorRippleMv: effectiveEngineRunning && alternatorInstalled ? alternatorRippleMv : 0,
    alternatorCurrentA: altNetCurrent,
    batteryCurrentA: r2(iBat),
    starterCurrentA: r2(iStarter),
    accessoryCurrentA: r2(iAcc),
    ecuCurrentA: r2(iEcu),
    parasiticCurrentA: r2(iParasitic),
    totalLoadCurrentA,
    totalLoadPowerW: r2(vSysBus * totalLoadCurrentA),
    crankOutcome,
    canCrank,
    mainFuseIntact,
    fusibleLinkIntact,
    starterRelayClosed: starterMotorIntact,
    accessoryLoadOn,
    nodeVoltages,
    wires,
    activeFaults: flags,
    hasActiveElectricalFault,
    warningLights,
    dtcCodes: visibleDtcs,
    freezeFrames,
  };
}

/**
 * Evaluate Digital Multimeter reading directly from solved electrical circuit state,
 * enforcing Red/Black probe polarity, Open Loop (OL), and energized-circuit safety lockouts.
 */
export function measureCircuitWithMultimeter(params: {
  circuit: CircuitState;
  mode: MultimeterMode;
  redNodeId: CircuitNodeId;
  blackNodeId: CircuitNodeId;
  componentId?: ComponentId;
  componentName?: string;
  faultScenario?: FaultScenarioId;
  removedComponents?: Set<ComponentId>;
  repairedComponents?: Set<ComponentId>;
}): MeasurementReading {
  const { circuit, mode, redNodeId, blackNodeId, faultScenario, removedComponents, repairedComponents } = params;
  const compId = params.componentId || CIRCUIT_NODE_LABELS[redNodeId].componentId;
  const compName =
    params.componentName ||
    `${CIRCUIT_NODE_LABELS[redNodeId].label} → ${CIRCUIT_NODE_LABELS[blackNodeId].label}`;
  const now = Date.now();
  const removed = removedComponents || new Set<ComponentId>();
  const repaired = repairedComponents || new Set<ComponentId>();
  const r2 = (n: number) => Number(n.toFixed(2));

  const vRed = circuit.nodeVoltages[redNodeId] ?? 0;
  const vBlack = circuit.nodeVoltages[blackNodeId] ?? 0;
  const deltaV = r2(vRed - vBlack);
  const absDeltaV = Math.abs(deltaV);

  // Check if circuit between nodes is energized (>0.5V present)
  const isNodePairLive =
    !circuit.activeFaults.batteryDisconnected &&
    !circuit.activeFaults.batteryRemoved &&
    (Math.abs(vRed) > 0.5 || Math.abs(vBlack) > 0.5 || absDeltaV > 0.5);

  if (mode === 'voltage_drop') {
    // Dedicated voltage-drop mode: probes are placed across a cable, switch,
    // connector or ground path, so the reading is the potential difference
    // under real load current (mV).
    const dropMv = Math.round(absDeltaV * 1000);
    const isGroundPath =
      redNodeId === 'CHASSIS_GND' ||
      blackNodeId === 'CHASSIS_GND' ||
      redNodeId === 'BAT_NEG' ||
      blackNodeId === 'BAT_NEG';
    const limitMv = isGroundPath ? 200 : 400;
    const isolated = circuit.activeFaults.batteryDisconnected;
    const ok = !isolated && dropMv <= limitMv;
    return {
      toolId: 'multimeter',
      componentId: compId,
      componentName: compName,
      modeLabel: 'Voltage Drop (mV)',
      value: String(dropMv),
      unit: 'mV DC',
      specRange: `≤ ${limitMv} mV under load${isGroundPath ? ' (ground path)' : ''}`,
      status: isolated ? 'warning' : ok ? 'pass' : 'fault',
      summaryEn: isolated
        ? 'Circuit isolated: battery negative is disconnected, so no load current can flow.'
        : ok
          ? `Acceptable voltage drop (${dropMv} mV ≤ ${limitMv} mV) across this path.`
          : `Excessive voltage drop (${dropMv} mV > ${limitMv} mV): clean and tighten the connections, or replace the cable/switch/ground.`,
      summaryAm: isolated
        ? 'ዑደቱ ተቋርጧል፦ የባትሪው Negative (-) ተነቅሏል፤ ስለዚህ የሚፈስ ጅረት የለም።'
        : ok
          ? `ተቀባይነት ያለው የቮልቴጅ መቀነስ (${dropMv} mV ≤ ${limitMv} mV)።`
          : `ከፍተኛ የቮልቴጅ መቀነስ (${dropMv} mV > ${limitMv} mV)፦ ግንኙነቶቹን ያጽዱ፣ ያጥብቁ ወይም ገመዱን/ስዊችን ይቀይሩ።`,
      timestamp: now,
      redNodeId,
      blackNodeId,
    };
  }

  if (mode === 'dc_volts') {
    // Voltage drop across a wire/ground/fuse segment vs absolute bus voltage check
    const isNegativeDropCheck =
      (redNodeId === 'CHASSIS_GND' && blackNodeId === 'BAT_NEG') ||
      (redNodeId === 'BAT_NEG' && blackNodeId === 'CHASSIS_GND');
    const isPosDropCheck =
      (redNodeId === 'BAT_POS' && blackNodeId === 'MAIN_FUSE_IN') ||
      (redNodeId === 'ALT_B_PLUS' && blackNodeId === 'BAT_POS');

    if (isNegativeDropCheck) {
      const ok = absDeltaV <= 0.2 && !circuit.activeFaults.batteryDisconnected;
      return {
        toolId: 'multimeter',
        componentId: compId,
        componentName: compName,
        modeLabel: 'DC Volts (Neg Drop)',
        value: deltaV.toFixed(2),
        unit: 'V DC',
        specRange: '≤ 0.20 V drop under load',
        status: circuit.activeFaults.batteryDisconnected ? 'warning' : ok ? 'pass' : 'fault',
        summaryEn: circuit.activeFaults.batteryDisconnected
          ? 'Open negative ground path — circuit isolated.'
          : ok
            ? `Clean ground voltage drop (${deltaV.toFixed(2)}V). Negative strap intact.`
            : `Excessive ground voltage drop (${deltaV.toFixed(2)}V > 0.20V) — clean & tighten ground strap!`,
        summaryAm: circuit.activeFaults.batteryDisconnected
          ? 'የባትሪው Negative (-) ግራውንድ ተነቅሏል።'
          : ok
            ? `ንጹህ የGround Voltage Drop (${deltaV.toFixed(2)}V)።`
            : `ከፍተኛ የGround ቮልቴጅ መቀነስ (${deltaV.toFixed(2)}V) — የGround ገመድ ያጽዱ/ያጥብቁ!`,
        timestamp: now,
        redNodeId,
        blackNodeId,
      };
    }

    if (isPosDropCheck && circuit.engineRunning && redNodeId === 'ALT_B_PLUS') {
      const ok = absDeltaV <= 0.4;
      return {
        toolId: 'multimeter',
        componentId: compId,
        componentName: compName,
        modeLabel: 'DC Volts (B+ Drop)',
        value: deltaV.toFixed(2),
        unit: 'V DC',
        specRange: '≤ 0.40 V drop (ALT B+ to BAT+)',
        status: ok ? 'pass' : 'fault',
        summaryEn: ok
          ? `Healthy charging cable drop (${deltaV.toFixed(2)}V).`
          : `Excessive charging B+ cable voltage drop (${deltaV.toFixed(2)}V)! Alternator pushes ${vRed.toFixed(2)}V but battery only sees ${vBlack.toFixed(2)}V.`,
        summaryAm: ok
          ? `የቻርጅ ገመድ Voltage Drop (${deltaV.toFixed(2)}V) ጤናማ ነው።`
          : `ከፍተኛ የAlternator B+ ገመድ መቀነስ (${deltaV.toFixed(2)}V) — የቻርጅ ገመዱ ዝገት/ችግር አለበት!`,
        timestamp: now,
        redNodeId,
        blackNodeId,
      };
    }

    if (isPosDropCheck && redNodeId === 'BAT_POS' && blackNodeId === 'MAIN_FUSE_IN') {
      const ok = absDeltaV <= 0.25 && !circuit.activeFaults.batteryDisconnected;
      return {
        toolId: 'multimeter',
        componentId: compId,
        componentName: compName,
        modeLabel: 'DC Volts (Pos Drop)',
        value: deltaV.toFixed(2),
        unit: 'V DC',
        specRange: '≤ 0.25 V drop across + clamp',
        status: ok ? 'pass' : 'fault',
        summaryEn: ok
          ? `Low positive terminal drop (${deltaV.toFixed(2)}V).`
          : `High positive clamp voltage drop (${deltaV.toFixed(2)}V) — clean oxidized positive terminal!`,
        summaryAm: ok
          ? `የPositive (+) ተርሚናል Voltage Drop (${deltaV.toFixed(2)}V) ጤናማ ነው።`
          : `በPositive (+) ተርሚናል ላይ ከፍተኛ Voltage Drop (${deltaV.toFixed(2)}V) ተገኝቷል።`,
        timestamp: now,
        redNodeId,
        blackNodeId,
      };
    }

    // Standard DC voltage check with polarity awareness
    const reversed = deltaV < -0.5;
    const isOvercharging = deltaV > 15.0;
    const isLow = absDeltaV > 0.1 && absDeltaV < 12.35 && redNodeId !== 'ECU_IGN_RAIL';
    const isChargingSpec = circuit.engineRunning && absDeltaV >= 13.7 && absDeltaV <= 14.7;
    const isRestSpec = !circuit.engineRunning && absDeltaV >= 12.35 && absDeltaV <= 13.0;
    const isZero = absDeltaV < 0.05;

    let status: 'pass' | 'warning' | 'fault' = 'pass';
    if (isOvercharging || isLow || reversed) status = 'fault';
    else if (isZero) status = 'warning';
    else if (circuit.engineRunning && !isChargingSpec && (redNodeId === 'BAT_POS' || redNodeId === 'ALT_B_PLUS')) {
      status = 'fault';
    } else if (!circuit.engineRunning && !isRestSpec && redNodeId === 'BAT_POS') {
      status = 'fault';
    }

    return {
      toolId: 'multimeter',
      componentId: compId,
      componentName: compName,
      modeLabel: 'DC Volts (20V⎓)',
      value: deltaV.toFixed(2),
      unit: 'V DC',
      specRange: circuit.engineRunning ? '13.80–14.50V running' : '12.40–12.70V resting',
      status,
      summaryEn: reversed
        ? `Reversed probe polarity (${deltaV.toFixed(2)}V DC): Red lead is on lower potential than Black lead.`
        : isOvercharging
          ? `OVERCHARGING FAULT (${deltaV.toFixed(2)}V DC > 15.0V): Voltage regulator failure!`
          : isZero
            ? `0.00V DC between ${redNodeId} and ${blackNodeId} (open fuse, switch OFF, or disconnected clamp).`
            : status === 'fault'
              ? `Low DC voltage (${deltaV.toFixed(2)}V) — inspect battery SoC, cable drops, or alternator.`
              : `Measured ${deltaV.toFixed(2)}V DC (${redNodeId} → ${blackNodeId}) within spec.`,
      summaryAm: reversed
        ? `የፕሮብ አቅጣጫ ተገልብጧል (${deltaV.toFixed(2)}V DC)፦ ቀዩን (+) እና ጥቁሩን (-) ያስተካክሉ።`
        : isOvercharging
          ? `ከፍተኛ ቻርጅ (OVERCHARGE ${deltaV.toFixed(2)}V DC)፦ Voltage Regulator ተበላሽቷል።`
          : isZero
            ? `0.00V DC — መስመሩ ጠፍቷል (ፊውዝ ተቃጥሏል፣ ቁልፍ ጠፍቷል ወይም ባትሪ ተነቅሏል)።`
            : status === 'fault'
              ? `ዝቅተኛ ቮልቴጅ (${deltaV.toFixed(2)}V DC) — ባትሪ፣ ገመድ ወይም አልተርኔተር ያረጋግጡ።`
              : `ትክክለኛ ቮልቴጅ (${deltaV.toFixed(2)}V DC)።`,
      timestamp: now,
      redNodeId,
      blackNodeId,
    };
  }

  if (mode === 'ac_volts' || mode === 'charging_ripple') {
    const isRippleMv = mode === 'charging_ripple';
    const rippleMv =
      circuit.engineRunning && !circuit.activeFaults.batteryDisconnected
        ? redNodeId === 'BAT_POS' || redNodeId === 'ALT_B_PLUS' || redNodeId === 'MAIN_FUSE_IN'
          ? circuit.alternatorRippleMv
          : 0
        : 0;
    const acVolts = rippleMv / 1000;
    const ok = circuit.engineRunning && rippleMv <= 150;
    return {
      toolId: 'multimeter',
      componentId: compId,
      componentName: compName,
      modeLabel: isRippleMv ? 'AC Ripple (mV~)' : 'AC Volts (V~)',
      value: isRippleMv ? String(rippleMv) : acVolts.toFixed(3),
      unit: isRippleMv ? 'mV AC' : 'V AC',
      specRange: '< 0.150 V AC (150 mV) diode ripple',
      status: !circuit.engineRunning ? 'warning' : ok ? 'pass' : 'fault',
      summaryEn: !circuit.engineRunning
        ? '0.000 V AC — Engine is stopped (alternator stationary, zero AC output).'
        : ok
          ? `Clean rectifier output (${rippleMv} mV / ${acVolts.toFixed(3)} V AC).`
          : `Excessive alternator AC ripple (${rippleMv} mV AC) indicates failed rectifier diode/regulator!`,
      summaryAm: !circuit.engineRunning
        ? 'ሞተሩ ጠፍቷል (0V AC) — የአልተርኔተር AC Ripple ለመለካት ሞተሩን ያስነሱ።'
        : ok
          ? `ንጹህ የአልተርኔተር ውጤት (${rippleMv} mV AC)።`
          : `ከፍተኛ AC Ripple (${rippleMv} mV AC) — የአልተርኔተር ዳዮድ ወይም ሬጉሌተር ችግር!`,
      timestamp: now,
      redNodeId,
      blackNodeId,
    };
  }

  if (mode === 'dc_amps') {
    let amps = 0;
    let label = 'Circuit Current';
    if (redNodeId === 'BAT_POS' || redNodeId === 'BAT_NEG' || blackNodeId === 'BAT_NEG') {
      amps = circuit.batteryCurrentA;
      label = circuit.batteryCurrentA < 0 ? 'Battery Charging Current' : 'Battery Discharge Current';
    } else if (redNodeId === 'ALT_B_PLUS') {
      amps = circuit.alternatorCurrentA;
      label = 'Alternator Output Current';
    } else if (redNodeId === 'STARTER_B' || redNodeId === 'STARTER_RELAY_OUT') {
      amps = circuit.starterCurrentA;
      label = 'Starter Cranking Current';
    } else if (redNodeId === 'MAIN_FUSE_IN' || redNodeId === 'MAIN_FUSE_OUT') {
      amps = r2(circuit.parasiticCurrentA + circuit.accessoryCurrentA + circuit.ecuCurrentA);
      label = 'Main Fuse Branch Current';
    } else if (redNodeId === 'ACCESSORY_BUS') {
      amps = circuit.accessoryCurrentA;
      label = 'Accessory Load Current';
    } else {
      amps = circuit.ecuCurrentA;
      label = 'ECU / Ignition Current';
    }

    const absA = Math.abs(amps);
    const overCurrent = absA > 260;
    return {
      toolId: 'multimeter',
      componentId: compId,
      componentName: compName,
      modeLabel: `DC Amps (${label})`,
      value: amps.toFixed(2),
      unit: 'A DC',
      specRange:
        redNodeId === 'STARTER_B'
          ? '150–240 A cranking'
          : redNodeId === 'ALT_B_PLUS'
            ? '10–110 A running'
            : '< 0.05 A key-off parasitic',
      status: overCurrent ? 'fault' : absA === 0 && circuit.keyState === 'CRANK' && redNodeId === 'STARTER_B' ? 'fault' : 'pass',
      summaryEn:
        amps < -0.5
          ? `Battery receiving ${Math.abs(amps).toFixed(2)} A charging current from alternator.`
          : `Measured ${amps.toFixed(2)} A DC flow (${label}).`,
      summaryAm:
        amps < -0.5
          ? `ባትሪው ከአልተርኔተር ${Math.abs(amps).toFixed(2)} A ቻርጅ እየተቀበለ ነው።`
          : `የተለካው የኤሌክትሪክ ፍሰት ${amps.toFixed(2)} A DC (${label})።`,
      timestamp: now,
      redNodeId,
      blackNodeId,
    };
  }

  // RESISTANCE (Ω) and CONTINUITY (🔊) — Safety Lockout if live voltage > 0.5V across energized power node!
  // Determine whether the probed path is safely de-energized (e.g. battery negative removed, or key OFF on downstream IGN/STARTER/COIL nodes).
  const isPowerLiveNode = (n: CircuitNodeId) => {
    const val = Math.abs(circuit.nodeVoltages[n] ?? 0);
    // Downstream ignition/starter/coil rails sit at 0V when key OFF or fuse open!
    if (
      circuit.activeFaults.batteryDisconnected ||
      circuit.activeFaults.batteryRemoved
    ) {
      return false;
    }
    return val > 0.5;
  };

  if (isNodePairLive && (isPowerLiveNode(redNodeId) || isPowerLiveNode(blackNodeId))) {
    return {
      toolId: 'multimeter',
      componentId: compId,
      componentName: compName,
      modeLabel: mode === 'continuity' ? 'Continuity (BLOCKED)' : 'Resistance (BLOCKED)',
      value: 'LIVE!',
      unit: `${Math.max(Math.abs(vRed), Math.abs(vBlack)).toFixed(1)}V`,
      specRange: 'Circuit MUST be ≤ 0.5V (disconnect BAT -)',
      status: 'fault',
      safetyBlocked: true,
      summaryEn:
        'SAFETY LOCKOUT: Never measure Ohms/Continuity on an energized circuit! Turn key OFF and disconnect Battery Negative (-) first.',
      summaryAm:
        'የደህንነት ማስጠንቀቂያ (LIVE CIRCUIT)፦ ኃይል ባለበት መስመር Resistance/Continuity መለካት ክልክል ነው! መጀመሪያ ቁልፍ ያጥፉ እና Battery (-) ይንቀሉ።',
      timestamp: now,
      redNodeId,
      blackNodeId,
    };
  }

  // Safely de-energized Ohms / Continuity measurement
  let resistanceOhm = 0.04;
  if (
    (redNodeId === 'MAIN_FUSE_IN' && blackNodeId === 'MAIN_FUSE_OUT') ||
    (redNodeId === 'MAIN_FUSE_OUT' && blackNodeId === 'MAIN_FUSE_IN') ||
    compId === 'main_fuse'
  ) {
    resistanceOhm = circuit.mainFuseIntact ? 0.02 : Infinity;
  } else if (compId === 'fusible_link' || redNodeId === 'FUSIBLE_LINK_OUT') {
    resistanceOhm = circuit.fusibleLinkIntact ? 0.03 : Infinity;
  } else if (
    (redNodeId === 'CHASSIS_GND' && blackNodeId === 'BAT_NEG') ||
    (redNodeId === 'BAT_NEG' && blackNodeId === 'CHASSIS_GND') ||
    compId === 'ground_strap' ||
    compId === 'battery_neg'
  ) {
    if (removed.has('battery_neg') || removed.has('ground_strap')) {
      resistanceOhm = Infinity;
    } else if (circuit.activeFaults.looseGround) {
      resistanceOhm = 1.85; // poor high-resistance ground
    } else {
      resistanceOhm = 0.04;
    }
  } else if (compId === 'ignition_coils' || redNodeId === 'ECU_IGN_RAIL') {
    resistanceOhm =
      faultScenario === 'misfire_p0301' && !repaired.has('spark_plugs') && !repaired.has('ignition_coils')
        ? 3.9
        : 0.85;
  } else if (compId === 'spark_plugs') {
    resistanceOhm =
      faultScenario === 'misfire_p0301' && !repaired.has('spark_plugs') ? 42500 : 4800;
  } else if (compId === 'starter_relay' || redNodeId === 'STARTER_RELAY_OUT') {
    resistanceOhm =
      circuit.activeFaults.starterCircuitFault || circuit.activeFaults.brokenWire || removed.has('starter_relay')
        ? Infinity
        : 0.15;
  } else if (compId === 'starter_motor' || redNodeId === 'STARTER_B') {
    resistanceOhm =
      circuit.activeFaults.starterCircuitFault || removed.has('starter_motor') ? Infinity : 0.06;
  } else if (compId === 'fuel_injectors' || redNodeId === 'INJ_PULSE') {
    resistanceOhm =
      faultScenario === 'injector_open_misfire' && !repaired.has('fuel_injectors') ? Infinity : 12.4;
  } else if (compId === 'fuel_pump' || redNodeId === 'FUEL_PUMP_CTRL') {
    resistanceOhm =
      faultScenario === 'fuel_pump_no_start' && !repaired.has('fuel_pump') ? Infinity : 1.8;
  } else if (compId === 'ckp_sensor' || redNodeId === 'CKP_SIG') {
    resistanceOhm =
      faultScenario === 'ckp_sensor_no_start' && !repaired.has('ckp_sensor') ? Infinity : 820;
  } else if (compId === 'ect_sensor' || redNodeId === 'ECT_SIG') {
    resistanceOhm =
      faultScenario === 'ect_sensor_open' && !repaired.has('ect_sensor') ? Infinity : 240;
  } else if (redNodeId === 'BAT_POS' && blackNodeId === 'MAIN_FUSE_IN') {
    resistanceOhm = removed.has('battery_pos')
      ? Infinity
      : circuit.activeFaults.highResistanceTerminal
        ? 0.95
        : 0.02;
  } else if (circuit.activeFaults.brokenWire) {
    resistanceOhm = Infinity;
  }

  const isOpen = !Number.isFinite(resistanceOhm) || resistanceOhm >= 1e5;

  if (mode === 'continuity') {
    const beeps = !isOpen && resistanceOhm <= 1.0;
    return {
      toolId: 'multimeter',
      componentId: compId,
      componentName: compName,
      modeLabel: 'Continuity (🔊)',
      value: isOpen ? 'OL' : `${resistanceOhm.toFixed(2)} Ω`,
      unit: beeps ? 'BEEP ✓' : isOpen ? 'OPEN' : 'HIGH Ω',
      specRange: '< 1.00 Ω audible continuity beep',
      status: beeps ? 'pass' : 'fault',
      summaryEn: beeps
        ? `Audible beep (${resistanceOhm.toFixed(2)} Ω): Continuous low-resistance path confirmed.`
        : isOpen
          ? 'Open Loop (OL): No continuity — blown fuse, open switch, or broken wire!'
          : `High resistance (${resistanceOhm.toFixed(2)} Ω) — no continuity beep! Inspect corroded contact.`,
      summaryAm: beeps
        ? `ድምፅ (Beep ✓ ${resistanceOhm.toFixed(2)} Ω)፦ መስመሩ ሙሉ በሙሉ የተገናኘ ነው።`
        : isOpen
          ? 'Open Loop (OL)፦ መስመሩ ተቋርጧል (ፊውዝ ተቃጥሏል ወይም ገመድ ተበጥሷል)! '
          : `ከፍተኛ Resistance (${resistanceOhm.toFixed(2)} Ω) — ዝገት ወይም የላላ ግንኙነት አለ።`,
      timestamp: now,
      redNodeId,
      blackNodeId,
    };
  }

  // resistance mode
  const isKohm = !isOpen && resistanceOhm >= 1000;
  const formattedVal = isOpen ? 'OL' : isKohm ? (resistanceOhm / 1000).toFixed(1) : resistanceOhm.toFixed(2);
  const unit = isOpen ? '' : isKohm ? 'kΩ' : 'Ω';
  const passThreshold =
    compId === 'ignition_coils'
      ? resistanceOhm <= 1.2
      : compId === 'spark_plugs'
        ? resistanceOhm <= 7500
        : compId === 'fuel_injectors'
          ? resistanceOhm >= 11 && resistanceOhm <= 16
          : compId === 'fuel_pump'
            ? resistanceOhm >= 0.8 && resistanceOhm <= 3.5
            : compId === 'ckp_sensor'
              ? resistanceOhm >= 500 && resistanceOhm <= 1200
              : compId === 'ect_sensor'
                ? resistanceOhm >= 180 && resistanceOhm <= 3500
                : resistanceOhm <= 0.5;

  return {
    toolId: 'multimeter',
    componentId: compId,
    componentName: compName,
    modeLabel: isKohm ? 'Resistance (kΩ)' : 'Resistance (Ω)',
    value: formattedVal,
    unit,
    specRange:
      compId === 'ignition_coils'
        ? '0.60–1.20 Ω primary'
        : compId === 'spark_plugs'
          ? '3.0–7.5 kΩ resistor'
          : compId === 'fuel_injectors'
            ? '11.0–15.0 Ω coil'
            : compId === 'fuel_pump'
              ? '0.8–3.5 Ω armature'
              : compId === 'ckp_sensor'
                ? '500–1200 Ω inductive coil'
                : compId === 'ect_sensor'
                  ? '180–3500 Ω NTC thermistor'
                  : '< 0.50 Ω wire/fuse',
    status: !isOpen && passThreshold ? 'pass' : 'fault',
    summaryEn: isOpen
      ? 'Open Loop (OL): Infinite resistance (open fuse, broken wire, or disconnected part).'
      : passThreshold
        ? `Measured ${formattedVal} ${unit} — within healthy resistance spec.`
        : `High resistance (${formattedVal} ${unit}) detected — corroded contact or faulty winding.`,
    summaryAm: isOpen
      ? 'Open Loop (OL)፦ መስመሩ ክፍት/ተቋርጧል።'
      : passThreshold
        ? `ትክክለኛ Resistance (${formattedVal} ${unit})።`
        : `ከፍተኛ Resistance (${formattedVal} ${unit}) — ክፍሉን ወይም መስመሩን ይቀይሩ።`,
    timestamp: now,
    redNodeId,
    blackNodeId,
  };
}

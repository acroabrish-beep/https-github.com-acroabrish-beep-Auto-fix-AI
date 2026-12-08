export type TradeId =
  | 'automotive'
  | 'plumbing'
  | 'electrical'
  | 'welding'
  | 'machining';

export type VehicleSystemId =
  | 'body'
  | 'engine'
  | 'engine_management'
  | 'lubrication'
  | 'cooling'
  | 'ignition'
  | 'electrical'
  | 'brakes'
  | 'suspension'
  | 'transmission'
  | 'interior';

export type ToolId =
  | 'inspect'
  | 'wrench'
  | 'screwdriver'
  | 'torque_wrench'
  | 'jack'
  | 'obd_scanner'
  | 'multimeter'
  | 'oscilloscope'
  | 'fuel_pressure_gauge'
  | 'thickness_gauge'
  | 'compression_gauge'
  | 'engine_hoist';

export type MultimeterMode =
  | 'dc_volts'
  | 'voltage_drop'
  | 'ac_volts'
  | 'resistance'
  | 'continuity'
  | 'dc_amps'
  | 'charging_ripple';

export type IgnitionKeyState = 'OFF' | 'ACC' | 'RUN' | 'CRANK';

export type CircuitNodeId =
  | 'BAT_POS'
  | 'BAT_NEG'
  | 'CHASSIS_GND'
  | 'FUSIBLE_LINK_OUT'
  | 'MAIN_FUSE_IN'
  | 'MAIN_FUSE_OUT'
  | 'IGN_ACC'
  | 'IGN_RUN'
  | 'IGN_START'
  | 'STARTER_RELAY_OUT'
  | 'STARTER_B'
  | 'ALT_B_PLUS'
  | 'ECU_IGN_RAIL'
  | 'OBD_PIN16'
  | 'ACCESSORY_BUS'
  | 'ECM_5V_REF'
  | 'FUEL_PUMP_CTRL'
  | 'INJ_PULSE'
  | 'CKP_SIG'
  | 'CMP_SIG'
  | 'MAF_SIG'
  | 'ECT_SIG'
  | 'TPS_SIG'
  | 'O2_SIG';

export interface MeasurementReading {
  toolId: ToolId;
  componentId: ComponentId;
  componentName: string;
  modeLabel: string;
  value: string;
  unit: string;
  specRange: string;
  status: 'pass' | 'warning' | 'fault';
  summaryEn: string;
  summaryAm: string;
  timestamp: number;
  redNodeId?: CircuitNodeId;
  blackNodeId?: CircuitNodeId;
  safetyBlocked?: boolean;
}

export type CameraPreset =
  | 'exterior'
  | 'engine_bay'
  | 'wiring'
  | 'interior'
  | 'undercarriage'
  | 'wheel_brake'
  | 'cutaway_top'
  | 'engine_stand';

export type ComponentId =
  | 'hood'
  | 'door_fl'
  | 'door_fr'
  | 'trunk'
  | 'engine_block'
  | 'valve_cover'
  | 'pistons'
  | 'crankshaft'
  | 'valves'
  | 'spark_plugs'
  | 'ignition_coils'
  | 'air_filter_box'
  | 'air_filter'
  | 'oil_filler_cap'
  | 'oil_dipstick'
  | 'oil_filter'
  | 'oil_drain_plug'
  | 'battery'
  | 'battery_neg'
  | 'battery_pos'
  | 'main_fuse'
  | 'fusible_link'
  | 'ignition_switch'
  | 'starter_relay'
  | 'starter_motor'
  | 'alternator'
  | 'voltage_regulator'
  | 'ground_strap'
  | 'radiator'
  | 'coolant_reservoir'
  | 'thermostat_housing'
  | 'transmission'
  | 'wheel_fl'
  | 'brake_caliper'
  | 'brake_pads'
  | 'brake_rotor'
  | 'suspension_strut'
  | 'control_arm'
  | 'dashboard'
  | 'obd_port'
  | 'exhaust'
  | 'ecm_ecu'
  | 'fuel_pump'
  | 'fuel_injectors'
  | 'ckp_sensor'
  | 'cmp_sensor'
  | 'maf_sensor'
  | 'tps_throttle'
  | 'ect_sensor'
  | 'o2_sensor';

export type FaultScenarioId =
  | 'healthy'
  | 'weak_battery_p0562'
  | 'discharged_battery'
  | 'high_resistance_terminal'
  | 'loose_ground'
  | 'open_fuse'
  | 'broken_wire'
  | 'starter_circuit_fault'
  | 'alternator_undercharging'
  | 'alternator_overcharging'
  | 'charging_circuit_voltage_drop'
  | 'low_oil'
  | 'misfire_p0301'
  | 'overheating_p0117'
  | 'worn_brakes'
  | 'fuel_pump_no_start'
  | 'ckp_sensor_no_start'
  | 'injector_open_misfire'
  | 'ect_sensor_open'
  | 'tps_signal_fault';

export interface VehicleSystemDef {
  id: VehicleSystemId;
  name: string;
  summary: string;
  componentIds: ComponentId[];
}

export interface WorkshopComponentMeta {
  id: ComponentId;
  name: string;
  system: VehicleSystemId;
  functionSummary: string;
  practicalExplanation: string;
  inspectionTips: string;
  torqueSpec?: string;
  removable: boolean;
  cameraPreset: CameraPreset;
  safetyWarning?: string;
  /** Optional Amharic (አማርኛ) localisation. English is used when omitted. */
  nameAm?: string;
  functionSummaryAm?: string;
  practicalExplanationAm?: string;
  inspectionTipsAm?: string;
}

export interface WorkshopToolDef {
  id: ToolId;
  name: string;
  shortName: string;
  category: 'inspection' | 'hand_tool' | 'lifting' | 'diagnostic';
  description: string;
  bestFor: string;
}

export interface PracticalStep {
  id: string;
  title: string;
  instruction: string;
  hint: string;
  safetyNote: string;
  targetComponentId: ComponentId;
  requiredToolId: ToolId;
  actionType: 'open' | 'remove' | 'install' | 'torque' | 'measure' | 'scan' | 'lift' | 'inspect';
  expectedFeedback: string;
  wrongToolFeedback?: string;
  whyItMatters?: string;
  expectedModes?: MultimeterMode[];
  cameraPreset?: CameraPreset;
  /** Optional Amharic (አማርኛ) localisation. English is used when omitted. */
  titleAm?: string;
  instructionAm?: string;
  hintAm?: string;
  safetyNoteAm?: string;
  expectedFeedbackAm?: string;
  wrongToolFeedbackAm?: string;
}

export interface MistakeRecord {
  id: string;
  stepId: string;
  stepTitle: string;
  componentId: ComponentId;
  toolId: ToolId;
  reason: string;
  timestamp: number;
}

export interface MechanicalState {
  oilLevelLiters: number;
  oilDrained: boolean;
  oilClean: boolean;
  oilFilterNew: boolean;
  oilPressurePsi: number;
  coolantLevelPct: number;
  coolantTempC: number;
  coolingPressureBar: number;
  thermostatOpenPct: number;
  thermostatFaulty: boolean;
  sparkPlugGapMm: number;
  ignitionCoilPrimaryOhm: number;
  sparkPlugResistorKohm: number;
  cylinderCompressionPsi: [number, number, number, number];
  brakePadThicknessMm: number;
  brakeRotorThicknessMm: number;
  airFilterFlowPct: number;
  torquedComponents: Partial<Record<ComponentId, number>>;
  hasActiveMechanicalFault: boolean;
  activeFaultSummary: string;
}

export type OscilloscopeSignalId =
  | 'ckp'
  | 'cmp'
  | 'injector_1'
  | 'ignition_1'
  | 'tps'
  | 'o2_lambda'
  | 'alt_ripple';

export interface BreakoutPinState {
  pin: number;
  label: string;
  wireColor: string;
  nodeId: CircuitNodeId;
  componentId: ComponentId;
  voltageV: number;
  specText: string;
  status: 'ok' | 'pulsing' | 'open' | 'fault';
  signalId?: OscilloscopeSignalId;
}

export interface EngineManagementState {
  ecmPowered: boolean;
  ecm5vRefV: number;
  canStartAndRun: boolean;
  noStartReason?: string;
  fuelRailPressureBar: number;
  fuelPumpCurrentA: number;
  fuelPumpFaulty: boolean;
  injectorCoilOhm: number;
  injectorPulseMs: number;
  injectorFaulty: boolean;
  ckpSignalVpp: number;
  ckpHz: number;
  ckpFaulty: boolean;
  cmpFaulty: boolean;
  mafGramsPerSec: number;
  mafVoltageV: number;
  ectTempC: number;
  ectVoltageV: number;
  ectFaulty: boolean;
  tpsPct: number;
  tpsVoltageV: number;
  tpsFaulty: boolean;
  o2VoltageV: number;
  breakoutPins: BreakoutPinState[];
  disconnectedConnectors: ComponentId[];
  hasActiveEmsFault: boolean;
  activeFaultSummary: string;
}

export interface WorkOrderRecord {
  orderNumber: string;
  vehicleLabel: string;
  customerComplaint: string;
  replacedParts: ComponentId[];
  clearedCodes: boolean;
  verifiedRun: boolean;
  invoiceCompleted: boolean;
}

export interface QuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface PracticalTask {
  id: string;
  title: string;
  category: 'engine' | 'maintenance' | 'brakes_suspension' | 'electrical' | 'diagnostics' | 'ignition';
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedMinutes: number;
  featured?: boolean;
  summary: string;
  linkedFaultScenario?: FaultScenarioId;
  recommendedCamera: CameraPreset;
  steps: PracticalStep[];
  quiz: QuizQuestion[];
}

export interface ObdCodeDef {
  code: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  suspectedComponents: ComponentId[];
  recommendedTaskId: string;
}

export interface FaultScenarioDef {
  id: FaultScenarioId;
  name: string;
  description: string;
  symptoms: string[];
  warningLights: Array<'check_engine' | 'battery' | 'oil' | 'coolant_temp' | 'brake_abs'>;
  telemetry: {
    idleRpm: number;
    coolantTemp: number;
    batteryVoltage: number;
    alternatorVoltage: number;
    oilPressurePsi: number;
    fuelLevel: number;
  };
  dtcCodes: ObdCodeDef[];
  repairTaskId: string;
}

export interface LiveTelemetry {
  rpm: number;
  speedKmh: number;
  coolantTemp: number;
  batteryVoltage: number;
  oilPressurePsi: number;
  fuelLevel: number;
  warningLights: Array<'check_engine' | 'battery' | 'oil' | 'coolant_temp' | 'brake_abs'>;
  dtcCodes: ObdCodeDef[];
  keyState?: IgnitionKeyState;
  alternatorVoltage?: number;
  starterCurrentA?: number;
  batteryCurrentA?: number;
  socPct?: number;
}

export interface ObdFreezeFrame {
  dtcCode: string;
  keyState: IgnitionKeyState;
  rpm: number;
  coolantTempC: number;
  systemVoltageV: number;
  alternatorVoltageV: number;
  starterCurrentA: number;
  batterySocPct: number;
  capturedAt: string;
  simulatedNotice: string;
}

export interface LabModuleDescriptor {
  id: string;
  name: string;
  status: 'active' | 'planned';
  summary: string;
}

export interface TradeDefinition {
  id: TradeId;
  name: string;
  subtitle: string;
  status: 'active' | 'blueprint';
  description: string;
  systemsCount: number;
  practicalsCount: number;
}

export interface WorkshopProgressRecord {
  completedTaskIds: string[];
  bestScores: Record<string, number>;
  quizScores: Record<string, number>;
  inspectedComponents: ComponentId[];
  certificatesEarned: string[];
  lastUpdatedAt: string;
}

export type { CircuitState, WireSegmentState } from '../sim/circuit';


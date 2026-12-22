export type CvtLanguage = 'en' | 'am';

export type CvtGear = 'P' | 'R' | 'N' | 'D' | 'S' | 'B';

export type CvtXrayMode = 'solid' | 'xray' | 'wireframe';

export type CvtFaultScenario =
  | 'none'
  | 'slipping_belt'
  | 'open_circuit_sensor'
  | 'tire_alignment';

export type CvtToolId =
  | 'inspect'
  | 'multimeter'
  | 'obd_scanner'
  | 'torque_wrench'
  | 'tread_gauge'
  | 'wire_repair'
  | 'alignment_wrench';

export type CvtCameraPreset =
  | 'overview'
  | 'cvt_cutaway'
  | 'harness'
  | 'wheel_lift'
  | 'alignment';

export type CvtDockTab = 'cvt' | 'harness' | 'alignment' | 'rubric' | 'inspector';

export type CvtPartId =
  | 'cvt_case'
  | 'torque_converter'
  | 'planetary_gearset'
  | 'primary_pulley'
  | 'secondary_pulley'
  | 'push_belt'
  | 'valve_body'
  | 'differential'
  | 'pnp_switch'
  | 'speed_sensor_nt'
  | 'speed_sensor_nout'
  | 'cvt_temp_sensor'
  | 'solenoid_pack'
  | 'abs_sensor_fl'
  | 'lift_locks'
  | 'wheel_fl'
  | 'lug_0'
  | 'lug_1'
  | 'lug_2'
  | 'lug_3'
  | 'brake_rotor'
  | 'macpherson_strut'
  | 'tie_rod_end'
  | 'tread_surface';

export interface CvtPartSpec {
  id: CvtPartId;
  nameEn: string;
  nameAm: string;
  systemEn: string;
  systemAm: string;
  descEn: string;
  descAm: string;
  specEn: string;
  specAm: string;
  safetyEn: string;
  safetyAm: string;
  wireColor?: string;
  pinLabels?: [string, string];
  cameraPreset: CvtCameraPreset;
}

export interface CvtToolDef {
  id: CvtToolId;
  labelEn: string;
  labelAm: string;
  shortEn: string;
  shortAm: string;
}

export interface CvtFaultDef {
  id: CvtFaultScenario;
  labelEn: string;
  labelAm: string;
  dtcs: string[];
  summaryEn: string;
  summaryAm: string;
}

export interface CvtKinematics {
  engineRpm: number;
  turbineRpm: number;
  primaryRpm: number;
  secondaryRpm: number;
  pulleyRatio: number;
  primarySheaveOffset: number; // 0 = wide (low ratio), 1 = narrow (high ratio)
  secondarySheaveOffset: number; // inverse of primary
  linePressureMpa: number;
  fluidTempC: number;
  beltSlipPct: number;
  vehicleSpeedKmh: number;
  activeDtcs: string[];
}

export interface DmmReading {
  partId: CvtPartId;
  voltage: string;
  resistance: string;
  openLoop: boolean;
  noteEn: string;
  noteAm: string;
}

export interface TreadReading {
  innerMm: number;
  centerMm: number;
  outerMm: number;
  unsafe: boolean;
  diagnosisEn: string;
  diagnosisAm: string;
}

export interface RubricItemDef {
  id: string;
  scenario: 'all' | CvtFaultScenario;
  labelEn: string;
  labelAm: string;
  points: number;
}

export interface SimEventEntry {
  id: string;
  time: string;
  severity: 'info' | 'pass' | 'warn' | 'safety';
  messageEn: string;
  messageAm: string;
}

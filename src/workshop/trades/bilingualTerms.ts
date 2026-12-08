import type { ComponentId, PracticalStep, ToolId } from './types';

/**
 * Shared English → Amharic automotive vocabulary used by the bilingual
 * workshop UI and by the instructor exercise generator.
 *
 * Technical automotive terms are intentionally kept in their familiar
 * English form inside parentheses so TVET trainees can recognise them on
 * real vehicles, scan tools and service manuals.
 */

export type PracticalActionType = PracticalStep['actionType'];

export const AM_COMPONENT_NAMES: Partial<Record<ComponentId, string>> = {
  hood: 'የሞተር ክዳን (ካፖርት)',
  door_fl: 'የፊት ግራ በር',
  door_fr: 'የፊት ቀኝ በር',
  trunk: 'የኋላ ሳጥን (ትራንክ)',
  engine_block: 'የሞተር ብሎክ',
  valve_cover: 'የቫልቭ ክዳን',
  pistons: 'ፒስቶኖች',
  crankshaft: 'ክራንክሻፍት',
  valves: 'ቫልቮች',
  spark_plugs: 'ስፓርክ ፕላጎች',
  ignition_coils: 'ኢግኒሽን ኮይሎች',
  air_filter_box: 'የአየር ማጣሪያ ሳጥን',
  air_filter: 'የአየር ማጣሪያ',
  oil_filler_cap: 'የዘይት መሙያ ክዳን',
  oil_dipstick: 'የዘይት መለኪያ (ዲፕስቲክ)',
  oil_filter: 'የዘይት ማጣሪያ',
  oil_drain_plug: 'የዘይት ማስወጫ መዝጊያ',
  battery: 'ባትሪ',
  battery_neg: 'አሉታዊ የባትሪ ተርሚናል',
  battery_pos: 'አዎንታዊ የባትሪ ተርሚናል',
  main_fuse: 'ዋና ፊውዝ (40A)',
  fusible_link: 'ፊውዚብል ሊንክ',
  ignition_switch: 'የመቀጣጠያ ቁልፍ',
  starter_relay: 'የስታርተር ሪሌይ',
  starter_motor: 'ስታርተር ሞተር',
  alternator: 'አልተርኔተር',
  voltage_regulator: 'የቮልቴጅ ሬጉላተር',
  ground_strap: 'የመሬት ግንኙነት (Ground Strap)',
  radiator: 'ራዲያተር',
  coolant_reservoir: 'የቀዘቀዣ ፈሳሽ ማጠራቀሚያ',
  thermostat_housing: 'የተርሞስታት መኖሪያ',
  transmission: 'ትራንስሚሽን',
  wheel_fl: 'የፊት ግራ ጎማ',
  brake_caliper: 'የብሬክ ካሊፐር',
  brake_pads: 'የብሬክ ፓዶች',
  brake_rotor: 'የብሬክ ሮተር (ዲስክ)',
  suspension_strut: 'የስስቴመንት ስትራት',
  control_arm: 'የቁጥጥር ክንድ (Control Arm)',
  dashboard: 'ዳሽቦርድ',
  obd_port: 'የOBD-II ፖርት',
  exhaust: 'የጭስ ማውጫ',
  ecm_ecu: 'ECM/ECU (የሞተር መቆጣጠሪያ)',
  fuel_pump: 'የነዳጅ ፓምፕ',
  fuel_injectors: 'የነዳጅ ኢንጀክተሮች',
  ckp_sensor: 'CKP ሴንሰር',
  cmp_sensor: 'CMP ሴንሰር',
  maf_sensor: 'MAF ሴንሰር',
  tps_throttle: 'TPS / ትሮትል',
  ect_sensor: 'ECT ሴንሰር',
  o2_sensor: 'O2 ሴንሰር',
};

export const AM_TOOL_NAMES: Record<ToolId, string> = {
  inspect: 'የመመርመሪያ እጅ (Inspect)',
  wrench: 'ስፓና / ሶኬት ቁልፍ',
  screwdriver: 'ስክሪውድራይቨር',
  torque_wrench: 'ቶርክ ሬንች',
  jack: 'ሃይድሮሊክ ጃክ / ሊፍት',
  obd_scanner: 'OBD-II ስካነር',
  multimeter: 'ሙልቲሜትር',
  oscilloscope: 'ኦሲሎስኮፕ',
  fuel_pressure_gauge: 'የነዳጅ ግፊት መለኪያ',
  thickness_gauge: 'የውፍረት መለኪያ',
  compression_gauge: 'የኮምፕሬሽን መለኪያ',
  engine_hoist: 'የሞተር ማንሳት ክሬን',
};

export const AM_ACTION_LABELS: Record<PracticalActionType, string> = {
  open: 'ክፈት',
  remove: 'አስወግድ',
  install: 'ገጥም',
  torque: 'በትክክለኛ ማጠንጠኛ አጥብቅ',
  measure: 'ለካ',
  scan: 'ስካን አድርግ',
  lift: 'አንሳ',
  inspect: 'መርምር',
};

export function amComponentName(id: ComponentId): string {
  return AM_COMPONENT_NAMES[id] || id.replace(/_/g, ' ');
}

export function amToolName(id: ToolId): string {
  return AM_TOOL_NAMES[id] || id.replace(/_/g, ' ');
}

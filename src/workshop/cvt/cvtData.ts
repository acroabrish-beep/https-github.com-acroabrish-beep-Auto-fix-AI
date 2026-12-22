import type {
  CvtCameraPreset,
  CvtFaultDef,
  CvtFaultScenario,
  CvtGear,
  CvtKinematics,
  CvtLanguage,
  CvtPartId,
  CvtPartSpec,
  CvtToolDef,
  DmmReading,
  RubricItemDef,
  TreadReading,
} from './cvtTypes';

export const FACTORY_LUG_TORQUE_NM = 103;
export const FACTORY_TOE_SPEC_DEG = 0.0;
export const FACTORY_TOE_TOL_DEG = 0.1;
export const MIN_LEGAL_TREAD_MM = 1.6;

/**
 * 4x100mm bolt pattern indices:
 * 0 = Top (12 o'clock), 1 = Bottom (6 o'clock), 2 = Left (9 o'clock), 3 = Right (3 o'clock).
 * Opposite pairs ensure an even star/cross pattern.
 */
export const LUG_OPPOSITE_MAP: Record<number, number> = {
  0: 1,
  1: 0,
  2: 3,
  3: 2,
};

export function isNextLugStarValid(completedLugs: number[], nextLug: number): boolean {
  if (completedLugs.includes(nextLug)) return false;
  if (completedLugs.length === 0 || completedLugs.length === 2) return true;
  const prev = completedLugs[completedLugs.length - 1];
  return LUG_OPPOSITE_MAP[prev] === nextLug;
}

export function getRecommendedStarLugs(completedLugs: number[]): number[] {
  if (completedLugs.length >= 4) return [];
  if (completedLugs.length === 1 || completedLugs.length === 3) {
    const opp = LUG_OPPOSITE_MAP[completedLugs[completedLugs.length - 1]];
    if (!completedLugs.includes(opp)) return [opp];
  }
  return [0, 1, 2, 3].filter((idx) => !completedLugs.includes(idx));
}

export const CVT_CAMERA_PRESETS: Array<{
  id: CvtCameraPreset;
  labelEn: string;
  labelAm: string;
}> = [
  { id: 'overview', labelEn: 'Bay Overview', labelAm: 'የዎርክሾፕ እይታ' },
  { id: 'cvt_cutaway', labelEn: 'CVT Cutaway', labelAm: 'CVT ውስጣዊ እይታ' },
  { id: 'harness', labelEn: 'Wiring Harness', labelAm: 'የሽቦ መስመር' },
  { id: 'wheel_lift', labelEn: 'Wheel & Lift', labelAm: 'ጎማ እና ሊፍት' },
  { id: 'alignment', labelEn: 'Alignment', labelAm: 'አላይመንት' },
];

export const CVT_TOOLS: CvtToolDef[] = [
  {
    id: 'inspect',
    labelEn: 'Inspect / Hand',
    labelAm: 'እጅ / ፍተሻ',
    shortEn: 'Inspect',
    shortAm: 'ፍተሻ',
  },
  {
    id: 'multimeter',
    labelEn: 'Digital Multimeter (DMM)',
    labelAm: 'ዲጂታል መልቲሜትር',
    shortEn: 'DMM',
    shortAm: 'DMM',
  },
  {
    id: 'obd_scanner',
    labelEn: 'OBD-II Scanner',
    labelAm: 'OBD-II ስካነር',
    shortEn: 'OBD-II',
    shortAm: 'OBD-II',
  },
  {
    id: 'wire_repair',
    labelEn: 'Wire Splice Kit',
    labelAm: 'የሽቦ መጠገኛ',
    shortEn: 'Splice',
    shortAm: 'ጥገና',
  },
  {
    id: 'tread_gauge',
    labelEn: 'Tire Tread Gauge',
    labelAm: 'የጎማ ጥልቀት መለኪያ',
    shortEn: 'Tread',
    shortAm: 'ጥልቀት',
  },
  {
    id: 'alignment_wrench',
    labelEn: 'Tie-Rod Wrench',
    labelAm: 'የታይ-ሮድ መፍቻ',
    shortEn: 'Align',
    shortAm: 'አላይመንት',
  },
  {
    id: 'torque_wrench',
    labelEn: 'Torque Wrench (103 N·m)',
    labelAm: 'ቶርክ ሬንች (103 N·m)',
    shortEn: 'Torque',
    shortAm: 'ቶርክ',
  },
];

export const CVT_FAULTS: CvtFaultDef[] = [
  {
    id: 'none',
    labelEn: 'Healthy Baseline',
    labelAm: 'ጤናማ ሁኔታ',
    dtcs: [],
    summaryEn: '1NZ-FE & K410/K310 Super CVT-i operating within simulated factory specs.',
    summaryAm: '1NZ-FE እና K410/K310 CVT በጤናማ መደበኛ ሁኔታ ላይ ይገኛሉ።',
  },
  {
    id: 'slipping_belt',
    labelEn: 'Fault 1: Slipping CVT Belt & Low Pressure',
    labelAm: 'ብልሽት 1: የCVT ቀበቶ መንሸራተት እና ዝቅተኛ ግፊት',
    dtcs: ['P0868', 'P2714'],
    summaryEn: 'Degraded CVT Fluid TC/FE and worn pulley faces cause belt slip in D/S/B under throttle.',
    summaryAm: 'የተበላሸ CVT Fluid TC/FE እና ያረጀ ፑሊ ፍጥነት ሲጨምር ቀበቶው እንዲንሸራተት ያደርጋል።',
  },
  {
    id: 'open_circuit_sensor',
    labelEn: 'Fault 2: Open Sensor Wire (NOUT / PNP)',
    labelAm: 'ብልሽት 2: የተቋረጠ ሴንሰር ሽቦ (NOUT / PNP)',
    dtcs: ['P0720', 'P0705'],
    summaryEn: 'Hidden open circuit inside the Secondary Speed Sensor (NOUT) harness. Probe with DMM & splice.',
    summaryAm: 'በNOUT ሴንሰር ሽቦ ውስጥ የተቋረጠ ኮንታክት አለ። በDMM ፈትሹ እና ጠግኑ።',
  },
  {
    id: 'tire_alignment',
    labelEn: 'Fault 3: Uneven Tire Wear & Toe Misalignment',
    labelAm: 'ብልሽት 3: ያልተመጣጠነ ጎማ መበላት እና አላይመንት',
    dtcs: [],
    summaryEn: 'Front-left 185/60R15 shows inner camber wear (< 1.6 mm) and +0.65° toe error.',
    summaryAm: 'የፊት ግራ 185/60R15 ጎማ ውስጠኛው ጠርዝ (< 1.6 mm) ተበልቷል፤ የቶ አንግል +0.65° ነው።',
  },
];

export const TOYOTA_WIRE_LEGEND: Array<{ code: string; hex: string; labelEn: string; labelAm: string }> = [
  { code: 'R/B', hex: '#dc2626', labelEn: '12V Ignition Power', labelAm: '12V ኃይል' },
  { code: 'W/B', hex: '#e2e8f0', labelEn: 'Chassis Ground', labelAm: 'ግራውንድ' },
  { code: 'LG/R', hex: '#4ade80', labelEn: 'NT Primary Speed', labelAm: 'NT ፍጥነት' },
  { code: 'G/Y', hex: '#eab308', labelEn: 'NOUT Secondary Speed', labelAm: 'NOUT ፍጥነት' },
  { code: 'BR', hex: '#a16207', labelEn: 'CVT Fluid Temp', labelAm: 'የዘይት ሙቀት' },
  { code: 'V/W', hex: '#a855f7', labelEn: 'PNP Range Switch', labelAm: 'PNP ማብሪያ' },
  { code: 'L/O', hex: '#38bdf8', labelEn: 'Solenoids SL1/SL2/DSL', labelAm: 'ሶሌኖይዶች' },
  { code: 'B/W', hex: '#94a3b8', labelEn: 'Front ABS Speed', labelAm: 'ABS ፍጥነት' },
];

export const CVT_PARTS: Record<CvtPartId, CvtPartSpec> = {
  cvt_case: {
    id: 'cvt_case',
    nameEn: 'K410 / K310 Aluminum Transaxle Case',
    nameAm: 'K410 / K310 የአሉሚኒየም ጊርቦክስ ከቨር',
    systemEn: 'Super CVT-i Housing',
    systemAm: 'የCVT መያዣ',
    descEn: 'Die-cast aluminum housing enclosing the torque converter, variator pulleys, valve body, and differential.',
    descAm: 'ቶርክ ኮንቨርተር፣ ፑሊዎች፣ ቫልቭ ቦዲ እና ዲፈረንሻልን የሚይዝ የአሉሚኒየም ከቨር።',
    specEn: 'Fluid: Toyota CVT Fluid TC / FE (Simulated)',
    specAm: 'ዘይት: Toyota CVT Fluid TC / FE (Simulated)',
    safetyEn: 'Allow transaxle case to cool before draining fluid or unbolting covers.',
    safetyAm: 'ከመፍታትዎ በፊት ጊርቦክሱ እንዲቀዘቅዝ ይጠብቁ።',
    cameraPreset: 'cvt_cutaway',
  },
  torque_converter: {
    id: 'torque_converter',
    nameEn: 'Torque Converter & Lock-Up Clutch',
    nameAm: 'ቶርክ ኮንቨርተር እና ሎክ-አፕ ክላች',
    systemEn: 'Hydraulic Coupling',
    systemAm: 'ሃይድሮሊክ ማገናኛ',
    descEn: 'Multiplies launch torque hydraulically and locks up smoothly at cruising speed to improve fuel economy.',
    descAm: 'በመነሻ ጊዜ ጉልበትን በዘይት ግፊት ያባዛል፤ በፍጥነት ጊዜ ደግሞ በሎክ-አፕ ይቆልፋል።',
    specEn: 'Simulated Stall Speed: ~2,200 RPM',
    specAm: 'Simulated Stall Speed: ~2,200 RPM',
    safetyEn: 'Ensure converter is fully seated on the oil pump shaft before mating engine.',
    safetyAm: 'ሞተሩን ከማገናኘትዎ በፊት ኮንቨርተሩ በትክክል መግባቱን ያረጋግጡ።',
    cameraPreset: 'cvt_cutaway',
  },
  planetary_gearset: {
    id: 'planetary_gearset',
    nameEn: 'Forward / Reverse Planetary Gearset',
    nameAm: 'ወደ ፊት / ወደ ኋላ ፕላኔተሪ ጊር',
    systemEn: 'Direction Control',
    systemAm: 'አቅጣጫ መቆጣጠሪያ',
    descEn: 'Reverses output direction in R, locks input in P/N, and passes forward drive to the primary pulley in D/S/B.',
    descAm: 'በR ወደ ኋላ፣ በD/S/B ወደ ፊት፣ በP/N ደግሞ ግንኙነቱን ይቆልፋል ወይም ያላቅቃል።',
    specEn: 'Simulated Modes: P / R / N / D / S / B',
    specAm: 'ሁኔታዎች: P / R / N / D / S / B',
    safetyEn: 'Always engage parking brake before shifting out of Park during bay checks.',
    safetyAm: 'ማርሽ ከመቀየርዎ በፊት የእጅ ፍሬን ይያዙ።',
    cameraPreset: 'cvt_cutaway',
  },
  primary_pulley: {
    id: 'primary_pulley',
    nameEn: 'Primary (Drive) Hydraulic Pulley',
    nameAm: 'ዋና (አሽከርካሪ) ሃይድሮሊክ ፑሊ',
    systemEn: 'CVT Variator',
    systemAm: 'CVT ቫሪዬተር',
    descEn: 'Moveable conical sheave pushed by hydraulic line pressure to vary the belt pitch radius continuously.',
    descAm: 'በዘይት ግፊት እየተንቀሳቀሰ የቀበቶውን ዲያሜትር እና የማርሽ ሬሾ በተከታታይ ይቀይራል።',
    specEn: 'Low Ratio: 2.39 • High Ratio: 0.43 (Sim)',
    specAm: 'ዝቅተኛ ሬሾ: 2.39 • ከፍተኛ ሬሾ: 0.43 (Sim)',
    safetyEn: 'Inspect pulley sheaves for scoring if belt slippage code P0868 occurs.',
    safetyAm: 'P0868 ከታየ የፑሊውን ፊት ለጭረት ይፈትሹ።',
    cameraPreset: 'cvt_cutaway',
  },
  secondary_pulley: {
    id: 'secondary_pulley',
    nameEn: 'Secondary (Driven) Hydraulic Pulley',
    nameAm: 'ተከታይ (ተሽከርካሪ) ሃይድሮሊክ ፑሊ',
    systemEn: 'CVT Variator',
    systemAm: 'CVT ቫሪዬተር',
    descEn: 'Applies clamping pressure opposite the primary pulley to keep the steel push-belt tight and transfer torque to the diff.',
    descAm: 'የብረት ፑሽ-ቤልቱን አጥብቆ በመያዝ ጉልበትን ወደ ዲፈረንሻል ያስተላልፋል።',
    specEn: 'Clamping Pressure: 0.8–4.2 MPa (Simulated)',
    specAm: 'ግፊት: 0.8–4.2 MPa (Simulated)',
    safetyEn: 'Low clamping pressure destroys both belt edges and pulley faces rapidly.',
    safetyAm: 'ዝቅተኛ ግፊት ቀበቶውንና ፑሊውን በፍጥነት ይጎዳል።',
    cameraPreset: 'cvt_cutaway',
  },
  push_belt: {
    id: 'push_belt',
    nameEn: 'Steel Push-Belt Assembly',
    nameAm: 'የብረት ፑሽ-ቤልት (Push-Belt)',
    systemEn: 'CVT Torque Transfer',
    systemAm: 'CVT ጉልበት ማስተላለፊያ',
    descEn: 'Stacked hardened-steel V-elements held by layered maraging steel bands transmitting torque by compression.',
    descAm: 'በተደራረቡ የብረት ንጣፎች የተሰራ እና ጉልበትን በመግፋት የሚያስተላልፍ ቀበቶ።',
    specEn: 'Simulated Wear Limit: 0%–2% slip normal',
    specAm: 'መደበኛ መንሸራተት: 0%–2%',
    safetyEn: 'Replace degraded CVT fluid immediately if belt slip exceeds 8%.',
    safetyAm: 'መንሸራተቱ ከ8% ከበለጠ CVT ዘይቱን ወዲያውኑ ይቀይሩ።',
    cameraPreset: 'cvt_cutaway',
  },
  valve_body: {
    id: 'valve_body',
    nameEn: 'Hydraulic Valve Body & Solenoids',
    nameAm: 'ሃይድሮሊክ ቫልቭ ቦዲ እና ሶሌኖይዶች',
    systemEn: 'Hydraulic Control',
    systemAm: 'ሃይድሮሊክ መቆጣጠሪያ',
    descEn: 'Channels regulated CVT fluid to the sheaves and lock-up clutch using linear solenoids SL1, SL2, and DSL.',
    descAm: 'በSL1፣ SL2 እና DSL ሶሌኖይዶች በመታገዝ የዘይት ግፊቱን ወደ ፑሊዎች ያከፋፍላል።',
    specEn: 'Line Pressure Spec: 1.2–4.5 MPa (Sim)',
    specAm: 'መደበኛ ግፊት: 1.2–4.5 MPa (Sim)',
    safetyEn: 'Keep clean lint-free workspace when inspecting spool valves.',
    safetyAm: 'ቫልቭ ቦዲ ሲፈተሽ ንጹህ ቦታ ይጠቀሙ።',
    cameraPreset: 'cvt_cutaway',
  },
  differential: {
    id: 'differential',
    nameEn: 'Front Differential & CV Axles',
    nameAm: 'የፊት ዲፈረንሻል እና አክስሎች',
    systemEn: 'Final Drive',
    systemAm: 'መጨረሻ አሽከርካሪ',
    descEn: 'Splits torque from the secondary reduction gear to left and right front wheels via flexible CV axle shafts.',
    descAm: 'ጉልበቱን ወደ ግራና ቀኝ የፊት ጎማዎች በCV አክስሎች ያከፋፍላል።',
    specEn: 'Simulated Final Drive: 4.53:1',
    specAm: 'Simulated Final Drive: 4.53:1',
    safetyEn: 'Inspect CV rubber boots for grease tears before road testing.',
    safetyAm: 'የCV ቡት ጎማ እንዳልተቀደደ ያረጋግጡ።',
    cameraPreset: 'cvt_cutaway',
  },
  pnp_switch: {
    id: 'pnp_switch',
    nameEn: 'Park / Neutral Position (PNP) Switch',
    nameAm: 'PNP ማብሪያ (Park/Neutral)',
    systemEn: 'CVT Wiring Harness',
    systemAm: 'የCVT ሽቦ መስመር',
    descEn: 'Informs the ECM/TCM of selected shift lever range (P-R-N-D-S-B) and prevents cranking outside P or N.',
    descAm: 'የተመረጠውን ማርሽ (P-R-N-D-S-B) ለECU ያሳውቃል፤ ከP እና N ውጭ ሞተር እንዳይነሳ ይከላከላል።',
    specEn: 'Pin 1: 12.0V Ign • Pin 2: Range Signal (Sim)',
    specAm: 'ፒን 1: 12.0V • ፒን 2: ሲግናል (Sim)',
    safetyEn: 'Use DMM in DCV / Ohms mode; never short battery positive to signal pins.',
    safetyAm: 'DMM ብቻ ይጠቀሙ፤ ፒኖችን በቀጥታ አያገናኙ።',
    wireColor: 'V/W (Violet/White)',
    pinLabels: ['PNP-IGN (12V)', 'PNP-SIG'],
    cameraPreset: 'harness',
  },
  speed_sensor_nt: {
    id: 'speed_sensor_nt',
    nameEn: 'Primary Speed Sensor (NT)',
    nameAm: 'ዋና የፍጥነት ሴንሰር (NT)',
    systemEn: 'CVT Wiring Harness',
    systemAm: 'የCVT ሽቦ መስመር',
    descEn: 'Reads primary pulley input shaft RPM so the TCM calculates real-time variator ratio and slip.',
    descAm: 'የዋናውን ፑሊ RPM በማንበብ ትክክለኛውን የማርሽ ሬሾ ለTCM ያሰላል።',
    specEn: 'Pin 1: 5.0V Ref • Pin 2: 560–680 Ω (Sim)',
    specAm: 'ፒን 1: 5.0V • ፒን 2: 560–680 Ω (Sim)',
    safetyEn: 'Unplug gently by pressing the locking tab — do not pull the wires.',
    safetyAm: 'ክሊፑን በመጫን ይፍቱ፤ ሽቦውን አይሳቡ።',
    wireColor: 'LG/R (Light Green/Red)',
    pinLabels: ['NT+ (5V)', 'NT- (GND)'],
    cameraPreset: 'harness',
  },
  speed_sensor_nout: {
    id: 'speed_sensor_nout',
    nameEn: 'Secondary Speed Sensor (NOUT)',
    nameAm: 'ተከታይ የፍጥነት ሴንሰር (NOUT)',
    systemEn: 'CVT Wiring Harness',
    systemAm: 'የCVT ሽቦ መስመር',
    descEn: 'Monitors driven pulley output RPM. An open wire triggers DTC P0720 and harsh limp-mode shifting.',
    descAm: 'የተከታዩን ፑሊ ፍጥነት ይቆጣጠራል። የተቋረጠ ሽቦ DTC P0720 ያስነሳል።',
    specEn: 'Healthy: 5.0V Ref / 620 Ω • Open: 0V / OL',
    specAm: 'ጤናማ: 5.0V / 620 Ω • የተቋረጠ: 0V / OL',
    safetyEn: 'Turn ignition OFF before probing resistance (Ω) or splicing wire.',
    safetyAm: 'ሬዚስታንስ (Ω) ከመለካትዎ ወይም ሽቦ ከመጠገንዎ በፊት ኢግኒሽን ያጥፉ።',
    wireColor: 'G/Y (Green/Yellow)',
    pinLabels: ['NOUT+ (5V)', 'NOUT- (GND)'],
    cameraPreset: 'harness',
  },
  cvt_temp_sensor: {
    id: 'cvt_temp_sensor',
    nameEn: 'CVT Oil Temperature Sensor',
    nameAm: 'የCVT ዘይት ሙቀት ሴንሰር',
    systemEn: 'CVT Wiring Harness',
    systemAm: 'የCVT ሽቦ መስመር',
    descEn: 'NTC thermistor monitoring CVT fluid temperature to adjust line pressure and prevent overheating.',
    descAm: 'የCVT ዘይቱን ሙቀት በመለካት የግፊት መጠኑን ያስተካክላል።',
    specEn: 'At 80°C: ~0.9 kΩ • 2.4V Signal (Sim)',
    specAm: 'በ80°C: ~0.9 kΩ • 2.4V (Sim)',
    safetyEn: 'Allow fluid to cool below 45°C before servicing internal temp wiring.',
    safetyAm: 'ሽቦውን ከመንካትዎ በፊት ዘይቱ እንዲቀዘቅዝ ይጠብቁ።',
    wireColor: 'BR (Brown)',
    pinLabels: ['THO-SIG', 'E2 (GND)'],
    cameraPreset: 'harness',
  },
  solenoid_pack: {
    id: 'solenoid_pack',
    nameEn: 'Shift Solenoids Connector (SL1, SL2, DSL)',
    nameAm: 'የሶሌኖይድ ኮኔክተር (SL1, SL2, DSL)',
    systemEn: 'CVT Wiring Harness',
    systemAm: 'የCVT ሽቦ መስመር',
    descEn: 'Drives linear pressure-control solenoids regulating primary/secondary pulleys and lock-up clutch.',
    descAm: 'የፑሊዎችን እና የሎክ-አፕ ክላችን ግፊት የሚቆጣጠሩ ሶሌኖይዶችን ያገናኛል።',
    specEn: 'Coil Resistance: 5.0–5.6 Ω at 20°C (Sim)',
    specAm: 'የኮይል ሬዚስታንስ: 5.0–5.6 Ω (Sim)',
    safetyEn: 'Keep oil away from connector pins to prevent high-resistance corrosion.',
    safetyAm: 'ዘይት ወደ ፒኖቹ እንዳይገባ ይጠንቀቁ።',
    wireColor: 'L/O (Blue/Orange)',
    pinLabels: ['SL1/SL2 (PWM)', 'DSL (GND)'],
    cameraPreset: 'harness',
  },
  abs_sensor_fl: {
    id: 'abs_sensor_fl',
    nameEn: 'Front-Left ABS Wheel Speed Sensor',
    nameAm: 'የፊት ግራ ABS የጎማ ፍጥነት ሴንሰር',
    systemEn: 'Chassis Wiring Harness',
    systemAm: 'የቻሲስ ሽቦ መስመር',
    descEn: 'Reports wheel speed to ABS/VSC and cross-checks CVT output speed during braking and traction events.',
    descAm: 'የጎማውን ፍጥነት ለABS/VSC ያሳውቃል እንዲሁም ከCVT ፍጥነት ጋር ያነጻጽራል።',
    specEn: 'Pin 1: 12V Supply • Pin 2: Active Signal (Sim)',
    specAm: 'ፒን 1: 12V • ፒን 2: ሲግናል (Sim)',
    safetyEn: 'Keep sensor cable clipped clear of the brake rotor and steering stop.',
    safetyAm: 'ገመዱ ከፍሬን ዲስክ ጋር እንዳይነካካ ያረጋግጡ።',
    wireColor: 'B/W (Black/White)',
    pinLabels: ['ABS-FL+', 'ABS-FL-'],
    cameraPreset: 'wheel_lift',
  },
  lift_locks: {
    id: 'lift_locks',
    nameEn: 'Two-Post Lift Safety Arm Locks',
    nameAm: 'የሊፍት እጅ መቆለፊያዎች (Safety Locks)',
    systemEn: 'Workshop Safety',
    systemAm: 'የዎርክሾፕ ደህንነት',
    descEn: 'Mechanical swing-arm restraint locks and carriage safety catches that support the vehicle independently of hydraulics.',
    descAm: 'መኪናውን በሃይድሮሊክ ሳይሆን በብረት መቆለፊያ በደህንነት የሚደግፉ መሳሪያዎች።',
    specEn: 'Required BEFORE removing wheels or working underneath',
    specAm: 'ጎማ ከመፍታትዎ ወይም ከመኪና ስር ከመሥራትዎ በፊት ግዴታ ነው',
    safetyEn: 'CRITICAL: Never raise or work under a vehicle without engaging lift arm locks.',
    safetyAm: 'ማስጠንቀቂያ: መቆለፊያዎቹን ሳይቆልፉ ከመኪና ስር በፍጹም አይሥሩ።',
    cameraPreset: 'wheel_lift',
  },
  wheel_fl: {
    id: 'wheel_fl',
    nameEn: 'Front-Left 185/60R15 Wheel Assembly',
    nameAm: 'የፊት ግራ 185/60R15 ጎማ',
    systemEn: 'Wheel & Tire',
    systemAm: 'ጎማ እና ሪም',
    descEn: '4×100mm bolt-circle alloy wheel fitted with 185/60R15 radial tire. Inspect tread wear and balance.',
    descAm: '4×100mm ቦልት ያለው 185/60R15 ጎማ። የጥርስ መበላት እና ባላንስ ይፈትሹ።',
    specEn: 'Lug Torque: 103 N·m • Min Tread: 1.6 mm',
    specAm: 'ቶርክ: 103 N·m • ዝቅተኛ ጥልቀት: 1.6 mm',
    safetyEn: 'Loosen and torque all 4 lug nuts strictly in a cross / star pattern.',
    safetyAm: '4ቱንም ቦልቶች በኮከብ/መስቀል ቅደም ተከተል ይፍቱ እና ያጥብቁ።',
    cameraPreset: 'wheel_lift',
  },
  lug_0: {
    id: 'lug_0',
    nameEn: 'Lug Nut #1 (Top / 12 o’clock)',
    nameAm: 'የጎማ ቦልት #1 (ላይ)',
    systemEn: '4×100mm Hub Fasteners',
    systemAm: '4×100mm ቦልቶች',
    descEn: '21mm hex lug nut on top stud of the 4×100mm front hub. Pair with Bottom (#2) for star pattern.',
    descAm: 'የላይኛው 21mm ቦልት። በመስቀል ቅደም ተከተል ከታችኛው (#2) ጋር ይፍቱ/ያጥብቁ።',
    specEn: 'Simulated Spec: 103 N·m (76 ft·lbf)',
    specAm: 'Simulated Spec: 103 N·m',
    safetyEn: 'Do not over-torque with impact wrenches; finish with a calibrated torque wrench.',
    safetyAm: 'መጨረሻውን ሁልጊዜ በቶርክ ሬንች ያጥብቁ።',
    cameraPreset: 'wheel_lift',
  },
  lug_1: {
    id: 'lug_1',
    nameEn: 'Lug Nut #2 (Bottom / 6 o’clock)',
    nameAm: 'የጎማ ቦልት #2 (ታች)',
    systemEn: '4×100mm Hub Fasteners',
    systemAm: '4×100mm ቦልቶች',
    descEn: '21mm hex lug nut opposite Top (#1) on the 4×100mm hub.',
    descAm: 'ከላይኛው (#1) ተቃራኒ የሚገኘው የታችኛው 21mm ቦልት።',
    specEn: 'Simulated Spec: 103 N·m (76 ft·lbf)',
    specAm: 'Simulated Spec: 103 N·m',
    safetyEn: 'Torque in star sequence to prevent brake rotor warping.',
    safetyAm: 'ዲስኩ እንዳይጣመም በመስቀል ቅደም ተከተል ያጥብቁ።',
    cameraPreset: 'wheel_lift',
  },
  lug_2: {
    id: 'lug_2',
    nameEn: 'Lug Nut #3 (Left / 9 o’clock)',
    nameAm: 'የጎማ ቦልት #3 (ግራ)',
    systemEn: '4×100mm Hub Fasteners',
    systemAm: '4×100mm ቦልቶች',
    descEn: '21mm hex lug nut on left stud. Pair with Right (#4) for star pattern.',
    descAm: 'የግራ 21mm ቦልት። ከቀኙ (#4) ጋር በመስቀል ቅደም ተከተል ይሥሩ።',
    specEn: 'Simulated Spec: 103 N·m (76 ft·lbf)',
    specAm: 'Simulated Spec: 103 N·m',
    safetyEn: 'Ensure conical seat faces inward against the wheel.',
    safetyAm: 'የቦልቱ ሾጣጣ ፊት ወደ ውስጥ መግባቱን ያረጋግጡ።',
    cameraPreset: 'wheel_lift',
  },
  lug_3: {
    id: 'lug_3',
    nameEn: 'Lug Nut #4 (Right / 3 o’clock)',
    nameAm: 'የጎማ ቦልት #4 (ቀኝ)',
    systemEn: '4×100mm Hub Fasteners',
    systemAm: '4×100mm ቦልቶች',
    descEn: '21mm hex lug nut opposite Left (#3) on the 4×100mm hub.',
    descAm: 'ከግራው (#3) ተቃራኒ የሚገኘው የቀኝ 21mm ቦልት።',
    specEn: 'Simulated Spec: 103 N·m (76 ft·lbf)',
    specAm: 'Simulated Spec: 103 N·m',
    safetyEn: 'Re-check lug torque after first 50–100 km in real workshops.',
    safetyAm: 'በእውነተኛ ዎርክሾፕ ከ50–100 ኪ.ሜ በኋላ ቶርኩን ዳግም ይፈትሹ።',
    cameraPreset: 'wheel_lift',
  },
  brake_rotor: {
    id: 'brake_rotor',
    nameEn: 'Ventilated Brake Rotor & Knuckle',
    nameAm: 'የአየር ማስገቢያ ፍሬን ዲስክ እና ናክል',
    systemEn: 'Braking & Hub',
    systemAm: 'ፍሬን እና ሃብ',
    descEn: 'Front ventilated cast-iron disc rotor mounted behind the 4×100mm wheel hub.',
    descAm: 'ከ4×100mm ሃብ ጀርባ የሚገኝ የፍሬን ዲስክ።',
    specEn: 'Simulated Runout Limit: < 0.05 mm',
    specAm: 'Simulated Runout Limit: < 0.05 mm',
    safetyEn: 'Never inhale brake dust; avoid touching hot rotors.',
    safetyAm: 'የፍሬን አቧራ አይተንፍሱ፤ ትኩስ ዲስክ አይንኩ።',
    cameraPreset: 'alignment',
  },
  macpherson_strut: {
    id: 'macpherson_strut',
    nameEn: 'MacPherson Strut & Coil Spring',
    nameAm: 'ማክፈርሰን ስትራት እና ኮይል ስፕሪንግ',
    systemEn: 'Front Suspension',
    systemAm: 'የፊት ሰስፔንሽን',
    descEn: 'Combines helical coil spring and hydraulic damper; defines steering axis and front camber geometry.',
    descAm: 'ስፕሪንግ እና ሾክ አብዞርበርን ያጣመረ ሲሆን የካምበር አንግልን ይይዛል።',
    specEn: 'Simulated Camber: -0.4° ± 0.75°',
    specAm: 'Simulated Camber: -0.4° ± 0.75°',
    safetyEn: 'NEVER remove top strut nut without a certified coil spring compressor.',
    safetyAm: 'ያለ ስፕሪንግ ኮምፕረሰር የስትራት ቦልት በፍጹም አይፍቱ።',
    cameraPreset: 'alignment',
  },
  tie_rod_end: {
    id: 'tie_rod_end',
    nameEn: 'Outer Tie-Rod End (Toe Adjustment)',
    nameAm: 'የውጭ ታይ-ሮድ ጫፍ (Toe ማስተካከያ)',
    systemEn: 'Steering & Alignment',
    systemAm: 'መሪ እና አላይመንት',
    descEn: 'Threaded adjuster controlling front wheel toe angle. Out-of-spec toe causes rapid feathered/inner tire wear.',
    descAm: 'የጎማውን ቶ (Toe) አንግል የሚያስተካክል ክፍል። ስህተት ከኖረው ጎማውን በፍጥነት ይበላል።',
    specEn: 'Factory Toe Spec: 0.00° ± 0.10° (Sim)',
    specAm: 'የፋብሪካ ቶ መስፈርት: 0.00° ± 0.10° (Sim)',
    safetyEn: 'Tighten locknut after setting toe and keep steering wheel centered.',
    safetyAm: 'ቶ ከተስተካከለ በኋላ መቆለፊያውን ያጥብቁ።',
    cameraPreset: 'alignment',
  },
  tread_surface: {
    id: 'tread_surface',
    nameEn: '185/60R15 Tire Tread Surface',
    nameAm: 'የ185/60R15 ጎማ ጥርስ (Tread)',
    systemEn: 'Tire Inspection',
    systemAm: 'የጎማ ፍተሻ',
    descEn: 'Measure inner, center, and outer grooves with the virtual Tire Tread Gauge. Flag any groove under 1.6 mm.',
    descAm: 'ውስጠኛ፣ መካከለኛ እና ውጫዊ ቦዮችን በመለኪያው ይለኩ። ከ1.6 mm በታች ያለው አደገኛ ነው።',
    specEn: 'Legal Minimum: 1.6 mm • New: ~7.8 mm',
    specAm: 'ዝቅተኛ ህጋዊ: 1.6 mm • አዲስ: ~7.8 mm',
    safetyEn: 'Inner-edge wear indicates excessive camber or toe misalignment.',
    safetyAm: 'ውስጠኛው ጠርዝ መበላት የካምበር ወይም ቶ ችግርን ያሳያል።',
    cameraPreset: 'wheel_lift',
  },
};

export const CVT_RUBRIC_ITEMS: RubricItemDef[] = [
  {
    id: 'f1_obd',
    scenario: 'slipping_belt',
    labelEn: 'Scan CVT Pressure DTC (P0868 / P2714)',
    labelAm: 'P0868 / P2714 ኮድ በOBD-II አንብብ',
    points: 10,
  },
  {
    id: 'f1_fluid',
    scenario: 'slipping_belt',
    labelEn: 'Replace Degraded CVT Fluid TC/FE & Service Belt',
    labelAm: 'CVT Fluid TC/FE ቀይር እና ቀበቶ አገልግል',
    points: 20,
  },
  {
    id: 'f2_dmm',
    scenario: 'open_circuit_sensor',
    labelEn: 'Probe Open Sensor Pin with DMM (0V / OL)',
    labelAm: 'የተቋረጠውን ፒን በDMM ፈትሽ (0V / OL)',
    points: 15,
  },
  {
    id: 'f2_obd',
    scenario: 'open_circuit_sensor',
    labelEn: 'Scan Sensor DTC (P0720 / P0705)',
    labelAm: 'P0720 / P0705 ኮድ በOBD-II አንብብ',
    points: 10,
  },
  {
    id: 'f2_splice',
    scenario: 'open_circuit_sensor',
    labelEn: 'Splice Broken Wire & Re-seat Plug',
    labelAm: 'የተቋረጠውን ሽቦ ጠግን እና ፕላጉን መልስ',
    points: 15,
  },
  {
    id: 'f3_safety_lift',
    scenario: 'tire_alignment',
    labelEn: 'Raise Two-Post Lift & Engage Safety Locks',
    labelAm: 'ሊፍቱን አንሳ እና መቆለፊያዎችን ቆልፍ',
    points: 5,
  },
  {
    id: 'f3_tread',
    scenario: 'tire_alignment',
    labelEn: 'Measure Tire Tread & Flag < 1.6 mm Wear',
    labelAm: 'የጎማ ጥልቀት ለካ (< 1.6 mm ምልክት አድርግ)',
    points: 5,
  },
  {
    id: 'f3_star_remove',
    scenario: 'tire_alignment',
    labelEn: 'Loosen 4×100mm Lugs in Star Pattern & Remove Wheel',
    labelAm: '4ቱንም ቦልቶች በመስቀል ቅደም ተከተል ፍታና ጎማ አውጣ',
    points: 5,
  },
  {
    id: 'f3_align_balance',
    scenario: 'tire_alignment',
    labelEn: 'Adjust Tie-Rod Toe (0.00° ± 0.10°) & Balance Wheel',
    labelAm: 'ታይ-ሮድ ቶ (0.00° ± 0.10°) አስተካክል እና ባላንስ አድርግ',
    points: 10,
  },
  {
    id: 'f3_torque',
    scenario: 'tire_alignment',
    labelEn: 'Torque All 4 Lug Nuts to 103 N·m (Star Pattern)',
    labelAm: '4ቱንም ቦልቶች በ103 N·m (መስቀል) አጥብቅ',
    points: 5,
  },
];

export function computeCvtKinematics(params: {
  engineRunning: boolean;
  gear: CvtGear;
  throttlePct: number;
  faultScenario: CvtFaultScenario;
  fluidReplaced: boolean;
  beltServiced: boolean;
  wireSpliced: boolean;
  sensorUnplugged: boolean;
  elapsedSec: number;
}): CvtKinematics {
  const {
    engineRunning,
    gear,
    throttlePct,
    faultScenario,
    fluidReplaced,
    beltServiced,
    wireSpliced,
    sensorUnplugged,
    elapsedSec,
  } = params;

  const t = Math.max(0, Math.min(100, throttlePct)) / 100;
  const activeDtcs: string[] = [];

  const beltFaultActive = faultScenario === 'slipping_belt' && !(fluidReplaced && beltServiced);
  const wireFaultActive =
    (faultScenario === 'open_circuit_sensor' && !wireSpliced) || sensorUnplugged;

  if (beltFaultActive && (t > 0.28 || !engineRunning)) {
    activeDtcs.push('P0868', 'P2714');
  }
  if (wireFaultActive) {
    activeDtcs.push('P0720');
    if (faultScenario === 'open_circuit_sensor' && !wireSpliced) {
      activeDtcs.push('P0705');
    }
  }

  if (!engineRunning) {
    return {
      engineRpm: 0,
      turbineRpm: 0,
      primaryRpm: 0,
      secondaryRpm: 0,
      pulleyRatio: 2.39,
      primarySheaveOffset: 0.08,
      secondarySheaveOffset: 0.92,
      linePressureMpa: 0,
      fluidTempC: 32,
      beltSlipPct: 0,
      vehicleSpeedKmh: 0,
      activeDtcs,
    };
  }

  const maxRpm = gear === 'S' ? 5400 : gear === 'B' ? 4600 : 4800;
  const idleRpm = gear === 'P' || gear === 'N' ? 760 : 720;
  const jitter = beltFaultActive && t > 0.35 ? Math.sin(elapsedSec * 21) * 180 : 0;
  const engineRpm = Math.round(idleRpm + t * (maxRpm - idleRpm) + jitter);

  const inDrive = gear === 'D' || gear === 'S' || gear === 'B' || gear === 'R';
  const turbineRpm = inDrive
    ? Math.round(engineRpm * (0.78 + 0.19 * Math.min(1, t * 1.4)))
    : Math.round(engineRpm * 0.15);

  // Ratio curve: 2.39 low → 0.43 overdrive in D; S holds lower ratio longer; B holds engine braking ratio
  let pulleyRatio = 2.39;
  if (gear === 'D') {
    pulleyRatio = 2.39 - t * 1.88;
  } else if (gear === 'S') {
    pulleyRatio = 2.39 - t * 1.38;
  } else if (gear === 'B') {
    pulleyRatio = 2.39 - t * 0.85;
  } else if (gear === 'R') {
    pulleyRatio = 2.15;
  }
  if (wireFaultActive && inDrive) {
    // Limp mode locks ratio conservatively
    pulleyRatio = 1.95;
  }

  const primarySheaveOffset = Math.max(0.05, Math.min(0.95, (2.39 - pulleyRatio) / (2.39 - 0.43)));
  const secondarySheaveOffset = 1 - primarySheaveOffset;

  const primaryRpm = inDrive ? turbineRpm : 0;
  const beltSlipPct =
    beltFaultActive && inDrive && t > 0.28
      ? Math.min(48, Math.round(14 + t * 28 + Math.abs(Math.sin(elapsedSec * 13)) * 8))
      : inDrive
      ? Math.round(t * 1.2 * 10) / 10
      : 0;

  const slipFactor = 1 - beltSlipPct / 100;
  const erratic =
    beltFaultActive && inDrive && t > 0.28 ? Math.sin(elapsedSec * 17) * 260 : 0;
  const secondaryRpm = inDrive
    ? Math.max(0, Math.round((primaryRpm / pulleyRatio) * slipFactor + erratic))
    : 0;

  const nominalPressure = 1.15 + t * 2.85 + (gear === 'S' || gear === 'B' ? 0.3 : 0);
  const linePressureMpa = Number(
    Math.max(0.45, beltFaultActive ? nominalPressure * 0.42 : nominalPressure).toFixed(2)
  );
  const fluidTempC = Math.round(
    (beltFaultActive ? 98 : 82) + t * (beltFaultActive ? 22 : 8)
  );

  const vehicleSpeedKmh = inDrive
    ? Math.max(0, Math.round((secondaryRpm * 0.028) * 10) / 10)
    : 0;

  return {
    engineRpm,
    turbineRpm,
    primaryRpm,
    secondaryRpm,
    pulleyRatio: Number(pulleyRatio.toFixed(2)),
    primarySheaveOffset,
    secondarySheaveOffset,
    linePressureMpa,
    fluidTempC,
    beltSlipPct,
    vehicleSpeedKmh,
    activeDtcs,
  };
}

export function getDmmReadingForPart(params: {
  partId: CvtPartId;
  faultScenario: CvtFaultScenario;
  wireSpliced: boolean;
  detached: boolean;
}): DmmReading {
  const { partId, faultScenario, wireSpliced, detached } = params;
  const openNout =
    partId === 'speed_sensor_nout' &&
    ((faultScenario === 'open_circuit_sensor' && !wireSpliced) || detached);

  if (openNout) {
    return {
      partId,
      voltage: '0.00 V DC',
      resistance: 'OL (Open Loop)',
      openLoop: true,
      noteEn: 'FAULT FOUND: Open circuit on NOUT G/Y signal wire! Use Wire Splice Kit to repair.',
      noteAm: 'ብልሽት ተገኝቷል: የNOUT (G/Y) ሽቦ ተቋርጧል! በሽቦ መጠገኛ ይጠግኑ።',
    };
  }

  if (detached) {
    return {
      partId,
      voltage: '0.00 V DC',
      resistance: 'OL (Unplugged)',
      openLoop: true,
      noteEn: 'Connector is unplugged. Re-seat plug before testing load continuity.',
      noteAm: 'ኮኔክተሩ ተነቅሏል። ፍተሻ ከማጠናቀቅዎ በፊት መልሰው ይሰኩት።',
    };
  }

  switch (partId) {
    case 'pnp_switch':
      return {
        partId,
        voltage: '12.18 V DC',
        resistance: '1.2 Ω (Closed)',
        openLoop: false,
        noteEn: 'PNP switch power and range contact verified within simulated Toyota spec.',
        noteAm: 'የPNP ማብሪያ ኃይል እና ኮንታክት በመደበኛ መስፈርት ውስጥ ነው።',
      };
    case 'speed_sensor_nt':
      return {
        partId,
        voltage: '5.01 V DC',
        resistance: '615 Ω',
        openLoop: false,
        noteEn: 'Primary Speed Sensor (NT) reference voltage & coil continuity OK.',
        noteAm: 'የNT ፍጥነት ሴንሰር ቮልቴጅ እና ሬዚስታንስ ጤናማ ነው።',
      };
    case 'speed_sensor_nout':
      return {
        partId,
        voltage: '4.98 V DC',
        resistance: '622 Ω',
        openLoop: false,
        noteEn: wireSpliced
          ? 'REPAIRED: NOUT continuity & 5V reference restored after wire splice.'
          : 'Secondary Speed Sensor (NOUT) continuity & 5V reference OK.',
        noteAm: wireSpliced
          ? 'ተጠግኗል: የNOUT 5V እና ኮንቲኒውቲ ተመልሷል።'
          : 'የNOUT ሴንሰር ቮልቴጅ እና ሬዚስታንስ ጤናማ ነው።',
      };
    case 'cvt_temp_sensor':
      return {
        partId,
        voltage: '2.42 V DC',
        resistance: '910 Ω',
        openLoop: false,
        noteEn: 'NTC thermistor resistance tracks warm CVT fluid accurately.',
        noteAm: 'የዘይት ሙቀት ሴንሰር ጤናማ ንባብ ያሳያል።',
      };
    case 'solenoid_pack':
      return {
        partId,
        voltage: '11.95 V PWM',
        resistance: '5.3 Ω',
        openLoop: false,
        noteEn: 'SL1 / SL2 / DSL solenoid coils test healthy (5.0–5.6 Ω spec).',
        noteAm: 'SL1 / SL2 / DSL ሶሌኖይድ ኮይሎች ጤናማ ናቸው (5.0–5.6 Ω)።',
      };
    case 'abs_sensor_fl':
      return {
        partId,
        voltage: '12.04 V DC',
        resistance: '1.14 kΩ',
        openLoop: false,
        noteEn: 'Front-left ABS wheel speed sensor circuit continuity verified.',
        noteAm: 'የፊት ግራ ABS ሴንሰር ጤናማ ነው።',
      };
    default:
      return {
        partId,
        voltage: 'N/A',
        resistance: 'N/A',
        openLoop: false,
        noteEn: 'Select an electrical harness connector to probe pin voltage & continuity.',
        noteAm: 'ቮልቴጅ እና ኮንቲኒውቲ ለመለካት የኤሌክትሪክ ኮኔክተር ይምረጡ።',
      };
  }
}

export function getTreadReading(params: {
  faultScenario: CvtFaultScenario;
  toeDeg: number;
}): TreadReading {
  const { faultScenario, toeDeg } = params;
  const outOfToe = Math.abs(toeDeg - FACTORY_TOE_SPEC_DEG) > FACTORY_TOE_TOL_DEG;

  if (faultScenario === 'tire_alignment') {
    return {
      innerMm: 1.1,
      centerMm: 4.8,
      outerMm: 5.4,
      unsafe: true,
      diagnosisEn: outOfToe
        ? 'UNSAFE (< 1.6 mm inner edge): Camber/Toe wear detected! Adjust tie-rod toe to 0.00° ± 0.10°.'
        : 'Inner edge worn (< 1.6 mm — replace tire recommended). Toe angle is now within spec.',
      diagnosisAm: outOfToe
        ? 'አደገኛ (< 1.6 mm ውስጠኛ ጠርዝ): የአላይመንት መበላት ተገኝቷል! ቶ አንግልን ወደ 0.00° ± 0.10° ያስተካክሉ።'
        : 'ውስጠኛው ጠርዝ ተበልቷል (< 1.6 mm — ጎማ መቀየር ይመከራል)። ቶ አሁን በመስፈርት ውስጥ ነው።',
    };
  }

  return {
    innerMm: 6.4,
    centerMm: 6.6,
    outerMm: 6.3,
    unsafe: false,
    diagnosisEn: 'Even tread depth across all grooves (> 1.6 mm legal minimum).',
    diagnosisAm: 'በሁሉም ቦዮች ላይ የተመጣጠነ የጎማ ጥልቀት (> 1.6 mm)።',
  };
}

export function labelByLang(lang: CvtLanguage, en: string, am: string): string {
  return lang === 'am' ? am : en;
}

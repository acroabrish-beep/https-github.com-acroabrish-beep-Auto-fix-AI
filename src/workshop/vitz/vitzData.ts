export type VitzFaultMode =
  | 'healthy'
  | 'clogged_air_filter'
  | 'bad_ignition_coil'
  | 'overheating_thermostat'
  | 'weak_battery';

export type VitzCameraPreset = 'overview' | 'engine_bay' | 'underbody' | 'wheel' | 'interior';

export type VitzPartId =
  | 'engine_block'
  | 'valve_cover'
  | 'ignition_coils'
  | 'oil_cap'
  | 'oil_dipstick'
  | 'oil_filter'
  | 'oil_drain_plug'
  | 'battery'
  | 'alternator'
  | 'air_box'
  | 'radiator'
  | 'coolant_reservoir'
  | 'brake_reservoir'
  | 'wheel_fl'
  | 'wheel_fr'
  | 'wheel_rl'
  | 'wheel_rr';

export interface VitzPartSpec {
  id: VitzPartId;
  name: string;
  system: string;
  healthyDesc: string;
  healthyRange: string;
  inspectionAdvice: string;
  safetyNote: string;
  amharicSummary: string;
  faultNotes?: Partial<Record<VitzFaultMode, string>>;
  cameraPreset: VitzCameraPreset;
}

export interface VitzFaultDef {
  id: VitzFaultMode;
  label: string;
  dtcCode: string | null;
  statusLabel: string;
  severity: 'healthy' | 'warning' | 'critical';
  description: string;
}

export interface VitzTelemetry {
  rpm: number;
  coolantTempC: number;
  batteryVoltageV: number;
  shortFuelTrimPct: number;
  mafGramsPerSec: number;
  dtcCode: string | null;
  coolingFanActive: boolean;
}

export const VITZ_FAULTS: VitzFaultDef[] = [
  {
    id: 'healthy',
    label: 'Healthy Baseline (No DTCs)',
    dtcCode: null,
    statusLabel: 'SYSTEM STATUS: HEALTHY (NO DTCs)',
    severity: 'healthy',
    description:
      'All 1NR-FE 1.3L Dual VVT-i systems operate inside Toyota factory baseline specifications.',
  },
  {
    id: 'clogged_air_filter',
    label: 'Clogged Air Filter',
    dtcCode: 'P0101',
    statusLabel: 'FAULT ACTIVE: P0101 (MAF / INTAKE)',
    severity: 'warning',
    description:
      'Restricted air filter reduces MAF airflow under throttle and drives Short-Term Fuel Trim negative (rich condition).',
  },
  {
    id: 'bad_ignition_coil',
    label: 'Faulty Ignition Coil #2',
    dtcCode: 'P0302',
    statusLabel: 'FAULT ACTIVE: P0302 (CYL 2 MISFIRE)',
    severity: 'critical',
    description:
      'Intermittent spark on Cylinder 2 causes rough idle oscillation, elevated engine vibration, and positive fuel trim.',
  },
  {
    id: 'overheating_thermostat',
    label: 'Stuck Closed Thermostat',
    dtcCode: 'P0128',
    statusLabel: 'FAULT ACTIVE: P0117 / OVERHEAT RISK',
    severity: 'critical',
    description:
      'Thermostat fails to open at 82°C; coolant rapidly rises past 104°C with continuous high-speed cooling fan.',
  },
  {
    id: 'weak_battery',
    label: 'Weak 12V Battery / Charging',
    dtcCode: 'P0562',
    statusLabel: 'FAULT ACTIVE: P0562 (LOW VOLTAGE)',
    severity: 'warning',
    description:
      'Resting voltage drops below 11.8V and alternator regulation sags below 12.9V under load.',
  },
];

export const VITZ_PARTS: Record<VitzPartId, VitzPartSpec> = {
  engine_block: {
    id: 'engine_block',
    name: '1NR-FE 1.3L Engine Block',
    system: 'Powertrain / Base Engine',
    healthyDesc:
      'Healthy compression: 145–160 psi across all 4 cylinders. Dual VVT-i timing chain operates smoothly with zero knock.',
    healthyRange: 'Idle: 750 RPM • Max: 5,500 RPM • 145–160 psi',
    inspectionAdvice: 'Inspect block mating surfaces for oil or pink coolant weeping, and listen for abnormal chain rattle on cold start.',
    safetyNote: 'Allow engine to cool and keep hands/clothing clear of rotating pulleys and fan blades.',
    amharicSummary:
      'የ1NR-FE 1.3L ሞተር በ4ቱም ሲሊንደሮች 145–160 psi ጤናማ ኮምፕረሽን አለው። በidle ጊዜ 750 RPM ይዞ በለስላሳ ሁኔታ ይሠራል።',
    faultNotes: {
      bad_ignition_coil:
        'Excessive vibration detected from Cylinder #2 misfire (P0302). Check coil pack #2 and spark plug gap.',
      overheating_thermostat:
        'Thermal stress warning: coolant exceeding 104°C. Shut down engine safely before cylinder head warping.',
    },
    cameraPreset: 'engine_bay',
  },
  valve_cover: {
    id: 'valve_cover',
    name: 'DOHC Dual VVT-i Valve Cover',
    system: 'Valvetrain & Lubrication',
    healthyDesc:
      'Clean aluminum cover with intact gasket and oil filler cap (0W-20 / 5W-30 synthetic oil). Zero seepage.',
    healthyRange: 'Oil: 0W-20 • Cap Torque: Hand Tight • No Leaks',
    inspectionAdvice: 'Check around the perimeter gasket and spark-plug tube seals for dark oil residue.',
    safetyNote: 'Do not lean over running belts; wear heat-resistant gloves if checking after warm-up.',
    amharicSummary:
      'የDual VVT-i ቫልቭ ከቨር ምንም የዘይት ፍሳሽ የሌለበትና 0W-20 / 5W-30 ዘይት የሚጠቀም ጤናማ ክፍል ነው።',
    cameraPreset: 'engine_bay',
  },
  ignition_coils: {
    id: 'ignition_coils',
    name: 'Coil-on-Plug Ignition Packs (1–4)',
    system: 'Ignition System',
    healthyDesc:
      'All 4 COP ignition coils deliver balanced secondary spark energy with crisp 0.8–1.0 ms dwell at idle.',
    healthyRange: 'Primary: 0.5–1.0 Ω • Plug Gap: 1.1 mm (Iridium)',
    inspectionAdvice: 'Swap suspect coil pack with a neighbor cylinder in real workshops to verify if the misfire code follows the coil.',
    safetyNote: 'Turn ignition OFF and disconnect the negative (-) battery terminal before unplugging ignition coils.',
    amharicSummary:
      'አራቱም የኢግኒሽን ኮይሎች እኩል ስፓርክ ይሰጣሉ። የስፓርክ ፕላግ ክፍተት 1.1 mm መሆን አለበት።',
    faultNotes: {
      bad_ignition_coil:
        'DTC P0302 active: Cylinder #2 coil pack is dropping spark events under idle and throttle load.',
    },
    cameraPreset: 'engine_bay',
  },
  oil_cap: {
    id: 'oil_cap',
    name: 'Engine Oil Filler Cap',
    system: 'Lubrication System',
    healthyDesc:
      'Sealed filler cap on top of valve cover for refilling fresh 0W-20 / 5W-30 engine oil cleanly using a funnel.',
    healthyRange: '0W-20 Synthetic • ~3.7L (Simulated Refill)',
    inspectionAdvice: 'Check cap O-ring for cracks and inspect underneath for milky emulsion indicating moisture.',
    safetyNote: 'Use a clean funnel to prevent spills onto hot exhaust manifolds.',
    amharicSummary:
      'አዲስ 0W-20 / 5W-30 የሞተር ዘይት በፋኔል (Funnel) ለመሙላት የሚያገለግል ክዳን ነው።',
    cameraPreset: 'engine_bay',
  },
  oil_dipstick: {
    id: 'oil_dipstick',
    name: 'Oil Level Dipstick',
    system: 'Lubrication System',
    healthyDesc:
      'Verifies engine oil volume sits between LOW and FULL dots and reveals oil color/clarity.',
    healthyRange: 'Level: Between L and F • Color: Clean Amber',
    inspectionAdvice: 'Park on level ground, pull dipstick, wipe clean, re-seat fully, and pull again to read true oil level.',
    safetyNote: 'Keep hands away from radiator fan and serpentine belt during running checks.',
    amharicSummary:
      'የዘይት መጠኑ በLOW እና FULL መስመር መካከል መሆኑን እና የዘይቱን ንጽህና ለማረጋገጥ ያገለግላል።',
    cameraPreset: 'engine_bay',
  },
  oil_filter: {
    id: 'oil_filter',
    name: 'Spin-On Oil Filter',
    system: 'Lubrication System',
    healthyDesc:
      'Captures soot and metallic particles from circulating oil. Replace at every scheduled oil service.',
    healthyRange: 'Replacement: Every Oil Service • Hand Tight + 3/4 Turn (Sim)',
    inspectionAdvice: 'Confirm the old rubber gasket was removed with the old filter to prevent double-gasketing leaks.',
    safetyNote: 'Support vehicle on rated jack stands and allow oil/exhaust to cool before removing filter.',
    amharicSummary:
      'ቆሻሻ እና የብረት ብናኞችን ከሞተር ዘይት የሚያጣራ ማጣሪያ። ዘይት ሲቀየር ሁልጊዜ መቀየር አለበት።',
    cameraPreset: 'underbody',
  },
  oil_drain_plug: {
    id: 'oil_drain_plug',
    name: 'Oil Pan & Drain Plug',
    system: 'Lubrication System',
    healthyDesc:
      'Bottom sump bolt that drains used oil into a catch pan. Install a new crush washer when refitting.',
    healthyRange: '35 Nm — SIMULATED SPEC (Verify OEM manual)',
    inspectionAdvice: 'Inspect sump pan threads and crush washer for seepage or over-tightening damage.',
    safetyNote: 'NEVER work beneath a car supported only by a hydraulic jack. Always use rated jack stands and PPE.',
    amharicSummary:
      'ያገለገለ ዘይት የሚፈስበት ፕላግ። ከመኪናው ስር ከመግባትዎ በፊት በJack Stands መደገፍ ግዴታ ነው።',
    cameraPreset: 'underbody',
  },
  battery: {
    id: 'battery',
    name: '12V Maintenance-Free Battery',
    system: 'Electrical / Starting',
    healthyDesc:
      'Healthy state: 12.6V (engine off) / 14.1V (alternator charging). Cold Cranking Amps (CCA) optimal.',
    healthyRange: 'Off: 12.6V • Running: 13.8–14.4V • 340+ CCA',
    inspectionAdvice: 'Check terminal clamps for white sulfate corrosion, test resting voltage with engine off, and confirm tie-down bracket is secure.',
    safetyNote: 'Disconnect Negative (-) terminal FIRST and reconnect LAST. Wear eye protection around lead-acid batteries.',
    amharicSummary:
      'ባትሪው ሞተሩ ሲጠፋ 12.6V እና ሲነሳ 14.1V ጤናማ ቮልቴጅ ያሳያል።',
    faultNotes: {
      weak_battery:
        'DTC P0562 active: Low system voltage (11.4V off / 12.5V charging). Load-test battery and inspect B+ terminal.',
    },
    cameraPreset: 'engine_bay',
  },
  alternator: {
    id: 'alternator',
    name: '12V Alternator & Serpentine Drive',
    system: 'Charging System',
    healthyDesc:
      'Generates steady 14.1V DC regulated output via multi-rib belt. Diode ripple stays under 50 mV AC.',
    healthyRange: 'Output: 13.8–14.4V • Ripple: < 50 mV AC',
    inspectionAdvice: 'Inspect serpentine belt cracks/glazing and measure B+ output voltage with headlights/fan turned on.',
    safetyNote: 'Keep tools, hair, and sleeves clear of spinning alternator pulley while engine runs.',
    amharicSummary:
      'አልተርኔተሩ በቀበቶው እየዞረ 14.1V የተረጋጋ ቻርጅ ይሰጣል።',
    faultNotes: {
      weak_battery:
        'Charging output sagging below 13.0V. Inspect alternator voltage regulator, belt tension, and ground strap.',
    },
    cameraPreset: 'engine_bay',
  },
  air_box: {
    id: 'air_box',
    name: 'Air Intake & MAF Sensor',
    system: 'Induction / Fuel Metering',
    healthyDesc:
      'Clean air filter element. Mass Air Flow (MAF) reading 2.1 g/s at idle. Optimal stoichiometric ratio (14.7:1).',
    healthyRange: 'MAF Idle: 1.8–2.5 g/s • STFT: ±3.0%',
    inspectionAdvice: 'Open airbox clips to inspect filter pleats for dust/oil blockage and check intake hose clamps for vacuum leaks.',
    safetyNote: 'Do not use compressed air harshly on delicate MAF hot-wire elements.',
    amharicSummary:
      'የአየር ማጣሪያው ንጹህ ሲሆን MAF ሴንሰሩ በidle ጊዜ 2.1 g/s አየር ያነባል።',
    faultNotes: {
      clogged_air_filter:
        'DTC P0101 active: Restricted filter element lowers MAF reading and skews Short-Term Fuel Trim negative.',
    },
    cameraPreset: 'engine_bay',
  },
  radiator: {
    id: 'radiator',
    name: 'Aluminum Core Radiator & Thermostat',
    system: 'Engine Cooling System',
    healthyDesc:
      'Coolant level FULL (Toyota Super Long Life Pink). Thermostat opens cleanly at 82°C; cooling fan engages at 93°C.',
    healthyRange: 'Operating: 85–92°C • Thermostat: 82°C',
    inspectionAdvice: 'Compare upper and lower hose temperatures carefully after warm-up and check cooling fins for debris or pink crust.',
    safetyNote: 'NEVER open the radiator cap on a hot or pressurized engine — scalding steam hazard!',
    amharicSummary:
      'ራዲያተሩ በToyota Pink ኩላንት የተሞላ ሲሆን ቴርሞስታቱ በ82°C ይከፈታል።',
    faultNotes: {
      overheating_thermostat:
        'Thermostat stuck closed: upper radiator hose stays cooler than block while coolant spikes past 104°C.',
    },
    cameraPreset: 'engine_bay',
  },
  coolant_reservoir: {
    id: 'coolant_reservoir',
    name: 'Coolant Expansion Reservoir (SLLC Pink)',
    system: 'Engine Cooling System',
    healthyDesc:
      'Translucent tank sitting squarely between LOW and FULL cold marks with clean pink coolant.',
    healthyRange: '50/50 Premix • Level: Between L and F',
    inspectionAdvice: 'Inspect tank level when engine is cold; check for discoloration or oily film floating in coolant.',
    safetyNote: 'Do not mix incompatible coolant chemistries; allow cooling before topping off.',
    amharicSummary:
      'የኩላንት ማጠራቀሚያው በLOW እና FULL መካከል ትክክለኛ መጠን አለው።',
    cameraPreset: 'engine_bay',
  },
  brake_reservoir: {
    id: 'brake_reservoir',
    name: 'Brake Fluid Master Cylinder Reservoir',
    system: 'Hydraulic Braking',
    healthyDesc:
      'Clear DOT 3 / DOT 4 brake fluid at MAX line with sealed diaphragm cap and intact level sensor.',
    healthyRange: 'DOT 3/4 • Moisture < 2% • Level: MAX',
    inspectionAdvice: 'Low fluid often indicates worn brake pads or a hydraulic leak — inspect pads before topping off.',
    safetyNote: 'Brake fluid damages painted surfaces and irritates skin/eyes. Wear nitrile gloves and safety glasses.',
    amharicSummary:
      'የፍሬን ዘይት ማጠራቀሚያው DOT 3/4 በMAX መስመር ላይ በንጹህ ሁኔታ ይገኛል።',
    cameraPreset: 'engine_bay',
  },
  wheel_fl: {
    id: 'wheel_fl',
    name: 'Wheel & Disc Brake Assembly #1 (FL)',
    system: 'Brakes & Suspension',
    healthyDesc:
      'Tire pressure: 32 PSI (2.2 bar). Brake pad thickness: 9.5 mm (Healthy). ABS wheel speed sensor active.',
    healthyRange: '32 PSI • Pads: 9.5 mm • Rotor: 22.0 mm',
    inspectionAdvice: 'Inspect tire tread depth, sidewall cracks, rotor scoring, and pad friction thickness through caliper window.',
    safetyNote: 'Use wheel chocks and rated jack stands before removing any wheel. Verify lug nut torque with a torque wrench.',
    amharicSummary:
      'የፊት ግራ ጎማ ግፊት 32 PSI፣ የፍሬን ፓድ ውፍረት 9.5 mm እና የABS ሴንሰር በትክክል ይሠራል።',
    cameraPreset: 'wheel',
  },
  wheel_fr: {
    id: 'wheel_fr',
    name: 'Wheel & Disc Brake Assembly #2 (FR)',
    system: 'Brakes & Suspension',
    healthyDesc:
      'Tire pressure: 32 PSI (2.2 bar). Brake pad thickness: 9.5 mm (Healthy). ABS wheel speed sensor active.',
    healthyRange: '32 PSI • Pads: 9.5 mm • Rotor: 22.0 mm',
    inspectionAdvice: 'Inspect uneven inner/outer tire wear and rotor lip formation for alignment or seized slide-pin clues.',
    safetyNote: 'Never rely on a jack alone when inspecting behind wheels or brakes.',
    amharicSummary:
      'የፊት ቀኝ ጎማ ግፊት 32 PSI፣ የፍሬን ፓድ ውፍረት 9.5 mm እና የABS ሴንሰር በትክክል ይሠራል።',
    cameraPreset: 'wheel',
  },
  wheel_rl: {
    id: 'wheel_rl',
    name: 'Wheel & Rear Brake Assembly #3 (RL)',
    system: 'Brakes & Suspension',
    healthyDesc:
      'Tire pressure: 30 PSI (2.1 bar). Rear lining thickness: healthy. ABS wheel speed sensor active.',
    healthyRange: '30 PSI • Tread: 6.8 mm • Alignment OK',
    inspectionAdvice: 'Check rear drum backing plate for brake fluid seepage and verify parking brake holds firmly.',
    safetyNote: 'Chock front wheels securely before lifting the rear axle.',
    amharicSummary:
      'የኋላ ግራ ጎማ ግፊት 30 PSI እና የፍሬን ሽፋኑ በጤናማ ሁኔታ ላይ ይገኛል።',
    cameraPreset: 'wheel',
  },
  wheel_rr: {
    id: 'wheel_rr',
    name: 'Wheel & Rear Brake Assembly #4 (RR)',
    system: 'Brakes & Suspension',
    healthyDesc:
      'Tire pressure: 30 PSI (2.1 bar). Rear lining thickness: healthy. ABS wheel speed sensor active.',
    healthyRange: '30 PSI • Tread: 6.8 mm • Alignment OK',
    inspectionAdvice: 'Inspect shock absorber body for oil misting and verify uniform tread across the contact patch.',
    safetyNote: 'Follow OEM lifting points and wear eye protection during brake inspection.',
    amharicSummary:
      'የኋላ ቀኝ ጎማ ግፊት 30 PSI እና የፍሬን ሽፋኑ በጤናማ ሁኔታ ላይ ይገኛል።',
    cameraPreset: 'wheel',
  },
};

export const VITZ_CAMERA_PRESETS: Array<{ id: VitzCameraPreset; label: string }> = [
  { id: 'overview', label: 'Exterior' },
  { id: 'engine_bay', label: 'Engine Bay' },
  { id: 'underbody', label: 'Underbody' },
  { id: 'wheel', label: 'Brakes' },
  { id: 'interior', label: 'Interior' },
];

export function evaluateClearDtcs(faultMode: VitzFaultMode): {
  cleared: boolean;
  remainingDtc: string | null;
  message: string;
} {
  const faultDef = VITZ_FAULTS.find((f) => f.id === faultMode) || VITZ_FAULTS[0];
  if (!faultDef.dtcCode) {
    return {
      cleared: true,
      remainingDtc: null,
      message: 'SIMULATED: No active DTCs stored. Readiness monitor baseline clean.',
    };
  }
  return {
    cleared: false,
    remainingDtc: faultDef.dtcCode,
    message: `SIMULATED: Clear sent, but ${faultDef.dtcCode} remains active because "${faultDef.label}" is still injected. Switch Scenario to "Healthy Baseline" to resolve it.`,
  };
}

export function computeVitzTelemetryStep(params: {
  engineRunning: boolean;
  throttlePct: number;
  faultMode: VitzFaultMode;
  currentRpm: number;
  coolantTempC: number;
  deltaSec: number;
  elapsedSec: number;
}): VitzTelemetry & { nextRpm: number; nextTempC: number } {
  const { engineRunning, throttlePct, faultMode, currentRpm, coolantTempC, deltaSec, elapsedSec } =
    params;

  const clampedThrottle = Math.max(0, Math.min(100, throttlePct));
  const faultDef = VITZ_FAULTS.find((f) => f.id === faultMode) || VITZ_FAULTS[0];

  const baseIdle = faultMode === 'bad_ignition_coil' ? 680 + Math.sin(elapsedSec * 14) * 95 : 750;
  const maxThrottleGain = faultMode === 'clogged_air_filter' ? 36.0 : 47.5;
  const targetRpm = engineRunning ? baseIdle + clampedThrottle * maxThrottleGain : 0;
  const alpha = 1 - Math.exp(-deltaSec * 6);
  const nextRpm = currentRpm + (targetRpm - currentRpm) * alpha;

  const targetTemp = engineRunning
    ? faultMode === 'overheating_thermostat'
      ? 109.5
      : 88.0
    : 28.0;
  const tempRate = engineRunning
    ? faultMode === 'overheating_thermostat'
      ? 3.2
      : 1.8
    : 0.5;
  let nextTempC = coolantTempC;
  if (coolantTempC < targetTemp) {
    nextTempC = Math.min(targetTemp, coolantTempC + deltaSec * tempRate);
  } else if (coolantTempC > targetTemp) {
    nextTempC = Math.max(targetTemp, coolantTempC - deltaSec * tempRate);
  }

  let batteryVoltageV = engineRunning ? 14.1 : 12.6;
  if (faultMode === 'weak_battery') {
    batteryVoltageV = engineRunning ? 12.5 : 11.4;
  } else if (engineRunning) {
    batteryVoltageV = 14.08 + Math.sin(elapsedSec * 3.1) * 0.04;
  }

  let shortFuelTrimPct = 0;
  if (engineRunning) {
    if (faultMode === 'clogged_air_filter') {
      shortFuelTrimPct = -11.8 - clampedThrottle * 0.04 + Math.sin(elapsedSec * 2.5) * 1.4;
    } else if (faultMode === 'bad_ignition_coil') {
      shortFuelTrimPct = 9.6 + Math.sin(elapsedSec * 5.2) * 2.3;
    } else {
      shortFuelTrimPct = Math.sin(elapsedSec * 2) * 1.5;
    }
  }

  const mafBase = engineRunning ? 2.1 + clampedThrottle * 0.36 : 0;
  const mafGramsPerSec =
    faultMode === 'clogged_air_filter' ? mafBase * 0.64 : mafBase;

  const coolingFanActive =
    engineRunning && (nextTempC >= 84 || faultMode === 'overheating_thermostat');

  return {
    nextRpm,
    nextTempC,
    rpm: engineRunning ? Math.round(nextRpm) : 0,
    coolantTempC: nextTempC,
    batteryVoltageV,
    shortFuelTrimPct,
    mafGramsPerSec,
    dtcCode: faultDef.dtcCode,
    coolingFanActive,
  };
}

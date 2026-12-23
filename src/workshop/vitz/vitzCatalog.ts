export type VitzFaultMode =
  | 'healthy'
  | 'clogged_air_filter'
  | 'bad_ignition_coil'
  | 'overheating_thermostat'
  | 'weak_battery';

export type VitzCameraPreset =
  | 'overview'
  | 'engine_bay'
  | 'engine_top'
  | 'front_grille'
  | 'right_side'
  | 'rear'
  | 'underbody'
  | 'wheel'
  | 'interior';

export type VitzSystemCategory =
  | 'engine'
  | 'electrical'
  | 'cooling'
  | 'lubrication'
  | 'chassis';

export type VitzPartId =
  // Engine assembly (12)
  | 'engine_block'
  | 'cylinder_head'
  | 'valve_cover'
  | 'ignition_coils'
  | 'oil_cap'
  | 'oil_filler_neck'
  | 'oil_dipstick'
  | 'intake_manifold'
  | 'throttle_body'
  | 'air_intake_hose'
  | 'air_box'
  | 'exhaust_heat_shield'
  // Electrical & charging (8)
  | 'battery'
  | 'battery_pos'
  | 'battery_neg'
  | 'battery_hold_down'
  | 'alternator'
  | 'starter_motor'
  | 'fuse_box'
  | 'wiring_harness'
  // Cooling (7)
  | 'radiator'
  | 'radiator_cap'
  | 'cooling_fan'
  | 'upper_rad_hose'
  | 'lower_rad_hose'
  | 'coolant_reservoir'
  | 'thermostat_housing'
  // Lubrication (3)
  | 'oil_filter'
  | 'oil_pan'
  | 'oil_drain_plug'
  // Chassis / Brakes / Wheels (5)
  | 'brake_reservoir'
  | 'wheel_fl'
  | 'wheel_fr'
  | 'wheel_rl'
  | 'wheel_rr';

export type VitzDataSource = 'simulated' | 'educational_reference';

export interface VitzPartSpec {
  id: VitzPartId;
  name: string;
  nameAm: string;
  system: string;
  systemCategory: VitzSystemCategory;
  location: string;
  locationAm: string;
  healthyDesc: string;
  amharicSummary: string;
  operatingPrinciple: string;
  operatingPrincipleAm: string;
  healthyRange: string;
  inspectionAdvice: string;
  inspectionAdviceAm: string;
  commonFaults: string;
  commonFaultsAm: string;
  safetyNote: string;
  safetyNoteAm: string;
  dataSource: VitzDataSource;
  faultNotes?: Partial<Record<VitzFaultMode, string>>;
  cameraPreset: VitzCameraPreset;
  focusTarget: [number, number, number];
  focusPos: [number, number, number];
}

export interface VitzSystemMeta {
  id: VitzSystemCategory;
  labelEn: string;
  labelAm: string;
}

export const VITZ_SYSTEMS: VitzSystemMeta[] = [
  { id: 'engine', labelEn: 'Engine', labelAm: 'ሞተር' },
  { id: 'electrical', labelEn: 'Electrical', labelAm: 'ኤሌክትሪክ' },
  { id: 'cooling', labelEn: 'Cooling', labelAm: 'ማቀዝቀዣ' },
  { id: 'lubrication', labelEn: 'Lubrication', labelAm: 'ቅባት/ዘይት' },
  { id: 'chassis', labelEn: 'Brakes & Wheels', labelAm: 'ፍሬን እና ጎማ' },
];

export const VITZ_CAMERA_PRESETS: Array<{
  id: VitzCameraPreset;
  label: string;
  labelAm: string;
  pos: [number, number, number];
  target: [number, number, number];
  requiresHoodOpen?: boolean;
}> = [
  {
    id: 'overview',
    label: 'Exterior',
    labelAm: 'ውጪ እይታ',
    pos: [3.2, 1.95, 3.65],
    target: [0, 0.68, 0.15],
  },
  {
    id: 'engine_bay',
    label: 'Engine Bay',
    labelAm: 'የሞተር ክፍል',
    pos: [0.22, 1.98, 2.38],
    target: [0, 0.72, 1.24],
    requiresHoodOpen: true,
  },
  {
    id: 'engine_top',
    label: 'Top Down',
    labelAm: 'ከላይ እይታ',
    pos: [0.0, 2.45, 1.48],
    target: [0, 0.72, 1.28],
    requiresHoodOpen: true,
  },
  {
    id: 'front_grille',
    label: 'Front',
    labelAm: 'ፊት ለፊት',
    pos: [0.0, 0.92, 3.45],
    target: [0, 0.56, 1.55],
  },
  {
    id: 'right_side',
    label: 'Side',
    labelAm: 'ጎን እይታ',
    pos: [3.85, 1.05, 0.0],
    target: [0, 0.68, 0.0],
  },
  {
    id: 'rear',
    label: 'Rear',
    labelAm: 'ኋላ እይታ',
    pos: [-1.4, 1.35, -3.55],
    target: [0, 0.72, -1.2],
  },
  {
    id: 'underbody',
    label: 'Underbody',
    labelAm: 'ከስር እይታ',
    pos: [1.55, 0.36, 2.42],
    target: [-0.08, 0.25, 1.16],
  },
  {
    id: 'wheel',
    label: 'Brakes',
    labelAm: 'ፍሬን/ጎማ',
    pos: [2.05, 0.62, 1.52],
    target: [0.78, 0.33, 1.22],
  },
  {
    id: 'interior',
    label: 'Cabin',
    labelAm: 'ውስጥ ክፍል',
    pos: [-1.35, 1.52, 0.45],
    target: [0.0, 0.88, -0.35],
  },
];

export const VITZ_PARTS: Record<VitzPartId, VitzPartSpec> = {
  // ===== ENGINE ASSEMBLY (12) =====
  engine_block: {
    id: 'engine_block',
    name: '1NR-FE 1.3L Engine Block',
    nameAm: '1NR-FE 1.3L የሞተር ብሎክ',
    system: 'Powertrain / Base Engine',
    systemCategory: 'engine',
    location: 'Transverse front engine bay, center-left',
    locationAm: 'የሞተር ክፍል መካከል (ግራ በኩል)',
    healthyDesc:
      'Aluminum-alloy inline-4 block housing cylinders, pistons, crankshaft, and internal cooling/oil jackets.',
    amharicSummary:
      'የ1NR-FE 1.3L ባለ 4 ሲሊንደር የአሉሚኒየም ብሎክ ሲሆን ፒስተን፣ ክራንክሻፍት እና የዘይት/ውሃ መተላለፊያዎችን ይይዛል።',
    operatingPrinciple:
      'Converts reciprocating combustion force into smooth crankshaft rotation transmitted to the front transaxle.',
    operatingPrincipleAm:
      'የነዳጅ ማቃጠል ግፊትን ወደ ክራንክሻፍት ሽክርክሪት በመቀየር ኃይልን ወደ ማርሽ ሳጥን ያስተላልፋል።',
    healthyRange: 'Idle: 750 RPM • Max: 5,500 RPM (Simulated)',
    inspectionAdvice:
      'Inspect block casting seams for oil weeping or pink coolant crust, and listen for abnormal knock or chain rattle.',
    inspectionAdviceAm:
      'በብሎኩ መገጣጠሚያዎች ላይ የዘይት ወይም ሮዝ ኩላንት ፍሳሽ፣ እንዲሁም ያልተለመደ ድምጽ መኖሩን ይፈትሹ።',
    commonFaults: 'External oil seepage, freeze-plug weeping, overheating distortion, or worn bearings.',
    commonFaultsAm: 'የዘይት ፍሳሽ፣ ከፍተኛ ሙቀት መበላሸት ወይም የቤሪንግ መበላት።',
    safetyNote: 'Allow engine to cool and keep hands/clothing clear of rotating pulleys and cooling fan blades.',
    safetyNoteAm: 'ሞተሩ እንዲቀዘቅዝ ይጠብቁ፤ እጆችዎን እና ልብስዎን ከሚሽከረከሩ ቀበቶዎች ያርቁ።',
    dataSource: 'educational_reference',
    faultNotes: {
      bad_ignition_coil: 'Cylinder #2 misfire (P0302) increases block vibration. Inspect coil #2 and spark plug.',
      overheating_thermostat: 'Coolant above 104°C risks warping cylinder head/block mating surface. Stop safely.',
    },
    cameraPreset: 'engine_bay',
    focusTarget: [-0.1, 0.56, 1.24],
    focusPos: [0.35, 1.35, 2.35],
  },
  cylinder_head: {
    id: 'cylinder_head',
    name: 'DOHC Aluminum Cylinder Head',
    nameAm: 'DOHC አሉሚኒየም ሲሊንደር ሄድ',
    system: 'Powertrain / Valvetrain',
    systemCategory: 'engine',
    location: 'Directly above the engine block, below the valve cover',
    locationAm: 'ከሞተር ብሎክ በላይ፣ ከቫልቭ ከቨር በታች',
    healthyDesc:
      'Houses dual overhead camshafts, 16 valves, Dual VVT-i oil control passages, and combustion chambers.',
    amharicSummary:
      'ሁለት ካምሻፍቶችን፣ 16 ቫልቮችን እና የDual VVT-i ዘይት መተላለፊያዎችን የያዘ የሞተር ራስ ነው።',
    operatingPrinciple:
      'Precisely opens intake and exhaust valves using oil-pressure-phased camshaft sprockets to optimize torque and economy.',
    operatingPrincipleAm:
      'በዘይት ግፊት የሚቆጣጠሩ ካምሻፍቶችን በመጠቀም የአየር መግቢያ እና መውጫ ቫልቮችን በትክክለኛ ሰዓት ይከፍታል።',
    healthyRange: 'Compression: 145–160 psi • Sim Reference',
    inspectionAdvice:
      'Check head gasket perimeter for oily sludge or coolant crust; listen for dry valvetrain ticking on cold start.',
    inspectionAdviceAm:
      'የሄድ ጋስኬት ዙሪያ ለዘይት ወይም ኩላንት ፍሳሽ እና ሲነሳ ለሚሰማ የቫልቭ ድምጽ ይፈትሹ።',
    commonFaults: 'Blown head gasket from overheating, oil sludge restricting VVT-i actuators, or valve lash wear.',
    commonFaultsAm: 'በሙቀት ምክንያት የሄድ ጋስኬት መቃጠል ወይም የVVT-i ዘይት መተላለፊያ መዘጋት።',
    safetyNote: 'Never loosen cylinder head fasteners on a hot engine; warping or scalding can occur.',
    safetyNoteAm: 'ሞተሩ ሞቆ ሳለ የሲሊንደር ሄድ ብሎኖችን አይፍቱ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [-0.1, 0.72, 1.24],
    focusPos: [0.42, 1.52, 2.25],
  },
  valve_cover: {
    id: 'valve_cover',
    name: 'DOHC Dual VVT-i Valve Cover',
    nameAm: 'የDual VVT-i ቫልቭ ከቨር',
    system: 'Valvetrain & Sealing',
    systemCategory: 'engine',
    location: 'Topmost cover of the 1NR-FE engine assembly',
    locationAm: 'የ1NR-FE ሞተር የላይኛው ክፍል',
    healthyDesc:
      'Composite/aluminum top cover with perimeter rubber gasket and spark plug tube seals preventing oil leaks.',
    amharicSummary:
      'የካምሻፍት እና ቫልቭ ክፍሉን የሚሸፍንና ዘይት እንዳይፈስ የሚከላከል የላይኛው ክዳን ነው።',
    operatingPrinciple:
      'Encloses splashing engine oil over the camshafts and routes PCV crankcase ventilation vapors back to the intake.',
    operatingPrincipleAm:
      'የካምሻፍት ዘይት እንዳይረጭ ይከላከላል እንዲሁም የPCV ትነትን ወደ አየር መግቢያ ይመልሳል።',
    healthyRange: 'Gasket dry • PCV flow clear',
    inspectionAdvice:
      'Inspect perimeter seam and coil wells for dark oil residue; check PCV breather hose for cracks.',
    inspectionAdviceAm:
      'በጋስኬቱ ዙሪያና በስፓርክ ፕላግ ጉድጓዶች ውስጥ ዘይት መኖሩን ይፈትሹ።',
    commonFaults: 'Hardened perimeter gasket oil leaks, cracked PCV hose, or leaking spark-plug tube seals.',
    commonFaultsAm: 'የጎማ ጋስኬት መድረቅና ዘይት ማፍሰስ ወይም የPCV ቱቦ መሰንጠቅ።',
    safetyNote: 'Wear heat-resistant gloves when touching engine top surfaces after warm-up.',
    safetyNoteAm: 'ሞተሩ ከሞቀ በኋላ ከመንካትዎ በፊት ጓንት ይጠቀሙ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_top',
    focusTarget: [-0.1, 0.84, 1.24],
    focusPos: [0.05, 1.78, 1.9],
  },
  ignition_coils: {
    id: 'ignition_coils',
    name: 'Coil-on-Plug Ignition Packs (1–4)',
    nameAm: 'የኢግኒሽን ኮይሎች (1–4)',
    system: 'Ignition System',
    systemCategory: 'engine',
    location: 'Mounted vertically along center valley of the valve cover',
    locationAm: 'በቫልቭ ከቨር መካከል ላይ የተደረደሩ',
    healthyDesc:
      'Four individual Coil-on-Plug (COP) units delivering direct high-voltage spark to each iridium spark plug.',
    amharicSummary:
      'አራቱም የCOP ኢግኒሽን ኮይሎች ለእያንዳንዱ ስፓርክ ፕላግ ከፍተኛ ቮልቴጅ እሳት በቀጥታ ያቀርባሉ።',
    operatingPrinciple:
      'ECU triggers each coil transistor to collapse its magnetic field, stepping 12V up to ignition voltage per firing order (1-3-4-2).',
    operatingPrincipleAm:
      'ECU እያንዳንዱን ኮይል በቅደም ተከተል (1-3-4-2) በማስነሳት 12Vን ወደ ከፍተኛ ስፓርክ ቮልቴጅ ይቀይራል።',
    healthyRange: 'Dwell ~0.8–1.0 ms • Gap 1.1 mm (Sim)',
    inspectionAdvice:
      'Check connectors for locking-tab breakage and oil inside plug wells. In a real shop, swap coil to see if misfire moves.',
    inspectionAdviceAm:
      'ኮኔክተሮች እና የፕላግ ጉድጓድ ውስጥ ዘይት አለመኖሩን ይፈትሹ።',
    commonFaults: 'Misfire DTC (P0301–P0304), cracked rubber boots, high-heat internal winding breakdown.',
    commonFaultsAm: 'P0301–P0304 ሚስፋየር፣ የተሰነጠቀ ቡት ወይም የውስጥ ሽቦ መቃጠል።',
    safetyNote: 'Turn ignition OFF and disconnect negative (-) battery terminal before unplugging coils (high-voltage shock hazard).',
    safetyNoteAm: 'ኮይሎችን ከመንቀልዎ በፊት ኢግኒሽን ያጥፉ እና የባትሪ ኔጋቲቭ (-) ተርሚናል ይላቀቁ።',
    dataSource: 'educational_reference',
    faultNotes: {
      bad_ignition_coil: 'DTC P0302 active: Cylinder #2 coil pack is dropping spark events under idle and load.',
    },
    cameraPreset: 'engine_top',
    focusTarget: [-0.1, 0.90, 1.24],
    focusPos: [0.05, 1.68, 1.72],
  },
  oil_cap: {
    id: 'oil_cap',
    name: 'Engine Oil Filler Cap',
    nameAm: 'የሞተር ዘይት መሙያ ክዳን',
    system: 'Lubrication System',
    systemCategory: 'lubrication',
    location: 'Left side of valve cover top surface',
    locationAm: 'በቫልቭ ከቨር ግራ በኩል ላይ',
    healthyDesc: 'Sealed twist cap providing clean oil-refill access during scheduled maintenance.',
    amharicSummary: 'አዲስ 0W-20 / 5W-30 የሞተር ዘይት በፋኔል ለመሙላት የሚያገለግል ክዳን ነው።',
    operatingPrinciple: 'Maintains a sealed crankcase with an O-ring while allowing service oil addition.',
    operatingPrincipleAm: 'በO-ring ታሽጎ የሞተር ዘይት እንዳይፈስና አቧራ እንዳይገባ ይጠብቃል።',
    healthyRange: '0W-20 Synthetic • Hand Tight (Sim)',
    inspectionAdvice: 'Inspect cap O-ring for brittleness and check underside for milky condensation emulsion.',
    inspectionAdviceAm: 'የክዳኑን ጎማ እና ከስሩ ነጭ/ወተት መሰል እርጥበት አለመኖሩን ይመልከቱ።',
    commonFaults: 'Hardened O-ring seepage, missing cap after service, or emulsified residue from short cold trips.',
    commonFaultsAm: 'የO-ring መድረቅ፣ ክዳን መርሳት ወይም እርጥበት መጠራቀም።',
    safetyNote: 'Use a clean funnel to prevent spills onto hot exhaust shields. Never open with engine running.',
    safetyNoteAm: 'ዘይት ሲሞሉ ፋኔል ይጠቀሙ፤ ሞተሩ ሲሠራ ክዳኑን አይክፈቱ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_top',
    focusTarget: [-0.34, 0.89, 1.24],
    focusPos: [-0.42, 1.62, 1.82],
  },
  oil_filler_neck: {
    id: 'oil_filler_neck',
    name: 'Oil Filler Neck',
    nameAm: 'የዘይት መሙያ አንገት',
    system: 'Lubrication System',
    systemCategory: 'lubrication',
    location: 'Left end of valve cover directly beneath oil filler cap',
    locationAm: 'ከዘይት ክዳን በታች በቫልቭ ከቨር ግራ ጫፍ',
    healthyDesc: 'Raised neck guiding poured engine oil directly into the cylinder head drain galleries.',
    amharicSummary: 'የሚፈስሰው ዘይት ሳይረጭ በቀጥታ ወደ ቫልቭ ከቨር እንዲወርድ የሚያደርግ አንገት ነው።',
    operatingPrinciple: 'Prevents oil pooling around ignition coil boots during service refills.',
    operatingPrincipleAm: 'ዘይት በኢግኒሽን ኮይሎች አካባቢ እንዳይፈስ ይከላከላል።',
    healthyRange: 'Clean threads • No external weeping',
    inspectionAdvice: 'Wipe rim clean before reinstalling cap; check base flange for seepage.',
    inspectionAdviceAm: 'ክዳኑን ከመዝጋትዎ በፊት አፉን ያጽዱ እና በስሩ ፍሳሽ አለመኖሩን ይፈትሹ።',
    commonFaults: 'Weeping base seal, cracked neck plastic, or dirt grit entering crankcase during refills.',
    commonFaultsAm: 'የስር ማኅተም ፍሳሽ ወይም ሲሞላ አቧራ መግባት።',
    safetyNote: 'Keep rag handy to wipe spilled oil before starting the engine.',
    safetyNoteAm: 'የፈሰሰ ዘይት ካለ ሞተሩን ከማስነሳትዎ በፊት በጨርቅ ያጽዱ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_top',
    focusTarget: [-0.34, 0.84, 1.24],
    focusPos: [-0.55, 1.54, 1.92],
  },
  oil_dipstick: {
    id: 'oil_dipstick',
    name: 'Oil Level Dipstick',
    nameAm: 'የዘይት መጠን መለኪያ (ዲፕስቲክ)',
    system: 'Lubrication System',
    systemCategory: 'lubrication',
    location: 'Front-left of engine block near exhaust heat shield (yellow pull ring)',
    locationAm: 'ከኤግዞስት ሙቀት መከላከያ አጠገብ (ቢጫ እጀታ)',
    healthyDesc: 'Yellow-ring steel blade reaching into the sump to check oil level and condition.',
    amharicSummary: 'የዘይቱ መጠን በLOW እና FULL መስመር መካከል መሆኑን እና ንጽህናውን ለማየት ያገለግላል።',
    operatingPrinciple: 'Physical immersion shows sump oil height relative to engraved MIN/MAX dots.',
    operatingPrincipleAm: 'ወደ ዘይት ሳህን ውስጥ በመግባት ትክክለኛውን የዘይት ከፍታ ያሳያል።',
    healthyRange: 'Between L and F • Clean amber (Sim)',
    inspectionAdvice: 'Park on level ground, pull dipstick, wipe clean, re-seat fully, then pull again to inspect.',
    inspectionAdviceAm: 'መኪናው እኩል መሬት ላይ ሆኖ ዲፕስቲኩን አውጥተው አጽድተው መልሰው በማስገባት ያንብቡ።',
    commonFaults: 'Low oil reading, burnt dark sludge, milky water contamination, or broken plastic pull ring.',
    commonFaultsAm: 'ዝቅተኛ ዘይት፣ የጠቆረ ዘይት ወይም የተሰበረ ቢጫ እጀታ።',
    safetyNote: 'Avoid touching the adjacent exhaust manifold heat shield after driving (burn hazard).',
    safetyNoteAm: 'በአጠገቡ ያለውን የኤግዞስት መከላከያ እንዳይነኩ ይጠንቀቁ (የመቃጠል አደጋ)።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [-0.26, 0.72, 1.48],
    focusPos: [-0.45, 1.46, 2.28],
  },
  intake_manifold: {
    id: 'intake_manifold',
    name: 'Composite Intake Manifold',
    nameAm: 'የአየር ማከፋፈያ (ኢንቴክ ማኒፎልድ)',
    system: 'Induction / Fuel Metering',
    systemCategory: 'engine',
    location: 'Rear side of cylinder head behind the valve cover',
    locationAm: 'ከቫልቭ ከቨር በስተጀርባ',
    healthyDesc: 'Four-runner molded composite plenum distributing filtered air equally to all cylinders.',
    amharicSummary: 'የተጣራ አየርን ለ4ቱም ሲሊንደሮች እኩል የሚያከፋፍል ባለ 4 ቱቦ ማኒፎልድ ነው።',
    operatingPrinciple: 'Resonance-tuned runners feed intake air while holding fuel injectors and MAP vacuum taps.',
    operatingPrincipleAm: 'አየርን በተመጣጣኝ ግፊት ለሲሊንደሮች በማቅረብ ጥሩ ማቃጠልን ያመቻቻል።',
    healthyRange: 'Zero vacuum leaks • Tight gaskets',
    inspectionAdvice: 'Inspect manifold runner gaskets, vacuum hoses, and EVAP purge line for cracks or hissing sounds.',
    inspectionAdviceAm: 'የማኒፎልድ ጋስኬት እና የቫኩም ቱቦዎች ስንጥቅ ወይም የአየር መውጫ ድምጽ አለመኖሩን ይፈትሹ።',
    commonFaults: 'Intake gasket vacuum leak (lean codes P0171), oily PCV residue, or loose MAP sensor.',
    commonFaultsAm: 'የአየር መፍሰስ (P0171) ወይም የዘይት ትነት መከማቸት።',
    safetyNote: 'Do not spray flammable cleaners near hot engine surfaces when checking vacuum leaks.',
    safetyNoteAm: 'ቫኩም ሊክ ሲፈትሹ በሚቃጠሉ ፈሳሾች በሞቀ ሞተር አቅራቢያ አይጠቀሙ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_top',
    focusTarget: [-0.08, 0.78, 1.00],
    focusPos: [0.32, 1.62, 1.56],
  },
  throttle_body: {
    id: 'throttle_body',
    name: 'Electronic Throttle Body (ETCS-i)',
    nameAm: 'ኤሌክትሮኒክ ትሮትል ቦዲ',
    system: 'Induction / Idle Control',
    systemCategory: 'engine',
    location: 'Right-rear entrance of the intake manifold',
    locationAm: 'ከአየር ማኒፎልድ መግቢያ (ቀኝ-ኋላ)',
    healthyDesc: 'Motor-driven butterfly valve controlling airflow volume based on accelerator pedal sensors.',
    amharicSummary: 'በአክስሌተር ፔዳል ትእዛዝ የአየር መጠንን የሚቆጣጠር ኤሌክትሮኒክ ቫልቭ ነው።',
    operatingPrinciple: 'ECU drives the servo motor and monitors dual TPS feedback sensors for precise idle and acceleration.',
    operatingPrincipleAm: 'ECU ሞተሩን በመቆጣጠር እና TPS ሴንሰር በማንበብ የidle እና ፍጥነት አየርን ያስተካክላል።',
    healthyRange: 'Idle opening ~1.5–4% (Simulated)',
    inspectionAdvice: 'Inspect bore for black carbon buildup that causes rough/low idle; check electrical plug seating.',
    inspectionAdviceAm: 'በውስጡ ጥቁር ካርቦን አለመከማቸቱን እና ኮኔክተሩ በደንብ መግባቱን ይፈትሹ።',
    commonFaults: 'Carbon sticking causing stalling or hunting idle, dirty TPS readings, or intake boot tear.',
    commonFaultsAm: 'ካርቦን መከማቸት እና የidle መዋዠቅ ወይም የአየር ቱቦ መቀደድ።',
    safetyNote: 'Never force the electronic butterfly plate open with fingers while ignition is ON.',
    safetyNoteAm: 'ኢግኒሽን በርቶ ሳለ የትሮትል ፕሌቱን በእጅ አይግፉ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.18, 0.80, 1.06],
    focusPos: [0.65, 1.48, 1.98],
  },
  air_intake_hose: {
    id: 'air_intake_hose',
    name: 'Air Intake Duct & Hose',
    nameAm: 'የአየር መግቢያ ቱቦ',
    system: 'Induction / Fuel Metering',
    systemCategory: 'engine',
    location: 'Curves between air filter housing (left) and throttle body (center-rear)',
    locationAm: 'ከአየር ማጣሪያ ሳጥን እስከ ትሮትል ቦዲ የሚዘረጋ',
    healthyDesc: 'Corrugated rubber/plastic duct with stainless worm clamps sealing metered air to the engine.',
    amharicSummary: 'የተጣራ አየርን ከማጣሪያ ሳጥን ወደ ትሮትል ቦዲ የሚወስድ ተጣጣፊ ቱቦ ነው።',
    operatingPrinciple: 'Flexes with engine movement on mounts while keeping unmetered dust out of the intake tract.',
    operatingPrincipleAm: 'ሞተሩ ሲንቀሳቀስ ሳይቀደድ ያልተጣራ አየርና አቧራ እንዳይገባ ይከላከላል።',
    healthyRange: 'Zero cracks • Clamps snug',
    inspectionAdvice: 'Gently flex accordion pleats to spot hidden hairline tears; confirm hose clamps are tight.',
    inspectionAdviceAm: 'የቱቦውን እጥፋቶች ለስንጥቅ እና ክላምፖቹን ለመጥበቅ ይፈትሹ።',
    commonFaults: 'Dry-rot split in pleats causing unmetered air leak, loose clamp, or detached breather line.',
    commonFaultsAm: 'መሰንጠቅ፣ ክላምፕ መላላት ወይም ያልተለካ አየር መግባት።',
    safetyNote: 'Stop engine before inspecting ducting near rotating accessory belts.',
    safetyNoteAm: 'ቱቦውን ከመፈተሽዎ በፊት ሞተሩን ያጥፉ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [-0.36, 0.80, 1.12],
    focusPos: [-0.72, 1.50, 2.02],
  },
  air_box: {
    id: 'air_box',
    name: 'Air Filter Housing & MAF Sensor',
    nameAm: 'የአየር ማጣሪያ ሳጥን እና MAF ሴንሰር',
    system: 'Induction / Fuel Metering',
    systemCategory: 'engine',
    location: 'Left-rear corner of engine bay (viewer left)',
    locationAm: 'የሞተር ክፍል ግራ-ኋላ ጥግ',
    healthyDesc: 'Holds the pleated paper air filter element and mounts the hot-wire Mass Air Flow (MAF) sensor.',
    amharicSummary: 'የአየር ማጣሪያ ኤለመንቱን እና የአየር መጠን የሚለካ MAF ሴንሰርን የያዘ ሳጥን ነው።',
    operatingPrinciple: 'Filters airborne grit before the MAF measures incoming mass airflow for accurate fuel injection.',
    operatingPrincipleAm: 'አቧራን ካጣራ በኋላ MAF ሴንሰሩ የአየሩን ክብደት ለECU በመንገር ነዳጅ እንዲመጠን ያደርጋል።',
    healthyRange: 'MAF Idle: 1.8–2.5 g/s • STFT: ±3% (Sim)',
    inspectionAdvice: 'Release spring clips, inspect filter pleats against light, and verify MAF connector lock.',
    inspectionAdviceAm: 'ክሊፖቹን በመክፈት ማጣሪያው ንጹህ መሆኑን እና MAF ኮኔክተሩ መግባቱን ይፈትሹ።',
    commonFaults: 'Clogged dust-filled filter (P0101), contaminated MAF wire, or unlatched cover clips.',
    commonFaultsAm: 'የተዘጋ አየር ማጣሪያ (P0101) ወይም የቆሸሸ MAF ሴንሰር።',
    safetyNote: 'Do not blast delicate MAF hot-wire elements with high-pressure compressed air.',
    safetyNoteAm: 'በMAF ሴንሰር ላይ ከፍተኛ ግፊት ያለው አየር አይንፉ።',
    dataSource: 'educational_reference',
    faultNotes: {
      clogged_air_filter: 'DTC P0101 active: Restricted filter reduces MAF airflow and drives Short-Term Fuel Trim negative.',
    },
    cameraPreset: 'engine_bay',
    focusTarget: [-0.58, 0.78, 1.02],
    focusPos: [-1.05, 1.54, 1.98],
  },
  exhaust_heat_shield: {
    id: 'exhaust_heat_shield',
    name: 'Exhaust Manifold Heat Shield',
    nameAm: 'የኤግዞስት ሙቀት መከላከያ ሽፋን',
    system: 'Exhaust & Thermal Control',
    systemCategory: 'engine',
    location: 'Front face of engine block behind radiator fan',
    locationAm: 'ከራዲያተር ፋን በስተጀርባ በሞተር ፊት ላይ',
    healthyDesc: 'Stamped silver sheet-metal shield deflecting extreme exhaust header heat away from wiring and cooling fans.',
    amharicSummary: 'የኤግዞስት ከፍተኛ ሙቀት ወደ ራዲያተር ፋንና ሽቦዎች እንዳይተላለፍ የሚከላከል የብረት ሽፋን ነው።',
    operatingPrinciple: 'Creates a reflective radiant air gap over the four cast exhaust runners.',
    operatingPrincipleAm: 'በአየር ክፍተት እና አንጸባራቂ ብረት አማካኝነት ሙቀትን ይከላከላል።',
    healthyRange: 'All bolts tight • No rattle',
    inspectionAdvice: 'Only inspect when stone cold: look for rusted bolt ears, cracking, or rattling contact against header.',
    inspectionAdviceAm: 'ሞተሩ ሙሉ በሙሉ ሲቀዘቅዝ ብቻ ብሎኖች መጥበቃቸውን እና ዝገት አለመኖሩን ይፈትሹ።',
    commonFaults: 'Corroded mounting tabs causing metallic buzz/rattle, or seized bolts during service.',
    commonFaultsAm: 'የዝገት መበላትና የብረት መንቀጥቀጥ ድምጽ።',
    safetyNote: 'EXTREME BURN HAZARD — Exhaust shield reaches very high temperatures even minutes after shutdown.',
    safetyNoteAm: 'ከፍተኛ የመቃጠል አደጋ! ሞተሩ ቢጠፋም እንኳ ለረጅም ጊዜ በጣም ሞቆ ይቆያል።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [-0.08, 0.62, 1.48],
    focusPos: [-0.05, 1.38, 2.38],
  },

  // ===== ELECTRICAL & CHARGING (8) =====
  battery: {
    id: 'battery',
    name: '12V Maintenance-Free Battery',
    nameAm: '12V ባትሪ',
    system: 'Electrical / Starting',
    systemCategory: 'electrical',
    location: 'Front-left of vehicle (viewer right side of engine bay)',
    locationAm: 'የሞተር ክፍል ቀኝ በኩል (የተመልካች ቀኝ)',
    healthyDesc: 'Stores DC electrical energy to power starter cranking, ECU, ignition, and lighting.',
    amharicSummary: 'ሞተሩን ለማስነሳት፣ ለECU፣ ለኢግኒሽን እና ለመብራቶች የ12V ኤሌክትሪክ ኃይል ያከማቻል።',
    operatingPrinciple: 'Electrochemical lead-acid cells supply high cranking current and recharge via the alternator.',
    operatingPrincipleAm: 'በኬሚካላዊ ኃይል 12V DC በማመንጨት ሞተሩ ከተነሳ በኋላ በአልተርኔተር ይሞላል።',
    healthyRange: 'Off: 12.6V • Running: 13.8–14.4V (Sim)',
    inspectionAdvice: 'Check case for swelling, measure resting voltage with a digital multimeter, and inspect cleanliness.',
    inspectionAdviceAm: 'የባትሪው አካል አለመነፋቱን እና ቮልቴጁን በመልቲሜትር ይፈትሹ።',
    commonFaults: 'Sulfated weak cells (P0562), parasitic drain, low electrolyte, or loose hold-down.',
    commonFaultsAm: 'የባትሪ መድከም (P0562)፣ ቮልቴጅ መቀነስ ወይም መላላት።',
    safetyNote: 'Wear eye protection. Disconnect Negative (-) FIRST and reconnect LAST to prevent short circuits.',
    safetyNoteAm: 'የዓይን መነጽር ያድርጉ፤ መጀመሪያ ኔጋቲቭ (-) ይንቀሉ፣ በመጨረሻ ያያይዙ።',
    dataSource: 'educational_reference',
    faultNotes: {
      weak_battery: 'DTC P0562 active: Low system voltage (11.4V off / 12.5V charging). Load-test battery.',
    },
    cameraPreset: 'engine_bay',
    focusTarget: [0.46, 0.72, 1.32],
    focusPos: [0.95, 1.50, 2.22],
  },
  battery_pos: {
    id: 'battery_pos',
    name: 'Battery Positive (+) Terminal & Cover',
    nameAm: 'የባትሪ ፖዘቲቭ (+) ተርሚናል እና ሽፋን',
    system: 'Electrical / Power Distribution',
    systemCategory: 'electrical',
    location: 'Top-rear corner of 12V battery under red insulating boot',
    locationAm: 'በባትሪው ላይ በቀይ ሽፋን ስር',
    healthyDesc: 'Red-insulated positive post feeding B+ power to starter solenoid, alternator, and main fuse box.',
    amharicSummary: 'ቀይ ሽፋን ያለው ፖዘቲቭ ተርሚናል ሲሆን ኃይል ወደ ስታርተር፣ አልተርኔተር እና ፊውዝ ቦክስ ይወስዳል።',
    operatingPrinciple: 'Protective cover prevents accidental metallic tool contact to chassis ground.',
    operatingPrincipleAm: 'ቀዩ ሽፋን መሳሪያ በድንገት ነክቶ ሾርት ሰርኪት እንዳይፈጠር ይጠብቃል።',
    healthyRange: 'Tight clamp • Red cover intact • Clean post',
    inspectionAdvice: 'Lift red boot to inspect for white sulfate corrosion, heat discoloration, and firm clamp tension.',
    inspectionAdviceAm: 'ቀዩን ሽፋን በማንሳት ዝገት/ነጭ አቧራ እና የክላምፑን ጥንካሬ ይፈትሹ።',
    commonFaults: 'Corroded high-resistance clamp, missing red cover, or loose nut causing voltage drop.',
    commonFaultsAm: 'ነጭ ዝገት፣ የሽፋን መጥፋት ወይም መላላት።',
    safetyNote: 'Never bridge (+) terminal to car body/ground with a wrench — severe arcing and burn hazard!',
    safetyNoteAm: 'በ(+) ተርሚናል እና በመኪናው አካል መካከል መሳሪያ እንዳያገናኙ — ከፍተኛ የሾርት አደጋ!',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.46, 0.85, 1.24],
    focusPos: [0.85, 1.46, 1.98],
  },
  battery_neg: {
    id: 'battery_neg',
    name: 'Battery Negative (–) Terminal & Ground',
    nameAm: 'የባትሪ ኔጋቲቭ (–) ተርሚናል',
    system: 'Electrical / Grounding',
    systemCategory: 'electrical',
    location: 'Front top corner of 12V battery connected to chassis ground cable',
    locationAm: 'በባትሪው ፊት ለፊት ከቻሲስ ግራውንድ ገመድ ጋር',
    healthyDesc: 'Bare lead-alloy negative post bonding the 12V battery return path to the chassis and engine block.',
    amharicSummary: 'የኤሌክትሪክ መመለሻ መንገድን ከመኪናው አካል እና ከሞተር ብሎክ ጋር የሚያገናኝ ኔጋቲቭ ተርሚናል ነው።',
    operatingPrinciple: 'Completes every electrical circuit via the low-resistance vehicle body ground strap.',
    operatingPrincipleAm: 'በቻሲስ ግራውንድ አማካኝነት ሁሉንም የኤሌክትሪክ ሰርኪቶች ያጠናቅቃል።',
    healthyRange: 'Ground resistance < 0.2 Ω (Sim)',
    inspectionAdvice: 'Always disconnect negative first before electrical repairs; inspect braid strap for green corrosion.',
    inspectionAdviceAm: 'የኤሌክትሪክ ጥገና ሲሠሩ መጀመሪያ ኔጋቲቭን ይንቀሉ እና ገመዱን ለዝገት ይፈትሹ።',
    commonFaults: 'Loose clamp causing no-crank click, oxidized ground bolt, or intermittent sensor resets.',
    commonFaultsAm: 'ክላምፕ መላላት እና መኪና አለመነሳት ወይም የሴንሰር መቋረጥ።',
    safetyNote: 'Safe isolation point: disconnect (–) first and keep cable clear of post during service.',
    safetyNoteAm: 'ሁልጊዜ መጀመሪያ (–) ተርሚናልን በመንቀል ስራዎን በደህንነት ይጀምሩ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.46, 0.85, 1.39],
    focusPos: [0.85, 1.46, 2.02],
  },
  battery_hold_down: {
    id: 'battery_hold_down',
    name: 'Battery Hold-Down Bracket',
    nameAm: 'የባትሪ መያዣ ቅንፍ',
    system: 'Electrical / Mechanical Retention',
    systemCategory: 'electrical',
    location: 'Cross-bar clamped over top of the 12V battery with J-bolts',
    locationAm: 'በባትሪው አናት ላይ የተዘረጋ የብረት መያዣ',
    healthyDesc: 'Secures the heavy lead-acid battery firmly to its tray during braking, turns, and rough roads.',
    amharicSummary: 'ባትሪው በመታጠፍና በፍሬን ጊዜ እንዳይንቀሳቀስ አጥብቆ የሚይዝ ቅንፍ ነው።',
    operatingPrinciple: 'Compresses battery base via J-hook rods into the subframe tray preventing vibration damage.',
    operatingPrincipleAm: 'በJ-bolt አማካኝነት ባትሪውን በመጭመቅ ከንዝረት ጉዳት ይጠብቃል።',
    healthyRange: 'Snug • No battery rocking',
    inspectionAdvice: 'Gently try shifting battery by hand; tighten J-bolts evenly without cracking the plastic casing.',
    inspectionAdviceAm: 'ባትሪው በእጅ ሲነካ አለመንቀሳቀሱን ያረጋግጡ፤ ሳይሰብሩት በልክ ያጥብቁ።',
    commonFaults: 'Missing bracket, corroded J-bolt threads, or overtightened cracked battery case.',
    commonFaultsAm: 'ቅንፍ መጥፋት፣ መዛግ ወይም ከመጠን በላይ ጠብቆ መሰንጠቅ።',
    safetyNote: 'Avoid contacting the positive terminal while tightening metal hold-down nuts.',
    safetyNoteAm: 'ብረት መያዣውን ሲያጥብቁ ከፖዘቲቭ ተርሚናል እንዳይነካካ ይጠንቀቁ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.46, 0.86, 1.32],
    focusPos: [0.90, 1.56, 2.08],
  },
  alternator: {
    id: 'alternator',
    name: '12V Alternator & Serpentine Drive',
    nameAm: 'አልተርኔተር (12V ቻርጀር)',
    system: 'Charging System',
    systemCategory: 'electrical',
    location: 'Left/accessory end of engine block driven by serpentine belt',
    locationAm: 'በሞተሩ ግራ ጫፍ ከቀበቶ ጋር ተገናኝቶ',
    healthyDesc: 'Belt-driven generator converting mechanical rotation into regulated 14.1V DC power.',
    amharicSummary: 'በቀበቶ እየተሽከረከረ 14.1V የተረጋጋ ኤሌክትሪክ ለባትሪ እና ለመኪናው ስርዓት ያቀርባል።',
    operatingPrinciple: 'Internal rotor induces AC in stator coils; diode rectifier and IC regulator output steady DC.',
    operatingPrincipleAm: 'AC ኃይልን በዲዮድ እና ሬጉሌተር ወደ የተረጋጋ 14V DC ይቀይራል።',
    healthyRange: 'Output: 13.8–14.4V • Ripple < 50 mV (Sim)',
    inspectionAdvice: 'Inspect serpentine belt cracks/glazing and verify charging voltage rises above 13.6V with lights ON.',
    inspectionAdviceAm: 'ቀበቶው አለመሰንጠቁን እና ሞተሩ ሲነሳ ቮልቴጅ ከ13.6V በላይ መሆኑን ይፈትሹ።',
    commonFaults: 'Worn voltage regulator brushes, failed rectifier diodes, slipping belt, or seized bearing.',
    commonFaultsAm: 'የሬጉሌተር መበላት፣ ቀበቶ መንሸራተት ወይም ቤሪንግ ድምጽ።',
    safetyNote: 'Keep tools, hair, and sleeves clear of spinning alternator pulley while running.',
    safetyNoteAm: 'ሞተሩ ሲሠራ እጆችዎን እና መሳሪያዎችን ከሚሽከረከረው ፑሊ ያርቁ።',
    dataSource: 'educational_reference',
    faultNotes: {
      weak_battery: 'Charging output sagging below 13.0V. Inspect regulator, belt tension, and B+ terminal.',
    },
    cameraPreset: 'engine_bay',
    focusTarget: [-0.40, 0.56, 1.32],
    focusPos: [-0.88, 1.24, 2.15],
  },
  starter_motor: {
    id: 'starter_motor',
    name: 'Starter Motor & Solenoid',
    nameAm: 'ስታርተር ሞተር (ሞተር ማስነሻ)',
    system: 'Starting System',
    systemCategory: 'electrical',
    location: 'Lower front-right of engine bolted to transaxle bellhousing',
    locationAm: 'በሞተሩ እና ማርሽ ሳጥን መገጣጠሚያ ታችኛው ክፍል',
    healthyDesc: 'High-torque DC electric motor with solenoid pinion gear that cranks the flywheel during ignition start.',
    amharicSummary: 'ቁልፍ ሲታጠፍ ፍላይዊሉን በማዞር ሞተሩን የሚያስነሳ ከፍተኛ ኃይል ያለው ኤሌክትሪክ ሞተር ነው።',
    operatingPrinciple: 'Ignition signal energizes solenoid, throwing pinion teeth onto flywheel ring gear while closing heavy B+ contacts.',
    operatingPrincipleAm: 'ሶሌኖይዱ ፒኒየን ጊሩን ከፍላይዊል ጋር በማገናኘት ከፍተኛ የባትሪ ኃይል ይቀበላል።',
    healthyRange: 'Cranking draw: steady • Instant disengage',
    inspectionAdvice: 'Inspect heavy B+ cable tightness, control trigger spade clip, and mounting bolts with battery disconnected.',
    inspectionAdviceAm: 'ባትሪውን ነቅለው የስታርተር ዋና ገመድ ጥንካሬ እና ዝገት አለመኖሩን ይፈትሹ።',
    commonFaults: 'Clicking solenoid contacts, worn starter brushes, weak battery masquerading as bad starter.',
    commonFaultsAm: 'የሶሌኖይድ መንቃቃት፣ የብሩሽ መበላት ወይም የባትሪ መድከም።',
    safetyNote: 'ALWAYS disconnect battery negative (–) before touching starter B+ terminal (direct unfused power).',
    safetyNoteAm: 'በስታርተር B+ ላይ ከመስራትዎ በፊት ሁልጊዜ የባትሪ ኔጋቲቭ (–) ይንቀሉ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.16, 0.48, 1.38],
    focusPos: [0.68, 1.12, 2.25],
  },
  fuse_box: {
    id: 'fuse_box',
    name: 'Engine Bay Fuse & Relay Box',
    nameAm: 'የሞተር ክፍል ፊውዝ እና ሪሌይ ሳጥን',
    system: 'Electrical / Circuit Protection',
    systemCategory: 'electrical',
    location: 'Right fender apron directly beside the 12V battery',
    locationAm: 'ከ12V ባትሪው በስተቀኝ',
    healthyDesc: 'Weather-sealed distribution block containing main fusible links, cooling fan/fuel/EFI relays, and blade fuses.',
    amharicSummary: 'ዋና ፊውዞችን፣ የፋን/EFI/ነዳጅ ሪሌዮችን እና ሰርኪት መከላከያዎችን የያዘ ሳጥን ነው።',
    operatingPrinciple: 'Sacrificial fuse elements melt during overload shorts to protect wiring harnesses from fire.',
    operatingPrincipleAm: 'ከመጠን በላይ ካረንት ሲያልፍ ፊውዙ በመቃጠል ሽቦዎችን ከእሳት አደጋ ይጠብቃል።',
    healthyRange: 'Cover latched • Correct amp ratings',
    inspectionAdvice: 'Read diagram on inside of lid before pulling fuses; check for melted plastic or green water ingress.',
    inspectionAdviceAm: 'ፊውዝ ከመንቀልዎ በፊት የክዳኑን ንድፍ ያንብቡ፤ መቅለጥ ወይም ውሃ መግባት አለመኖሩን ይፈትሹ።',
    commonFaults: 'Blown EFI/fan fuse, sticky relay contacts, or corroded pins if lid seal is missing.',
    commonFaultsAm: 'የተቃጠለ ፊውዝ፣ የደከመ ሪሌይ ወይም የክዳን ላስቲክ መጥፋት።',
    safetyNote: 'Replace fuses ONLY with identical amperage rating — never bypass with wire or foil.',
    safetyNoteAm: 'ፊውዝ ሲቀይሩ በተመሳሳይ አምፔር ብቻ ይቀይሩ፤ በሽቦ በፍጹም አይተኩ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.64, 0.77, 1.18],
    focusPos: [1.05, 1.52, 2.04],
  },
  wiring_harness: {
    id: 'wiring_harness',
    name: 'Main Engine Wiring Harness',
    nameAm: 'ዋና የሞተር ሽቦ ሃርነስ',
    system: 'Electrical / Signal Routing',
    systemCategory: 'electrical',
    location: 'Corrugated loom routing from fuse box/ECU across engine bay to sensors',
    locationAm: 'ከፊውዝ ቦክስ ወደ ሴንሰሮች እና ኮይሎች የሚዘረጋ',
    healthyDesc: 'Bundled corrugated conduit carrying 12V power, grounds, and low-voltage sensor signals.',
    amharicSummary: 'ለሴንሰሮች፣ ለኢንጀክተሮች እና ለኮይሎች የኤሌክትሪክ ምልክት የሚያደርስ የተሸፈነ ሽቦ ስብስብ ነው።',
    operatingPrinciple: 'Organizes shielded signal conductors away from high-heat exhaust and moving pulleys.',
    operatingPrincipleAm: 'ሽቦዎችን ከሙቀትና ከሚሽከረከሩ ክፍሎች በማራቅ ምልክትን በአስተማማኝ ያስተላልፋል።',
    healthyRange: 'Clips secured • Zero chafing',
    inspectionAdvice: 'Inspect loom near bracket edges, rodent-prone corners, and connector rubber weather seals.',
    inspectionAdviceAm: 'የሽቦ መሸፈኛውን ለመፋቅ፣ ለአይጥ ጉዳት እና ለላላ ኮኔክተሮች ይፈትሹ።',
    commonFaults: 'Chafed insulation shorting to block, brittle connector locking tabs, or green pin corrosion.',
    commonFaultsAm: 'የሽቦ ሽፋን መፋቅ፣ የተሰበረ ኮኔክተር ወይም ዝገት።',
    safetyNote: 'Disconnect battery negative (–) before unplugging harness connectors or probing pins.',
    safetyNoteAm: 'ኮኔክተሮችን ከመንቀልዎ በፊት የባትሪ ኔጋቲቭ (–) ያላቅቁ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_top',
    focusTarget: [0.16, 0.84, 1.18],
    focusPos: [0.42, 1.62, 1.92],
  },

  // ===== COOLING SYSTEM (7) =====
  radiator: {
    id: 'radiator',
    name: 'Aluminum Core Radiator',
    nameAm: 'ራዲያተር (የአሉሚኒየም ኮር)',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Immediately behind front grille and upper core support',
    locationAm: 'ከፊት ግሪል በስተጀርባ',
    healthyDesc: 'Finned aluminum heat exchanger transferring heat from circulating pink coolant into outside air.',
    amharicSummary: 'ከሞተሩ የመጣውን የሞቀ ሮዝ ኩላንት በአየር በማቀዝቀዝ ወደ ሞተሩ የሚመልስ ክፍል ነው።',
    operatingPrinciple: 'Hot coolant enters top tank, flows through thin tubes cooled by ram airflow and electric fan.',
    operatingPrincipleAm: 'ሞቃት ኩላንት በቀጫጭን ቱቦዎች ውስጥ ሲያልፍ በአየር እና በፋን ይቀዘቅዛል።',
    healthyRange: 'Operating: 85–92°C • Sim Reference',
    inspectionAdvice: 'Inspect fins for bent slats, leaves/insects blockage, and dried pink coolant stains along plastic tanks.',
    inspectionAdviceAm: 'የራዲያተር ክንፎች በቆሻሻ አለመዘጋታቸውን እና ሮዝ የኩላንት ምልክት አለመኖሩን ይፈትሹ።',
    commonFaults: 'Blocked fins causing overheating, cracked plastic end tanks, or corroded tube seepage.',
    commonFaultsAm: 'የተዘጉ ክንፎች፣ የተሰነጠቀ ታንክ ወይም የኩላንት ፍሳሽ።',
    safetyNote: 'Stay clear of cooling fan (can start unexpectedly) and never touch hot radiator fins.',
    safetyNoteAm: 'ፋኑ በድንገት ሊነሳ ስለሚችል እጆችዎን ያርቁ።',
    dataSource: 'educational_reference',
    faultNotes: {
      overheating_thermostat: 'Thermostat stuck closed restricts flow into radiator; coolant spikes past 104°C.',
    },
    cameraPreset: 'engine_bay',
    focusTarget: [0.0, 0.56, 1.66],
    focusPos: [0.18, 1.32, 2.58],
  },
  radiator_cap: {
    id: 'radiator_cap',
    name: 'Pressurized Radiator Cap',
    nameAm: 'የራዲያተር ግፊት ክዳን',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Mounted atop right side of radiator core support (yellow warning label)',
    locationAm: 'በራዲያተር መደገፊያ ቀኝ በኩል (ቢጫ ማስጠንቀቂያ ምልክት)',
    healthyDesc: 'Spring-loaded pressure cap maintaining system pressure to raise coolant boiling point.',
    amharicSummary: 'የኩላንቱን የመፍላት ነጥብ ከፍ ለማድረግ ግፊትን ጠብቆ የሚይዝ ክዳን ነው።',
    operatingPrinciple: 'Releases excess expansion pressure to the reservoir and pulls coolant back in as the engine cools.',
    operatingPrincipleAm: 'ሙቀት ሲጨምር ግፊቱን ወደ ተጨማሪ ታንክ ይለቃል፤ ሲቀዘቅዝ መልሶ ይስባል።',
    healthyRange: 'Intact rubber seals • Yellow label legible',
    inspectionAdvice: 'Only inspect when completely COLD: check rubber pressure & vacuum seals for cracks or stiffness.',
    inspectionAdviceAm: 'ሞተሩ ሙሉ በሙሉ ሲቀዘቅዝ ብቻ የጎማ ማኅተሞቹ አለመሰንጠቃቸውን ይፈትሹ።',
    commonFaults: 'Weak pressure spring lowering boiling point, torn seal causing overflow leaks.',
    commonFaultsAm: 'የስፕሪንግ መድከም ወይም የጎማ ማኅተም መቀደድ።',
    safetyNote: 'NEVER open radiator cap on a hot or pressurized engine — severe scalding steam hazard!',
    safetyNoteAm: 'ሞተሩ ሞቆ ሳለ የራዲያተር ክዳን በፍጹም አይክፈቱ — ከባድ የእንፋሎት መቃጠል አደጋ!',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.22, 0.78, 1.66],
    focusPos: [0.38, 1.48, 2.38],
  },
  cooling_fan: {
    id: 'cooling_fan',
    name: 'Electric Radiator Cooling Fan',
    nameAm: 'ኤሌክትሪክ የራዲያተር ፋን',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Shrouded behind radiator core facing the engine',
    locationAm: 'ከራዲያተሩ በስተጀርባ',
    healthyDesc: 'ECU-controlled electric fan pulling airflow across radiator fins at idle or slow city speeds.',
    amharicSummary: 'መኪናው ቆሞ ወይም በቀስታ ሲሄድ አየር በራዲያተር ውስጥ እንዲያልፍ የሚያደርግ ፋን ነው።',
    operatingPrinciple: 'Engages automatically when coolant temperature reaches trigger threshold or A/C is turned ON.',
    operatingPrincipleAm: 'የኩላንት ሙቀት ሲጨምር ወይም ኤሲ ሲበራ በECU ትእዛዝ ይሽከረከራል።',
    healthyRange: 'Activates ~84–93°C (Simulated)',
    inspectionAdvice: 'With engine OFF, inspect fan blades for cracks and verify connector & fan relay condition.',
    inspectionAdviceAm: 'ሞተሩ ጠፍቶ ሳለ የፋኑን ክንፎች እና ኮኔክተር ይፈትሹ።',
    commonFaults: 'Failed fan motor, blown fan fuse/relay, or faulty coolant temperature sensor.',
    commonFaultsAm: 'የፋን ሞተር መቃጠል፣ የተቃጠለ ፊውዝ ወይም ሴንሰር ብልሽት።',
    safetyNote: 'Electric fans can spin automatically even after key-off. Keep fingers out of shroud!',
    safetyNoteAm: 'ፋኑ ሞተሩ ከጠፋ በኋላም ሊሽከረከር ይችላል፤ እጆችዎን ያርቁ!',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.0, 0.56, 1.58],
    focusPos: [0.0, 1.18, 2.32],
  },
  upper_rad_hose: {
    id: 'upper_rad_hose',
    name: 'Upper Radiator Hose',
    nameAm: 'የላይኛው የራዲያተር ቱቦ',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Curves from top outlet of engine head to upper radiator tank',
    locationAm: 'ከሞተር ራስ ወደ ላይኛው የራዲያተር ታንክ',
    healthyDesc: 'Reinforced EPDM rubber hose carrying hot coolant out of the engine into the radiator.',
    amharicSummary: 'የሞቀ ኩላንትን ከሞተሩ ወደ ራዲያተሩ የሚወስድ ጠንካራ የጎማ ቱቦ ነው።',
    operatingPrinciple: 'Withstands heat and system pressure while isolating engine vibration from the radiator.',
    operatingPrincipleAm: 'ሙቀትን እና ግፊትን ተቋቁሞ የሞተር ንዝረት ወደ ራዲያተር እንዳይተላለፍ ይረዳል።',
    healthyRange: 'Firm, not swollen • Dry clamps',
    inspectionAdvice: 'When cold, squeeze gently to check for soft/spongy rot or crusted pink seepage at spring clamps.',
    inspectionAdviceAm: 'ሞተሩ ሲቀዘቅዝ ቱቦው አለመለስለሱን እና በክላምፖቹ ላይ ሮዝ ፍሳሽ አለመኖሩን ይፈትሹ።',
    commonFaults: 'Swelling from oil contamination, pin-hole leaks, or rusted weak spring clamps.',
    commonFaultsAm: 'በዘይት መነፋት፣ ትናንሽ ቀዳዳዎች ወይም የክላምፕ መዛግ።',
    safetyNote: 'Never squeeze or remove hoses while coolant is hot or pressurized.',
    safetyNoteAm: 'ኩላንቱ ሞቆ እያለ ቱቦዎችን አይንኩ ወይም አይፍቱ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.22, 0.72, 1.46],
    focusPos: [0.58, 1.46, 2.24],
  },
  lower_rad_hose: {
    id: 'lower_rad_hose',
    name: 'Lower Radiator Hose',
    nameAm: 'የታችኛው የራዲያተር ቱቦ',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Lower right side connecting bottom radiator tank back to thermostat housing',
    locationAm: 'ከታችኛው የራዲያተር ታንክ ወደ ቴርሞስታት ቤት',
    healthyDesc: 'Return hose carrying cooled coolant back to the water pump/thermostat inlet.',
    amharicSummary: 'የቀዘቀዘ ኩላንትን ከራዲያተሩ ወደ ቴርሞስታት እና ሞተር የሚመልስ ቱቦ ነው።',
    operatingPrinciple: 'Maintains positive suction flow without collapsing under water pump draw.',
    operatingPrincipleAm: 'የውሃ ፓምፕ በሚስብበት ጊዜ ሳይጨማደድ ኩላንት እንዲመለስ ያደርጋል።',
    healthyRange: 'Dry clamps • No bulging',
    inspectionAdvice: 'Inspect underside clamp area for dried pink residue and check clearance from belts/pulleys.',
    inspectionAdviceAm: 'የታችኛው ክላምፕ አካባቢ ሮዝ ፍሳሽ እና ከቀበቶዎች ያለውን ርቀት ይፈትሹ።',
    commonFaults: 'Coolant seepage at thermostat clamp, softened rubber, or rubbing against fan shroud.',
    commonFaultsAm: 'በቴርሞስታት አቅራቢያ ፍሳሽ ወይም ቱቦ መፋቅ።',
    safetyNote: 'Use rated jack stands if inspecting lower hose from underneath.',
    safetyNoteAm: 'ከታች ሆነው ሲፈትሹ ሁልጊዜ በJack Stands ይደግፉ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.24, 0.48, 1.54],
    focusPos: [0.68, 1.18, 2.38],
  },
  coolant_reservoir: {
    id: 'coolant_reservoir',
    name: 'Coolant Expansion Reservoir (SLLC Pink)',
    nameAm: 'የኩላንት ማጠራቀሚያ ታንክ',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Front-right corner beside radiator support',
    locationAm: 'ከራዲያተር ድጋፍ አጠገብ (ቀኝ ፊት)',
    healthyDesc: 'Translucent expansion tank holding pink 50/50 coolant between LOW and FULL cold marks.',
    amharicSummary: 'በLOW እና FULL መካከል ሮዝ የToyota SLLC ኩላንት የያዘ ማጠራቀሚያ ታንክ ነው።',
    operatingPrinciple: 'Captures expanded coolant when hot and returns it to radiator under vacuum when cooling.',
    operatingPrincipleAm: 'ኩላንት ሲሞቅ የተረፈውን ይይዛል፤ ሲቀዘቅዝ መልሶ ወደ ራዲያተር ይልካል።',
    healthyRange: 'Between L & F • Pink SLLC 50/50',
    inspectionAdvice: 'Check cold level visually without opening radiator cap; inspect for oily sheen floating inside.',
    inspectionAdviceAm: 'ሞተሩ ቀዝቃዛ ሳለ ደረጃውን ይዩ እና ዘይት አለመቀላቀሉን ያረጋግጡ።',
    commonFaults: 'Slow coolant loss indicating hidden leak, discolored rusty liquid, or cracked overflow hose.',
    commonFaultsAm: 'የኩላንት መቀነስ፣ ቀለም መቀየር ወይም የቱቦ መሰንጠቅ።',
    safetyNote: 'Do not mix incompatible coolant chemistries; keep coolant away from children/pets.',
    safetyNoteAm: 'የተለያዩ የኩላንት ዓይነቶችን አይቀላቅሉ፤ ኩላንት መርዛማ ስለሆነ ይጠንቀቁ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [0.46, 0.59, 1.56],
    focusPos: [0.85, 1.38, 2.38],
  },
  thermostat_housing: {
    id: 'thermostat_housing',
    name: 'Thermostat Housing',
    nameAm: 'የቴርሞስታት መኖሪያ',
    system: 'Engine Cooling System',
    systemCategory: 'cooling',
    location: 'Right side of engine block where lower radiator hose attaches',
    locationAm: 'በሞተሩ ቀኝ በኩል የታችኛው ቱቦ የሚገናኝበት',
    healthyDesc: 'Houses the wax-pellet thermostat valve regulating coolant flow between bypass and radiator.',
    amharicSummary: 'ሞተሩ በፍጥነት እንዲሞቅና ሙቀቱን እንዲጠብቅ የሚቆጣጠር ቴርሞስታት ቫልቭ ይይዛል።',
    operatingPrinciple: 'Stays closed during warm-up, then opens progressively around 82°C to send hot coolant through radiator.',
    operatingPrincipleAm: 'ሞተሩ ሲነሳ ዝግ ሆኖ 82°C ሲደርስ በመክፈት ኩላንት ወደ ራዲያተር ይልካል።',
    healthyRange: 'Opens ~82°C (Simulated)',
    inspectionAdvice: 'Compare upper vs lower hose warmth carefully after warm-up; inspect housing flange for pink crust.',
    inspectionAdviceAm: 'ሞተሩ ከሞቀ በኋላ በመኖሪያው ዙሪያ ሮዝ ፍሳሽ አለመኖሩን ይፈትሹ።',
    commonFaults: 'Stuck closed (rapid overheating P0128/P0117), stuck open (slow warm-up), or weeping gasket.',
    commonFaultsAm: 'ተዘግቶ መቅረት (ከፍተኛ ሙቀት) ወይም ተከፍቶ መቅረት።',
    safetyNote: 'Drain coolant only when cold and dispose of used coolant at a recycling facility.',
    safetyNoteAm: 'ኩላንት ሲቀይሩ ሙሉ በሙሉ እስኪቀዘቅዝ ይጠብቁ እና በአግባቡ ያስወግዱ።',
    dataSource: 'educational_reference',
    faultNotes: {
      overheating_thermostat: 'Fault injected: Thermostat stuck closed, blocking circulation to the radiator.',
    },
    cameraPreset: 'engine_bay',
    focusTarget: [0.22, 0.56, 1.38],
    focusPos: [0.72, 1.24, 2.15],
  },

  // ===== LUBRICATION SYSTEM (3) =====
  oil_filter: {
    id: 'oil_filter',
    name: 'Spin-On Oil Filter',
    nameAm: 'የሞተር ዘይት ማጣሪያ',
    system: 'Lubrication System',
    systemCategory: 'lubrication',
    location: 'Lower front-left face of engine block (accessible from underbody)',
    locationAm: 'በሞተር ብሎክ ታችኛው ፊት በኩል (ከስር የሚደረስ)',
    healthyDesc: 'Pleated filter canister trapping soot and microscopic wear particles from pressurized oil.',
    amharicSummary: 'ቆሻሻ እና የብረት ብናኞችን ከሞተር ዘይት የሚያጣራና በየሰርቪሱ የሚቀየር ማጣሪያ ነው።',
    operatingPrinciple: 'Pressurized oil flows through pleated media and exits clean center port; includes bypass relief valve.',
    operatingPrincipleAm: 'ዘይቱ በማጣሪያ ወረቀት ውስጥ አልፎ ንጹህ ሆኖ ወደ ሞተሩ ይመለሳል።',
    healthyRange: 'Hand Tight + 3/4 turn (Sim Ref)',
    inspectionAdvice: 'Always verify old rubber gasket came off with old filter to prevent double-gasketing oil blowout.',
    inspectionAdviceAm: 'የድሮው ማጣሪያ ጎማ አለመቅረቱን ሁልጊዜ ያረጋግጡ።',
    commonFaults: 'Double-gasket leak, clogged filter entering bypass, or overtightened stuck canister.',
    commonFaultsAm: 'ድርብ ጎማ ፍሳሽ ወይም በቆሻሻ መዘጋት።',
    safetyNote: 'Use rated jack stands and allow oil/exhaust to cool before removing oil filter.',
    safetyNoteAm: 'በJack Stands ሳይደግፉ በመኪና ስር በፍጹም አይግቡ።',
    dataSource: 'educational_reference',
    cameraPreset: 'underbody',
    focusTarget: [-0.26, 0.36, 1.38],
    focusPos: [-0.95, 0.42, 2.22],
  },
  oil_pan: {
    id: 'oil_pan',
    name: 'Oil Sump / Pan',
    nameAm: 'የሞተር ዘይት ሳህን (ሳምፕ)',
    system: 'Lubrication System',
    systemCategory: 'lubrication',
    location: 'Bottom-most reservoir bolted underneath the engine block',
    locationAm: 'ከሞተር ብሎክ በታች ያለው የዘይት ማጠራቀሚያ',
    healthyDesc: 'Stamped/finned metal sump collecting returning gravity-fed engine oil for the pickup tube.',
    amharicSummary: 'ከሞተሩ የሚመለሰውን ዘይት የሚሰበስብ እና ለዘይት ፓምፕ የሚያቀርብ የስር ሳህን ነው።',
    operatingPrinciple: 'Cools pooled oil via airflow under the vehicle and prevents oil starvation during cornering.',
    operatingPrincipleAm: 'ከስር በሚያልፍ አየር ዘይትን ያቀዘቅዛል እንዲሁም ለፓምፕ የተረጋጋ ዘይት ይይዛል።',
    healthyRange: 'Zero dents • Dry flange seal',
    inspectionAdvice: 'Check bottom surface for road-impact dents or RTV flange seepage.',
    inspectionAdviceAm: 'በድንጋይ/እንቅፋት የተጎዳ ምልክት ወይም የዘይት ፍሳሽ አለመኖሩን ይፈትሹ።',
    commonFaults: 'Dented pan starving pickup tube, weeping RTV gasket seal, or stripped drain threads.',
    commonFaultsAm: 'በእንቅፋት መጨፍለቅ ወይም የፍላንጅ ዘይት ፍሳሽ።',
    safetyNote: 'NEVER place a hydraulic floor jack directly under the thin oil pan.',
    safetyNoteAm: 'ሃይድሮሊክ ጃክ በቀጥታ ከዘይት ሳህኑ ስር በፍጹም አያስቀምጡ።',
    dataSource: 'educational_reference',
    cameraPreset: 'underbody',
    focusTarget: [-0.1, 0.25, 1.24],
    focusPos: [0.95, 0.34, 2.25],
  },
  oil_drain_plug: {
    id: 'oil_drain_plug',
    name: 'Oil Sump Drain Plug',
    nameAm: 'የዘይት ማፍሰሻ ፕላግ',
    system: 'Lubrication System',
    systemCategory: 'lubrication',
    location: 'Lowest rear-side threaded boss of the oil sump pan',
    locationAm: 'በዘይት ሳህኑ ታችኛው ጫፍ ላይ ያለ ብሎን',
    healthyDesc: 'Threaded drain bolt fitted with a crush washer to drain used engine oil during oil changes.',
    amharicSummary: 'ያገለገለ ዘይት ለማፍሰስ የሚያገለግልና ከአዲስ ክራሽ ዋሸር ጋር የሚገጠም ብሎን ነው።',
    operatingPrinciple: 'Single-use crush washer deforms slightly to create an oil-tight metal seal.',
    operatingPrincipleAm: 'ክራሽ ዋሸሩ ትንሽ በመጭመቅ ዘይት እንዳይፈስ አጥብቆ ይዘጋል።',
    healthyRange: '35 Nm — SIMULATED SPEC (Check OEM)',
    inspectionAdvice: 'Replace crush washer every oil change and inspect threads for cross-threading or seepage.',
    inspectionAdviceAm: 'ዘይት በቀየሩ ቁጥር አዲስ ዋሸር ይጠቀሙ እና ጠመዝማዛው አለመበላቱን ይፈትሹ።',
    commonFaults: 'Reused leaking washer, stripped pan threads from overtightening, or rounded bolt head.',
    commonFaultsAm: 'ያረጀ ዋሸር ፍሳሽ ወይም ከመጠን በላይ ጠብቆ ጠመዝማዛ መበላት።',
    safetyNote: 'NEVER work beneath a car supported only by a jack. Always use rated jack stands and PPE.',
    safetyNoteAm: 'በጃክ ብቻ ከፍ የተደረገ መኪና ስር በፍጹም አይግቡ — Jack Stands ግዴታ ነው!',
    dataSource: 'simulated',
    cameraPreset: 'underbody',
    focusTarget: [-0.08, 0.22, 1.09],
    focusPos: [0.55, 0.30, 1.98],
  },

  // ===== CHASSIS / BRAKES & WHEELS (5) =====
  brake_reservoir: {
    id: 'brake_reservoir',
    name: 'Brake Fluid Master Cylinder Reservoir',
    nameAm: 'የፍሬን ዘይት ማጠራቀሚያ',
    system: 'Hydraulic Braking',
    systemCategory: 'chassis',
    location: 'Rear firewall left side above brake booster (viewer left back)',
    locationAm: 'በፋየርዎል ላይ ከብሬክ ቡስተር በላይ',
    healthyDesc: 'Translucent reservoir holding clear DOT 3 / DOT 4 hydraulic brake fluid near MAX level.',
    amharicSummary: 'ንጹህ DOT 3/4 የፍሬን ዘይት በMAX መስመር አካባቢ የሚይዝ ማጠራቀሚያ ነው።',
    operatingPrinciple: 'Supplies hydraulic fluid to the tandem master cylinder feeding front disc and rear brake circuits.',
    operatingPrincipleAm: 'ለፊት እና ለኋላ ፍሬን መስመሮች የሃይድሮሊክ ዘይት ያቀርባል።',
    healthyRange: 'DOT 3/4 • Moisture < 2% (Sim)',
    inspectionAdvice: 'Low fluid often means worn brake pads — inspect pad thickness before topping off.',
    inspectionAdviceAm: 'የፍሬን ዘይት መቀነስ ብዙ ጊዜ የፓድ መበላትን ያሳያል፤ መጀመሪያ ፓዶቹን ይፈትሹ።',
    commonFaults: 'Moisture-absorbed dark fluid, low level from worn pads, or master cylinder leak.',
    commonFaultsAm: 'እርጥበት የያዘ የጠቆረ ዘይት ወይም የፓድ መበላት።',
    safetyNote: 'Brake fluid damages paint and irritates skin/eyes. Wear nitrile gloves and safety glasses.',
    safetyNoteAm: 'የፍሬን ዘይት ቀለምን ያበላሻል እና ቆዳ/ዓይን ይጎዳል፤ ጓንትና መነጽር ይጠቀሙ።',
    dataSource: 'educational_reference',
    cameraPreset: 'engine_bay',
    focusTarget: [-0.46, 0.85, 0.90],
    focusPos: [-0.88, 1.50, 1.82],
  },
  wheel_fl: {
    id: 'wheel_fl',
    name: 'Front Left Wheel & Disc Brake (FL)',
    nameAm: 'የፊት ግራ ጎማ እና ዲስክ ፍሬን',
    system: 'Brakes & Suspension',
    systemCategory: 'chassis',
    location: 'Front-left corner (car perspective)',
    locationAm: 'የፊት ግራ ጥግ',
    healthyDesc: '8-spoke alloy wheel with ventilated front disc rotor, caliper, ABS speed sensor, and tire.',
    amharicSummary: 'የፊት ግራ ጎማ፣ ዲስክ ሮተር፣ ካሊፐር እና የABS ሴንሰር ስብስብ።',
    operatingPrinciple: 'Hydraulic caliper clamps friction pads against spinning rotor to convert kinetic energy into heat.',
    operatingPrincipleAm: 'ካሊፐሩ ፓዶቹን በዲስክ ላይ በመጭመቅ መኪናውን ያቆማል።',
    healthyRange: '32 PSI • Pads ~9.5 mm (Sim)',
    inspectionAdvice: 'Inspect tread depth, sidewall cracks, rotor grooves, and inner/outer pad thickness.',
    inspectionAdviceAm: 'የጎማ ጥልቀት፣ ስንጥቅ፣ የዲስክ መፋቅ እና የፓድ ውፍረት ይፈትሹ።',
    commonFaults: 'Uneven tire wear (alignment), worn pads squealing, or warped rotor pulsation.',
    commonFaultsAm: 'ያልተመጣጠነ የጎማ መበላት፣ የፓድ ጩኸት ወይም የዲስክ መወላገድ።',
    safetyNote: 'Use wheel chocks and rated jack stands before removing any wheel. Verify lug nut torque.',
    safetyNoteAm: 'ጎማ ከማውጣትዎ በፊት መኪናውን በቾክ እና በJack Stands ያረጋግጡ።',
    dataSource: 'simulated',
    cameraPreset: 'wheel',
    focusTarget: [0.78, 0.33, 1.22],
    focusPos: [2.05, 0.62, 1.52],
  },
  wheel_fr: {
    id: 'wheel_fr',
    name: 'Front Right Wheel & Disc Brake (FR)',
    nameAm: 'የፊት ቀኝ ጎማ እና ዲስክ ፍሬን',
    system: 'Brakes & Suspension',
    systemCategory: 'chassis',
    location: 'Front-right corner (car perspective)',
    locationAm: 'የፊት ቀኝ ጥግ',
    healthyDesc: '8-spoke alloy wheel with ventilated front disc rotor, caliper, and ABS sensor.',
    amharicSummary: 'የፊት ቀኝ ጎማ፣ ዲስክ ሮተር፣ ካሊፐር እና የABS ሴንሰር ስብስብ።',
    operatingPrinciple: 'Works in tandem with FL brake to deliver balanced directional stopping.',
    operatingPrincipleAm: 'ከፊት ግራ ጋር በመተባበር ሚዛናዊ ፍሬን መያዝን ያረጋግጣል።',
    healthyRange: '32 PSI • Pads ~9.5 mm (Sim)',
    inspectionAdvice: 'Check inner/outer shoulder wear and brake dust buildup for seized slide pins.',
    inspectionAdviceAm: 'የጎማ ጫፍ መበላት እና የፍሬን ብናኝ አለመብዛቱን ይፈትሹ።',
    commonFaults: 'Sticking slide pins, uneven shoulder wear, or curb rash rim damage.',
    commonFaultsAm: 'የተያዘ ስላይድ ፒን ወይም ያልተመጣጠነ መበላት።',
    safetyNote: 'Never rely solely on a hydraulic jack when inspecting brakes.',
    safetyNoteAm: 'ፍሬን ሲፈትሹ በጃክ ብቻ አይተማመኑ።',
    dataSource: 'simulated',
    cameraPreset: 'wheel',
    focusTarget: [-0.78, 0.33, 1.22],
    focusPos: [-2.05, 0.62, 1.52],
  },
  wheel_rl: {
    id: 'wheel_rl',
    name: 'Rear Left Wheel & Brake (RL)',
    nameAm: 'የኋላ ግራ ጎማ እና ፍሬን',
    system: 'Brakes & Suspension',
    systemCategory: 'chassis',
    location: 'Rear-left corner (car perspective)',
    locationAm: 'የኋላ ግራ ጥግ',
    healthyDesc: '8-spoke alloy wheel paired with rear brake assembly and parking brake mechanism.',
    amharicSummary: 'የኋላ ግራ ጎማ እና የፓርኪንግ/ፍሬን ስብስብ።',
    operatingPrinciple: 'Provides rear braking stability and holds the vehicle stationary via mechanical parking cable.',
    operatingPrincipleAm: 'የኋላ ሚዛንን ይጠብቃል እንዲሁም በእጅ ፍሬን መኪናውን ያቆማል።',
    healthyRange: '30 PSI • Tread ~6.8 mm (Sim)',
    inspectionAdvice: 'Verify backing plate shows no fluid seepage and test parking brake hold.',
    inspectionAdviceAm: 'የዘይት ፍሳሽ አለመኖሩን እና የእጅ ፍሬን በደንብ መያዙን ይፈትሹ።',
    commonFaults: 'Rear wheel cylinder seepage, worn linings, or stretched parking brake cable.',
    commonFaultsAm: 'የዊል ሲሊንደር ፍሳሽ ወይም የእጅ ፍሬን ገመድ መላላት።',
    safetyNote: 'Chock front wheels securely before lifting the rear axle.',
    safetyNoteAm: 'የኋላውን ከማንሳትዎ በፊት የፊት ጎማዎችን በቾክ ይያዙ።',
    dataSource: 'simulated',
    cameraPreset: 'rear',
    focusTarget: [0.78, 0.33, -1.24],
    focusPos: [2.02, 0.62, -1.62],
  },
  wheel_rr: {
    id: 'wheel_rr',
    name: 'Rear Right Wheel & Brake (RR)',
    nameAm: 'የኋላ ቀኝ ጎማ እና ፍሬን',
    system: 'Brakes & Suspension',
    systemCategory: 'chassis',
    location: 'Rear-right corner (car perspective)',
    locationAm: 'የኋላ ቀኝ ጥግ',
    healthyDesc: '8-spoke alloy wheel paired with rear brake assembly and ABS wheel speed sensor.',
    amharicSummary: 'የኋላ ቀኝ ጎማ እና የABS/ፍሬን ስብስብ።',
    operatingPrinciple: 'Balances rear braking force and reports wheel rotational speed for ABS safety.',
    operatingPrincipleAm: 'የኋላ ፍሬን ኃይልን ያመጣጥናል፤ ለABS ፍጥነት ይልካል።',
    healthyRange: '30 PSI • Tread ~6.8 mm (Sim)',
    inspectionAdvice: 'Check shock absorber for oil misting and inspect tire contact patch evenly.',
    inspectionAdviceAm: 'ሾክ አብዞርበር ላይ ዘይት አለመኖሩን እና የጎማ መበላት እኩል መሆኑን ይፈትሹ።',
    commonFaults: 'Leaking shock seal, uneven tire cupping, or contaminated ABS tone ring.',
    commonFaultsAm: 'የሾክ ዘይት ፍሳሽ ወይም የቆሸሸ ABS ሴንሰር።',
    safetyNote: 'Follow OEM lifting points and wear safety glasses.',
    safetyNoteAm: 'ትክክለኛ የማንሻ ቦታዎችን ይጠቀሙ እና የዓይን መነጽር ያድርጉ።',
    dataSource: 'simulated',
    cameraPreset: 'rear',
    focusTarget: [-0.78, 0.33, -1.24],
    focusPos: [-2.02, 0.62, -1.62],
  },
};

export interface EngineBayTourStep {
  stepNumber: number;
  targetPartId: VitzPartId;
  acceptedPartIds: VitzPartId[];
  titleEn: string;
  titleAm: string;
  instructionEn: string;
  instructionAm: string;
  feedbackCorrectEn: string;
  feedbackCorrectAm: string;
  safetyReminderEn: string;
  safetyReminderAm: string;
}

/**
 * 12-Step Guided Engine Bay Learning Mode in exact curriculum order.
 */
export const ENGINE_BAY_TOUR: EngineBayTourStep[] = [
  {
    stepNumber: 1,
    targetPartId: 'battery',
    acceptedPartIds: ['battery'],
    titleEn: '12V Battery',
    titleAm: '12V ባትሪ',
    instructionEn: 'Locate and click the 12V main battery on the viewer’s right side of the engine bay.',
    instructionAm: 'በሞተር ክፍሉ ቀኝ በኩል ያለውን ዋናውን 12V ባትሪ ያግኙ እና ይንኩ።',
    feedbackCorrectEn: 'Correct! The 12V battery powers starting, ECU, ignition, and lighting. Resting baseline is ~12.6V (simulated).',
    feedbackCorrectAm: 'ትክክል! 12V ባትሪው ሞተሩን ለማስነሳትና ለኤሌክትሪክ ስርዓቶች ኃይል ይሰጣል።',
    safetyReminderEn: 'Always wear eye protection around lead-acid batteries.',
    safetyReminderAm: 'ከባትሪ አጠገብ ሲሰሩ የዓይን መነጽር ያድርጉ።',
  },
  {
    stepNumber: 2,
    targetPartId: 'battery_pos',
    acceptedPartIds: ['battery_pos', 'battery_neg'],
    titleEn: 'Positive & Negative Terminals',
    titleAm: 'ፖዘቲቭ (+) እና ኔጋቲቭ (–) ተርሚናሎች',
    instructionEn: 'Select either the red-covered Positive (+) terminal or the Negative (–) terminal on top of the battery.',
    instructionAm: 'በባትሪው አናት ላይ ያለውን ቀይ ፖዘቲቭ (+) ወይም ኔጋቲቭ (–) ተርሚናል ይንኩ።',
    feedbackCorrectEn: 'Correct! Remember the golden rule: disconnect Negative (–) FIRST and reconnect it LAST to prevent shorts.',
    feedbackCorrectAm: 'ትክክል! መጀመሪያ ኔጋቲቭ (–) ይንቀሉ፣ በመጨረሻ ያያይዙ።',
    safetyReminderEn: 'Never bridge (+) to metal chassis ground with a tool.',
    safetyReminderAm: 'በ(+) እና በመኪናው አካል መካከል መሳሪያ እንዳያገናኙ።',
  },
  {
    stepNumber: 3,
    targetPartId: 'alternator',
    acceptedPartIds: ['alternator'],
    titleEn: 'Alternator',
    titleAm: 'አልተርኔተር',
    instructionEn: 'Find the belt-driven alternator mounted on the left/accessory end of the 1NR-FE engine.',
    instructionAm: 'በሞተሩ ግራ ጫፍ ከቀበቶ ጋር የተያያዘውን አልተርኔተር ይንኩ።',
    feedbackCorrectEn: 'Correct! Driven by the serpentine belt, it outputs ~13.8–14.4V DC while running (simulated).',
    feedbackCorrectAm: 'ትክክል! አልተርኔተሩ በቀበቶ እየዞረ ~13.8–14.4V ቻርጅ ይሰጣል።',
    safetyReminderEn: 'Keep hands and tools clear of rotating pulleys when running.',
    safetyReminderAm: 'ሞተሩ ሲሠራ እጆችን ከሚሽከረከር ፑሊ ያርቁ።',
  },
  {
    stepNumber: 4,
    targetPartId: 'starter_motor',
    acceptedPartIds: ['starter_motor'],
    titleEn: 'Starter Motor',
    titleAm: 'ስታርተር ሞተር',
    instructionEn: 'Locate the starter motor bolted to the lower front-right transaxle bellhousing area.',
    instructionAm: 'በሞተሩና ማርሽ ሳጥን መገጣጠሚያ ታችኛው ክፍል ያለውን ስታርተር ሞተር ይንኩ።',
    feedbackCorrectEn: 'Correct! The starter motor and solenoid engage the flywheel briefly to crank the engine.',
    feedbackCorrectAm: 'ትክክል! ስታርተር ሞተሩ ፍላይዊሉን በማዞር ሞተሩን ያስነሳል።',
    safetyReminderEn: 'Always disconnect battery (–) before servicing starter terminals.',
    safetyReminderAm: 'ስታርተር ላይ ከመስራትዎ በፊት ባትሪ (–) ይንቀሉ።',
  },
  {
    stepNumber: 5,
    targetPartId: 'fuse_box',
    acceptedPartIds: ['fuse_box'],
    titleEn: 'Fuse & Relay Box',
    titleAm: 'የፊውዝ እና ሪሌይ ሳጥን',
    instructionEn: 'Select the black Engine Bay Fuse & Relay Box right beside the battery.',
    instructionAm: 'ከባትሪው በስተቀኝ ያለውን ጥቁር የፊውዝ እና ሪሌይ ሳጥን ይንኩ።',
    feedbackCorrectEn: 'Correct! Main fuses and EFI/cooling relays protect circuits against short-circuit overloads.',
    feedbackCorrectAm: 'ትክክል! ፊውዞች እና ሪሌዮች የኤሌክትሪክ ሽቦዎችን ከቃጠሎ ይጠብቃሉ።',
    safetyReminderEn: 'Replace fuses strictly with the same amperage rating.',
    safetyReminderAm: 'ፊውዝ ሲቀይሩ በተመሳሳይ አምፔር ብቻ ይቀይሩ።',
  },
  {
    stepNumber: 6,
    targetPartId: 'air_box',
    acceptedPartIds: ['air_box'],
    titleEn: 'Air Filter Housing',
    titleAm: 'የአየር ማጣሪያ ሳጥን',
    instructionEn: 'Click the Air Filter Housing (airbox) in the rear-left corner of the engine bay.',
    instructionAm: 'በሞተር ክፍሉ ግራ-ኋላ ጥግ ያለውን የአየር ማጣሪያ ሳጥን ይንኩ።',
    feedbackCorrectEn: 'Correct! A clean filter lets the MAF sensor read accurate airflow (~2.1 g/s at idle, simulated).',
    feedbackCorrectAm: 'ትክክል! ንጹህ ማጣሪያ ለMAF ሴንሰር ትክክለኛ አየር ያቀርባል።',
    safetyReminderEn: 'Avoid harsh compressed air blasts on delicate MAF hot-wires.',
    safetyReminderAm: 'በMAF ሴንሰር ላይ ከፍተኛ ግፊት ያለው አየር አይንፉ።',
  },
  {
    stepNumber: 7,
    targetPartId: 'throttle_body',
    acceptedPartIds: ['throttle_body'],
    titleEn: 'Throttle Body',
    titleAm: 'ትሮትል ቦዲ',
    instructionEn: 'Follow the air intake hose to the Throttle Body mounted on the intake manifold.',
    instructionAm: 'የአየር ቱቦውን ተከትለው በማኒፎልድ መግቢያ ያለውን ትሮትል ቦዲ ይንኩ።',
    feedbackCorrectEn: 'Correct! The electronic butterfly plate meters exact airflow into the intake manifold.',
    feedbackCorrectAm: 'ትክክል! ትሮትል ቦዲ ወደ ሞተሩ የሚገባውን አየር መጠን ይቆጣጠራል።',
    safetyReminderEn: 'Do not force the throttle plate open while ignition is ON.',
    safetyReminderAm: 'ኢግኒሽን በርቶ ሳለ የትሮትል ፕሌቱን በእጅ አይግፉ።',
  },
  {
    stepNumber: 8,
    targetPartId: 'radiator',
    acceptedPartIds: ['radiator'],
    titleEn: 'Radiator',
    titleAm: 'ራዲያተር',
    instructionEn: 'Select the aluminum Radiator core right behind the front grille support.',
    instructionAm: 'ከፊት ግሪል በስተጀርባ ያለውን የአሉሚኒየም ራዲያተር ይንኩ።',
    feedbackCorrectEn: 'Correct! The radiator sheds engine heat via finned coolant tubes and the electric cooling fan.',
    feedbackCorrectAm: 'ትክክል! ራዲያተሩ የሞተርን ሙቀት በአየርና በፋን ያስወግዳል።',
    safetyReminderEn: 'Never open the radiator cap while the engine is hot or pressurized.',
    safetyReminderAm: 'ሞተሩ ሞቆ ሳለ የራዲያተር ክዳን በፍጹም አይክፈቱ።',
  },
  {
    stepNumber: 9,
    targetPartId: 'coolant_reservoir',
    acceptedPartIds: ['coolant_reservoir'],
    titleEn: 'Coolant Reservoir',
    titleAm: 'የኩላንት ማጠራቀሚያ',
    instructionEn: 'Click the translucent pink Coolant Expansion Reservoir tank beside the radiator.',
    instructionAm: 'ከራዲያተር አጠገብ ያለውን ሮዝ የኩላንት ማጠራቀሚያ ታንክ ይንኩ።',
    feedbackCorrectEn: 'Correct! Always check the cold coolant level between the LOW and FULL marks on the tank.',
    feedbackCorrectAm: 'ትክክል! ሞተሩ ቀዝቃዛ ሳለ ደረጃው በLOW እና FULL መካከል መሆኑን ያረጋግጡ።',
    safetyReminderEn: 'Keep coolant sealed and away from children and animals.',
    safetyReminderAm: 'ኩላንት መርዛማ ስለሆነ ከህጻናት ያርቁ።',
  },
  {
    stepNumber: 10,
    targetPartId: 'oil_cap',
    acceptedPartIds: ['oil_cap'],
    titleEn: 'Oil Filler Cap',
    titleAm: 'የዘይት መሙያ ክዳን',
    instructionEn: 'Click the Engine Oil Filler Cap on the left side of the valve cover.',
    instructionAm: 'በቫልቭ ከቨር ግራ በኩል ያለውን የዘይት መሙያ ክዳን ይንኩ።',
    feedbackCorrectEn: 'Correct! Use a clean funnel to refill 0W-20 / 5W-30 oil without spilling onto hot shields.',
    feedbackCorrectAm: 'ትክክል! ንጹህ ፋኔል በመጠቀም 0W-20 / 5W-30 ዘይት ይሙሉ።',
    safetyReminderEn: 'Never open the oil filler cap while the engine is running.',
    safetyReminderAm: 'ሞተሩ ሲሠራ የዘይት ክዳን አይክፈቱ።',
  },
  {
    stepNumber: 11,
    targetPartId: 'oil_filter',
    acceptedPartIds: ['oil_filter'],
    titleEn: 'Oil Filter',
    titleAm: 'የዘይት ማጣሪያ',
    instructionEn: 'Inspect underneath the front engine block and click the spin-on Oil Filter.',
    instructionAm: 'ከሞተር ብሎክ በታች ያለውን የዘይት ማጣሪያ ይንኩ።',
    feedbackCorrectEn: 'Correct! Replace the filter every oil change and make sure the old O-ring gasket comes off.',
    feedbackCorrectAm: 'ትክክል! ዘይት ሲቀየር ሁልጊዜ ማጣሪያውን ይቀይሩ እና የድሮ ጎማ አለመቅረቱን ያረጋግጡ።',
    safetyReminderEn: 'Support the vehicle on rated jack stands before accessing from below.',
    safetyReminderAm: 'ከስር ከመስራትዎ በፊት በJack Stands ይደግፉ።',
  },
  {
    stepNumber: 12,
    targetPartId: 'oil_drain_plug',
    acceptedPartIds: ['oil_drain_plug', 'oil_pan'],
    titleEn: 'Oil Sump & Drain Plug',
    titleAm: 'የዘይት ሳህን እና ማፍሰሻ ፕላግ',
    instructionEn: 'Click the Oil Sump Pan or Drain Plug at the bottom of the engine to complete the tour.',
    instructionAm: 'ጉብኝቱን ለማጠናቀቅ የዘይት ሳህኑን ወይም ማፍሰሻ ፕላጉን ይንኩ።',
    feedbackCorrectEn: 'Tour complete! Always fit a fresh crush washer and torque responsibly (35 Nm — SIMULATED reference).',
    feedbackCorrectAm: 'ጉብኝቱ ተጠናቋል! አዲስ ክራሽ ዋሸር መጠቀምና ትክክለኛ ጥንካሬ መጠበቅ አስፈላጊ ነው።',
    safetyReminderEn: 'NEVER work beneath a car supported only by a jack.',
    safetyReminderAm: 'በጃክ ብቻ ከፍ የተደረገ መኪና ስር በፍጹም አይግቡ።',
  },
];

export interface TourProgressSnapshot {
  completedStepNumbers: number[];
  currentStepIndex: number;
  mistakes: number;
  completed: boolean;
  updatedAt: string;
}

export const TOUR_STORAGE_KEY = 'autofix.vitz.xp130.engineTour.v1';

export function createInitialTourProgress(): TourProgressSnapshot {
  return {
    completedStepNumbers: [],
    currentStepIndex: 0,
    mistakes: 0,
    completed: false,
    updatedAt: new Date().toISOString(),
  };
}

export function validateTourPick(
  progress: TourProgressSnapshot,
  pickedPartId: VitzPartId
): {
  isMatch: boolean;
  nextProgress: TourProgressSnapshot;
  step: EngineBayTourStep;
} {
  const safeIdx = Math.min(Math.max(progress.currentStepIndex, 0), ENGINE_BAY_TOUR.length - 1);
  const step = ENGINE_BAY_TOUR[safeIdx];

  if (progress.completed) {
    return { isMatch: false, nextProgress: progress, step };
  }

  if (step.acceptedPartIds.includes(pickedPartId)) {
    const completedSet = new Set(progress.completedStepNumbers);
    completedSet.add(step.stepNumber);
    const nextIndex = safeIdx + 1;
    const isNowDone = nextIndex >= ENGINE_BAY_TOUR.length;
    return {
      isMatch: true,
      step,
      nextProgress: {
        completedStepNumbers: Array.from(completedSet).sort((a, b) => a - b),
        currentStepIndex: isNowDone ? ENGINE_BAY_TOUR.length - 1 : nextIndex,
        mistakes: progress.mistakes,
        completed: isNowDone,
        updatedAt: new Date().toISOString(),
      },
    };
  }

  return {
    isMatch: false,
    step,
    nextProgress: {
      ...progress,
      mistakes: progress.mistakes + 1,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function loadTourProgress(): TourProgressSnapshot {
  try {
    const raw = window.localStorage.getItem(TOUR_STORAGE_KEY);
    if (!raw) return createInitialTourProgress();
    const parsed = JSON.parse(raw) as Partial<TourProgressSnapshot>;
    if (!Array.isArray(parsed.completedStepNumbers)) return createInitialTourProgress();
    const idx =
      typeof parsed.currentStepIndex === 'number'
        ? Math.min(Math.max(parsed.currentStepIndex, 0), ENGINE_BAY_TOUR.length - 1)
        : 0;
    return {
      completedStepNumbers: parsed.completedStepNumbers.filter(
        (n): n is number => typeof n === 'number' && n >= 1 && n <= ENGINE_BAY_TOUR.length
      ),
      currentStepIndex: idx,
      mistakes: typeof parsed.mistakes === 'number' && parsed.mistakes >= 0 ? parsed.mistakes : 0,
      completed: Boolean(parsed.completed),
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
    };
  } catch {
    return createInitialTourProgress();
  }
}

export function saveTourProgress(snapshot: TourProgressSnapshot): void {
  try {
    window.localStorage.setItem(TOUR_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota/private browsing restrictions
  }
}

export function getPartsBySystem(category: VitzSystemCategory | 'all'): VitzPartSpec[] {
  const all = Object.values(VITZ_PARTS);
  if (category === 'all') return all;
  return all.filter((p) => p.systemCategory === category);
}

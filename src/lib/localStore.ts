import type { DiagnosticRequest, DiagnosticResponse } from '../types';
import { MOCK_REPAIR_GUIDES } from '../data/mockRepairGuides';

const DB_STORAGE_KEY = 'autofix_ai_local_db_v1';
const SESSION_STORAGE_KEY = 'autofix_ai_local_session_v1';
const FILES_STORAGE_KEY = 'autofix_ai_local_files_v1';

interface LocalAuthUser {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  name: string;
  email: string;
  password: string;
  emailVerification: boolean;
  status: boolean;
  prefs: Record<string, unknown>;
}

interface LocalDoc {
  $id: string;
  $sequence: string;
  $collectionId: string;
  $databaseId: string;
  $createdAt: string;
  $updatedAt: string;
  $permissions: string[];
  [key: string]: unknown;
}

interface LocalDatabaseState {
  users: LocalAuthUser[];
  collections: Record<string, LocalDoc[]>;
}

function nowIso(): string {
  return new Date().toISOString();
}

function generateId(prefix = 'local'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 12)}`;
  }
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`;
}

function makeDoc(collectionId: string, id: string, data: Record<string, unknown>, permissions: string[] = []): LocalDoc {
  const ts = nowIso();
  return {
    $id: id,
    $sequence: '0',
    $collectionId: collectionId,
    $databaseId: 'autofix-ai-db',
    $createdAt: ts,
    $updatedAt: ts,
    $permissions: permissions,
    ...data,
  };
}

const SEED_LEARNING_MODULES: LocalDoc[] = [
  makeDoc('learning_modules', 'engine-basics', {
    programId: 'prog-auto-electrical',
    title: 'Engine Basics',
    description:
      'Understand how internal combustion engines work: the four-stroke cycle, major components, lubrication, cooling, and the routine checks that keep an engine healthy.',
    category: 'mechanical',
    level: 'beginner',
    duration: '45 min',
    estimatedMinutes: 45,
    isPublished: true,
    content:
      "A four-stroke engine completes intake, compression, power, and exhaust in a repeating cycle. The crankshaft converts the pistons' motion into rotation, while the valve train controls the movement of air and exhaust gases.\n\nLubrication reduces friction between moving parts, and the cooling system carries excess heat away from the engine. A change in oil level, coolant temperature, exhaust color, or engine noise can provide useful evidence during an inspection.\n\nBegin with the vehicle history and a visual inspection, then compare measurements with the manufacturer's service data. Keep hands and tools clear of belts, fans, hot surfaces, and other moving components.",
    translations: JSON.stringify({
      en: {
        title: 'Engine Basics',
        description:
          'Understand how internal combustion engines work: the four-stroke cycle, major components, lubrication, cooling, and the routine checks that keep an engine healthy.',
        content:
          "A four-stroke engine completes intake, compression, power, and exhaust in a repeating cycle. The crankshaft converts the pistons' motion into rotation, while the valve train controls the movement of air and exhaust gases.\n\nLubrication reduces friction between moving parts, and the cooling system carries excess heat away from the engine. A change in oil level, coolant temperature, exhaust color, or engine noise can provide useful evidence during an inspection.\n\nBegin with the vehicle history and a visual inspection, then compare measurements with the manufacturer's service data. Keep hands and tools clear of belts, fans, hot surfaces, and other moving components.",
      },
      am: {
        title: 'የሞተር መሰረታዊ ነገሮች',
        description:
          'የውስጥ የሚቃጠል ሞተሮች እንዴት እንደሚሰሩ ይረዱ፡ አራት-ዙሪ ዑደት፣ ዋና ክፍሎች፣ ዘይቤ፣ ኮሊንግ እና ሞተሩን ጤነኛ የሚያደርጉ መደበኛ መመልከቻዎች።',
        content:
          'የአራት-ዙሪ ሞተር በድግግ የሚደጋገመ ዑደት ውስጥ መግቢያ፣ ግፊት፣ ኃይል እና ውጫ ያጠናቃል። ክራንክሻፍት ንቁ እንቅስቃሴዎችን ወደ ምዕራፍ ይለውጣል፣ የቫልቭ ትሬንም የአየር እና የውጫ ጋዝ እንቅስቃሴዎችን ያስተዳድራል።\n\nዘይቤ በንቁ ክፍሎች መካከል ግፊትን ይቀንሳል፣ የኮሊንግ ስርዓትም በጣም ከፍተኛ ሙቀትን ከሞተሩ ይወጣል። በዘይቤ ደረጃ፣ በኮሊንት ሙቀት፣ በውጫ ቀለም ወይም በሞተር ድምጽ ላይ የሚከሰት ለውጥ በንቃየት ጊዜ ጠቃሚ ማስረጫ ሊሰጥ ይችላል።',
      },
      om: {
        title: "Mootora Waa'ee Jalqabaa",
        description:
          'Mootora warra keessatti qabxii uumamu hubachuuf: dhaabbii afuur, qabxiilee jalqabaa, sirna qabxii sirrii, sirna dhimaa fi qorannoo walitti dhufeenya mootora cimaa taasisuu.',
        content:
          "Mootora dhaabbii afuur dorgommii keessa qabxii fayyadamaa, gaddiseessa, dhiibbaa fi uummama ergaa irra deebi'a ciccittaa.",
      },
      sid: {
        title: "Injini Waa'ee Jalqabaa",
        description:
          'Injinii warra keessatti qabxii uumamu hubachuuf: dhaabbii afuur, qabxiilee jalqabaa, sirna qabxii sirrii, sirna dhimaa fi qorannoo walitti dhufeenya injinii cimaa taasisuu.',
        content:
          "Injinii dhaabbii afuur dorgommii keessa qabxii fayyadamaa, gaddiseessa, dhiibbaa fi uummama ergaa irra deebi'a ciccittaa.",
      },
    }),
  }),
  makeDoc('learning_modules', 'electrical-systems-101', {
    programId: 'prog-auto-electrical',
    title: 'Electrical Systems 101',
    description:
      'Learn the fundamentals of automotive electrical systems, including batteries, alternators, starting circuits, fuses, relays, and safe multimeter testing procedures.',
    category: 'electrical',
    level: 'beginner',
    duration: '50 min',
    estimatedMinutes: 50,
    isPublished: true,
    content:
      'A vehicle electrical system stores energy in the battery and uses circuits to start the engine, charge the battery, and power accessories. Voltage describes electrical potential, current describes flow, and resistance describes opposition to that flow.\n\nA multimeter helps test these conditions, but the measurement must be made at the correct points and under the right load. Check battery terminals, fuses, grounds, and wiring before assuming a component has failed. Voltage-drop testing can reveal resistance that a simple continuity check may miss.\n\nUse insulated probes and follow the meter and vehicle instructions. Avoid shorting battery terminals, and disconnect power when the service procedure requires it.',
    translations: JSON.stringify({
      en: {
        title: 'Electrical Systems 101',
        description:
          'Learn the fundamentals of automotive electrical systems, including batteries, alternators, starting circuits, fuses, relays, and safe multimeter testing procedures.',
        content:
          'A vehicle electrical system stores energy in the battery and uses circuits to start the engine, charge the battery, and power accessories. Voltage describes electrical potential, current describes flow, and resistance describes opposition to that flow.\n\nA multimeter helps test these conditions, but the measurement must be made at the correct points and under the right load. Check battery terminals, fuses, grounds, and wiring before assuming a component has failed.',
      },
      am: {
        title: 'የኤሌክትሪክ ስርዓቶች 101',
        description:
          'የመኪና ኤሌክትሪክ ስርዓቶች መሰረታዊ ነገሮችን ይማሩ፡ ባትሪዎች፣ አልተርኔተሮች፣ የመጀመሪያ ዑደቶች፣ ፊዩዝ፣ ሬሌዎች እና ደህንነቱ የተጠበቀ ማልቲሜተር መፈተን ወዘተ።',
        content:
          'የመኪና ኤሌክትሪክ ስርዓት ኃይልን በባትሪ ውስጥ ያከማቻል እና ዑደቶችን ሞተሩን ለማጀምር፣ ባትሪውን ለማስቀመጥ እና ተጨማሪዎችን ለማስነሳት ይጠቀማል።',
      },
      om: {
        title: 'Sirna Elektirikii 101',
        description:
          'Sirna elektirikii konkolaataa waliin walqabatee baradhaa: baattirii, alternetara, sirna jalqabaa, fiyuuzi, reelayii fi qorannoo multimeetara nageenyaan hojjedhu.',
      },
      sid: {
        title: 'Sirna Elektirikii 101',
        description:
          'Sirna elektirikii konkolaataa waliin walqabatee baradhaa: baattirii, alternetara, sirna jalqabaa, fiyuuzi, reelayii fi qorannoo multimeetara nageenyaan hojjedhu.',
      },
    }),
  }),
  makeDoc('learning_modules', 'brake-diagnostics', {
    programId: 'prog-auto-electrical',
    title: 'Brake Diagnostics',
    description:
      'Diagnose common braking problems such as squealing, grinding, pedal pulsation and fluid leaks. Covers pads, rotors, calipers, ABS basics and safety inspection.',
    category: 'mechanical',
    level: 'intermediate',
    duration: '60 min',
    estimatedMinutes: 60,
    isPublished: true,
    content:
      "Braking force is created when pads press against rotors, with hydraulic pressure transferring pedal effort to the calipers. The tires then convert that friction into a controlled reduction in vehicle speed. Uneven wear, vibration, pulling, noise, or a changing pedal feel can point toward different faults.\n\nInspect both sides of the axle and measure pads and rotors against the vehicle's service limits. Check for leaks, damaged hoses, seized hardware, and warning indicators before drawing a conclusion.\n\nSupport the vehicle with correctly rated stands and never rely on a jack alone. Brake work is safety-critical; follow the service procedure and verify the repair before returning the vehicle to use.",
    translations: JSON.stringify({
      en: {
        title: 'Brake Diagnostics',
        description:
          'Diagnose common braking problems such as squealing, grinding, pedal pulsation and fluid leaks. Covers pads, rotors, calipers, ABS basics and safety inspection.',
        content:
          "Braking force is created when pads press against rotors, with hydraulic pressure transferring pedal effort to the calipers. Inspect both sides of the axle and measure pads and rotors against the vehicle's service limits.",
      },
      am: {
        title: 'የብሬክ ንቃየት',
        description:
          'የተለመዱ የብሬክ ችግሮችን እንደ ስኩዌሊንግ፣ ግራይንዲንግ፣ የፔዳል ፈሳሽ እና የፍሉድ መፍሰስ ይንቀሱ። ፓድስ፣ ሮቶሮች፣ ካሊፐርስ፣ የABS መሰረታዊ ነገሮች እና ደህንነት ንቃየትን ያካትታል።',
      },
      om: {
        title: 'Qorannoo Bireekii',
        description:
          "Rakkoo bireekii bal'aa kan akka sagalee cuquliisaa, gubaa, faallamaa pedali fi daabii fuulduraa qoruu.",
      },
      sid: {
        title: 'Qorannoo Bireekii',
        description:
          "Rakkoo bireekii bal'aa kan akka sagalee cuquliisaa, gubaa, faallamaa pedali fi daabii fuulduraa qoruu.",
      },
    }),
  }),
  makeDoc('learning_modules', 'transmission-drivetrain', {
    title: 'Transmission & Drivetrain',
    description:
      'Explore manual and automatic transmissions, clutches, differentials and drivetrain layout. Learn symptom-based diagnosis and preventive maintenance.',
    category: 'mechanical',
    level: 'intermediate',
    duration: '55 min',
    estimatedMinutes: 55,
    isPublished: true,
    content:
      'The transmission and drivetrain deliver engine torque to the wheels. A clutch or torque converter connects engine output to the transmission, while gearsets change the relationship between engine speed and wheel speed. Differentials allow driven wheels to rotate at different speeds when turning.\n\nDelayed engagement, slipping, unusual noise, vibration, or fluid leaks should be documented with the conditions in which they occur. Check the correct fluid level and condition procedure, scan for relevant trouble codes, and inspect mounts and driveline components before recommending repairs.',
    translations: JSON.stringify({
      en: {
        title: 'Transmission & Drivetrain',
        description:
          'Explore manual and automatic transmissions, clutches, differentials and drivetrain layout. Learn symptom-based diagnosis and preventive maintenance.',
      },
      am: {
        title: 'ትራንስሚሽን እና የአሰራር ስርዓት',
        description:
          'የእጅ እና ራስ-ሰር ትራንስሚሽኖች፣ ክላችዎች፣ ዲፈሬንሻሎች እና የአሰራር ስርዓት አቀማመጥን ያስተምራሉ።',
      },
      om: {
        title: 'Tiraanmissionii fi Drivetrain',
        description: 'Tiraanmissionii manualii fi otomaatikii, klaachii, differentialii fi qaawwa drivetrain baradhaa.',
      },
      sid: {
        title: 'Tiraanmissionii fi Drivetrain',
        description: 'Tiraanmissionii manualii fi otomaatikii, klaachii, differentialii fi qaawwa drivetrain baradhaa.',
      },
    }),
  }),
  makeDoc('learning_modules', 'hvac-climate-control', {
    title: 'HVAC & Climate Control',
    description:
      'Understand heating, ventilation and air-conditioning systems: refrigerant cycle, compressor, condenser, cabin filters and common performance faults.',
    category: 'electronics',
    level: 'intermediate',
    duration: '40 min',
    estimatedMinutes: 40,
    isPublished: true,
    content:
      'Heating, ventilation, and air conditioning move and condition air inside the cabin. In cooling mode, refrigerant carries heat from the evaporator to the condenser; the compressor circulates it through the system while metering devices regulate flow.\n\nWeak airflow may begin with a restricted cabin filter or blower issue, while warm air can have several causes including control, airflow, or refrigerant-system faults.',
    translations: JSON.stringify({
      en: {
        title: 'HVAC & Climate Control',
        description:
          'Understand heating, ventilation and air-conditioning systems: refrigerant cycle, compressor, condenser, cabin filters and common performance faults.',
      },
      am: {
        title: 'HVAC እና የአየር ሁኔታ ቁጥጥር',
        description: 'የማሽቀድ፣ የአየር ማስተላለፍ እና የአየር ማቀውም ስርዓቶችን ይረዱ።',
      },
      om: {
        title: 'HVAC fi Qabxii Qilleensaa',
        description: "Sirna qabaa, qilleensaa fi qilleensaa barbaa'uu hubachuuf.",
      },
      sid: {
        title: 'HVAC fi Qabxii Qilleensaa',
        description: "Sirna qabaa, qilleensaa fi qilleensaa barbaa'uu hubachuuf.",
      },
    }),
  }),
  makeDoc('learning_modules', 'obd-ii-scan-tools', {
    title: 'OBD-II & Scan Tools',
    description:
      'Read and interpret OBD-II diagnostic trouble codes, use live data and freeze-frame information, and turn scan-tool results into a structured repair plan.',
    category: 'diagnostics',
    level: 'advanced',
    duration: '65 min',
    estimatedMinutes: 65,
    isPublished: true,
    content:
      'OBD-II scan tools communicate with vehicle control modules and report diagnostic trouble codes, freeze-frame snapshots, and live data. A code identifies a detected condition; it does not automatically identify a failed part.\n\nRecord all codes before clearing anything, note whether they are current or pending, and review freeze-frame data to understand when the fault occurred. Compare live readings with expected values and use a wiring diagram or service procedure to test the suspected circuit.',
    translations: JSON.stringify({
      en: {
        title: 'OBD-II & Scan Tools',
        description:
          'Read and interpret OBD-II diagnostic trouble codes, use live data and freeze-frame information, and turn scan-tool results into a structured repair plan.',
      },
      am: {
        title: 'OBD-II እና ስካን ቱሎች',
        description: 'OBD-II የንቃየት ችግር ኮዶችን አንብቡ እና ተርጉሙ፣ በእውነተኛ ጊዜ ውሂብ እና የተቆለፈ ክፍል መረጃን ይጠቀሙ።',
      },
      om: {
        title: 'OBD-II fi Meeshaalee Qorannoo',
        description: "Koodota rakkoo OBD-II dubbisi fi ibsu, deetaa to'aa'aa fi deetaa freeze-frame fayyadami.",
      },
      sid: {
        title: 'OBD-II fi Meeshaalee Qorannoo',
        description: "Koodota rakkoo OBD-II dubbisi fi ibsu, deetaa to'aa'aa fi deetaa freeze-frame fayyadami.",
      },
    }),
  }),
];

function createSeedState(): LocalDatabaseState {
  const ts = nowIso();
  const schoolId = 'school-demo-tvet';
  const garageId = 'garage-demo';
  const deptId = 'dept-automotive';
  const programId = 'prog-auto-electrical';

  const demoAccounts = [
    { id: 'user-student', email: 'student@autofix.ai', name: 'Demo Student', role: 'student', institutionId: schoolId, departmentId: deptId },
    { id: 'user-instructor', email: 'instructor@autofix.ai', name: 'Demo Instructor', role: 'instructor', institutionId: schoolId, departmentId: deptId },
    { id: 'user-tvet-admin', email: 'tvetadmin@autofix.ai', name: 'TVET Admin', role: 'tvet_admin', institutionId: schoolId },
    { id: 'user-dept-admin', email: 'departmentadmin@autofix.ai', name: 'Department Admin', role: 'department_admin', institutionId: schoolId, departmentId: deptId },
    { id: 'user-garage-admin', email: 'garageadmin@autofix.ai', name: 'Garage Admin', role: 'garage_admin', garageId },
    { id: 'user-mechanic', email: 'mechanic@autofix.ai', name: 'Demo Mechanic', role: 'mechanic', garageId },
    { id: 'user-global-admin', email: 'globaladmin@autofix.ai', name: 'Global Admin', role: 'global_admin' },
  ];

  const users: LocalAuthUser[] = demoAccounts.map((acc) => ({
    $id: acc.id,
    $createdAt: ts,
    $updatedAt: ts,
    name: acc.name,
    email: acc.email,
    password: 'Password123!',
    emailVerification: true,
    status: true,
    prefs: {},
  }));

  const profiles: LocalDoc[] = demoAccounts.map((acc) =>
    makeDoc('profiles', `profile-${acc.id}`, {
      userId: acc.id,
      fullName: acc.name,
      email: acc.email,
      role: acc.role,
      institutionId: acc.institutionId || '',
      departmentId: acc.departmentId || '',
      garageId: acc.garageId || '',
      avatarFileId: '',
      preferredLanguage: 'en',
      status: 'active',
    })
  );

  const repairGuides: LocalDoc[] = MOCK_REPAIR_GUIDES.map((g) => ({
    ...g,
    $collectionId: 'repair_guides',
    $databaseId: 'autofix-ai-db',
  }));

  return {
    users,
    collections: {
      profiles,
      learning_modules: SEED_LEARNING_MODULES,
      learning_progress: [
        makeDoc('learning_progress', 'prog-demo-1', {
          userId: 'user-student',
          moduleId: 'engine-basics',
          progressPercent: 45,
          completed: false,
          startedAt: ts,
        }),
      ],
      repair_guides: repairGuides,
      schools: [
        makeDoc('schools', schoolId, {
          name: 'Demo TVET School',
          location: 'Addis Ababa',
          adminId: 'user-tvet-admin',
          status: 'active',
        }),
      ],
      garages: [
        makeDoc('garages', garageId, {
          name: 'Demo Garage',
          location: 'Addis Ababa',
          ownerId: 'user-garage-admin',
          status: 'active',
        }),
      ],
      departments: [
        makeDoc('departments', deptId, {
          name: 'Automotive Technology',
          institutionId: schoolId,
          headId: 'user-instructor',
          createdAt: ts,
        }),
      ],
      programs: [
        makeDoc('programs', programId, {
          name: 'Automotive Electrical & Diagnostics',
          departmentId: deptId,
          institutionId: schoolId,
          level: 'Level IV',
        }),
      ],
      vehicles: [
        makeDoc('vehicles', 'vehicle-demo-1', {
          userId: 'user-student',
          institutionId: schoolId,
          make: 'Toyota',
          model: 'Corolla',
          year: '2018',
          engine: '1.8L 4-Cylinder',
          mileage: 68400,
          fuelType: 'Petrol',
        }),
      ],
      service_records: [
        makeDoc('service_records', 'srv-demo-1', {
          userId: 'user-student',
          vehicleId: 'vehicle-demo-1',
          serviceType: 'Oil Change & Filter',
          description: 'Routine 5W-30 synthetic oil and filter replacement.',
          mileage: 65000,
          cost: 2400,
          provider: 'Demo Garage',
          date: new Date(Date.now() - 45 * 24 * 60 * 60 * 1000).toISOString(),
        }),
      ],
      diagnostic_sessions: [],
      chat_history: [],
      assignments: [
        makeDoc('assignments', 'assign-demo-1', {
          title: 'Brake System Quiz',
          description: 'Short quiz covering brake pad inspection and rotor thickness checks.',
          courseId: 'brake-diagnostics',
          instructorId: 'user-instructor',
          institutionId: schoolId,
          dueDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
        }),
      ],
      submissions: [],
      certificates: [],
      attendance: [],
      service_requests: [
        makeDoc('service_requests', 'req-demo-1', {
          title: 'Brake Pad Replacement',
          description: 'Squeaking noise when braking at low speeds.',
          vehicleId: 'vehicle-demo-1',
          garageId,
          status: 'pending',
          createdAt: ts,
        }),
      ],
      enrollments: [
        makeDoc('enrollments', 'enr-demo-1', {
          studentId: 'user-student',
          courseId: 'engine-basics',
          institutionId: schoolId,
          departmentId: deptId,
          enrolledAt: ts,
          status: 'active',
        }),
        makeDoc('enrollments', 'enr-demo-2', {
          studentId: 'user-student',
          courseId: 'electrical-systems-101',
          institutionId: schoolId,
          departmentId: deptId,
          enrolledAt: ts,
          status: 'active',
        }),
      ],
      course_materials: [],
      applications: [],
      audit_logs: [],
      payments: [],
      lab_attempts: [],
    },
  };
}

let memoryState: LocalDatabaseState | null = null;

function readState(): LocalDatabaseState {
  if (typeof localStorage === 'undefined') {
    if (!memoryState) memoryState = createSeedState();
    return memoryState;
  }
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const initial = createSeedState();
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as LocalDatabaseState;
  } catch {
    const initial = createSeedState();
    return initial;
  }
}

function writeState(state: LocalDatabaseState): void {
  memoryState = state;
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors in restricted environments
    }
  }
}

function getSessionUserId(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(SESSION_STORAGE_KEY);
  } catch {
    return null;
  }
}

function setSessionUserId(userId: string | null): void {
  if (typeof localStorage === 'undefined') return;
  try {
    if (userId) localStorage.setItem(SESSION_STORAGE_KEY, userId);
    else localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

function readFilesMap(): Record<string, { name: string; mimeType: string; size: number; dataUrl: string }> {
  if (typeof localStorage === 'undefined') return {};
  try {
    const raw = localStorage.getItem(FILES_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function writeFilesMap(map: Record<string, { name: string; mimeType: string; size: number; dataUrl: string }>): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(FILES_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

interface ParsedQuery {
  method?: string;
  attribute?: string;
  values?: unknown[];
}

function applyQueries(docs: LocalDoc[], queries: string[] = []): LocalDoc[] {
  let result = [...docs];
  let limitVal: number | null = null;

  for (const q of queries) {
    let parsed: ParsedQuery | null = null;
    try {
      parsed = JSON.parse(q) as ParsedQuery;
    } catch {
      continue;
    }
    if (!parsed || !parsed.method) continue;

    if (parsed.method === 'equal' && parsed.attribute && Array.isArray(parsed.values)) {
      const attr = parsed.attribute;
      const vals = parsed.values;
      result = result.filter((doc) => {
        const val = doc[attr];
        if (Array.isArray(val)) return vals.some((v) => val.includes(v));
        return vals.includes(val);
      });
    } else if (parsed.method === 'orderDesc' && parsed.attribute) {
      const attr = parsed.attribute;
      result.sort((a, b) => String(b[attr] ?? '').localeCompare(String(a[attr] ?? '')));
    } else if (parsed.method === 'orderAsc' && parsed.attribute) {
      const attr = parsed.attribute;
      result.sort((a, b) => String(a[attr] ?? '').localeCompare(String(b[attr] ?? '')));
    } else if (parsed.method === 'limit' && Array.isArray(parsed.values) && typeof parsed.values[0] === 'number') {
      limitVal = parsed.values[0];
    }
  }

  if (limitVal !== null) {
    result = result.slice(0, limitVal);
  }
  return result;
}

function createAuthError(message: string, code = 401): Error & { code: number } {
  const err = new Error(message) as Error & { code: number };
  err.code = code;
  return err;
}

export const localAccount = {
  async get() {
    const userId = getSessionUserId();
    if (!userId) throw createAuthError('User (role: guests) missing scope (account)', 401);
    const state = readState();
    const user = state.users.find((u) => u.$id === userId);
    if (!user) throw createAuthError('Session not found', 401);
    return {
      $id: user.$id,
      $createdAt: user.$createdAt,
      $updatedAt: user.$updatedAt,
      name: user.name,
      email: user.email,
      emailVerification: user.emailVerification,
      status: user.status,
      prefs: user.prefs,
      registration: user.$createdAt,
      passwordUpdate: user.$createdAt,
      phone: '',
      phoneVerification: false,
      mfa: false,
      targets: [],
      accessedAt: nowIso(),
      labels: [],
    };
  },

  async getSession(_sessionId: string) {
    const user = await this.get();
    return {
      $id: 'local-session',
      $createdAt: nowIso(),
      $updatedAt: nowIso(),
      userId: user.$id,
      expire: new Date(Date.now() + 7 * 86400_000).toISOString(),
      provider: 'email',
      providerUid: user.email,
      providerAccessToken: '',
      providerAccessTokenExpiry: '',
      providerRefreshToken: '',
      ip: '127.0.0.1',
      osCode: 'WEB',
      osName: 'Browser',
      osVersion: '',
      clientType: 'browser',
      clientCode: '',
      clientName: '',
      clientVersion: '',
      clientEngine: '',
      clientEngineVersion: '',
      deviceName: '',
      deviceBrand: '',
      deviceModel: '',
      countryCode: '',
      countryName: '',
      current: true,
      factors: [],
      secret: '',
      mfaUpdatedAt: '',
    };
  },

  async create(userId: string, email: string, password: string, name: string) {
    const state = readState();
    const normalizedEmail = email.trim().toLowerCase();
    if (state.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
      throw createAuthError('A user with the same email already exists.', 409);
    }
    const id = userId === 'unique()' ? generateId('user') : userId;
    const ts = nowIso();
    const newUser: LocalAuthUser = {
      $id: id,
      $createdAt: ts,
      $updatedAt: ts,
      name: name.trim() || normalizedEmail.split('@')[0],
      email: normalizedEmail,
      password,
      emailVerification: true,
      status: true,
      prefs: {},
    };
    state.users.push(newUser);
    writeState(state);
    return { ...newUser, registration: ts, passwordUpdate: ts, phone: '', phoneVerification: false, mfa: false, targets: [], accessedAt: ts, labels: [] };
  },

  async createEmailPasswordSession(email: string, password: string) {
    const state = readState();
    const normalizedEmail = email.trim().toLowerCase();
    const user = state.users.find((u) => u.email.toLowerCase() === normalizedEmail);
    if (!user || user.password !== password) {
      throw createAuthError('Invalid credentials. Please check the email and password.', 401);
    }
    setSessionUserId(user.$id);
    return await this.getSession('current');
  },

  async deleteSession(_sessionId: string) {
    setSessionUserId(null);
    return {};
  },

  async createJWT() {
    await this.get();
    return { jwt: 'local-demo-jwt' };
  },

  async createRecovery(_email: string, _url: string) {
    return { $id: generateId('recovery'), userId: 'local', secret: 'local', expire: nowIso() };
  },
};

export const localDatabases = {
  async getDocument(_databaseId: string, collectionId: string, documentId: string) {
    const state = readState();
    const list = state.collections[collectionId] || [];
    const doc = list.find((d) => d.$id === documentId);
    if (!doc) throw createAuthError(`Document ${documentId} not found in ${collectionId}`, 404);
    return doc;
  },

  async listDocuments(_databaseId: string, collectionId: string, queries: string[] = []) {
    const state = readState();
    const list = state.collections[collectionId] || [];
    const documents = applyQueries(list, queries);
    return { total: documents.length, documents };
  },

  async createDocument(
    _databaseId: string,
    collectionId: string,
    documentId: string,
    data: Record<string, unknown>,
    permissions: string[] = []
  ) {
    const state = readState();
    if (!state.collections[collectionId]) state.collections[collectionId] = [];
    const id = documentId === 'unique()' ? generateId(collectionId.slice(0, 4)) : documentId;
    const doc = makeDoc(collectionId, id, data, permissions);
    state.collections[collectionId].unshift(doc);
    writeState(state);
    return doc;
  },

  async updateDocument(
    _databaseId: string,
    collectionId: string,
    documentId: string,
    data: Record<string, unknown>,
    permissions?: string[]
  ) {
    const state = readState();
    const list = state.collections[collectionId] || [];
    const idx = list.findIndex((d) => d.$id === documentId);
    if (idx === -1) throw createAuthError(`Document ${documentId} not found`, 404);
    const updated: LocalDoc = {
      ...list[idx],
      ...data,
      ...(permissions ? { $permissions: permissions } : {}),
      $updatedAt: nowIso(),
    };
    list[idx] = updated;
    writeState(state);
    return updated;
  },

  async deleteDocument(_databaseId: string, collectionId: string, documentId: string) {
    const state = readState();
    const list = state.collections[collectionId] || [];
    state.collections[collectionId] = list.filter((d) => d.$id !== documentId);
    writeState(state);
    return {};
  },
};

export const localTablesDB = {
  async createRow({ tableId, rowId, data, permissions }: { databaseId: string; tableId: string; rowId: string; data: Record<string, unknown>; permissions?: string[] }) {
    return await localDatabases.createDocument('autofix-ai-db', 'lab_attempts', rowId || 'unique()', { ...data, tableId }, permissions);
  },
  async listRows({ queries = [] }: { databaseId: string; tableId: string; queries?: string[]; ttl?: number }) {
    const res = await localDatabases.listDocuments('autofix-ai-db', 'lab_attempts', queries);
    return { total: res.total, rows: res.documents };
  },
};

export const localStorageService = {
  async createFile(bucketId: string, fileId: string, file: File, _permissions?: string[]) {
    const id = fileId === 'unique()' ? generateId('file') : fileId;
    const dataUrl = await new Promise<string>((resolve) => {
      if (typeof FileReader === 'undefined') {
        resolve('');
        return;
      }
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    const files = readFilesMap();
    files[`${bucketId}:${id}`] = {
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
      size: file.size,
      dataUrl,
    };
    writeFilesMap(files);
    return {
      $id: id,
      bucketId,
      $createdAt: nowIso(),
      $updatedAt: nowIso(),
      $permissions: [],
      name: file.name,
      signature: id,
      mimeType: file.type || 'application/octet-stream',
      sizeOriginal: file.size,
      chunksTotal: 1,
      chunksUploaded: 1,
    };
  },

  async getFile(bucketId: string, fileId: string) {
    const files = readFilesMap();
    const found = files[`${bucketId}:${fileId}`];
    return { $id: fileId, name: found?.name || fileId, mimeType: found?.mimeType || 'application/octet-stream', sizeOriginal: found?.size || 0 };
  },

  getFilePreview(bucketId: string, fileId: string) {
    const files = readFilesMap();
    return files[`${bucketId}:${fileId}`]?.dataUrl || '';
  },

  getFileView(bucketId: string, fileId: string) {
    const files = readFilesMap();
    return files[`${bucketId}:${fileId}`]?.dataUrl || '#';
  },

  getFileDownload(bucketId: string, fileId: string) {
    const files = readFilesMap();
    return files[`${bucketId}:${fileId}`]?.dataUrl || '#';
  },

  async deleteFile(bucketId: string, fileId: string) {
    const files = readFilesMap();
    delete files[`${bucketId}:${fileId}`];
    writeFilesMap(files);
    return {};
  },
};

export function runLocalDiagnostic(request: DiagnosticRequest): DiagnosticResponse {
  const combined = `${request.description} ${request.symptoms.join(' ')} ${request.warningLights.join(' ')}`.toLowerCase();

  if (/battery|crank|start|voltage|alternator|charge|dim/.test(combined)) {
    return {
      summary:
        'Symptoms point to a battery state-of-charge, starter circuit, or alternator charging system issue. A resting 12V battery should measure ~12.6V and ~13.8V–14.4V while the engine is running.',
      possibleCauses: [
        { title: 'Weak or Discharged 12V Battery', description: 'Resting voltage below 12.4V or high internal resistance causing slow cranking.', probability: 0.78 },
        { title: 'Corroded or Loose Battery Terminals', description: 'High-resistance connection limiting cranking current to the starter motor.', probability: 0.54 },
        { title: 'Alternator / Charging Circuit Fault', description: 'Insufficient charging voltage (<13.5V at idle) depleting the battery during driving.', probability: 0.42 },
      ],
      recommendedChecks: [
        { title: 'Measure Resting & Running Battery Voltage', description: 'Use a digital multimeter in DC Voltage (20V) mode across battery terminals before and during engine run.', toolsRequired: ['Digital Multimeter'] },
        { title: 'Inspect Terminals & Ground Straps', description: 'Check for corrosion, loose clamps, and clean chassis/engine ground continuity.', toolsRequired: ['Wire Brush', '10mm Wrench'] },
        { title: 'Perform Starter Voltage-Drop Test', description: 'Verify voltage drop across positive and negative starter cables during cranking.', toolsRequired: ['Digital Multimeter'] },
      ],
      nextSteps: [
        'Test resting battery voltage and recharge or load-test if below 12.4V.',
        'Clean and tighten battery terminal clamps before replacing parts.',
        'Verify alternator output reaches 13.8V–14.4V with accessories on.',
      ],
      safetyNotes: [
        'Wear eye protection and keep sparks or flames away from battery gases.',
        'Keep hands and loose clothing clear of moving drive belts and cooling fans.',
      ],
      confidence: 0.84,
      disclaimer: 'Diagnostic disclaimer: Local educational analysis is for informational purposes only. Verify measurements with proper service procedures.',
    };
  }

  if (/brake|squeal|grind|pedal|abs|rotor|pad/.test(combined)) {
    return {
      summary:
        'Reported braking symptoms indicate potential brake pad wear, rotor surface irregularity, hydraulic air/leakage, or caliper hardware binding.',
      possibleCauses: [
        { title: 'Worn Brake Pads or Wear Indicator Contact', description: 'Pad friction material approaching minimum service thickness.', probability: 0.81 },
        { title: 'Warped or Scored Brake Rotors', description: 'Uneven rotor thickness or heat spots causing pedal pulsation under braking.', probability: 0.56 },
        { title: 'Sticking Caliper Slide Pins or Hydraulic Issue', description: 'Uneven pad wear or pulling caused by seized hardware or low brake fluid.', probability: 0.39 },
      ],
      recommendedChecks: [
        { title: 'Inspect Pad Thickness & Rotor Condition', description: 'Measure inner and outer pads on both sides of the axle against service limits.', toolsRequired: ['Jack Stands', 'Lug Wrench', 'Caliper / Thickness Gauge'] },
        { title: 'Check Brake Fluid Level & Hoses', description: 'Inspect master cylinder reservoir and flexible lines for cracks or leaks.', toolsRequired: ['Flashlight'] },
      ],
      nextSteps: [
        'Support vehicle securely on rated jack stands before removing wheels.',
        'Inspect both left and right brake assemblies on the affected axle.',
      ],
      safetyNotes: [
        'Never work beneath a vehicle supported solely by a hydraulic jack.',
        'Do not drive the vehicle if pedal travel feels spongy or reaches the floor.',
      ],
      confidence: 0.82,
      disclaimer: 'Diagnostic disclaimer: Brake systems are safety-critical. Confirm all measurements against OEM specifications.',
    };
  }

  if (/overheat|temp|coolant|steam|radiator|thermostat/.test(combined)) {
    return {
      summary:
        'Elevated coolant temperature indicates reduced heat transfer in the cooling circuit, often caused by low coolant, a stuck thermostat, or an inoperative cooling fan.',
      possibleCauses: [
        { title: 'Low Coolant Level or External Leak', description: 'Insufficient coolant volume or air pocket preventing circulation.', probability: 0.75 },
        { title: 'Stuck-Closed Thermostat', description: 'Blocks coolant flow to the radiator once the engine reaches operating temperature.', probability: 0.6 },
        { title: 'Cooling Fan or Relay Failure', description: 'Reduced airflow through the radiator at idle or low speeds.', probability: 0.48 },
      ],
      recommendedChecks: [
        { title: 'Inspect Coolant Reservoir & Hoses (When Cold)', description: 'Check coolant level, hose firmness, and visible drips at radiator and water pump.', toolsRequired: ['Flashlight', 'Cooling System Pressure Tester'] },
        { title: 'Verify Radiator Fan Operation', description: 'Confirm electric cooling fans engage as coolant reaches operating temperature.', toolsRequired: ['OBD-II Scan Tool', 'Multimeter'] },
      ],
      nextSteps: [
        'Allow the engine to cool completely before inspecting coolant level.',
        'Pressure-test the cooling system if coolant loss is suspected.',
      ],
      safetyNotes: [
        'NEVER open a hot radiator or pressurized coolant cap — scalding steam can cause severe burns.',
      ],
      confidence: 0.8,
      disclaimer: 'Diagnostic disclaimer: Local educational analysis is for informational purposes only.',
    };
  }

  if (/misfire|rough|idle|shake|p030|check engine|lean|stall|power/.test(combined)) {
    return {
      summary:
        'Engine drivability symptoms and/or Check Engine indicators point toward ignition misfire, fuel/air metering imbalance, or sensor signal faults.',
      possibleCauses: [
        { title: 'Ignition Coil or Spark Plug Wear', description: 'Weak or intermittent spark causing cylinder misfire (e.g., P0300–P0304).', probability: 0.74 },
        { title: 'Vacuum Leak or Dirty MAF Sensor', description: 'Unmetered air entering the intake causing a lean air-fuel condition (e.g., P0171).', probability: 0.58 },
        { title: 'Fuel Injector or Fuel Pressure Issue', description: 'Restricted fuel delivery affecting combustion stability under load.', probability: 0.36 },
      ],
      recommendedChecks: [
        { title: 'Scan OBD-II Trouble Codes & Freeze-Frame Data', description: 'Record stored and pending DTCs plus RPM/load/fuel-trim snapshot.', toolsRequired: ['OBD-II Scan Tool'] },
        { title: 'Inspect Spark Plugs, Coils & Intake Boots', description: 'Check for fouled plugs, cracked vacuum hoses, and loose intake clamps.', toolsRequired: ['Spark Plug Socket', 'Ratchet'] },
      ],
      nextSteps: [
        'Read and save all OBD-II codes before clearing memory.',
        'Monitor Short-Term and Long-Term Fuel Trims at idle and 2500 RPM.',
      ],
      safetyNotes: [
        'Keep clear of high-voltage ignition secondary wiring while the engine is running.',
      ],
      confidence: 0.79,
      disclaimer: 'Diagnostic disclaimer: Local educational analysis is for informational purposes only.',
    };
  }

  return {
    summary: `Initial assessment for "${request.description.slice(0, 120)}": start with a structured visual inspection, OBD-II scan, and baseline electrical/fluid checks before replacing parts.`,
    possibleCauses: [
      { title: 'Electrical Supply or Ground Fault', description: 'Loose connectors, corroded grounds, or weak battery voltage affecting module operation.', probability: 0.62 },
      { title: 'Sensor or Actuator Signal Drift', description: 'Out-of-range input signal causing degraded performance or warning indicators.', probability: 0.51 },
      { title: 'Routine Wear or Maintenance Item', description: 'Filters, fluids, belts, or wear components past service interval.', probability: 0.44 },
    ],
    recommendedChecks: [
      { title: 'OBD-II Scan & Live Data Review', description: 'Check stored/pending DTCs and compare sensor readings to expected ranges.', toolsRequired: ['OBD-II Scan Tool'] },
      { title: 'Visual Under-Hood & Fluid Check', description: 'Verify oil, coolant, brake fluid levels, belt condition, and wiring integrity.', toolsRequired: ['Flashlight', 'Multimeter'] },
    ],
    nextSteps: [
      'Document exact conditions when the symptom occurs (cold start, idle, acceleration, braking).',
      'Verify basic power, ground, and fluid levels prior to component replacement.',
    ],
    safetyNotes: [
      'Engage parking brake, wear eye protection, and keep clear of hot or rotating parts.',
    ],
    confidence: 0.72,
    disclaimer: 'Diagnostic disclaimer: Local educational analysis is for informational purposes only.',
  };
}

export interface LocalChatOptions {
  language?: string;
  mode?: string;
  uploadedMaterial?: {
    id?: string;
    title: string;
    courseId?: string;
    workshopTaskId?: string;
    extractedText: string;
  } | null;
  strictDocumentOnly?: boolean;
}

const DOC_STOPWORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'what', 'when', 'where', 'which', 'how',
  'why', 'who', 'can', 'could', 'would', 'should', 'explain', 'summarize', 'summary', 'quiz',
  'guide', 'workshop', 'practice', 'course', 'file', 'document', 'pdf', 'please', 'about', 'into',
  'your', 'you', 'are', 'have', 'has', 'does', 'did', 'strictly', 'only', 'amharic', 'english',
  'teach', 'learn', 'study', 'help', 'tell', 'give', 'step', 'steps',
]);

function buildUploadedDocumentReply(
  message: string,
  docTitle: string,
  docText: string,
  wantsAmharic: boolean,
  mode?: string,
  strictDocumentOnly = true,
  workshopTaskId?: string
): string {
  const cleanLines = docText
    .split(/\r?\n|(?<=[.!?])\s+/)
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter((line) => line.length >= 12);

  const queryTerms = message
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !DOC_STOPWORDS.has(w));

  const isGeneralOverview =
    queryTerms.length === 0 ||
    /explain|summarize|summary|quiz|practice|workshop|overview|study|lesson|teach|አጠቃላይ|ማብራሪያ|ፈተና|ተግባር/i.test(
      message
    );

  const scored = cleanLines.map((line, idx) => {
    const lower = line.toLowerCase();
    let score = 0;
    for (const term of queryTerms) {
      if (lower.includes(term)) score += 3;
    }
    return { line, idx, score };
  });

  const matched = scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score || a.idx - b.idx)
    .slice(0, 5);

  const fallbackPoints = cleanLines.slice(0, 5).map((line, idx) => ({ line, idx, score: 1 }));
  const hasSpecificUnmatchedQuery = strictDocumentOnly && !isGeneralOverview && queryTerms.length > 0 && matched.length === 0;

  if (hasSpecificUnmatchedQuery) {
    const previewLines = fallbackPoints.map((p, i) => `${i + 1}. "${p.line.slice(0, 140)}"`).join('\n');
    if (wantsAmharic) {
      return (
        `በተጫነው የትምህርት ሰነድ ("${docTitle}") ውስጥ የጠየቁት ርዕስ (${queryTerms.join(', ')}) በቀጥታ አልተገኘም።\n` +
        'AI Tutor በጥብቅ ከተጫነው የአስተማሪ ፋይል ብቻ እንዲያስተምር ተዋቅሯል።\n\n' +
        'በዚህ ሰነድ ውስጥ የተካተቱ ዋና ነጥቦች፦\n' +
        (previewLines || '1. የኮርሱ ዝርዝር መመሪያ') +
        '\n\nከላይ ካሉት ነጥቦች አንዱን ይጠይቁኝ ወይም ወደ 3D Workshop ገብተው ይለማመዱ።'
      );
    }
    return (
      `I could not find "${queryTerms.join(', ')}" inside the uploaded course file ("${docTitle}"). Because Strict Course File Mode is active, I only teach from this uploaded document.\n\n` +
      'Topics covered in this uploaded file:\n' +
      (previewLines || '1. General course overview') +
      '\n\nAsk me about one of the points above or open this course in the 3D Workshop.'
    );
  }

  const chosen = matched.length > 0 ? matched : fallbackPoints;
  const bullets = chosen
    .map((item, idx) => `${idx + 1}. ${item.line.slice(0, 220)}`)
    .join('\n');

  if (mode === 'quiz') {
    const firstFact = chosen[0]?.line || docTitle;
    if (wantsAmharic) {
      return (
        `ከ"${docTitle}" የተዘጋጀ የፈተና ጥያቄ (በአማርኛ)፦\n` +
        `በዚህ ሰነድ መሠረት: "${firstFact.slice(0, 160)}"\n\n` +
        'ጥያቄ፦ ከላይ በተጠቀሰው የአስተማሪው መመሪያ መሠረት ዋናው የደህንነት ወይም የቴክኒክ እርምጃ ምንድነው? መልስዎን በአማርኛ ወይም በእንግሊዝኛ ይጻፉ።'
      );
    }
    return (
      `Knowledge Check Strictly From "${docTitle}":\n` +
      `Based on this excerpt: "${firstFact.slice(0, 160)}"\n\n` +
      'Question: What key inspection step, tolerance, or safety precaution is required before proceeding? Reply with your answer!'
    );
  }

  if (wantsAmharic) {
    const amharicNote = workshopTaskId
      ? `3D Workshop ተግባር (${workshopTaskId}) ተገናኝቷል — በ3D መኪናው ላይ እነዚህን እርምጃዎች ደረጃ በደረጃ ይለማመዱ።`
      : 'በ3D Workshop ውስጥ ተዛማጅ ክፍሎችን (Engine, Battery, Sensors, Brakes) በመምረጥ መመሪያውን በተግባር ይፈትሹ።';

    return (
      `በአስተማሪው የተጫነ የትምህርት ሰነድ መሠረት — "${docTitle}" (የአማርኛ ማብራሪያ)፦\n` +
      'ከእንግሊዝኛው የኮርስ ፋይል የተወሰዱ ዋና ነጥቦችና ትርጉም፦\n' +
      `${bullets}\n\n` +
      `• **የአማርኛ ማጠቃለያ መመሪያ**፦ ከላይ የተዘረዘሩት የአስተማሪው ሰነድ ህጎች፣ የመለኪያ ቁጥሮች (Specs) እና የደህንነት ቅደም ተከተሎች ናቸው። እያንዳንዱን እርምጃ ከመፈጸምዎ በፊት የባትሪ Negative (-) እና የደህንነት ህግጋትን ያረጋግጡ።\n` +
      `• **የተግባር ስልጠና**፦ ${amharicNote}`
    );
  }

  return (
    `Guided Lesson Strictly From Uploaded Course File ("${docTitle}"):\n` +
    `${bullets}\n\n` +
    (workshopTaskId
      ? `Next Workshop Action: Practice these documented steps directly in linked 3D exercise "${workshopTaskId}".`
      : 'Next Step: Ask a follow-up question from this file or open the 3D Workshop to practice these steps hands-on.')
  );
}

export function runLocalChatReply(
  message: string,
  systemPrompt?: string,
  options?: LocalChatOptions
): string {
  const combined = `${message}\n${systemPrompt || ''}`.toLowerCase();
  const wantsAmharic =
    options?.language === 'am' ||
    (systemPrompt && /amharic|አማርኛ/i.test(systemPrompt)) ||
    /[\u1200-\u137F]/.test(message);

  // Extract selected component, measurement, mechanical, mistake, and live circuit state if passed in systemPrompt
  const compMatch = systemPrompt?.match(/Selected 3D Component:\s*([^\n(]+)/i);
  const selectedName = compMatch ? compMatch[1].trim() : '';
  const measMatch = systemPrompt?.match(/Latest Measurement:\s*([^\n]+)/i);
  const latestMeas = measMatch ? measMatch[1].trim() : '';
  const circuitMatch = systemPrompt?.match(/Simulated Electrical Circuit State:\s*([^\n]+)/i);
  const liveCircuit = circuitMatch ? circuitMatch[1].trim() : '';
  const mechMatch = systemPrompt?.match(/Mechanical State:\s*([^\n]+)/i);
  const liveMech = mechMatch ? mechMatch[1].trim() : '';
  const mistakeMatch = systemPrompt?.match(/Recent Mistake:\s*([^\n]+)/i);
  const recentMistake = mistakeMatch ? mistakeMatch[1].trim() : '';

  if (options?.uploadedMaterial?.extractedText?.trim()) {
    const docReply = buildUploadedDocumentReply(
      message,
      options.uploadedMaterial.title,
      options.uploadedMaterial.extractedText,
      wantsAmharic,
      options.mode,
      options.strictDocumentOnly !== false,
      options.uploadedMaterial.workshopTaskId
    );
    const liveSuffix: string[] = [];
    if (selectedName) liveSuffix.push(wantsAmharic ? `የተመረጠ የ3D ክፍል፦ ${selectedName}` : `Selected 3D part: ${selectedName}`);
    if (latestMeas) liveSuffix.push(wantsAmharic ? `የመጨረሻ መለኪያ፦ ${latestMeas}` : `Latest reading: ${latestMeas}`);
    return liveSuffix.length > 0 ? `${docReply}\n\n${liveSuffix.join(' | ')}` : docReply;
  }

  if (wantsAmharic) {
    if (recentMistake && /mistake|why|ስህተት|ምክንያት|ያለፈውን/.test(message.toLowerCase())) {
      return (
        'ያለፈው እርምጃ ምክንያትና መፍትሄ (Cause & Effect)፦\n' +
        `1. **የተከሰተው**፦ ${recentMistake}\n` +
        (liveMech ? `2. **የሞተር/መካኒካል ሁኔታ**፦ ${liveMech}\n` : '') +
        (liveCircuit ? `3. **የኤሌክትሪክ ሁኔታ**፦ ${liveCircuit}\n\n` : '\n') +
        'መመሪያ፦ ከመፍታት ወይም ከመለካት በፊት የቅደም ተከተል እና የደህንነት ህግ (Lift፣ Battery (-), ሙቀት፣ ወይም ትክክለኛ የMultimeter Mode) መሟላቱን ያረጋግጡ።'
      );
    }

    if (/live!|safety lockout|ክልክል/i.test(combined)) {
      return (
        'የደህንነት ማስጠንቀቂያ (Ohmmeter / Continuity Safety Lockout)፦\n' +
        '1. ኃይል (Voltage > 0.5V) ባለበት ወረዳ ላይ Resistance (Ω) ወይም Continuity (🔊) መለካት Multimeter Fuse ያቃጥላል።\n' +
        '2. **መፍትሄ**፦ መጀመሪያ Ignition Keyን ወደ **OFF** ያዙሩ እና **Battery Negative (-)** ተርሚናልን ይንቀሉ።\n' +
        (liveCircuit ? `3. የአሁኑ የወረዳ ሁኔታ፦ ${liveCircuit}\n\n` : '\n') +
        'ቀጣይ እርምጃ፦ Battery (-) ከነቀሉ በኋላ Continuity እንደገና ይለኩ።'
      );
    }

    if (/fuse|fusible|relay|starter|ground|drop|overcharg|undercharg|p0562|p0563|p0615|ፊውዝ|ሬሌይ|ስታርተር/.test(combined)) {
      return (
        'የ12V Starting & Charging ወረዳ ምርመራ (Circuit Diagnostics)፦\n' +
        '1. **Open 40A Main Fuse / Fusible Link**፦ በሁለቱ ጫፎች 0.00V ወይም ከBattery (-) በኋላ `OL` ያሳያል።\n' +
        '2. **Voltage Drop (Ground / B+)**፦ ጤናማ Ground Strap ከ**0.20V በታች**፣ B+ ገመድ ከ**0.40V በታች** መቀነስ አለበት።\n' +
        '3. **Overcharging (>15.5V / P0563)**፦ የVoltage Regulator ችግር ስለሆነ ሬጉሌተሩን ይቀይሩ።\n' +
        (liveCircuit ? `4. የአሁኑ መለኪያ/ወረዳ፦ ${liveCircuit}\n\n` : '\n') +
        'ቀጣይ እርምጃ፦ በSchematic ወይም Multimeter Red/Black Probesን በመጠቀም CHASSIS_GND እና ALT_B_PLUSን ይለኩ።'
      );
    }

    if (/quiz|ፈተና|ጠይቀኝ/.test(combined)) {
      if (/oil|ዘይት|drain|filter/.test(combined)) {
        return (
          'የተግባር ፈተና ጥያቄ (Engine Oil Service)፦\n' +
          'አዲስ የOil Filter ከመግጠምዎ በፊት የድሮው የጎማ Gasket ከEngine Block ላይ መነሳቱን ለምን ማረጋገጥ አለብን?\n' +
          'ሀ) የሞተር Compression ለመጨመር\n' +
          'ለ) Double-gasketing እና ከፍተኛ የዘይት መፍሰስ (Oil Leak) ለመከላከል\n' +
          'ሐ) የባትሪ ቮልቴጅን ለማስተካከል\n\n' +
          'መልስዎን (ሀ/ለ/ሐ) ይጻፉ ወይም በ3D ሞተሩ ላይ Oil Filterን ይፈትሹ።'
        );
      }
      if (/battery|ባትሪ|alternator|multimeter|p0562/.test(combined)) {
        return (
          'የተግባር ፈተና ጥያቄ (Battery & Charging Safety)፦\n' +
          'የ12V ባትሪ ሲነቀል መጀመሪያ የትኛው ተርሚናል መፈታት አለበት? ለምን?\n' +
          'ሀ) Positive (+) መጀመሪያ\n' +
          'ለ) Negative (-) መጀመሪያ — መሳሪያው የመኪናውን ብረት ቢነካ Short Circuit እንዳይፈጠር\n' +
          'ሐ) ሁለቱንም በአንድ ጊዜ\n\n' +
          'መልስዎን ይንገሩኝ እና ምክንያቱን አብረን እንፈትሽ!'
        );
      }
      return (
        'የተግባር ፈተና ጥያቄ (4-Stroke Engine)፦\n' +
        'በ4-Stroke ሞተር ውስጥ የCrankshaft ዘንግ እንዲሽከረከር ኃይል የሚሰጠው የትኛው Stroke ነው? (Intake, Compression, Power, ወይስ Exhaust?)\n\n' +
        'መልስዎን ይጻፉ ወይም Valve Coverን ፈትተው የPiston እንቅስቃሴን ይመልከቱ።'
      );
    }

    if (/hint|socratic|ፍንጭ/.test(combined)) {
      const stepMatch = systemPrompt?.match(/Step\s+\d+\s+of\s+\d+:\s*([^\n).]+)/i);
      const stepHint = stepMatch ? stepMatch[1].trim() : 'የሚቀጥለውን ተግባር';
      return (
        `ፍንጭ (Workshop Coach Hint)፦\n` +
        `1. አሁን ያሉበት ደረጃ "${stepHint}" ነው። ከታች ከሚገኙት መሳሪያዎች (Tool Dock) ትክክለኛውን መሳሪያ ይምረጡ።\n` +
        `2. ከመፍታትዎ በፊት ደህንነትን ያረጋግጡ፦ Lift/Jack Stands፣ Negative (-) ባትሪ ወይም የሞተር ሙቀት መቀዝቀዙን ይመልከቱ።\n` +
        (latestMeas ? `3. የመጨረሻው የመለኪያ ውጤት፦ ${latestMeas}\n` : '') +
        (liveCircuit ? `4. የወረዳ ሁኔታ፦ ${liveCircuit}\n\n` : '\n') +
        `ጥያቄ፦ ለዚህ ክፍል የትኛው መሳሪያ (Wrench, Torque Wrench, Multimeter, ወይስ Gauge) ተገቢ ይመስልዎታል?`
      );
    }

    if (/oil|dipstick|drain|filter|lubrication|p052|ዘይት/.test(combined) && !/coil/.test(message.toLowerCase())) {
      return (
        'የሞተር ዘይት ስርዓት መመሪያ (Engine Lubrication)፦\n' +
        '1. መጀመሪያ መኪናውን በHydraulic Lift ያንሱ እና ዘይቱ በቀላሉ እንዲወርድ የላይኛውን Oil Filler Cap ይክፈቱ።\n' +
        '2. Drain Plug እና Oil Filter ከፈቱ በኋላ፣ አዲሱን Gasket በንጹህ ዘይት ቀብተው ይግጠሙ፤ Drain Plugን በTorque Wrench ወደ **35 Nm** ያጥብቁ።\n' +
        '3. 5W-30 ዘይት ሞልተው Dipstick እና Oil Pressure (~40–45 PSI) ያረጋግጡ።\n' +
        (latestMeas ? `4. የመለኪያ ንባብ፦ ${latestMeas}\n\n` : '\n') +
        'ማረጋገጫ ጥያቄ፦ አሁን በዳሽቦርዱ ላይ የOil Pressure ስንት PSI ያሳያል?'
      );
    }

    if (/coolant|overheat|thermostat|radiator|p0117|p0128|ሙቀት/.test(combined)) {
      return (
        'የሞተር ሙቀት መጨመር ምርመራ (Cooling System Overheating)፦\n' +
        '1. **ደህንነት**፦ ሞተሩ 105°C+ ሲሆን የRadiator ወይም Coolant ክዳን በፍጹም አይክፈቱ (ከፍተኛ ግፊት ያለው እንፋሎት ያቃጥላል)።\n' +
        '2. **ምርመራ**፦ በOBD-II Scanner ኮድ (P0128/P0117) ያንብቡ፣ Coolant Reservoir ደረጃ እና Electric Cooling Fan መስራቱን ይፈትሹ።\n' +
        '3. **መፍትሄ**፦ የታችኛው Radiator ቱቦ ቀዝቃዛ ከሆነ Thermostat ተዘግቶ ቀርቷል ማለት ነው — Thermostat Housingን ቀይረው Coolant ይሙሉ (90°C መሆን አለበት)።\n\n' +
        'ቀጣይ እርምጃ፦ በMultimeter ወይም OBD-II Scanner የThermostat/ECT ሙቀት ሲግናልን ይፈትሹ።'
      );
    }

    if (/spark|coil|misfire|p030|ignition|piston|valve|crank|4-stroke|ስፓርክ|ፒስተን/.test(combined)) {
      return (
        'የIgnition እና 4-Stroke Engine መመሪያ፦\n' +
        '1. **ደህንነት**፦ Ignition Coils ከመንካትዎ በፊት Negative (-) ባትሪ ገመድ ይንቀሉ።\n' +
        '2. **ምርመራ (P0301 Misfire)**፦ በMultimeter (Ω Ohms) የIgnition Coil Primary Resistance (0.60–1.20 Ω) እና በFeeler Gauge የSpark Plug Gap (0.80 mm) ይለኩ።\n' +
        '3. **መግጠም**፦ አዲስ Spark Plug በTorque Wrench ወደ **22 Nm** ያጥብቁ።\n' +
        '4. **4-Stroke ዑደት**፦ Intake -> Compression -> Power (Spark) -> Exhaust (Firing order 1-3-4-2)።\n\n' +
        'ቀጣይ እርምጃ፦ Compression Gauge ወይም Multimeter በመጠቀም Cylinder 1ን ይለኩ።'
      );
    }

    if (/brake|pad|rotor|caliper|thickness|mm|ፍሬን/.test(combined)) {
      return (
        'የፍሬን ስርዓት መመሪያ (Brake Service & Measurement)፦\n' +
        '1. መኪናውን በHydraulic Lift/Jack Stands በጥንቃቄ ያንሱ እና ጎማውን ይፍቱ።\n' +
        '2. **መለኪያ (Brake Caliper & Feeler Gauge)**፦ የBrake Pad ውፍረት ቢያንስ **> 3.0 mm** መሆን አለበት (አዲስ ~11 mm)። Brake Caliperን በቱቦው ላይ እንዳይንጠለጠል ይደግፉ።\n' +
        '3. **Torque**፦ የCaliper Slide Bolts **34 Nm**፣ የጎማ Lug Nuts በStar Pattern **110 Nm** ያጥብቁ።\n\n' +
        (latestMeas ? `የተለካው ውጤት፦ ${latestMeas}\n\n` : '\n') +
        'ቀጣይ እርምጃ፦ ከፍሬን ጥገና በኋላ ከመንዳትዎ በፊት የBrake Pedalን ብዙ ጊዜ ይጫኑ።'
      );
    }

    if (/compression|psi|pressure gauge|ኮምፕሬሽን/.test(combined)) {
      return (
        'የCompression እና Pressure Gauge መለኪያ መመሪያ፦\n' +
        '1. ጤናማ 4-Cylinder ሞተር **145–175 PSI** Compression ያሳያል (ከ110 PSI በታች ከሆነ Ring/Valve/Gasket ችግር ያሳያል)።\n' +
        '2. Oil Pressure በIdle ላይ **30–60 PSI** መሆን አለበት (< 20 PSI የዘይት እጥረት ወይም Oil Pump ችግር ነው)።\n' +
        (latestMeas ? `3. የአሁኑ መለኪያ፦ ${latestMeas}\n\n` : '\n') +
        'ቀጣይ እርምጃ፦ በCompression Gauge የEngine Block ወይም Pistonsን ጠቅ አድርገው PSI ይለኩ።'
      );
    }

    if (/battery|volt|alternator|multimeter|continuity|resistance|ohm|p0562|12\.6|ባትሪ|መልቲሜትር/.test(combined)) {
      return (
        'የDigital Multimeter እና የኤሌክትሪክ ምርመራ (Electrical Diagnostics)፦\n' +
        '1. **DC Volts (20V⎓)**፦ ሞተር ጠፍቶ ጤናማ ባትሪ **12.6V**፣ ሞተር ሲሰራ Alternator **13.8V–14.4V** መሆን አለበት።\n' +
        '2. **Voltage Drop & Ground**፦ የNegative (-) ክላምፕ ዝገት ካለው ከ0.20V በላይ Voltage Drop ያሳያል።\n' +
        '3. **Continuity (🔊) / Ohms (Ω)**፦ የGround ሽቦ 0.0–0.5 Ω (Beep!)፣ Ignition Coil 0.60–1.20 Ω መሆን አለበት።\n' +
        (latestMeas ? `4. የአሁኑ መለኪያ፦ ${latestMeas}\n` : '') +
        (liveCircuit ? `5. የወረዳ ሁኔታ፦ ${liveCircuit}\n\n` : '\n') +
        'ማረጋገጫ ጥያቄ፦ ባትሪ ሲፈታ መጀመሪያ Negative (-) ለምን እንደሚነቀል ያውቃሉ?'
      );
    }

    return (
      `የAutoFix AI አማርኛ አሰልጣኝ (${selectedName || '3D Workshop'})፦\n` +
      '1. **ደህንነት መጀመሪያ**፦ Parking Brake ይያዙ፣ Jack Stands/Lift ይጠቀሙ እና የኤሌክትሪክ ስራ ከሆነ Negative (-) ባትሪ ይንቀሉ።\n' +
      '2. **ትክክለኛ መሳሪያ ይምረጡ**፦ ለመፍታት Socket Wrench፣ ለመለካት **Multimeter / Feeler Gauge / Compression Gauge**፣ ለመጨረሻ ማጥበቂያ **Torque Wrench** ይጠቀሙ።\n' +
      (latestMeas ? `3. **የመጨረሻ መለኪያ**፦ ${latestMeas}\n` : '3. **ምርመራ**፦ OBD-II Scanner (Interior) በመጠቀም ኮዶችን ያንብቡ።\n') +
      (liveCircuit ? `4. **የወረዳ ሁኔታ**፦ ${liveCircuit}\n\n` : '\n') +
      'ስለ ዘይት (Oil)፣ ሙቀት (Cooling)፣ ፍሬን (Brakes)፣ Spark Plugs፣ ወይም Multimeter በአማርኛ ይጠይቁኝ!'
    );
  }

  // English context-aware coaching fallback grounded in live CircuitState & MechanicalState
  if (recentMistake && /mistake|why|wrong|blocked/.test(message.toLowerCase())) {
    return (
      'Cause-and-Effect Review of Your Last Step:\n' +
      `1. What happened: ${recentMistake}\n` +
      (liveMech ? `2. Live Mechanical State: ${liveMech}\n` : '') +
      (liveCircuit ? `3. Live Circuit State: ${liveCircuit}\n` : '') +
      'Next step: Satisfy the physical prerequisite (lift clearance, crankcase vent, negative terminal isolation, or proper meter dial mode) and re-test.'
    );
  }

  if (/live!|safety lockout/i.test(combined)) {
    return (
      'Safety Lockout on Resistance / Continuity Mode:\n' +
      '1. Never test Ohms (Ω) or Continuity (🔊) on an energized circuit (>0.5V) — doing so damages test meters in a real workshop.\n' +
      '2. Turn the Ignition Key to **OFF** and disconnect the **Battery Negative (-)** terminal first.\n' +
      (liveCircuit ? `3. Current simulated circuit state: ${liveCircuit}\n` : '') +
      'Next step: Re-probe after isolating the battery negative clamp.'
    );
  }

  // English context-aware coaching fallback
  if (/oil|dipstick|drain|filter|lubrication/.test(combined) && !/coil/.test(message.toLowerCase())) {
    return (
      'Engine Oil & Filter Service:\n' +
      '1. Vent the crankcase by loosening the Oil Filler Cap before opening the lower Oil Drain Plug.\n' +
      '2. Verify the old rubber O-ring came off with the old filter to prevent double-gasketing leaks.\n' +
      '3. Torque the sump drain plug cleanly to **35 Nm** with a calibrated Torque Wrench, refill with 5W-30, and confirm 40–45 PSI oil pressure.'
    );
  }
  if (/coolant|overheat|thermostat|radiator|p0117|p0128/.test(combined)) {
    return (
      'Cooling & Overheating Diagnostics:\n' +
      '1. Never open a hot pressurized coolant cap above 50°C.\n' +
      '2. Scan OBD-II codes (P0128/P0117) and check if the cooling fan runs and whether radiator hoses warm evenly.\n' +
      '3. A cool lower hose during overheating points to a thermostat stuck closed — replace the thermostat and bleed coolant to stabilize at 90°C.'
    );
  }
  if (/spark|coil|misfire|p030|ignition|piston|crank|valve/.test(combined)) {
    return (
      'Ignition & Engine Mechanical Checks:\n' +
      '1. Isolate the Negative (-) battery terminal before pulling ignition coils.\n' +
      '2. Measure Coil primary resistance (0.60–1.20 Ω) with the Multimeter, Spark Plug gap (0.80 mm) with the Thickness/Feeler Gauge, and Cylinder Compression (145–175 PSI).\n' +
      '3. Torque new spark plugs carefully to **22 Nm** in an aluminum cylinder head.'
    );
  }
  if (/battery|volt|start|crank|alternator|multimeter|continuity|ohm/.test(combined)) {
    return (
      'For starting, charging, and Multimeter checks:\n' +
      '1. DC Volts (20V⎓): Healthy resting 12V battery reads ~12.6V; engine running should read 13.8V–14.4V.\n' +
      '2. Ground Integrity: Use Continuity / Voltage Drop across the Negative (-) clamp (<0.20V drop, <0.5 Ω).\n' +
      '3. Always disconnect Negative (-) FIRST and reconnect it LAST when servicing a battery.'
    );
  }
  if (/brake|pad|rotor|abs|caliper|thickness/.test(combined)) {
    return (
      'For brake inspection and pad replacement:\n' +
      '1. Raise and support the vehicle securely on the lift/jack stands.\n' +
      '2. Use the Brake Caliper & Feeler Gauge to verify pad lining thickness (>3.0 mm minimum) and rotor thickness.\n' +
      '3. Never hang the caliper by its brake hose; torque slide bolts to 34 Nm and wheel lugs to 110 Nm in a star pattern.'
    );
  }
  if (/compression|psi|torque|gauge/.test(combined)) {
    return (
      'Workshop Measurement & Torque Standards:\n' +
      '1. Compression Tester: Healthy cylinder compression is 145–175 PSI (within 10% across cylinders).\n' +
      '2. Torque Wrench Specs: Drain Plug 35 Nm · Spark Plugs 22 Nm · Caliper Bolts 34 Nm · Wheel Lugs 110 Nm.'
    );
  }
  if (/obd|code|p0|scan|check engine/.test(combined)) {
    return (
      'When working with OBD-II codes:\n' +
      '1. Record all stored, pending, and permanent DTCs plus freeze-frame data before clearing anything.\n' +
      '2. Remember a code identifies a circuit or condition — not automatically a failed part.\n' +
      '3. Check live sensor data and perform circuit power/ground/signal tests with a multimeter.'
    );
  }

  return (
    `Structured Workshop Troubleshooting (${selectedName || 'Vehicle Bay'}):\n` +
    '1. Verify the symptom and check vehicle safety (parking brake, lift locks, battery negative).\n' +
    '2. Perform visual inspection and take readings using the Multimeter, Caliper/Feeler Gauge, or Compression Tester.\n' +
    (latestMeas ? `3. Latest reading: ${latestMeas}\n\n` : '3. Scan OBD-II codes before replacing components.\n\n') +
    'Ask about any component, fault code, or measurement reading for step-by-step guidance.'
  );
}

export async function runLocalAdminAction<T = unknown>(
  action: string,
  payload: Record<string, any> = {}
): Promise<T> {
  const state = readState();
  const sessionUserId = getSessionUserId();

  switch (action) {
    case 'ensure_my_profile': {
      if (!sessionUserId) throw createAuthError('Authentication required.', 401);
      const user = state.users.find((u) => u.$id === sessionUserId);
      if (!user) throw createAuthError('User not found.', 401);
      let profile = state.collections.profiles.find((p) => p.userId === sessionUserId);
      if (!profile) {
        profile = makeDoc('profiles', `profile-${sessionUserId}`, {
          userId: sessionUserId,
          fullName: user.name,
          email: user.email,
          role: 'student',
          institutionId: 'school-demo-tvet',
          departmentId: 'dept-automotive',
          garageId: '',
          avatarFileId: '',
          preferredLanguage: 'en',
          status: 'active',
        });
        state.collections.profiles.unshift(profile);
        writeState(state);
      }
      return profile as unknown as T;
    }

    case 'update_my_profile': {
      if (!sessionUserId) throw createAuthError('Authentication required.', 401);
      const profileId = String(payload.profileId || '');
      const data = (payload.data || {}) as Record<string, string>;
      const allowed: Record<string, string> = {};
      for (const k of ['fullName', 'preferredLanguage', 'avatarFileId', 'phone', 'specialization']) {
        if (typeof data[k] === 'string') allowed[k] = data[k];
      }
      const idx = state.collections.profiles.findIndex(
        (p) => p.$id === profileId || p.userId === sessionUserId
      );
      if (idx === -1) throw createAuthError('Profile not found.', 404);
      state.collections.profiles[idx] = {
        ...state.collections.profiles[idx],
        ...allowed,
        $updatedAt: nowIso(),
      };
      writeState(state);
      return state.collections.profiles[idx] as unknown as T;
    }

    case 'create_managed_profile': {
      const caller = state.collections.profiles.find((p) => p.userId === sessionUserId);
      const userId = generateId('user');
      const ts = nowIso();
      const email = String(payload.email || '').trim().toLowerCase();
      const fullName = String(payload.fullName || email).trim();
      state.users.push({
        $id: userId,
        $createdAt: ts,
        $updatedAt: ts,
        name: fullName,
        email,
        password: 'Password123!',
        emailVerification: true,
        status: true,
        prefs: {},
      });
      const profile = makeDoc('profiles', `profile-${userId}`, {
        userId,
        fullName,
        email,
        role: payload.role || 'student',
        phone: payload.phone || '',
        specialization: payload.specialization || '',
        institutionId: caller?.institutionId || 'school-demo-tvet',
        departmentId: payload.departmentId || caller?.departmentId || '',
        garageId: caller?.garageId || '',
        preferredLanguage: 'en',
        status: 'active',
      });
      state.collections.profiles.unshift(profile);
      state.collections.audit_logs.unshift(
        makeDoc('audit_logs', generateId('audit'), {
          actorId: sessionUserId || 'system',
          action: `create_managed_profile:${profile.role}`,
          targetId: userId,
          details: `Provisioned ${fullName} (${email})`,
          timestamp: ts,
        })
      );
      writeState(state);
      return profile as unknown as T;
    }

    case 'enroll_in_course': {
      if (!sessionUserId) throw createAuthError('Authentication required.', 401);
      const courseId = String(payload.courseId || '');
      const exists = state.collections.enrollments.some(
        (e) => e.studentId === sessionUserId && e.courseId === courseId
      );
      if (exists) return { success: true, alreadyEnrolled: true } as unknown as T;
      const caller = state.collections.profiles.find((p) => p.userId === sessionUserId);
      state.collections.enrollments.push(
        makeDoc('enrollments', generateId('enr'), {
          studentId: sessionUserId,
          courseId,
          institutionId: caller?.institutionId || 'school-demo-tvet',
          departmentId: caller?.departmentId || '',
          enrolledAt: nowIso(),
          status: 'active',
        })
      );
      writeState(state);
      return { success: true, alreadyEnrolled: false } as unknown as T;
    }

    case 'get_enrolled_courses': {
      if (!sessionUserId) return { success: true, enrollments: [] } as unknown as T;
      const enrollments = state.collections.enrollments.filter((e) => e.studentId === sessionUserId);
      return { success: true, enrollments } as unknown as T;
    }

    case 'list_course_materials': {
      const caller = state.collections.profiles.find((p) => p.userId === sessionUserId);
      let list = state.collections.course_materials || [];
      if (caller?.institutionId) {
        list = list.filter((m) => !m.institutionId || m.institutionId === caller.institutionId);
      }
      if (payload.courseId) {
        list = list.filter((m) => m.courseId === payload.courseId);
      }
      if (payload.mine && sessionUserId) {
        list = list.filter((m) => m.instructorId === sessionUserId);
      }
      return list as unknown as T;
    }

    case 'create_course_material': {
      const caller = state.collections.profiles.find((p) => p.userId === sessionUserId);
      const doc = makeDoc('course_materials', generateId('mat'), {
        title: String(payload.title || ''),
        description: String(payload.description || ''),
        fileId: String(payload.fileId || ''),
        bucketId: String(payload.bucketId || 'course-materials'),
        courseId: String(payload.courseId || ''),
        institutionId: caller?.institutionId || 'school-demo-tvet',
        instructorId: sessionUserId || '',
        ...(typeof payload.extractedText === 'string' && payload.extractedText
          ? { extractedText: payload.extractedText.slice(0, 40000) }
          : {}),
        ...(typeof payload.fileName === 'string' && payload.fileName ? { fileName: payload.fileName } : {}),
        ...(typeof payload.mimeType === 'string' && payload.mimeType ? { mimeType: payload.mimeType } : {}),
        ...(typeof payload.workshopTaskId === 'string' && payload.workshopTaskId
          ? { workshopTaskId: payload.workshopTaskId }
          : {}),
      });
      state.collections.course_materials.unshift(doc);
      writeState(state);
      return doc as unknown as T;
    }

    case 'update_course_material': {
      const idx = state.collections.course_materials.findIndex((m) => m.$id === payload.materialId);
      if (idx === -1) throw createAuthError('Material not found.', 404);
      state.collections.course_materials[idx] = {
        ...state.collections.course_materials[idx],
        ...(payload.title ? { title: payload.title } : {}),
        ...(payload.description ? { description: payload.description } : {}),
        ...(payload.courseId ? { courseId: payload.courseId } : {}),
        ...(typeof payload.extractedText === 'string' ? { extractedText: payload.extractedText.slice(0, 40000) } : {}),
        ...(typeof payload.workshopTaskId === 'string' ? { workshopTaskId: payload.workshopTaskId } : {}),
        $updatedAt: nowIso(),
      };
      writeState(state);
      return state.collections.course_materials[idx] as unknown as T;
    }

    case 'get_course_material_file': {
      const mat = state.collections.course_materials.find((m) => m.$id === payload.materialId);
      if (!mat) throw createAuthError('Material not found.', 404);
      const files = readFilesMap();
      const stored = files[`${String(mat.bucketId || 'course-materials')}:${String(mat.fileId || '')}`];
      if (stored?.dataUrl && stored.dataUrl.includes(',')) {
        const base64Part = stored.dataUrl.split(',')[1] || '';
        return {
          fileName: stored.name || String(mat.title || 'material'),
          mimeType: stored.mimeType || 'application/octet-stream',
          size: stored.size || base64Part.length,
          base64: base64Part,
        } as unknown as T;
      }
      const text = `${mat.title}\n\n${mat.description || ''}`;
      const base64 = typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(text))) : '';
      return {
        fileName: `${String(mat.title || 'material').replace(/\s+/g, '_')}.txt`,
        mimeType: 'text/plain',
        size: text.length,
        base64,
      } as unknown as T;
    }

    case 'approve_application':
    case 'reject_application': {
      const status = action === 'approve_application' ? 'approved' : 'rejected';
      const idx = state.collections.applications.findIndex((a) => a.$id === payload.applicationId);
      if (idx !== -1) {
        state.collections.applications[idx].status = status;
        state.collections.audit_logs.unshift(
          makeDoc('audit_logs', generateId('audit'), {
            actorId: sessionUserId || 'system',
            action,
            targetId: String(payload.applicationId || ''),
            details: `Application ${status}`,
            timestamp: nowIso(),
          })
        );
        writeState(state);
      }
      return { success: true } as unknown as T;
    }

    case 'change_role': {
      const idx = state.collections.profiles.findIndex((p) => p.userId === payload.userId);
      if (idx !== -1) {
        state.collections.profiles[idx].role = payload.role;
        state.collections.profiles[idx].$updatedAt = nowIso();
        state.collections.audit_logs.unshift(
          makeDoc('audit_logs', generateId('audit'), {
            actorId: sessionUserId || 'system',
            action: 'change_role',
            targetId: String(payload.userId || ''),
            details: `Changed role to ${payload.role}`,
            timestamp: nowIso(),
          })
        );
        writeState(state);
      }
      return { success: true } as unknown as T;
    }

    case 'assign_user_scope': {
      const idx = state.collections.profiles.findIndex(
        (p) => p.userId === payload.userId || p.$id === payload.profileId
      );
      if (idx === -1) throw createAuthError('User profile not found.', 404);
      const target = state.collections.profiles[idx];
      if (typeof payload.institutionId === 'string') target.institutionId = payload.institutionId;
      if (typeof payload.departmentId === 'string') target.departmentId = payload.departmentId;
      if (typeof payload.garageId === 'string') target.garageId = payload.garageId;
      if (typeof payload.role === 'string' && payload.role) target.role = payload.role;
      target.$updatedAt = nowIso();
      state.collections.audit_logs.unshift(
        makeDoc('audit_logs', generateId('audit'), {
          actorId: sessionUserId || 'system',
          action: 'assign_user_scope',
          targetId: String(target.userId || ''),
          details: `Scope updated (inst=${target.institutionId || '-'}, dept=${target.departmentId || '-'}, garage=${target.garageId || '-'})`,
          timestamp: nowIso(),
        })
      );
      writeState(state);
      return target as unknown as T;
    }

    case 'assign_department_head': {
      const deptIdx = state.collections.departments.findIndex((d) => d.$id === payload.departmentId);
      if (deptIdx !== -1) {
        state.collections.departments[deptIdx].headId = String(payload.headId || '');
        state.collections.departments[deptIdx].$updatedAt = nowIso();
      }
      if (payload.headId) {
        const pIdx = state.collections.profiles.findIndex((p) => p.userId === payload.headId);
        if (pIdx !== -1) {
          state.collections.profiles[pIdx].departmentId = String(payload.departmentId || '');
          state.collections.profiles[pIdx].$updatedAt = nowIso();
        }
      }
      writeState(state);
      return { success: true } as unknown as T;
    }

    case 'suspend_user':
    case 'activate_user': {
      const idx = state.collections.profiles.findIndex((p) => p.userId === payload.userId);
      if (idx !== -1) {
        state.collections.profiles[idx].status = action === 'suspend_user' ? 'suspended' : 'active';
        state.collections.profiles[idx].$updatedAt = nowIso();
        state.collections.audit_logs.unshift(
          makeDoc('audit_logs', generateId('audit'), {
            actorId: sessionUserId || 'system',
            action,
            targetId: String(payload.userId || ''),
            details: `User ${action === 'suspend_user' ? 'suspended' : 'activated'}`,
            timestamp: nowIso(),
          })
        );
        writeState(state);
      }
      return { success: true } as unknown as T;
    }

    case 'set_institution_status': {
      const col = String(payload.collectionId || 'schools');
      const list = state.collections[col] || [];
      const idx = list.findIndex((item) => item.$id === payload.id);
      if (idx !== -1) {
        list[idx].status = payload.status;
        list[idx].$updatedAt = nowIso();
        state.collections.audit_logs.unshift(
          makeDoc('audit_logs', generateId('audit'), {
            actorId: sessionUserId || 'system',
            action: 'set_institution_status',
            targetId: String(payload.id || ''),
            details: `Set ${col} status to ${payload.status}`,
            timestamp: nowIso(),
          })
        );
        writeState(state);
      }
      return { success: true } as unknown as T;
    }

    case 'record_payment': {
      const instId = String(payload.institutionId || '');
      const amount = String(payload.amount || '99.00');
      const paymentDoc = makeDoc('payments', generateId('pay'), {
        institutionId: instId,
        amount,
        date: nowIso(),
        status: 'paid',
      });
      if (!state.collections.payments) state.collections.payments = [];
      state.collections.payments.unshift(paymentDoc);

      for (const col of ['schools', 'garages']) {
        const idx = (state.collections[col] || []).findIndex((item) => item.$id === instId);
        if (idx !== -1) {
          state.collections[col][idx].status = 'active';
          state.collections[col][idx].$updatedAt = nowIso();
        }
      }

      state.collections.audit_logs.unshift(
        makeDoc('audit_logs', generateId('audit'), {
          actorId: sessionUserId || 'system',
          action: 'record_payment',
          targetId: instId,
          details: `Recorded payment $${amount}`,
          timestamp: nowIso(),
        })
      );
      writeState(state);
      return paymentDoc as unknown as T;
    }

    case 'get_platform_settings': {
      if (!state.collections.platform_settings || state.collections.platform_settings.length === 0) {
        state.collections.platform_settings = [
          makeDoc('platform_settings', 'global-config', {
            platformName: 'AutoFix AI',
            allowSelfRegistration: true,
            defaultPlan: 'Pro',
            workshopEnabled: true,
            realtimeSyncEnabled: true,
            maintenanceMode: false,
          }),
        ];
        writeState(state);
      }
      return state.collections.platform_settings[0] as unknown as T;
    }

    case 'update_platform_settings': {
      if (!state.collections.platform_settings || state.collections.platform_settings.length === 0) {
        state.collections.platform_settings = [makeDoc('platform_settings', 'global-config', {})];
      }
      state.collections.platform_settings[0] = {
        ...state.collections.platform_settings[0],
        ...(payload || {}),
        $updatedAt: nowIso(),
      };
      state.collections.audit_logs.unshift(
        makeDoc('audit_logs', generateId('audit'), {
          actorId: sessionUserId || 'system',
          action: 'update_platform_settings',
          targetId: 'global-config',
          details: 'Updated global platform configuration',
          timestamp: nowIso(),
        })
      );
      writeState(state);
      return state.collections.platform_settings[0] as unknown as T;
    }

    case 'create_institution': {
      const col = payload.type === 'garage' ? 'garages' : 'schools';
      const doc = makeDoc(col, generateId(col.slice(0, 3)), {
        name: String(payload.name || ''),
        location: String(payload.location || ''),
        status: 'active',
        ...(col === 'schools' ? { adminId: '' } : { ownerId: '' }),
      });
      if (!state.collections[col]) state.collections[col] = [];
      state.collections[col].unshift(doc);
      state.collections.audit_logs.unshift(
        makeDoc('audit_logs', generateId('audit'), {
          actorId: sessionUserId || 'system',
          action: 'create_institution',
          targetId: doc.$id,
          details: `Created ${col.slice(0, -1)} ${doc.name}`,
          timestamp: nowIso(),
        })
      );
      writeState(state);
      return doc as unknown as T;
    }

    default:
      return { success: true } as unknown as T;
  }
}

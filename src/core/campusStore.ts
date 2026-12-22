import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  CampusClass,
  CampusLanguage,
  CampusQuiz,
  CampusRole,
  CampusUser,
  PdfMaterial,
  PdfPageText,
  PracticalAttempt,
  QuizAttempt,
  QuizQuestion,
} from './types';
import { splitPagesIntoChunks } from './rag';

export const DEMO_USERS: CampusUser[] = [
  { id: 'inst-1', name: 'Abebe Bekele (Instructor)', email: 'instructor@autofix.campus', role: 'instructor' },
  { id: 'stud-1', name: 'Tigist Alemu', email: 'tigist@autofix.campus', role: 'student' },
  { id: 'stud-2', name: 'Dawit Tesfaye', email: 'dawit@autofix.campus', role: 'student' },
  { id: 'admin-1', name: 'Campus Admin', email: 'admin@autofix.campus', role: 'admin' },
];

function makeSeedMaterial(params: {
  id: string;
  title: string;
  unit: string;
  language: CampusLanguage;
  classId: string;
  linkedTaskId?: string;
  fileName: string;
  uploadedBy: string;
  pages: PdfPageText[];
}): PdfMaterial {
  return {
    ...params,
    uploadedAt: '2026-12-01T08:00:00.000Z',
    pageCount: params.pages.length,
    chunks: splitPagesIntoChunks({
      materialId: params.id,
      materialTitle: params.title,
      classId: params.classId,
      pages: params.pages,
      targetWords: 500,
    }),
  };
}

const SEED_CLASSES: CampusClass[] = [
  {
    id: 'cls-auto-201',
    name: 'Automotive Level 2 — Engine & Maintenance',
    code: 'AUTO-201',
    trade: 'automotive',
    instructorId: 'inst-1',
    instructorName: 'Abebe Bekele',
    studentIds: ['stud-1'],
    createdAt: '2026-11-20T08:00:00.000Z',
  },
  {
    id: 'cls-diesel-301',
    name: 'Heavy Diesel Systems Level 3',
    code: 'DSEL-301',
    trade: 'automotive',
    instructorId: 'inst-1',
    instructorName: 'Abebe Bekele',
    studentIds: ['stud-2'],
    createdAt: '2026-11-22T08:00:00.000Z',
  },
];

const SEED_MATERIALS: PdfMaterial[] = [
  makeSeedMaterial({
    id: 'mat-oil-change',
    title: 'Lubrication & Oil Filter Service Manual.pdf',
    unit: 'Unit 1: Lubrication System',
    language: 'en',
    classId: 'cls-auto-201',
    linkedTaskId: 'oil_filter_change',
    fileName: 'Lubrication_Oil_Service_Manual.pdf',
    uploadedBy: 'inst-1',
    pages: [
      {
        pageNumber: 1,
        text: 'Safety First: Always park on a level workshop bay floor, apply wheel chocks, engage the parking brake, and raise the vehicle using a hydraulic jack at the reinforced chassis jack point. ALWAYS place rated jack stands under the frame rails before working underneath the car. Never rely on a hydraulic jack alone.',
      },
      {
        pageNumber: 2,
        text: 'Draining Engine Oil & Filter Swap: Place a clean Drain Pan beneath the oil pan drain plug. Use a metric Socket Set (14mm or 17mm) to loosen the drain plug and allow all used oil to drain. Next, use an Oil Filter Wrench to unscrew the spin-on oil filter counter-clockwise. Lubricate the new filter rubber gasket with fresh 0W-20 or 5W-30 oil before hand-tightening.',
      },
      {
        pageNumber: 3,
        text: 'Torque Specification & Refill: Clean the drain plug crush washer and tighten using a calibrated Torque Wrench to 35 Nm to avoid stripping oil pan threads. Lower the vehicle safely, remove the oil filler cap, refill with manufacturer-specified 0W-20 synthetic oil (3.7L for 1NR-FE), check dipstick level, and inspect for leaks at idle.',
      },
    ],
  }),
  makeSeedMaterial({
    id: 'mat-electrical-obd',
    title: '12V Battery, Electrical & OBD-II Guide.pdf',
    unit: 'Unit 2: Electrical & Diagnostics',
    language: 'en',
    classId: 'cls-auto-201',
    linkedTaskId: 'obd2_diagnosis',
    fileName: 'Battery_Electrical_OBD2_Guide.pdf',
    uploadedBy: 'inst-1',
    pages: [
      {
        pageNumber: 1,
        text: '12V Battery Safety Procedure: Always disconnect the Negative (-) ground battery terminal FIRST using a 10mm socket before loosening the Positive (+) terminal. This prevents accidental short circuits if the wrench touches chassis ground. Reconnect Positive (+) first and Negative (-) last.',
      },
      {
        pageNumber: 2,
        text: 'Multimeter & Charging Specs: A healthy 12V maintenance-free battery reads 12.6V DC resting (engine off). With the engine running, the alternator should charge steadily between 13.8V and 14.4V DC. Test engine bay blade fuses for continuity (under 0.5 Ohms).',
      },
      {
        pageNumber: 3,
        text: 'OBD-II Fault Codes (P0301 & P0171): Plug the OBD-II Scanner into the 16-pin DLC port under the dashboard. Code P0301 indicates Cylinder 1 Misfire—inspect Spark Plug #1 (gap 1.1 mm, torque 20 Nm) and ignition coil #1. Code P0171 indicates System Too Lean (Bank 1)—check the Air Filter Box, intake duct vacuum leaks, and MAF sensor reading.',
      },
    ],
  }),
  makeSeedMaterial({
    id: 'mat-diesel-private',
    title: 'Common Rail Turbo Diesel Injector Manual.pdf',
    unit: 'Unit 1: Diesel Common Rail',
    language: 'en',
    classId: 'cls-diesel-301',
    fileName: 'Diesel_Common_Rail_Manual.pdf',
    uploadedBy: 'inst-1',
    pages: [
      {
        pageNumber: 1,
        text: 'Diesel Common Rail High-Pressure Safety: Common rail diesel systems operate above 1600 bar. Never loosen high-pressure injector lines while the engine is running. Always confirm rail pressure drops to zero before disconnecting piezo diesel injectors.',
      },
    ],
  }),
];

const SEED_QUIZZES: CampusQuiz[] = [
  {
    id: 'quiz-oil-1',
    title: 'Unit 1 Safety & Oil Change Check',
    classId: 'cls-auto-201',
    materialId: 'mat-oil-change',
    status: 'approved',
    createdBy: 'manual',
    createdAt: '2026-12-01T10:00:00.000Z',
    questions: [
      {
        id: 'q1',
        prompt: 'What safety equipment must support the vehicle BEFORE working under the oil pan?',
        promptAm: 'ከዘይት ገንዳው (Oil Pan) ስር ከመሥራትዎ በፊት መኪናውን ምን መደገፍ አለበት?',
        options: [
          'Hydraulic jack only',
          'Rated jack stands on frame rails',
          'Wooden bricks',
          'Nothing if parking brake is on',
        ],
        correctIndex: 1,
        explanation: 'Never rely on a hydraulic jack alone; always support with rated jack stands (p.1).',
        sourceMaterialId: 'mat-oil-change',
        sourcePage: 1,
      },
      {
        id: 'q2',
        prompt: 'What is the drain plug torque specification stated in the service manual?',
        promptAm: 'በሰነዱ ላይ የተጠቀሰው የዘይት ፕላግ መጥበቂያ (Torque) ስንት ነው?',
        options: ['10 Nm', '20 Nm', '35 Nm', '103 Nm'],
        correctIndex: 2,
        explanation: 'Tighten the oil drain plug to 35 Nm with a calibrated torque wrench (p.3).',
        sourceMaterialId: 'mat-oil-change',
        sourcePage: 3,
      },
    ],
  },
];

const SEED_ATTEMPTS: PracticalAttempt[] = [
  {
    id: 'att-seed-1',
    taskId: 'oil_filter_change',
    classId: 'cls-auto-201',
    studentId: 'stud-1',
    studentName: 'Tigist Alemu',
    startedAt: '2026-12-10T09:00:00.000Z',
    completedAt: '2026-12-10T09:08:40.000Z',
    durationSec: 520,
    score: 95,
    maxScore: 100,
    mistakes: 1,
    safetyViolations: 0,
    completedSteps: [
      'oil_open_hood',
      'oil_pan_place',
      'oil_plug_remove',
      'oil_drain_flow',
      'oil_filter_swap',
      'oil_torque_plug',
      'oil_refill_funnel',
      'oil_level_check',
    ],
    status: 'submitted',
    log: [
      {
        id: 's1',
        timestamp: '2026-12-10T09:01:00.000Z',
        stepId: 'oil_open_hood',
        action: 'step_pass',
        toolId: 'inspect_hand',
        partId: 'hood',
        pointsDelta: 10,
        message: 'Step completed: 1. Open Hood & Inspect Lubrication System (+10 pts)',
      },
      {
        id: 's2',
        timestamp: '2026-12-10T09:02:00.000Z',
        stepId: 'oil_pan_place',
        action: 'step_pass',
        toolId: 'drain_pan',
        partId: 'oil_pan',
        pointsDelta: 10,
        message: 'Step completed: 2. Position Drain Pan Under Sump (+10 pts)',
      },
      {
        id: 's3',
        timestamp: '2026-12-10T09:03:10.000Z',
        stepId: 'oil_plug_remove',
        action: 'wrong_tool',
        toolId: 'screwdrivers',
        partId: 'oil_pan',
        pointsDelta: -5,
        message: 'Select Socket Set to loosen the hex oil drain plug safely.',
      },
      {
        id: 's4',
        timestamp: '2026-12-10T09:03:45.000Z',
        stepId: 'oil_plug_remove',
        action: 'step_pass',
        toolId: 'socket_set',
        partId: 'oil_pan',
        pointsDelta: 15,
        message: 'Step completed: 3. Remove Oil Drain Plug (+15 pts)',
      },
      {
        id: 's5',
        timestamp: '2026-12-10T09:04:30.000Z',
        stepId: 'oil_drain_flow',
        action: 'step_pass',
        toolId: 'drain_pan',
        partId: 'oil_pan',
        pointsDelta: 10,
        message: 'Step completed: 4. Drain Simulated Used Oil (+10 pts)',
      },
      {
        id: 's6',
        timestamp: '2026-12-10T09:05:30.000Z',
        stepId: 'oil_filter_swap',
        action: 'step_pass',
        toolId: 'oil_filter_wrench',
        partId: 'oil_filter',
        pointsDelta: 15,
        message: 'Step completed: 5. Remove & Replace Oil Filter (+15 pts)',
      },
      {
        id: 's7',
        timestamp: '2026-12-10T09:06:30.000Z',
        stepId: 'oil_torque_plug',
        action: 'step_pass',
        toolId: 'torque_wrench',
        partId: 'oil_pan',
        pointsDelta: 15,
        message: 'Step completed: 6. Refit Drain Plug (35 Nm — Simulated Spec) (+15 pts)',
      },
      {
        id: 's8',
        timestamp: '2026-12-10T09:07:30.000Z',
        stepId: 'oil_refill_funnel',
        action: 'step_pass',
        toolId: 'funnel',
        partId: 'oil_cap',
        pointsDelta: 15,
        message: 'Step completed: 7. Add Simulated Fresh Oil Using Funnel (+15 pts)',
      },
      {
        id: 's9',
        timestamp: '2026-12-10T09:08:40.000Z',
        stepId: 'oil_level_check',
        action: 'step_pass',
        toolId: 'inspect_hand',
        partId: 'oil_dipstick',
        pointsDelta: 10,
        message: 'Step completed: 8. Check Oil Level & Review Summary (+10 pts)',
      },
    ],
  },
];

interface CampusStoreState {
  currentUser: CampusUser;
  language: CampusLanguage;
  classes: CampusClass[];
  materials: PdfMaterial[];
  quizzes: CampusQuiz[];
  quizAttempts: QuizAttempt[];
  practicalAttempts: PracticalAttempt[];
  lessonsReadByStudent: Record<string, string[]>;
  cachedLessonIds: string[];

  setLanguage: (lang: CampusLanguage) => void;
  switchRole: (role: CampusRole) => void;
  setUser: (user: CampusUser) => void;

  createClass: (name: string, trade?: string) => CampusClass;
  joinClassByCode: (code: string) => { ok: boolean; message: string; classItem?: CampusClass };
  regenerateClassCode: (classId: string) => void;

  addMaterial: (params: {
    title: string;
    unit: string;
    language: CampusLanguage;
    classId: string;
    linkedTaskId?: string;
    fileName: string;
    pages: PdfPageText[];
  }) => PdfMaterial;
  assignMaterialTask: (materialId: string, taskId: string | undefined) => void;
  deleteMaterial: (materialId: string) => void;
  markLessonRead: (materialId: string) => void;

  addQuiz: (params: {
    title: string;
    classId: string;
    materialId: string;
    createdBy: 'manual' | 'ai_suggested';
    status?: 'draft' | 'approved';
    questions: QuizQuestion[];
  }) => CampusQuiz;
  approveQuiz: (quizId: string) => void;
  recordQuizAttempt: (quizId: string, answers: number[]) => QuizAttempt | null;

  recordPracticalAttempt: (attempt: Omit<PracticalAttempt, 'id'>) => PracticalAttempt;
  gradeAttempt: (
    attemptId: string,
    status: 'approved' | 'returned',
    comment: string
  ) => void;

  getAllowedClassIds: () => string[];
  getVisibleMaterials: () => PdfMaterial[];
}

function generateClassCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars[Math.floor(Math.random() * chars.length)];
  }
  return `AFX-${suffix}`;
}

export const useCampusStore = create<CampusStoreState>()(
  persist(
    (set, get) => ({
      currentUser: DEMO_USERS[0],
      language: 'en',
      classes: SEED_CLASSES,
      materials: SEED_MATERIALS,
      quizzes: SEED_QUIZZES,
      quizAttempts: [],
      practicalAttempts: SEED_ATTEMPTS,
      lessonsReadByStudent: { 'stud-1': ['mat-oil-change'] },
      cachedLessonIds: ['mat-oil-change', 'mat-electrical-obd'],

      setLanguage: (language) => set({ language }),
      switchRole: (role) => {
        const match = DEMO_USERS.find((u) => u.role === role) || DEMO_USERS[0];
        set({ currentUser: match });
      },
      setUser: (user) => set({ currentUser: user }),

      createClass: (name, trade = 'automotive') => {
        const user = get().currentUser;
        const created: CampusClass = {
          id: `cls-${Date.now()}`,
          name: name.trim(),
          code: generateClassCode(),
          trade,
          instructorId: user.id,
          instructorName: user.name,
          studentIds: [],
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ classes: [created, ...s.classes] }));
        return created;
      },

      joinClassByCode: (rawCode) => {
        const code = rawCode.trim().toUpperCase();
        const found = get().classes.find((c) => c.code.toUpperCase() === code);
        if (!found) {
          return { ok: false, message: `No class found with code "${code}".` };
        }
        const uid = get().currentUser.id;
        if (found.studentIds.includes(uid)) {
          return { ok: true, message: `Already enrolled in ${found.name}.`, classItem: found };
        }
        set((s) => ({
          classes: s.classes.map((c) =>
            c.id === found.id ? { ...c, studentIds: [...c.studentIds, uid] } : c
          ),
        }));
        return { ok: true, message: `Joined ${found.name}!`, classItem: found };
      },

      regenerateClassCode: (classId) => {
        set((s) => ({
          classes: s.classes.map((c) =>
            c.id === classId ? { ...c, code: generateClassCode() } : c
          ),
        }));
      },

      addMaterial: (params) => {
        const id = `mat-${Date.now()}`;
        const mat: PdfMaterial = {
          id,
          title: params.title.trim(),
          unit: params.unit.trim() || 'General Unit',
          language: params.language,
          classId: params.classId,
          linkedTaskId: params.linkedTaskId || undefined,
          fileName: params.fileName,
          uploadedBy: get().currentUser.id,
          uploadedAt: new Date().toISOString(),
          pageCount: Math.max(1, params.pages.length),
          pages: params.pages,
          chunks: splitPagesIntoChunks({
            materialId: id,
            materialTitle: params.title.trim(),
            classId: params.classId,
            pages: params.pages,
            targetWords: 500,
          }),
        };
        set((s) => ({
          materials: [mat, ...s.materials],
          cachedLessonIds: Array.from(new Set([id, ...s.cachedLessonIds])).slice(0, 12),
        }));
        return mat;
      },

      assignMaterialTask: (materialId, taskId) => {
        set((s) => ({
          materials: s.materials.map((m) =>
            m.id === materialId ? { ...m, linkedTaskId: taskId || undefined } : m
          ),
        }));
      },

      deleteMaterial: (materialId) => {
        set((s) => ({
          materials: s.materials.filter((m) => m.id !== materialId),
          cachedLessonIds: s.cachedLessonIds.filter((id) => id !== materialId),
        }));
      },

      markLessonRead: (materialId) => {
        const uid = get().currentUser.id;
        set((s) => {
          const prev = s.lessonsReadByStudent[uid] || [];
          const next = Array.from(new Set([...prev, materialId]));
          const cached = Array.from(new Set([materialId, ...s.cachedLessonIds])).slice(0, 12);
          return {
            lessonsReadByStudent: { ...s.lessonsReadByStudent, [uid]: next },
            cachedLessonIds: cached,
          };
        });
      },

      addQuiz: (params) => {
        const quiz: CampusQuiz = {
          id: `quiz-${Date.now()}`,
          title: params.title.trim(),
          classId: params.classId,
          materialId: params.materialId,
          status: params.status || 'approved',
          createdBy: params.createdBy,
          questions: params.questions,
          createdAt: new Date().toISOString(),
        };
        set((s) => ({ quizzes: [quiz, ...s.quizzes] }));
        return quiz;
      },

      approveQuiz: (quizId) => {
        set((s) => ({
          quizzes: s.quizzes.map((q) => (q.id === quizId ? { ...q, status: 'approved' } : q)),
        }));
      },

      recordQuizAttempt: (quizId, answers) => {
        const quiz = get().quizzes.find((q) => q.id === quizId);
        if (!quiz) return null;
        const user = get().currentUser;
        let correct = 0;
        quiz.questions.forEach((q, idx) => {
          if (answers[idx] === q.correctIndex) correct += 1;
        });
        const scorePct =
          quiz.questions.length > 0 ? Math.round((correct / quiz.questions.length) * 100) : 0;
        const att: QuizAttempt = {
          id: `qa-${Date.now()}`,
          quizId,
          classId: quiz.classId,
          studentId: user.id,
          studentName: user.name,
          answers,
          scorePct,
          completedAt: new Date().toISOString(),
        };
        set((s) => ({ quizAttempts: [att, ...s.quizAttempts] }));
        return att;
      },

      recordPracticalAttempt: (attemptData) => {
        const created: PracticalAttempt = {
          ...attemptData,
          id: `att-${Date.now()}`,
        };
        set((s) => ({ practicalAttempts: [created, ...s.practicalAttempts] }));
        return created;
      },

      gradeAttempt: (attemptId, status, comment) => {
        set((s) => ({
          practicalAttempts: s.practicalAttempts.map((a) =>
            a.id === attemptId
              ? {
                  ...a,
                  status,
                  instructorComment: comment.trim(),
                  gradedAt: new Date().toISOString(),
                }
              : a
          ),
        }));
      },

      getAllowedClassIds: () => {
        const { currentUser, classes } = get();
        if (currentUser.role === 'admin' || currentUser.role === 'instructor') {
          return classes.map((c) => c.id);
        }
        return classes.filter((c) => c.studentIds.includes(currentUser.id)).map((c) => c.id);
      },

      getVisibleMaterials: () => {
        const allowed = new Set(get().getAllowedClassIds());
        return get().materials.filter((m) => allowed.has(m.classId));
      },
    }),
    {
      name: 'autofix_campus_store_v1',
      version: 1,
    }
  )
);

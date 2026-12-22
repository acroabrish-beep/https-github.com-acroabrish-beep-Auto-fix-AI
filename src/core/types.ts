export type CampusRole = 'student' | 'instructor' | 'admin';
export type CampusLanguage = 'en' | 'am';
export type TutorMode = 'explain' | 'quiz' | 'guide' | 'why_wrong';

export type AutomotiveSystemId =
  | 'exterior'
  | 'interior'
  | 'engine_bay'
  | 'cooling'
  | 'lubrication'
  | 'fuel'
  | 'brakes'
  | 'suspension'
  | 'steering'
  | 'transmission'
  | 'electrical';

export type CampusToolId =
  | 'inspect_hand'
  | 'socket_set'
  | 'torque_wrench'
  | 'screwdrivers'
  | 'multimeter'
  | 'obd_scanner'
  | 'jack_stands'
  | 'drain_pan'
  | 'oil_filter_wrench'
  | 'funnel';

export interface CampusUser {
  id: string;
  name: string;
  email: string;
  role: CampusRole;
}

export interface CampusClass {
  id: string;
  name: string;
  code: string;
  trade: string;
  instructorId: string;
  instructorName: string;
  studentIds: string[];
  createdAt: string;
}

export interface PdfPageText {
  pageNumber: number;
  text: string;
}

export interface PdfChunk {
  id: string;
  materialId: string;
  materialTitle: string;
  classId: string;
  pageNumber: number;
  chunkIndex: number;
  text: string;
  embedding: number[];
}

export interface PdfMaterial {
  id: string;
  title: string;
  unit: string;
  language: CampusLanguage;
  classId: string;
  linkedTaskId?: string;
  fileName: string;
  uploadedBy: string;
  uploadedAt: string;
  pageCount: number;
  pages: PdfPageText[];
  chunks: PdfChunk[];
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  promptAm: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  sourceMaterialId?: string;
  sourcePage?: number;
}

export interface CampusQuiz {
  id: string;
  title: string;
  classId: string;
  materialId: string;
  status: 'draft' | 'approved';
  createdBy: 'manual' | 'ai_suggested';
  questions: QuizQuestion[];
  createdAt: string;
}

export interface QuizAttempt {
  id: string;
  quizId: string;
  classId: string;
  studentId: string;
  studentName: string;
  answers: number[];
  scorePct: number;
  completedAt: string;
}

export interface AutomotivePartDef {
  id: string;
  systemId: AutomotiveSystemId;
  nameEn: string;
  nameAm: string;
  functionEn: string;
  functionAm: string;
  inspectionAdviceEn?: string;
  inspectionAdviceAm?: string;
  safetyNoteEn?: string;
  safetyNoteAm?: string;
  pdfKeywords: string[];
  defaultCamera: 'exterior' | 'interior' | 'engine' | 'under' | 'wheel' | 'rear';
}

export interface CampusToolDef {
  id: CampusToolId;
  nameEn: string;
  nameAm: string;
  descriptionEn: string;
  descriptionAm: string;
}

export interface TaskStepDef {
  id: string;
  titleEn: string;
  titleAm: string;
  instructionEn: string;
  instructionAm: string;
  preconditions: string[];
  requiredTool: CampusToolId;
  targetPart: string;
  isSafetyStep?: boolean;
  points: number;
  penalty: number;
  wrongToolMessageEn: string;
  wrongToolMessageAm: string;
  wrongPartMessageEn: string;
  wrongPartMessageAm: string;
  preconditionMessageEn: string;
  preconditionMessageAm: string;
  hintEn: string;
  hintAm: string;
  requiresJackStands?: boolean;
  linkedPageHint?: number;
}

export interface PracticalTaskDef {
  id: string;
  trade: string;
  titleEn: string;
  titleAm: string;
  summaryEn: string;
  summaryAm: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  estimatedMinutes: number;
  dtcCodes?: string[];
  steps: TaskStepDef[];
}

export interface AttemptLogEntry {
  id: string;
  timestamp: string;
  stepId: string | null;
  action: 'step_pass' | 'wrong_tool' | 'wrong_part' | 'precondition_failed' | 'safety_violation' | 'hint_used';
  toolId: CampusToolId;
  partId: string;
  pointsDelta: number;
  message: string;
}

export interface PracticalAttempt {
  id: string;
  taskId: string;
  classId: string;
  studentId: string;
  studentName: string;
  startedAt: string;
  completedAt?: string;
  durationSec: number;
  score: number;
  maxScore: number;
  mistakes: number;
  safetyViolations: number;
  completedSteps: string[];
  status: 'in_progress' | 'submitted' | 'approved' | 'returned';
  instructorComment?: string;
  gradedAt?: string;
  log: AttemptLogEntry[];
}

export interface RagCitation {
  materialId: string;
  materialTitle: string;
  pageNumber: number;
  excerpt: string;
  score: number;
}

export interface RagResponse {
  answer: string;
  citations: RagCitation[];
  notFound: boolean;
  safetyBlocked: boolean;
  offlineFallback: boolean;
}

export interface TradeModuleManifest {
  id: string;
  nameEn: string;
  nameAm: string;
  parts: AutomotivePartDef[];
  tools: CampusToolDef[];
  tasks: PracticalTaskDef[];
}

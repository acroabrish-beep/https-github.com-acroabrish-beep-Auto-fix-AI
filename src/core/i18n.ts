import type { CampusLanguage } from './types';

export const CAMPUS_STRINGS: Record<string, { en: string; am: string }> = {
  brand: { en: 'AutoFix Campus', am: 'ኦቶፊክስ ካምፓስ' },
  subtitle: {
    en: '3D Automotive Workshop, Instructor Hub & Bilingual AI Tutor',
    am: '3D የመኪና ዎርክሾፕ፣ የአስተማሪ ዳሽቦርድ እና የAI አስተማሪ',
  },
  role_student: { en: 'Student', am: 'ተማሪ' },
  role_instructor: { en: 'Instructor', am: 'አስተማሪ' },
  role_admin: { en: 'Admin', am: 'አስተዳዳሪ' },
  nav_classes: { en: 'Classes', am: 'ክፍሎች' },
  nav_materials: { en: 'Materials', am: 'ትምህርቶች (PDF)' },
  nav_tasks: { en: 'Tasks', am: 'ተግባራት' },
  nav_quizzes: { en: 'Quizzes', am: 'ፈተናዎች' },
  nav_students: { en: 'Students', am: 'ተማሪዎች' },
  nav_grades: { en: 'Grades', am: 'ውጤቶች' },
  open_workshop: { en: 'Open 3D Workshop', am: '3D ዎርክሾፕ ክፈት' },
  open_tutor: { en: 'Open AI Tutor', am: 'AI አስተማሪ ክፈት' },
  join_class: { en: 'Join Class by Code', am: 'በኮድ ክፍል ይቀላቀሉ' },
  create_class: { en: 'Create Class', am: 'ክፍል ፍጠር' },
  upload_pdf: { en: 'Upload Curriculum PDF', am: 'የትምህርት PDF ጫን' },
  assign_task: { en: 'Link to Practical Task', am: 'ከተግባር ጋር አገናኝ' },
  offline_notice: {
    en: 'Offline Mode: Cached lessons and the 3D workshop work offline. AI answers require internet.',
    am: 'ከመስመር ውጭ (Offline): የተቀመጡ ትምህርቶችና 3D ዎርክሾፕ ይሠራሉ፤ AI መልሶች ኢንተርኔት ይፈልጋሉ።',
  },
  not_found_material: {
    en: 'Not found in the uploaded material for your class.',
    am: 'በክፍልዎ በተጫነው ትምህርት ፋይል (Material) ውስጥ አልተገኘም።',
  },
  safety_blocked: {
    en: 'Safety Refusal: I cannot provide unsafe instructions involving high voltage, unsupported jacks, or open fuel/ignition hazards.',
    am: 'የደህንነት ማስጠንቀቂያ: አደገኛ የከፍተኛ ቮልቴጅ፣ ያለ Jack Stand ስራ፣ ወይም የነዳጅ እሳት መመሪያ መስጠት አልችልም።',
  },
  systems: { en: 'Vehicle Systems', am: 'የመኪና ስርዓቶች' },
  tools: { en: 'Workshop Tools', am: 'የዎርክሾፕ መሳሪያዎች' },
  instructions: { en: 'Task Instructions', am: 'የተግባር መመሪያ' },
  tutor_chat: { en: 'AI Tutor (RAG)', am: 'AI አስተማሪ (RAG)' },
  export_csv: { en: 'Export CSV', am: 'CSV አውርድ' },
  export_pdf: { en: 'Print / PDF Report', am: 'PDF ሪፖርት አትም' },
  approve: { en: 'Approve', am: 'አጽድቅ' },
  return_retry: { en: 'Return for Retry', am: 'ለድጋሚ መልስ' },
  submit_attempt: { en: 'Submit to Instructor', am: 'ለአስተማሪ ላክ' },
  hint: { en: 'Hint', am: 'ፍንጭ' },
  points: { en: 'Points', am: 'ነጥብ' },
  mistakes: { en: 'Mistakes', am: 'ስህተቶች' },
  safety_violations: { en: 'Safety Violations', am: 'የደህንነት ጥሰት' },
  mode_explain: { en: 'Explain', am: 'አብራራ' },
  mode_quiz: { en: 'Quiz Me', am: 'ፈትነኝ' },
  mode_guide: { en: 'Step Guide', am: 'ደረጃ በደረጃ' },
  mode_why_wrong: { en: 'Why Wrong?', am: 'ለምን ተሳሳትኩ?' },
  hood: { en: 'Hood', am: 'ኮፈን (Hood)' },
  doors: { en: 'Doors', am: 'በሮች (Doors)' },
  trunk: { en: 'Trunk', am: 'ቦኔት (Trunk)' },
  jack_lift: { en: 'Jack & Stands', am: 'ጃክ እና ስታንድ (Jack)' },
  reset_camera: { en: 'Reset Camera', am: 'ካሜራ መልስ' },
  restart_task: { en: 'Restart Task', am: 'ተግባር እንደገና ጀምር' },
  simulated_obd: {
    en: 'SIMULATED — NOT REAL OBD-II DATA.',
    am: 'ሲሙሌሽን (SIMULATED) — እውነተኛ OBD-II ውሂብ አይደለም።',
  },
  simulation_disclaimer: {
    en: 'Educational browser simulator only. Real vehicle servicing requires OEM service info, rated lifting equipment, PPE, and qualified supervision.',
    am: 'ለትምህርት ብቻ የሚያገለግል ሲሙሌተር። እውነተኛ ጥገና የአምራች መመሪያ (OEM)፣ ደህንነቱ የተጠበቀ መደገፊያ (Jack Stands)፣ PPE እና የባለሙያ ክትትል ይፈልጋል።',
  },
  inspection_advice: { en: 'Inspection Advice', am: 'የምርመራ ምክር' },
  safety_note: { en: 'Safety Note', am: 'የደህንነት ማስታወሻ' },
};

export function ct(key: string, lang: CampusLanguage): string {
  const entry = CAMPUS_STRINGS[key];
  if (!entry) return key;
  return entry[lang] || entry.en;
}

import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Download,
  FileText,
  GraduationCap,
  Printer,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wrench,
} from 'lucide-react';
import { DEMO_USERS, useCampusStore } from '../../core/campusStore';
import { ct } from '../../core/i18n';
import {
  extractPdfPagesDetailed,
  suggestQuizFromMaterial,
  validateCampusUploadFile,
} from '../../core/ragClient';
import {
  aggregateStudentProgress,
  buildProgressCsv,
  computeScorePct,
  downloadCsvFile,
  gradeLabel,
} from '../../core/scoring';
import type { CampusLanguage, CampusRole, PracticalAttempt } from '../../core/types';
import { AUTOMOTIVE_MODULE } from '../../modules/automotive';

type InstructorSection =
  | 'classes'
  | 'materials'
  | 'tasks'
  | 'quizzes'
  | 'students'
  | 'grades';

export const CampusDashboard: React.FC = () => {
  const {
    currentUser,
    language,
    setLanguage,
    switchRole,
    classes,
    materials,
    quizzes,
    quizAttempts,
    practicalAttempts,
    lessonsReadByStudent,
    createClass,
    joinClassByCode,
    regenerateClassCode,
    addMaterial,
    assignMaterialTask,
    deleteMaterial,
    markLessonRead,
    addQuiz,
    approveQuiz,
    recordQuizAttempt,
    gradeAttempt,
    getAllowedClassIds,
  } = useCampusStore();

  const [section, setSection] = useState<InstructorSection>('classes');
  const [statusBanner, setStatusBanner] = useState<string | null>(null);
  const [statusTone, setStatusTone] = useState<'ok' | 'warn' | 'error'>('ok');

  // Create class form
  const [newClassName, setNewClassName] = useState('');

  // Student join code form
  const [joinCode, setJoinCode] = useState('');
  const [selectedQuizId, setSelectedQuizId] = useState<string | null>(null);
  const [quizAnswers, setQuizAnswers] = useState<Record<number, number>>({});

  // PDF upload form
  const [matTitle, setMatTitle] = useState('');
  const [matUnit, setMatUnit] = useState('');
  const [matLang, setMatLang] = useState<CampusLanguage>('en');
  const [matClassId, setMatClassId] = useState(classes[0]?.id || '');
  const [matTaskId, setMatTaskId] = useState('');
  const [matFile, setMatFile] = useState<File | null>(null);
  const [matManualNotes, setMatManualNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  // Quiz builder
  const [quizTitle, setQuizTitle] = useState('');
  const [quizClassId, setQuizClassId] = useState(classes[0]?.id || '');
  const [quizMatId, setQuizMatId] = useState(materials[0]?.id || '');
  const [manualQPrompt, setManualQPrompt] = useState('');
  const [manualQOptA, setManualQOptA] = useState('');
  const [manualQOptB, setManualQOptB] = useState('');
  const [manualQCorrect, setManualQCorrect] = useState(0);
  const [suggestingQuiz, setSuggestingQuiz] = useState(false);

  // Grade replay drawer
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(
    practicalAttempts[0]?.id || null
  );
  const [gradeComment, setGradeComment] = useState('');

  const allowedClassIds = useMemo(() => getAllowedClassIds(), [classes, currentUser]);
  const visibleMaterials = useMemo(
    () => materials.filter((m) => allowedClassIds.includes(m.classId)),
    [materials, allowedClassIds]
  );
  const visibleQuizzes = useMemo(
    () =>
      quizzes.filter(
        (q) =>
          allowedClassIds.includes(q.classId) &&
          (currentUser.role !== 'student' || q.status === 'approved')
      ),
    [quizzes, allowedClassIds, currentUser.role]
  );

  const studentDirectory = useMemo(
    () => DEMO_USERS.filter((u) => u.role === 'student').map((u) => ({ id: u.id, name: u.name })),
    []
  );

  const progressRows = useMemo(
    () =>
      aggregateStudentProgress({
        students: studentDirectory,
        lessonsReadByStudent,
        quizAttempts,
        practicalAttempts,
      }),
    [studentDirectory, lessonsReadByStudent, quizAttempts, practicalAttempts]
  );

  const selectedAttempt: PracticalAttempt | null =
    practicalAttempts.find((a) => a.id === selectedAttemptId) || null;

  const handleCreateClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClassName.trim()) return;
    const c = createClass(newClassName);
    setNewClassName('');
    setMatClassId(c.id);
    setQuizClassId(c.id);
    setStatusBanner(`Created class "${c.name}" with invite code ${c.code}.`);
  };

  const handleJoinClass = (e: React.FormEvent) => {
    e.preventDefault();
    if (!joinCode.trim()) return;
    const res = joinClassByCode(joinCode);
    setStatusBanner(res.message);
    if (res.ok) setJoinCode('');
  };

  const handleUploadMaterial = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!matTitle.trim() || !matClassId) return;

    let pages: Array<{ pageNumber: number; text: string }> = [];
    let usedFallbackNotice = false;

    if (matFile) {
      const validation = validateCampusUploadFile(matFile);
      if (!validation.ok) {
        setStatusTone('error');
        setStatusBanner(validation.error);
        return;
      }
      setUploading(true);
      const result = await extractPdfPagesDetailed(matFile);
      if (result.error) {
        setUploading(false);
        setStatusTone('error');
        setStatusBanner(result.error);
        return;
      }
      pages = result.pages;
      usedFallbackNotice = result.usedFallbackNotice;
    } else if (matManualNotes.trim()) {
      setUploading(true);
      pages = matManualNotes
        .split(/\n{2,}/)
        .map((t, i) => ({ pageNumber: i + 1, text: t.trim() }))
        .filter((p) => p.text.length > 0);
    }

    if (pages.length === 0) {
      setUploading(false);
      setStatusTone('error');
      setStatusBanner('Please attach a valid PDF/text file (≤10 MB) or enter lesson notes to index.');
      return;
    }

    const created = addMaterial({
      title: matTitle.trim(),
      unit: matUnit.trim() || 'Unit 1',
      language: matLang,
      classId: matClassId,
      linkedTaskId: matTaskId || undefined,
      fileName: matFile?.name || `${matTitle.trim().replace(/\s+/g, '_')}.txt`,
      pages,
    });
    setUploading(false);
    setMatTitle('');
    setMatUnit('');
    setMatFile(null);
    setMatManualNotes('');
    if (usedFallbackNotice) {
      setStatusTone('warn');
      setStatusBanner(
        `Saved "${created.title}", but automatic text extraction returned no text (likely a scanned PDF or offline mode). Paste notes manually or configure GEMINI_API_KEY on the server.`
      );
    } else {
      setStatusTone('ok');
      setStatusBanner(
        `Uploaded "${created.title}" (${created.pageCount} pages, ${created.chunks.length} indexed RAG chunks).`
      );
    }
  };

  const handleAiSuggestQuiz = async () => {
    const mat = materials.find((m) => m.id === quizMatId);
    if (!mat) return;
    setSuggestingQuiz(true);
    const questions = await suggestQuizFromMaterial(mat);
    addQuiz({
      title: `AI Draft: ${mat.title}`,
      classId: mat.classId,
      materialId: mat.id,
      createdBy: 'ai_suggested',
      status: 'draft',
      questions,
    });
    setSuggestingQuiz(false);
    setStatusBanner('AI-suggested quiz draft created. Review and click Approve to publish to students.');
  };

  const handleManualQuizCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quizTitle.trim() || !manualQPrompt.trim() || !manualQOptA.trim() || !manualQOptB.trim()) return;
    addQuiz({
      title: quizTitle.trim(),
      classId: quizClassId || classes[0].id,
      materialId: quizMatId || materials[0]?.id || '',
      createdBy: 'manual',
      status: 'approved',
      questions: [
        {
          id: `mq-${Date.now()}`,
          prompt: manualQPrompt.trim(),
          promptAm: manualQPrompt.trim(),
          options: [manualQOptA.trim(), manualQOptB.trim(), 'Skip safety step', 'Ignore specification'],
          correctIndex: manualQCorrect,
          explanation: 'Created manually by instructor.',
          sourceMaterialId: quizMatId,
          sourcePage: 1,
        },
      ],
    });
    setQuizTitle('');
    setManualQPrompt('');
    setManualQOptA('');
    setManualQOptB('');
    setStatusBanner('Manual quiz created and published.');
  };

  const handleExportCsv = () => {
    const csv = buildProgressCsv(progressRows);
    downloadCsvFile('autofix-campus-progress.csv', csv);
    setStatusBanner('Exported student progress CSV.');
  };

  const handlePrintPdf = () => {
    window.print();
  };

  const handleCopyCode = (code: string) => {
    if (!navigator.clipboard?.writeText) {
      setStatusTone('warn');
      setStatusBanner(`Invite code: ${code} (clipboard unavailable in this browser context)`);
      return;
    }
    navigator.clipboard
      .writeText(code)
      .then(() => {
        setStatusTone('ok');
        setStatusBanner(`Copied invite code: ${code}`);
      })
      .catch(() => {
        setStatusTone('warn');
        setStatusBanner(`Invite code: ${code} (copy manually)`);
      });
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#0a0f18] text-slate-100">
      {/* Top Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0f1623] px-4 py-3 print:hidden">
        <div>
          <h1 className="text-base font-bold text-sky-400">{ct('brand', language)}</h1>
          <p className="text-xs text-slate-400">{ct('subtitle', language)}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Role Switcher (Demo Role Preview) */}
          <div className="flex items-center gap-1.5">
            <span className="hidden rounded border border-amber-500/30 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-200 sm:inline">
              Demo Role Preview
            </span>
            <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
              {(['instructor', 'student', 'admin'] as CampusRole[]).map((role) => (
                <button
                  key={role}
                  type="button"
                  aria-pressed={currentUser.role === role}
                  onClick={() => switchRole(role)}
                  className={`rounded px-2.5 py-1 font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    currentUser.role === role
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {ct(`role_${role}`, language)}
                </button>
              ))}
            </div>
          </div>

          {/* Language Switch */}
          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded px-2 py-1 font-semibold ${
                language === 'en' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('am')}
              className={`rounded px-2 py-1 font-semibold ${
                language === 'am' ? 'bg-emerald-600 text-white' : 'text-slate-400'
              }`}
            >
              አማርኛ
            </button>
          </div>

          <Link
            to="/campus/workshop"
            className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>{ct('open_workshop', language)}</span>
          </Link>
          <Link
            to="/campus/tutor"
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3 py-1.5 text-xs font-bold text-sky-200 hover:bg-sky-500/25"
          >
            <Bot className="h-3.5 w-3.5" />
            <span>{ct('open_tutor', language)}</span>
          </Link>
          <Link
            to="/workshop"
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-300 hover:text-white"
          >
            Vitz 3D
          </Link>
        </div>
      </header>

      {statusBanner && (
        <div
          role={statusTone === 'error' ? 'alert' : 'status'}
          className={`flex items-center justify-between border-b px-4 py-2 text-xs print:hidden ${
            statusTone === 'error'
              ? 'border-rose-500/40 bg-rose-950/70 text-rose-100'
              : statusTone === 'warn'
              ? 'border-amber-500/40 bg-amber-950/60 text-amber-100'
              : 'border-emerald-500/30 bg-emerald-950/60 text-emerald-200'
          }`}
        >
          <span>{statusBanner}</span>
          <button
            type="button"
            onClick={() => {
              setStatusBanner(null);
              setStatusTone('ok');
            }}
            aria-label="Dismiss notification"
            className="ml-3 rounded px-1.5 py-0.5 opacity-80 hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            ✕
          </button>
        </div>
      )}

      {/* STUDENT VIEW (Class-Isolated) */}
      {currentUser.role === 'student' ? (
        <main className="mx-auto w-full max-w-6xl space-y-6 p-4 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-[#0f1623] p-4">
            <div>
              <h2 className="text-lg font-bold text-white">{currentUser.name}</h2>
              <p className="text-xs text-slate-400">
                Enrolled in {allowedClassIds.length} class(es). You ONLY see your class PDFs and quizzes.
              </p>
            </div>
            <form onSubmit={handleJoinClass} className="flex gap-2">
              <input
                type="text"
                value={joinCode}
                onChange={(e) => setJoinCode(e.target.value)}
                placeholder="Class Code (e.g. AUTO-201)"
                className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
              >
                {ct('join_class', language)}
              </button>
            </form>
          </div>

          {/* Class Materials (Offline Cached) */}
          <section>
            <h3 className="mb-3 text-sm font-bold text-sky-400">
              {ct('nav_materials', language)} ({visibleMaterials.length})
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {visibleMaterials.map((mat) => (
                <div key={mat.id} className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-white">{mat.title}</div>
                      <div className="text-xs text-slate-400">
                        {mat.unit} • {mat.pageCount} pages • Cached Offline
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        markLessonRead(mat.id);
                        setStatusBanner(`Marked "${mat.title}" as read & cached offline.`);
                      }}
                      className="rounded border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 text-[11px] font-semibold text-emerald-200"
                    >
                      Mark Read
                    </button>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs text-slate-300">
                    {mat.pages[0]?.text}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      to="/campus/tutor"
                      className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-xs font-semibold text-sky-200"
                    >
                      Ask AI Tutor
                    </Link>
                    <Link
                      to={`/campus/workshop/${mat.linkedTaskId || 'oil_filter_change'}`}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Practice in 3D Workshop
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Quizzes */}
          <section>
            <h3 className="mb-3 text-sm font-bold text-sky-400">
              {ct('nav_quizzes', language)} ({visibleQuizzes.length})
            </h3>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {visibleQuizzes.map((quiz) => (
                <div key={quiz.id} className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
                  <div className="text-sm font-bold text-white">{quiz.title}</div>
                  <div className="text-xs text-slate-400">{quiz.questions.length} questions</div>
                  {selectedQuizId === quiz.id ? (
                    <div className="mt-3 space-y-3">
                      {quiz.questions.map((q, qi) => (
                        <div key={q.id} className="rounded-lg bg-slate-900 p-2.5 text-xs">
                          <div className="font-semibold text-white">
                            {qi + 1}. {language === 'am' ? q.promptAm : q.prompt}
                          </div>
                          <div className="mt-2 space-y-1">
                            {q.options.map((opt, oi) => (
                              <label key={oi} className="flex cursor-pointer items-center gap-2 text-slate-300">
                                <input
                                  type="radio"
                                  name={`quiz-${quiz.id}-${qi}`}
                                  checked={quizAnswers[qi] === oi}
                                  onChange={() =>
                                    setQuizAnswers((prev) => ({ ...prev, [qi]: oi }))
                                  }
                                />
                                <span>{opt}</span>
                              </label>
                            ))}
                          </div>
                        </div>
                      ))}
                      <button
                        type="button"
                        onClick={() => {
                          const ansArr = quiz.questions.map((_, idx) => quizAnswers[idx] ?? -1);
                          const res = recordQuizAttempt(quiz.id, ansArr);
                          if (res) {
                            setStatusBanner(`Quiz submitted! Score: ${res.scorePct}%`);
                          }
                          setSelectedQuizId(null);
                          setQuizAnswers({});
                        }}
                        className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                      >
                        Submit Quiz
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedQuizId(quiz.id);
                        setQuizAnswers({});
                      }}
                      className="mt-2 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Take Quiz
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </main>
      ) : (
        /* INSTRUCTOR & ADMIN SIDEBAR DASHBOARD */
        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav className="flex w-full shrink-0 gap-1 overflow-x-auto border-b border-slate-800 bg-[#0d1421] p-3 md:w-56 md:flex-col md:border-b-0 md:border-r print:hidden">
            {(
              [
                { id: 'classes', label: ct('nav_classes', language), icon: GraduationCap },
                { id: 'materials', label: ct('nav_materials', language), icon: FileText },
                { id: 'tasks', label: ct('nav_tasks', language), icon: Wrench },
                { id: 'quizzes', label: ct('nav_quizzes', language), icon: Sparkles },
                { id: 'students', label: ct('nav_students', language), icon: Users },
                { id: 'grades', label: ct('nav_grades', language), icon: ClipboardCheck },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
                    section === item.id
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <main className="min-w-0 flex-1 overflow-y-auto p-4 sm:p-6">
            {/* CLASSES */}
            {section === 'classes' && (
              <div className="space-y-4">
                <form
                  onSubmit={handleCreateClass}
                  className="flex flex-wrap gap-2 rounded-2xl border border-slate-800 bg-[#0f1623] p-4"
                >
                  <input
                    type="text"
                    value={newClassName}
                    onChange={(e) => setNewClassName(e.target.value)}
                    placeholder="New Class Name (e.g. Automotive Electrical L2)"
                    className="min-w-[220px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    className="rounded-lg bg-sky-600 px-4 py-2 text-xs font-bold text-white hover:bg-sky-500"
                  >
                    {ct('create_class', language)}
                  </button>
                </form>

                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  {classes.map((cls) => (
                    <div key={cls.id} className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
                      <div className="text-sm font-bold text-white">{cls.name}</div>
                      <div className="mt-1 text-xs text-slate-400">
                        Students: {cls.studentIds.length} • Trade: {cls.trade}
                      </div>
                      <div className="mt-3 flex items-center gap-2">
                        <span className="rounded bg-slate-900 px-2.5 py-1 font-mono text-xs font-bold text-sky-400">
                          {cls.code}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleCopyCode(cls.code)}
                          className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                          title="Copy invite code"
                        >
                          <Copy className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => regenerateClassCode(cls.id)}
                          className="rounded border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:text-white"
                          title="Regenerate code"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MATERIALS (PDF UPLOAD + RAG CHUNKS) */}
            {section === 'materials' && (
              <div className="space-y-5">
                <form
                  onSubmit={handleUploadMaterial}
                  className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-800 bg-[#0f1623] p-4 md:grid-cols-2"
                >
                  <div className="md:col-span-2 text-sm font-bold text-sky-400">
                    {ct('upload_pdf', language)} (Extracts Pages → 500-word Chunks → RAG Embeddings)
                  </div>
                  <input
                    required
                    value={matTitle}
                    onChange={(e) => setMatTitle(e.target.value)}
                    placeholder="Title (e.g. Brake System Service Guide)"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={matUnit}
                    onChange={(e) => setMatUnit(e.target.value)}
                    placeholder="Unit / Module (e.g. Unit 3: Brakes)"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={matClassId}
                    onChange={(e) => setMatClassId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        Class: {c.name} ({c.code})
                      </option>
                    ))}
                  </select>
                  <select
                    value={matLang}
                    onChange={(e) => setMatLang(e.target.value as CampusLanguage)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value="en">Language: English</option>
                    <option value="am">Language: አማርኛ (Amharic)</option>
                  </select>
                  <select
                    value={matTaskId}
                    onChange={(e) => setMatTaskId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value="">{ct('assign_task', language)} (Optional)</option>
                    {AUTOMOTIVE_MODULE.tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.titleEn}
                      </option>
                    ))}
                  </select>
                  <input
                    type="file"
                    accept=".pdf,.txt,.md,.csv,.docx,.pptx"
                    onChange={(e) => {
                      const picked = e.target.files?.[0] || null;
                      if (picked) {
                        const check = validateCampusUploadFile(picked);
                        if (!check.ok) {
                          setMatFile(null);
                          e.target.value = '';
                          setStatusTone('error');
                          setStatusBanner(check.error);
                          return;
                        }
                      }
                      setMatFile(picked);
                    }}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-slate-300 file:mr-3 file:rounded file:border-0 file:bg-sky-600 file:px-2 file:py-1 file:text-xs file:text-white"
                  />
                  <textarea
                    value={matManualNotes}
                    onChange={(e) => setMatManualNotes(e.target.value)}
                    placeholder="Optional text fallback (blank line splits pages) if testing without a PDF file..."
                    className="min-h-[64px] rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white md:col-span-2"
                  />
                  <button
                    type="submit"
                    disabled={uploading}
                    className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 md:col-span-2"
                  >
                    <Upload className="h-4 w-4" />
                    <span>{uploading ? 'Extracting & Embedding...' : 'Upload, Chunk & Index for RAG'}</span>
                  </button>
                </form>

                <div className="space-y-2">
                  {materials.map((m) => (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-[#0f1623] p-3"
                    >
                      <div>
                        <div className="flex items-center gap-2 text-sm font-bold text-white">
                          <BookOpen className="h-4 w-4 text-sky-400" />
                          <span>{m.title}</span>
                        </div>
                        <div className="text-xs text-slate-400">
                          {m.unit} • {m.pageCount} pages • {m.chunks.length} RAG chunks •{' '}
                          {classes.find((c) => c.id === m.classId)?.code || m.classId}
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <select
                          value={m.linkedTaskId || ''}
                          onChange={(e) => assignMaterialTask(m.id, e.target.value || undefined)}
                          className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-200"
                        >
                          <option value="">No Linked Task</option>
                          {AUTOMOTIVE_MODULE.tasks.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.titleEn}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => deleteMaterial(m.id)}
                          className="rounded border border-rose-500/40 bg-rose-950/50 p-1.5 text-rose-300"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* TASKS */}
            {section === 'tasks' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {AUTOMOTIVE_MODULE.tasks.map((task) => {
                  const linked = materials.filter((m) => m.linkedTaskId === task.id);
                  return (
                    <div key={task.id} className="rounded-xl border border-slate-800 bg-[#0f1623] p-4">
                      <div className="text-sm font-bold text-white">
                        {language === 'am' ? task.titleAm : task.titleEn}
                      </div>
                      <p className="mt-1 text-xs text-slate-400">
                        {language === 'am' ? task.summaryAm : task.summaryEn}
                      </p>
                      <div className="mt-2 text-[11px] text-sky-300">
                        {task.steps.length} JSON steps • {task.difficulty} • Linked PDFs:{' '}
                        {linked.length > 0 ? linked.map((l) => l.title).join(', ') : 'None'}
                      </div>
                      <Link
                        to={`/campus/workshop/${task.id}`}
                        className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-sky-500"
                      >
                        <Wrench className="h-3.5 w-3.5" />
                        <span>Launch Task in 3D</span>
                      </Link>
                    </div>
                  );
                })}
              </div>
            )}

            {/* QUIZZES */}
            {section === 'quizzes' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-slate-800 bg-[#0f1623] p-4">
                  <select
                    value={quizMatId}
                    onChange={(e) => setQuizMatId(e.target.value)}
                    className="min-w-[220px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {materials.map((m) => (
                      <option key={m.id} value={m.id}>
                        Source PDF: {m.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={suggestingQuiz}
                    onClick={() => void handleAiSuggestQuiz()}
                    className="flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-500"
                  >
                    <Sparkles className="h-4 w-4" />
                    <span>{suggestingQuiz ? 'Generating Draft...' : 'AI-Suggest Quiz from PDF'}</span>
                  </button>
                </div>

                <form
                  onSubmit={handleManualQuizCreate}
                  className="grid grid-cols-1 gap-2 rounded-2xl border border-slate-800 bg-[#0f1623] p-4 md:grid-cols-2"
                >
                  <div className="md:col-span-2 text-xs font-bold text-slate-300">
                    Manual Quiz Question Creator
                  </div>
                  <input
                    value={quizTitle}
                    onChange={(e) => setQuizTitle(e.target.value)}
                    placeholder="Quiz Title"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={quizClassId}
                    onChange={(e) => setQuizClassId(e.target.value)}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={manualQPrompt}
                    onChange={(e) => setManualQPrompt(e.target.value)}
                    placeholder="Question Prompt"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white md:col-span-2"
                  />
                  <input
                    value={manualQOptA}
                    onChange={(e) => setManualQOptA(e.target.value)}
                    placeholder="Option A"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <input
                    value={manualQOptB}
                    onChange={(e) => setManualQOptB(e.target.value)}
                    placeholder="Option B"
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  />
                  <select
                    value={manualQCorrect}
                    onChange={(e) => setManualQCorrect(Number(e.target.value))}
                    className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                  >
                    <option value={0}>Correct Answer: Option A</option>
                    <option value={1}>Correct Answer: Option B</option>
                  </select>
                  <button
                    type="submit"
                    className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-bold text-white"
                  >
                    Publish Manual Quiz
                  </button>
                </form>

                <div className="space-y-2">
                  {quizzes.map((q) => (
                    <div
                      key={q.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0f1623] p-3"
                    >
                      <div>
                        <div className="text-sm font-bold text-white">{q.title}</div>
                        <div className="text-xs text-slate-400">
                          {q.questions.length} questions • {q.createdBy} • Status: {q.status}
                        </div>
                      </div>
                      {q.status === 'draft' && (
                        <button
                          type="button"
                          onClick={() => approveQuiz(q.id)}
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
                        >
                          {ct('approve', language)}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* STUDENTS PROGRESS TABLE */}
            {section === 'students' && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
                  <h2 className="text-sm font-bold text-white">Student Progress Matrix</h2>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>{ct('export_csv', language)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintPdf}
                      className="flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-bold text-slate-200"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>{ct('export_pdf', language)}</span>
                    </button>
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border border-slate-800 bg-[#0f1623]">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-slate-800 bg-slate-900 text-slate-400">
                      <tr>
                        <th className="p-3">Student</th>
                        <th className="p-3">Lessons Read</th>
                        <th className="p-3">Quiz Avg</th>
                        <th className="p-3">Tasks Done</th>
                        <th className="p-3">Mistakes</th>
                        <th className="p-3">Safety Violations</th>
                        <th className="p-3">Time (min)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800">
                      {progressRows.map((row) => (
                        <tr key={row.studentId}>
                          <td className="p-3 font-semibold text-white">{row.studentName}</td>
                          <td className="p-3">{row.lessonsRead}</td>
                          <td className="p-3">{row.quizAvgPct}%</td>
                          <td className="p-3">{row.tasksCompleted}</td>
                          <td className="p-3 text-amber-300">{row.mistakes}</td>
                          <td className="p-3 text-rose-300">{row.safetyViolations}</td>
                          <td className="p-3">{row.timeSpentMin}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* GRADES & STEP-LOG REPLAY */}
            {section === 'grades' && (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="space-y-2 lg:col-span-5">
                  <div className="flex justify-between">
                    <h2 className="text-sm font-bold text-white">Practical Attempts</h2>
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="text-xs text-sky-400 hover:underline print:hidden"
                    >
                      CSV Export
                    </button>
                  </div>
                  {practicalAttempts.map((att) => {
                    const pct = computeScorePct(att.score, att.maxScore);
                    return (
                      <button
                        key={att.id}
                        type="button"
                        onClick={() => {
                          setSelectedAttemptId(att.id);
                          setGradeComment(att.instructorComment || '');
                        }}
                        className={`w-full rounded-xl border p-3 text-left transition-colors ${
                          selectedAttemptId === att.id
                            ? 'border-sky-400 bg-sky-600/15'
                            : 'border-slate-800 bg-[#0f1623] hover:border-slate-600'
                        }`}
                      >
                        <div className="flex items-center justify-between text-xs font-bold text-white">
                          <span>{att.studentName}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] ${
                              att.status === 'approved'
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : att.status === 'returned'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-sky-500/20 text-sky-300'
                            }`}
                          >
                            {att.status.toUpperCase()}
                          </span>
                        </div>
                        <div className="mt-1 text-[11px] text-slate-400">
                          {att.taskId} • {att.score}/{att.maxScore} ({pct}%) • Mistakes: {att.mistakes} • Safety: {att.safetyViolations}
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="lg:col-span-7">
                  {selectedAttempt ? (
                    <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-4">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-sm font-bold text-white">
                            Attempt Replay: {selectedAttempt.studentName}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {gradeLabel(computeScorePct(selectedAttempt.score, selectedAttempt.maxScore))}
                          </p>
                        </div>
                        <div className="font-mono text-xs text-emerald-300">
                          {selectedAttempt.score}/{selectedAttempt.maxScore} pts
                        </div>
                      </div>

                      <div className="mt-3 max-h-64 space-y-1.5 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950 p-3 text-xs">
                        {selectedAttempt.log.map((entry) => (
                          <div
                            key={entry.id}
                            className={`rounded px-2.5 py-1.5 ${
                              entry.action === 'step_pass'
                                ? 'bg-emerald-950/50 text-emerald-200'
                                : entry.action === 'safety_violation'
                                ? 'bg-rose-950/70 text-rose-200'
                                : 'bg-amber-950/60 text-amber-200'
                            }`}
                          >
                            <div className="flex justify-between font-mono text-[10px] opacity-80">
                              <span>{entry.action.toUpperCase()} • Tool: {entry.toolId} • Part: {entry.partId}</span>
                              <span>{entry.pointsDelta > 0 ? `+${entry.pointsDelta}` : entry.pointsDelta} pts</span>
                            </div>
                            <div className="mt-0.5">{entry.message}</div>
                          </div>
                        ))}
                      </div>

                      <div className="mt-3 space-y-2 print:hidden">
                        <textarea
                          value={gradeComment}
                          onChange={(e) => setGradeComment(e.target.value)}
                          placeholder="Instructor feedback comment..."
                          className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              gradeAttempt(selectedAttempt.id, 'approved', gradeComment);
                              setStatusBanner(`Approved ${selectedAttempt.studentName}'s attempt.`);
                            }}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            <span>{ct('approve', language)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              gradeAttempt(selectedAttempt.id, 'returned', gradeComment);
                              setStatusBanner(`Returned ${selectedAttempt.studentName}'s attempt for retry.`);
                            }}
                            className="flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-amber-600 px-3 py-2 text-xs font-bold text-white"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span>{ct('return_retry', language)}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-slate-800 bg-[#0f1623] p-6 text-center text-xs text-slate-400">
                      Select an attempt to replay its step log and grade it.
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>
      )}
    </div>
  );
};

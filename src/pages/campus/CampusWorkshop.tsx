import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Bot,
  Camera,
  CheckCircle2,
  DoorOpen,
  HelpCircle,
  RotateCcw,
  Send,
  ShieldAlert,
  WifiOff,
  Wrench,
} from 'lucide-react';
import { useCampusStore } from '../../core/campusStore';
import { ct } from '../../core/i18n';
import { askCampusRagTutor } from '../../core/ragClient';
import {
  applyTaskAction,
  createInitialTaskState,
  type TaskMachineState,
} from '../../core/stateMachine';
import type {
  AutomotiveSystemId,
  CampusToolId,
  RagCitation,
  TutorMode,
} from '../../core/types';
import { AUTOMOTIVE_MODULE } from '../../modules/automotive';
import { AUTOMOTIVE_SYSTEMS } from '../../modules/automotive/parts';
import {
  CampusCarScene,
  type CampusCameraPreset,
} from '../../workshop/campus/CampusCarScene';

interface ChatMsg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: RagCitation[];
  notFound?: boolean;
  safetyBlocked?: boolean;
}

interface PersistedWorkshopTask {
  machine: TaskMachineState;
  hoodOpen: boolean;
  jackedUp: boolean;
}

function getTaskStorageKey(userId: string, taskId: string): string {
  return `autofix_campus_task_v1:${userId}:${taskId}`;
}

function loadPersistedTask(
  userId: string,
  task: typeof AUTOMOTIVE_MODULE.tasks[number]
): PersistedWorkshopTask | null {
  try {
    const raw = window.localStorage.getItem(getTaskStorageKey(userId, task.id));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedWorkshopTask>;
    if (
      !parsed ||
      !parsed.machine ||
      parsed.machine.taskId !== task.id ||
      !Array.isArray(parsed.machine.completedStepIds) ||
      !Array.isArray(parsed.machine.log)
    ) {
      return null;
    }
    const maxScore = task.steps.reduce((sum, s) => sum + s.points, 0);
    return {
      machine: {
        ...createInitialTaskState(task),
        ...parsed.machine,
        maxScore,
        currentStepIndex: Math.min(
          Math.max(0, parsed.machine.currentStepIndex ?? 0),
          Math.max(0, task.steps.length - 1)
        ),
      },
      hoodOpen: typeof parsed.hoodOpen === 'boolean' ? parsed.hoodOpen : true,
      jackedUp: typeof parsed.jackedUp === 'boolean' ? parsed.jackedUp : false,
    };
  } catch {
    return null;
  }
}

function savePersistedTask(
  userId: string,
  taskId: string,
  snapshot: PersistedWorkshopTask
): void {
  try {
    window.localStorage.setItem(
      getTaskStorageKey(userId, taskId),
      JSON.stringify(snapshot)
    );
  } catch {
    // Storage quota or privacy mode; keep running in memory
  }
}

function clearPersistedTask(userId: string, taskId: string): void {
  try {
    window.localStorage.removeItem(getTaskStorageKey(userId, taskId));
  } catch {
    // Ignore storage clear errors
  }
}

const CAMERA_BUTTONS: Array<{ id: CampusCameraPreset; labelEn: string; labelAm: string }> = [
  { id: 'exterior', labelEn: 'Exterior', labelAm: 'ውጫዊ' },
  { id: 'engine', labelEn: 'Engine Bay', labelAm: 'ሞተር' },
  { id: 'under', labelEn: 'Underbody', labelAm: 'ከስር' },
  { id: 'interior', labelEn: 'Interior', labelAm: 'ውስጥ' },
  { id: 'wheel', labelEn: 'Brakes', labelAm: 'ፍሬን' },
];

export const CampusWorkshop: React.FC = () => {
  const { taskId: routeTaskId } = useParams<{ taskId?: string }>();
  const [searchParams] = useSearchParams();
  const initialTaskId =
    routeTaskId ||
    searchParams.get('taskId') ||
    AUTOMOTIVE_MODULE.tasks[0].id;

  const {
    currentUser,
    language,
    setLanguage,
    classes,
    materials,
    getAllowedClassIds,
    recordPracticalAttempt,
    markLessonRead,
  } = useCampusStore();

  const [activeTaskId, setActiveTaskId] = useState(
    AUTOMOTIVE_MODULE.tasks.some((t) => t.id === initialTaskId)
      ? initialTaskId
      : AUTOMOTIVE_MODULE.tasks[0].id
  );
  const activeTask = useMemo(
    () =>
      AUTOMOTIVE_MODULE.tasks.find((t) => t.id === activeTaskId) ||
      AUTOMOTIVE_MODULE.tasks[0],
    [activeTaskId]
  );

  const [machine, setMachine] = useState<TaskMachineState>(() => {
    const saved = loadPersistedTask(currentUser.id, activeTask);
    return saved ? saved.machine : createInitialTaskState(activeTask);
  });
  const [selectedTool, setSelectedTool] = useState<CampusToolId>('inspect_hand');
  const [selectedPartId, setSelectedPartId] = useState<string | null>(null);
  const [hoveredPartId, setHoveredPartId] = useState<string | null>(null);
  const [activeSystemId, setActiveSystemId] = useState<AutomotiveSystemId | null>(null);
  const [hoodOpen, setHoodOpen] = useState(() => {
    const saved = loadPersistedTask(currentUser.id, activeTask);
    return saved ? saved.hoodOpen : true;
  });
  const [doorsOpen, setDoorsOpen] = useState(false);
  const [trunkOpen, setTrunkOpen] = useState(false);
  const [jackedUp, setJackedUp] = useState(() => {
    const saved = loadPersistedTask(currentUser.id, activeTask);
    return saved ? saved.jackedUp : false;
  });
  const [webglError, setWebglError] = useState<string | null>(null);
  const [hintShown, setHintShown] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);
  const [mobilePanel, setMobilePanel] = useState<'none' | 'left' | 'right'>('none');
  const [isOffline, setIsOffline] = useState(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  // Right-panel Tutor Chat
  const [tutorMode, setTutorMode] = useState<TutorMode>('guide');
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const [chatMessages, setChatMessages] = useState<ChatMsg[]>([
    {
      id: 'init',
      role: 'assistant',
      text:
        language === 'am'
          ? 'ከክፍልዎ የተጫኑ PDF ፋይሎችን ብቻ መሠረት አድርጌ በአማርኛ ወይም በእንግሊዝኛ እመራዎታለሁ።'
          : 'I coach strictly from your class PDFs in English or Amharic, citing the exact PDF name and page.',
    },
  ]);

  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CampusCarScene | null>(null);
  const toolRef = useRef(selectedTool);
  const taskRef = useRef(activeTask);
  const machineRef = useRef(machine);
  const langRef = useRef(language);
  const jackedRef = useRef(jackedUp);

  useEffect(() => {
    toolRef.current = selectedTool;
  }, [selectedTool]);
  useEffect(() => {
    taskRef.current = activeTask;
  }, [activeTask]);
  useEffect(() => {
    machineRef.current = machine;
  }, [machine]);
  useEffect(() => {
    langRef.current = language;
  }, [language]);
  useEffect(() => {
    jackedRef.current = jackedUp;
  }, [jackedUp]);

  // Persist active task progress across page refresh
  useEffect(() => {
    savePersistedTask(currentUser.id, activeTask.id, {
      machine,
      hoodOpen,
      jackedUp,
    });
  }, [currentUser.id, activeTask.id, machine, hoodOpen, jackedUp]);

  useEffect(() => {
    const onOnline = () => setIsOffline(false);
    const onOffline = () => setIsOffline(true);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const allowedClassIds = useMemo(() => getAllowedClassIds(), [classes, currentUser]);
  const linkedMaterial = useMemo(
    () =>
      materials.find(
        (m) => allowedClassIds.includes(m.classId) && m.linkedTaskId === activeTask.id
      ) || null,
    [materials, allowedClassIds, activeTask.id]
  );

  const selectedPart = useMemo(
    () => AUTOMOTIVE_MODULE.parts.find((p) => p.id === selectedPartId) || null,
    [selectedPartId]
  );
  const hoveredPart = useMemo(
    () => AUTOMOTIVE_MODULE.parts.find((p) => p.id === hoveredPartId) || null,
    [hoveredPartId]
  );

  const currentStep = activeTask.steps[machine.currentStepIndex] || null;

  // Match clicked part to best PDF page inside student's allowed class PDFs
  const linkedPartPage = useMemo(() => {
    if (!selectedPart) return null;
    const allowedSet = new Set(allowedClassIds);
    const scoped = materials.filter((m) => allowedSet.has(m.classId));
    for (const mat of scoped) {
      for (const page of mat.pages) {
        const lower = page.text.toLowerCase();
        if (selectedPart.pdfKeywords.some((kw) => lower.includes(kw.toLowerCase()))) {
          return { material: mat, page };
        }
      }
    }
    return null;
  }, [selectedPart, materials, allowedClassIds]);

  const handlePartAction = useCallback((partId: string) => {
    setSelectedPartId(partId);
    const tool = toolRef.current;
    const task = taskRef.current;
    const current = machineRef.current;
    const lang = langRef.current;
    const activeStep = task.steps[current.currentStepIndex];

    if (partId === 'hood') {
      if (activeStep?.id === 'oil_open_hood' && !current.completed) {
        setHoodOpen(true);
      } else {
        setHoodOpen((v) => !v);
      }
    }
    if (partId === 'door_fl' || partId === 'door_fr') setDoorsOpen((v) => !v);
    if (partId === 'trunk') setTrunkOpen((v) => !v);
    if (partId === 'jack_point' && tool === 'jack_stands') setJackedUp(true);

    const { nextState } = applyTaskAction({
      task,
      state: current,
      toolId: tool,
      partId,
      language: lang,
      safetyContext: { jackedUp: jackedRef.current },
    });
    setMachine(nextState);
    if (nextState.completed) {
      setSubmittedNotice(null);
    }
  }, []);

  // Derived simulated oil-change states from completed step IDs
  const oilVisualState = useMemo(() => {
    const done = new Set(machine.completedStepIds);
    return {
      drainPanPlaced: done.has('oil_pan_place'),
      oilDraining: done.has('oil_plug_remove') && !done.has('oil_drain_flow'),
      oilDrained: done.has('oil_drain_flow'),
      filterReplaced: done.has('oil_filter_swap'),
      plugTorqued: done.has('oil_torque_plug'),
      funnelPlaced:
        activeTask.id === 'oil_filter_change' &&
        (done.has('oil_torque_plug') || currentStep?.id === 'oil_refill_funnel') &&
        !done.has('oil_level_check'),
      refilled: done.has('oil_refill_funnel'),
      dipstickChecked: done.has('oil_level_check'),
    };
  }, [activeTask.id, currentStep?.id, machine.completedStepIds]);

  // Mount Three.js scene once with graceful WebGL fallback
  useEffect(() => {
    if (!mountRef.current) return;
    try {
      const s = new CampusCarScene(mountRef.current, {
        onPartClick: handlePartAction,
        onPartHover: setHoveredPartId,
      });
      sceneRef.current = s;
      setWebglError(null);
      return () => {
        s.dispose();
        sceneRef.current = null;
      };
    } catch {
      setWebglError(
        'WebGL 3D graphics are unavailable in this browser/session. You can still inspect vehicle systems, step instructions, and complete tasks using the checklist controls.'
      );
      return undefined;
    }
  }, [handlePartAction]);

  // Sync car visual state
  useEffect(() => {
    sceneRef.current?.setState({
      hoodOpen,
      doorsOpen,
      trunkOpen,
      jackedUp,
      drainPanPlaced: oilVisualState.drainPanPlaced,
      oilDraining: oilVisualState.oilDraining,
      oilDrained: oilVisualState.oilDrained,
      funnelPlaced: oilVisualState.funnelPlaced,
      selectedPartId,
      activeSystemId,
      highlightPartId: currentStep && !machine.completed ? currentStep.targetPart : null,
    });
  }, [
    hoodOpen,
    doorsOpen,
    trunkOpen,
    jackedUp,
    oilVisualState,
    selectedPartId,
    activeSystemId,
    currentStep,
    machine.completed,
  ]);

  const handleSwitchTask = (taskId: string) => {
    const next = AUTOMOTIVE_MODULE.tasks.find((t) => t.id === taskId) || AUTOMOTIVE_MODULE.tasks[0];
    const saved = loadPersistedTask(currentUser.id, next);
    setActiveTaskId(next.id);
    setMachine(saved ? saved.machine : createInitialTaskState(next));
    setHoodOpen(saved ? saved.hoodOpen : true);
    setJackedUp(saved ? saved.jackedUp : false);
    setHintShown(false);
    setSubmittedNotice(null);
    if (next.id === 'oil_filter_change') {
      sceneRef.current?.setCameraPreset('engine');
    } else if (next.id === 'brake_pad_replace') {
      sceneRef.current?.setCameraPreset('under');
    } else if (next.id === 'obd2_diagnosis') {
      setDoorsOpen(true);
      sceneRef.current?.setCameraPreset('interior');
    } else {
      sceneRef.current?.setCameraPreset('engine');
    }
  };

  const handleRestartTask = () => {
    clearPersistedTask(currentUser.id, activeTask.id);
    setMachine(createInitialTaskState(activeTask));
    setHoodOpen(true);
    setJackedUp(false);
    setHintShown(false);
    setSubmittedNotice(null);
    sceneRef.current?.resetCamera();
  };

  const handleSelectSystem = (sysId: AutomotiveSystemId) => {
    setActiveSystemId((prev) => (prev === sysId ? null : sysId));
    const camMap: Record<AutomotiveSystemId, CampusCameraPreset> = {
      exterior: 'exterior',
      interior: 'interior',
      engine_bay: 'engine',
      cooling: 'engine',
      lubrication: 'under',
      fuel: 'engine',
      brakes: 'wheel',
      suspension: 'wheel',
      steering: 'under',
      transmission: 'under',
      electrical: 'engine',
    };
    if (sysId === 'interior') setDoorsOpen(true);
    if (['engine_bay', 'cooling', 'fuel', 'electrical'].includes(sysId)) setHoodOpen(true);
    sceneRef.current?.setCameraPreset(camMap[sysId]);
  };

  const handleSubmitAttempt = () => {
    const targetClassId =
      allowedClassIds[0] || classes[0]?.id || 'cls-auto-201';
    const durationSec = Math.max(
      1,
      Math.round((Date.now() - new Date(machine.startedAt).getTime()) / 1000)
    );
    recordPracticalAttempt({
      taskId: activeTask.id,
      classId: targetClassId,
      studentId: currentUser.id,
      studentName: currentUser.name,
      startedAt: machine.startedAt,
      completedAt: new Date().toISOString(),
      durationSec,
      score: machine.score,
      maxScore: machine.maxScore,
      mistakes: machine.mistakes,
      safetyViolations: machine.safetyViolations,
      completedSteps: machine.completedStepIds,
      status: 'submitted',
      log: machine.log,
    });
    setSubmittedNotice(
      language === 'am'
        ? 'የስራ መዝገብዎ ለአስተማሪ ዳሽቦርድ ተልኳል!'
        : 'Attempt & step log submitted to the Instructor Grades dashboard!'
    );
  };

  const handleAskTutor = async (overrideQ?: string, overrideMode?: TutorMode) => {
    const q = (overrideQ ?? chatInput).trim();
    if (!q || chatLoading) return;
    if (!overrideQ) setChatInput('');
    const mode = overrideMode || tutorMode;
    setChatMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setChatLoading(true);
    const res = await askCampusRagTutor({
      question: q,
      language,
      mode,
      materials,
      allowedClassIds,
      linkedMaterialId: linkedMaterial?.id,
      lastErrorContext: machine.lastError || undefined,
    });
    setChatMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        citations: res.citations,
        notFound: res.notFound,
        safetyBlocked: res.safetyBlocked,
      },
    ]);
    setChatLoading(false);
  };

  const progressPct =
    activeTask.steps.length > 0
      ? Math.round((machine.completedStepIds.length / activeTask.steps.length) * 100)
      : 0;

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0a0f18] text-slate-100">
      {/* Top Header */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#0f1623] px-3 py-2">
        <div className="flex items-center gap-2">
          <Link
            to="/campus"
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{ct('brand', language)}</span>
          </Link>
          <select
            value={activeTaskId}
            onChange={(e) => handleSwitchTask(e.target.value)}
            className="max-w-[230px] rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-sky-300 outline-none focus:border-sky-400"
          >
            {AUTOMOTIVE_MODULE.tasks.map((t) => (
              <option key={t.id} value={t.id}>
                {language === 'am' ? t.titleAm : t.titleEn}
              </option>
            ))}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobilePanel((p) => (p === 'left' ? 'none' : 'left'))}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] lg:hidden"
          >
            {ct('systems', language)}
          </button>
          <button
            type="button"
            onClick={() => setMobilePanel((p) => (p === 'right' ? 'none' : 'right'))}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] lg:hidden"
          >
            {ct('instructions', language)}
          </button>

          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded px-2 py-1 font-semibold ${
                language === 'en' ? 'bg-sky-600 text-white' : 'text-slate-400'
              }`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('am')}
              className={`rounded px-2 py-1 font-semibold ${
                language === 'am' ? 'bg-sky-600 text-white' : 'text-slate-400'
              }`}
            >
              አማርኛ
            </button>
          </div>
        </div>
      </header>

      {isOffline && (
        <div className="flex items-center gap-2 border-b border-amber-500/40 bg-amber-950/70 px-3 py-1.5 text-xs text-amber-200">
          <WifiOff className="h-3.5 w-3.5 shrink-0" />
          <span>{ct('offline_notice', language)}</span>
        </div>
      )}

      {/* Main 3-Column Dark Workshop Layout */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* LEFT: Systems List & Openable Controls */}
        <aside
          className={`${
            mobilePanel === 'left' ? 'absolute inset-y-0 left-0 z-30 flex' : 'hidden'
          } w-60 shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-800 bg-[#0d1421] p-3 lg:flex`}
        >
          <div>
            <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Open / Inspect
            </h2>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setHoodOpen((v) => !v)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  hoodOpen ? 'border-sky-400 bg-sky-600/25 text-sky-200' : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {ct('hood', language)}
              </button>
              <button
                type="button"
                onClick={() => setDoorsOpen((v) => !v)}
                className={`flex items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  doorsOpen ? 'border-sky-400 bg-sky-600/25 text-sky-200' : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                <DoorOpen className="h-3 w-3" />
                <span>{ct('doors', language)}</span>
              </button>
              <button
                type="button"
                onClick={() => setTrunkOpen((v) => !v)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  trunkOpen ? 'border-sky-400 bg-sky-600/25 text-sky-200' : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {ct('trunk', language)}
              </button>
              <button
                type="button"
                onClick={() => setJackedUp((v) => !v)}
                className={`rounded-lg border px-2 py-1.5 text-[11px] font-semibold ${
                  jackedUp ? 'border-amber-400 bg-amber-600/25 text-amber-200' : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                {ct('jack_lift', language)}
              </button>
            </div>
          </div>

          <div>
            <h2 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {ct('systems', language)}
            </h2>
            <div className="flex flex-col gap-1">
              {AUTOMOTIVE_SYSTEMS.map((sys) => (
                <button
                  key={sys.id}
                  type="button"
                  onClick={() => handleSelectSystem(sys.id)}
                  className={`rounded-lg border px-2.5 py-1.5 text-left text-xs font-medium transition-colors ${
                    activeSystemId === sys.id
                      ? 'border-sky-400 bg-sky-600/20 text-white'
                      : 'border-slate-800 bg-slate-900/70 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {language === 'am' ? sys.nameAm : sys.nameEn}
                </button>
              ))}
            </div>
          </div>
        </aside>

        {/* CENTER: Full-Car 3D Workshop Canvas */}
        <main className="relative min-w-0 flex-1 bg-[#0b1019]">
          <div ref={mountRef} className="absolute inset-0 h-full w-full" />

          {webglError && (
            <div className="absolute inset-0 z-20 flex items-center justify-center bg-[#0b1019] p-6 text-center">
              <div className="max-w-md rounded-2xl border border-amber-500/40 bg-[#0f1623] p-5">
                <AlertTriangle className="mx-auto mb-2 h-8 w-8 text-amber-400" />
                <h3 className="text-sm font-bold text-white">3D View Unavailable</h3>
                <p className="mt-1 text-xs text-slate-300">{webglError}</p>
              </div>
            </div>
          )}

          {/* Camera Preset & Reset Bar (non-blocking wrapper) */}
          <div className="pointer-events-none absolute right-3 top-3 z-20 flex flex-wrap items-center justify-end gap-1">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1 rounded-xl border border-slate-700/90 bg-[#0d1421]/95 p-1">
              <Camera className="mx-1 h-3.5 w-3.5 text-slate-400" />
              {CAMERA_BUTTONS.map((btn) => (
                <button
                  key={btn.id}
                  type="button"
                  onClick={() => sceneRef.current?.setCameraPreset(btn.id)}
                  className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-200 hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  {language === 'am' ? btn.labelAm : btn.labelEn}
                </button>
              ))}
              <button
                type="button"
                onClick={() => sceneRef.current?.resetCamera()}
                className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-sky-300 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                {ct('reset_camera', language)}
              </button>
            </div>
          </div>

          {/* Explicit Simulation Label */}
          <div className="pointer-events-none absolute left-3 top-3 z-20 flex flex-col gap-1.5">
            <div className="w-fit rounded-lg border border-amber-500/40 bg-[#1c1507]/95 px-2.5 py-1 text-[10px] font-bold tracking-wide text-amber-300">
              {ct('simulated_obd', language)}
            </div>
            {hoveredPart && (
              <div className="w-fit rounded-lg border border-sky-500/40 bg-[#0d1421]/95 px-2.5 py-1 text-xs text-sky-200">
                {hoveredPart.nameAm} / {hoveredPart.nameEn}
              </div>
            )}
          </div>

          {/* Action Feedback Banner */}
          {(machine.lastError || machine.lastMessage) && (
            <div
              className={`absolute left-1/2 top-3 z-20 flex max-w-[90%] -translate-x-1/2 items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold shadow-xl ${
                machine.lastError
                  ? 'border-rose-500/60 bg-rose-950/95 text-rose-200'
                  : 'border-emerald-500/60 bg-emerald-950/95 text-emerald-200'
              }`}
            >
              {machine.lastError ? (
                <AlertTriangle className="h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="h-4 w-4 shrink-0" />
              )}
              <span>{machine.lastError || machine.lastMessage}</span>
            </div>
          )}

          {/* Selected Part Inspector Card (Amharic + English + Linked PDF Page) */}
          {selectedPart && (
            <div className="absolute bottom-3 left-3 right-3 z-20 max-w-md rounded-xl border border-slate-700 bg-[#0d1421]/95 p-3 shadow-2xl">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold text-sky-400">
                    {selectedPart.nameAm}
                  </div>
                  <div className="text-sm font-bold text-white">
                    {selectedPart.nameEn}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedPartId(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  ✕
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-300">
                {language === 'am' ? selectedPart.functionAm : selectedPart.functionEn}
              </p>
              {(selectedPart.inspectionAdviceEn || selectedPart.inspectionAdviceAm) && (
                <div className="mt-1.5 rounded bg-slate-800/90 px-2 py-1 text-[11px] text-sky-200">
                  <span className="font-bold">{ct('inspection_advice', language)}: </span>
                  {language === 'am'
                    ? selectedPart.inspectionAdviceAm || selectedPart.inspectionAdviceEn
                    : selectedPart.inspectionAdviceEn}
                </div>
              )}
              {(selectedPart.safetyNoteEn || selectedPart.safetyNoteAm) && (
                <div className="mt-1.5 flex items-start gap-1.5 rounded bg-amber-950/70 px-2 py-1 text-[11px] text-amber-200">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span>
                    <strong className="mr-1">{ct('safety_note', language)}:</strong>
                    {language === 'am'
                      ? selectedPart.safetyNoteAm || selectedPart.safetyNoteEn
                      : selectedPart.safetyNoteEn}
                  </span>
                </div>
              )}
              {linkedPartPage && (
                <button
                  type="button"
                  onClick={() => {
                    markLessonRead(linkedPartPage.material.id);
                    void handleAskTutor(
                      `Explain ${selectedPart.nameEn} from ${linkedPartPage.material.title}`,
                      'explain'
                    );
                  }}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>
                    Linked PDF: {linkedPartPage.material.title} (p.{linkedPartPage.page.pageNumber})
                  </span>
                </button>
              )}
            </div>
          )}
        </main>

        {/* RIGHT: Step Instructions + Bilingual RAG Tutor Chat */}
        <aside
          className={`${
            mobilePanel === 'right' ? 'absolute inset-y-0 right-0 z-30 flex' : 'hidden'
          } w-80 shrink-0 flex-col border-l border-slate-800 bg-[#0d1421] lg:flex`}
        >
          {/* Instructions */}
          <div className="border-b border-slate-800 p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <h2 className="text-[11px] font-bold uppercase tracking-wider text-sky-400">
                {ct('instructions', language)}
              </h2>
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-mono text-slate-400">
                  {machine.completedStepIds.length}/{activeTask.steps.length}
                </span>
                <button
                  type="button"
                  onClick={handleRestartTask}
                  className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  title={ct('restart_task', language)}
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{ct('restart_task', language)}</span>
                </button>
              </div>
            </div>

            {linkedMaterial && (
              <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/50 px-2 py-1 text-[11px] text-emerald-200">
                <BookOpen className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Unit: {linkedMaterial.title}</span>
              </div>
            )}

            {activeTask.id === 'oil_filter_change' && (
              <div className="mb-2 grid grid-cols-3 gap-1 rounded-lg border border-slate-800 bg-slate-950/80 p-1.5 text-[10px]">
                <div className={oilVisualState.drainPanPlaced ? 'text-emerald-300' : 'text-slate-500'}>
                  {oilVisualState.drainPanPlaced ? '✓' : '○'} Pan
                </div>
                <div className={oilVisualState.oilDrained ? 'text-emerald-300' : 'text-slate-500'}>
                  {oilVisualState.oilDrained ? '✓' : '○'} Drained
                </div>
                <div className={oilVisualState.filterReplaced ? 'text-emerald-300' : 'text-slate-500'}>
                  {oilVisualState.filterReplaced ? '✓' : '○'} Filter
                </div>
                <div className={oilVisualState.plugTorqued ? 'text-emerald-300' : 'text-slate-500'}>
                  {oilVisualState.plugTorqued ? '✓' : '○'} 35Nm (Sim)
                </div>
                <div className={oilVisualState.refilled ? 'text-emerald-300' : 'text-slate-500'}>
                  {oilVisualState.refilled ? '✓' : '○'} Refill
                </div>
                <div className={oilVisualState.dipstickChecked ? 'text-emerald-300' : 'text-slate-500'}>
                  {oilVisualState.dipstickChecked ? '✓' : '○'} Level OK
                </div>
              </div>
            )}

            {machine.completed ? (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/60 p-3">
                <div className="text-sm font-bold text-emerald-300">
                  {language === 'am' ? 'ተግባሩ ተጠናቋል — ማጠቃለያ!' : 'Task Completed — Summary!'}
                </div>
                <div className="mt-1 text-xs text-slate-200">
                  Score: <strong>{machine.score}/{machine.maxScore}</strong> • Mistakes:{' '}
                  <strong>{machine.mistakes}</strong> • Safety Violations:{' '}
                  <strong>{machine.safetyViolations}</strong>
                </div>
                {activeTask.id === 'oil_filter_change' && (
                  <p className="mt-1 text-[11px] text-emerald-100/90">
                    Simulated outcome: Old oil drained into pan, spin-on filter replaced, drain plug torqued to 35 Nm (SIMULATED spec), 3.7L fresh oil added via funnel, and dipstick verified between LOW & FULL.
                  </p>
                )}
                <div className="mt-2 flex gap-2">
                  <button
                    type="button"
                    onClick={handleSubmitAttempt}
                    className="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-emerald-500"
                  >
                    {ct('submit_attempt', language)}
                  </button>
                  <button
                    type="button"
                    onClick={handleRestartTask}
                    className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                  </button>
                </div>
                {submittedNotice && (
                  <p className="mt-1.5 text-[11px] text-emerald-200">{submittedNotice}</p>
                )}
              </div>
            ) : currentStep ? (
              <div className="rounded-xl border border-slate-700 bg-slate-900/90 p-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold text-white">
                    {language === 'am' ? currentStep.titleAm : currentStep.titleEn}
                  </div>
                  {currentStep.isSafetyStep && (
                    <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                      SAFETY
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-300">
                  {language === 'am' ? currentStep.instructionAm : currentStep.instructionEn}
                </p>
                {currentStep.requiresJackStands && !jackedUp && (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/50 bg-amber-950/70 px-2 py-1.5 text-[11px] text-amber-200">
                    <span>Raise on Jack Stands before working under sump.</span>
                    <button
                      type="button"
                      onClick={() => setJackedUp(true)}
                      className="shrink-0 rounded bg-amber-500 px-2 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-amber-400"
                    >
                      Lift Car
                    </button>
                  </div>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setHintShown((h) => !h)}
                    className="inline-flex items-center gap-1 rounded border border-slate-700 bg-slate-800 px-2 py-1 text-[11px] text-slate-200 hover:bg-slate-700"
                  >
                    <HelpCircle className="h-3 w-3" />
                    <span>{ct('hint', language)}</span>
                  </button>
                  {machine.lastError && (
                    <button
                      type="button"
                      onClick={() => {
                        setTutorMode('why_wrong');
                        void handleAskTutor(
                          `Why was my action wrong? ${machine.lastError}`,
                          'why_wrong'
                        );
                      }}
                      className="rounded border border-rose-500/40 bg-rose-950/60 px-2 py-1 text-[11px] text-rose-200"
                    >
                      {ct('mode_why_wrong', language)}
                    </button>
                  )}
                </div>
                {hintShown && (
                  <div className="mt-2 rounded bg-slate-800 px-2 py-1 text-[11px] text-sky-300">
                    {language === 'am' ? currentStep.hintAm : currentStep.hintEn}
                  </div>
                )}
              </div>
            ) : null}
          </div>

          {/* Bilingual RAG Tutor Chat */}
          <div className="flex min-h-0 flex-1 flex-col p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-200">
                <Bot className="h-4 w-4 text-sky-400" />
                <span>{ct('tutor_chat', language)}</span>
              </div>
              <Link to="/campus/tutor" className="text-[11px] text-sky-400 hover:underline">
                Full View
              </Link>
            </div>

            <div className="mb-2 grid grid-cols-4 gap-1">
              {(['explain', 'quiz', 'guide', 'why_wrong'] as TutorMode[]).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTutorMode(m)}
                  className={`rounded px-1.5 py-1 text-[10px] font-semibold ${
                    tutorMode === m
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  {ct(`mode_${m}`, language)}
                </button>
              ))}
            </div>

            <div className="min-h-0 flex-1 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/80 p-2 text-xs">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`rounded-lg px-2.5 py-1.5 ${
                    msg.role === 'user'
                      ? 'ml-6 bg-sky-600/25 text-sky-100'
                      : msg.safetyBlocked
                      ? 'mr-4 border border-amber-500/40 bg-amber-950/70 text-amber-200'
                      : msg.notFound
                      ? 'mr-4 border border-slate-700 bg-slate-900 text-slate-300'
                      : 'mr-4 bg-slate-800/90 text-slate-100'
                  }`}
                >
                  <p className="whitespace-pre-wrap">{msg.text}</p>
                  {msg.citations && msg.citations.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {msg.citations.map((c, idx) => (
                        <span
                          key={idx}
                          className="rounded bg-slate-900 px-1.5 py-0.5 text-[10px] text-sky-300"
                        >
                          {c.materialTitle}, p.{c.pageNumber}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {chatLoading && (
                <div className="mr-4 rounded-lg bg-slate-800 px-2.5 py-1.5 text-slate-400">
                  Searching class PDFs...
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAskTutor();
              }}
              className="mt-2 flex gap-1.5"
            >
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder={
                  language === 'am'
                    ? 'ከክፍልዎ PDF ጥያቄ ይጠይቁ...'
                    : 'Ask from your class PDF...'
                }
                className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
              />
              <button
                type="submit"
                disabled={chatLoading || !chatInput.trim()}
                className="rounded-lg bg-sky-600 px-2.5 py-1.5 text-white hover:bg-sky-500 disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        </aside>
      </div>

      {/* BOTTOM: All Workshop Tools + Progress, Score & Safety Disclaimer */}
      <footer className="flex shrink-0 flex-col gap-1.5 border-t border-slate-800 bg-[#0f1623] px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {AUTOMOTIVE_MODULE.tools.map((tool) => (
              <button
                key={tool.id}
                type="button"
                aria-pressed={selectedTool === tool.id}
                onClick={() => setSelectedTool(tool.id)}
                title={language === 'am' ? tool.descriptionAm : tool.descriptionEn}
                className={`flex items-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                  selectedTool === tool.id
                    ? 'border-sky-400 bg-sky-600 text-white'
                    : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                }`}
              >
                <Wrench className="h-3 w-3" />
                <span>{language === 'am' ? tool.nameAm : tool.nameEn}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3 text-xs">
            <div className="flex items-center gap-2">
              <div className="h-2 w-24 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-emerald-500 transition-all"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="font-mono text-slate-300">{progressPct}%</span>
            </div>
            <span className="font-mono text-emerald-300">
              {ct('points', language)}: {machine.score}/{machine.maxScore}
            </span>
            <span className="font-mono text-amber-300">
              {ct('mistakes', language)}: {machine.mistakes}
            </span>
            <span className="font-mono text-rose-300">
              {ct('safety_violations', language)}: {machine.safetyViolations}
            </span>
          </div>
        </div>
        <div className="text-[10px] text-slate-400">
          {ct('simulation_disclaimer', language)}
        </div>
      </footer>
    </div>
  );
};

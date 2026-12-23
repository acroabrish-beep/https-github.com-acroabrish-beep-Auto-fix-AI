import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Bot,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  Eye,
  EyeOff,
  Focus,
  Gauge,
  Layers,
  Power,
  RotateCcw,
  Send,
  Tag,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { runLocalChatReply } from '../../lib/localStore';
import { VitzSimulationScene, type ProjectedLabel } from './VitzSimulationScene';
import {
  createInitialTourProgress,
  ENGINE_BAY_TOUR,
  evaluateClearDtcs,
  getPartsBySystem,
  loadTourProgress,
  saveTourProgress,
  validateTourPick,
  VITZ_CAMERA_PRESETS,
  VITZ_FAULTS,
  VITZ_PARTS,
  VITZ_SYSTEMS,
  type TourProgressSnapshot,
  type VitzCameraPreset,
  type VitzFaultMode,
  type VitzPartId,
  type VitzSystemCategory,
  type VitzTelemetry,
} from './vitzData';

interface VitzSimulationViewProps {
  onSwitchToFullLab: () => void;
}

type DockTab = 'controls' | 'inspector' | 'tour' | 'ai';

interface CoachMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
}

export const VitzSimulationView: React.FC<VitzSimulationViewProps> = ({
  onSwitchToFullLab,
}) => {
  const { user } = useAuth();
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<VitzSimulationScene | null>(null);
  const tourActiveRef = useRef(false);
  const tourProgressRef = useRef<TourProgressSnapshot>(createInitialTourProgress());
  const coachLangRef = useRef<'en' | 'am'>('en');

  // Web Audio engine synth refs
  const audioCtxRef = useRef<AudioContext | null>(null);
  const oscRef = useRef<OscillatorNode | null>(null);
  const gainRef = useRef<GainNode | null>(null);

  const [engineRunning, setEngineRunning] = useState(false);
  const [hoodOpen, setHoodOpen] = useState(true);
  const [throttlePct, setThrottlePct] = useState(0);
  const [faultMode, setFaultMode] = useState<VitzFaultMode>('healthy');
  const [selectedPartId, setSelectedPartId] = useState<VitzPartId | null>(null);
  const [hoveredPartId, setHoveredPartId] = useState<VitzPartId | null>(null);
  const [isolatedPartId, setIsolatedPartId] = useState<VitzPartId | null>(null);
  const [explodePct, setExplodePct] = useState(0);
  const [showLabels, setShowLabels] = useState(false);
  const [projectedLabels, setProjectedLabels] = useState<ProjectedLabel[]>([]);
  const [systemFilter, setSystemFilter] = useState<VitzSystemCategory | 'all'>('all');

  const [tourActive, setTourActive] = useState(false);
  const [tourProgress, setTourProgress] = useState<TourProgressSnapshot>(() => loadTourProgress());
  const [tourFeedback, setTourFeedback] = useState<{
    tone: 'ok' | 'err' | 'info';
    text: string;
  } | null>(null);

  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [activeTab, setActiveTab] = useState<DockTab>('controls');
  const [muted, setMuted] = useState(true);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [dtcNotice, setDtcNotice] = useState<string | null>(null);
  const [coachLang, setCoachLang] = useState<'en' | 'am'>('en');
  const [coachInput, setCoachInput] = useState('');
  const [coachLoading, setCoachLoading] = useState(false);
  const [messages, setMessages] = useState<CoachMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Toyota Vitz (XP130) 1NR-FE simulation ready. Start the engine, adjust throttle, try the Exploded Engine slider, launch the 12-Step Guided Tour, or click any component. Switch language to አማርኛ anytime.',
    },
  ]);

  const [telemetry, setTelemetry] = useState<VitzTelemetry>({
    rpm: 0,
    coolantTempC: 28.0,
    batteryVoltageV: 12.6,
    shortFuelTrimPct: 0.0,
    mafGramsPerSec: 0,
    dtcCode: null,
    coolingFanActive: false,
  });

  useEffect(() => {
    tourActiveRef.current = tourActive;
  }, [tourActive]);

  useEffect(() => {
    tourProgressRef.current = tourProgress;
    saveTourProgress(tourProgress);
  }, [tourProgress]);

  useEffect(() => {
    coachLangRef.current = coachLang;
  }, [coachLang]);

  const activeFault = useMemo(
    () => VITZ_FAULTS.find((f) => f.id === faultMode) || VITZ_FAULTS[0],
    [faultMode]
  );

  const selectedPart = selectedPartId ? VITZ_PARTS[selectedPartId] : null;
  const hoveredPart = hoveredPartId ? VITZ_PARTS[hoveredPartId] : null;
  const filteredParts = useMemo(() => getPartsBySystem(systemFilter), [systemFilter]);

  const currentTourStep =
    ENGINE_BAY_TOUR[
      Math.min(Math.max(tourProgress.currentStepIndex, 0), ENGINE_BAY_TOUR.length - 1)
    ];

  const handleTourValidation = useCallback((pickedPartId: VitzPartId) => {
    if (!tourActiveRef.current) return;
    const prev = tourProgressRef.current;
    if (prev.completed) return;
    const result = validateTourPick(prev, pickedPartId);
    setTourProgress(result.nextProgress);
    const lang = coachLangRef.current;
    if (result.isMatch) {
      setTourFeedback({
        tone: 'ok',
        text: lang === 'am' ? result.step.feedbackCorrectAm : result.step.feedbackCorrectEn,
      });
      if (!result.nextProgress.completed) {
        const nextStep = ENGINE_BAY_TOUR[result.nextProgress.currentStepIndex];
        if (nextStep) {
          sceneRef.current?.focusOnPart(nextStep.targetPartId);
        }
      }
    } else {
      const pickedName =
        lang === 'am' ? VITZ_PARTS[pickedPartId].nameAm : VITZ_PARTS[pickedPartId].name;
      setTourFeedback({
        tone: 'err',
        text:
          lang === 'am'
            ? `ይህ "${pickedName}" ነው። እባክዎ "${result.step.titleAm}" ይምረጡ።`
            : `You selected "${pickedName}". Look for "${result.step.titleEn}" highlighted in green.`,
      });
    }
  }, []);

  // Mount Three.js scene once with WebGL-unavailable fallback
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    try {
      const sim = new VitzSimulationScene(mount, {
        onSelectPart: (partId) => {
          setSelectedPartId(partId);
          if (partId) {
            if (tourActiveRef.current) {
              handleTourValidation(partId);
            } else {
              setActiveTab('inspector');
            }
            setDockCollapsed(false);
          }
        },
        onHoverPart: (partId) => {
          setHoveredPartId(partId);
        },
        onTelemetry: (next) => {
          setTelemetry(next);
        },
        onLabelsUpdate: (labels) => {
          setProjectedLabels(labels);
        },
      });
      sceneRef.current = sim;
      setWebglError(null);
      return () => {
        sim.dispose();
        sceneRef.current = null;
      };
    } catch {
      setWebglError(
        'WebGL 3D graphics are unavailable in this browser/session. Simulated OBD-II controls, bilingual component specs, the 12-Step tour checklist, and the AI Coach remain available below.'
      );
      return undefined;
    }
  }, [handleTourValidation]);

  // Push state updates cleanly without remounting WebGL
  useEffect(() => {
    sceneRef.current?.setState({
      engineRunning,
      hoodOpen,
      throttlePct,
      faultMode,
      selectedPartId,
      isolatedPartId,
      tourTargetPartId: tourActive && !tourProgress.completed ? currentTourStep.targetPartId : null,
      explodeAmount: explodePct / 100,
      showLabels,
    });
    if (!showLabels) setProjectedLabels([]);
  }, [
    engineRunning,
    hoodOpen,
    throttlePct,
    faultMode,
    selectedPartId,
    isolatedPartId,
    tourActive,
    tourProgress.completed,
    currentTourStep.targetPartId,
    explodePct,
    showLabels,
  ]);

  // Keyboard shortcut 'H' to toggle dock collapse
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (e.key === 'h' || e.key === 'H') {
        setDockCollapsed((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Procedural Web Audio engine sound synth
  useEffect(() => {
    if (muted || !engineRunning) {
      if (gainRef.current && audioCtxRef.current) {
        gainRef.current.gain.setTargetAtTime(0, audioCtxRef.current.currentTime, 0.08);
      }
      return;
    }
    try {
      if (!audioCtxRef.current) {
        const Ctx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        const osc = ctx.createOscillator();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 38;
        filter.type = 'lowpass';
        filter.frequency.value = 180;
        gain.gain.value = 0;
        osc.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        audioCtxRef.current = ctx;
        oscRef.current = osc;
        gainRef.current = gain;
      }
      if (audioCtxRef.current.state === 'suspended') {
        void audioCtxRef.current.resume();
      }
      const freq = 34 + (telemetry.rpm / 5500) * 145;
      oscRef.current?.frequency.setTargetAtTime(freq, audioCtxRef.current.currentTime, 0.06);
      gainRef.current?.gain.setTargetAtTime(0.055, audioCtxRef.current.currentTime, 0.08);
    } catch {
      // Ignore Web Audio blocks
    }
  }, [engineRunning, muted, telemetry.rpm]);

  useEffect(() => {
    return () => {
      try {
        oscRef.current?.stop();
        void audioCtxRef.current?.close();
      } catch {
        // ignore cleanup errors
      }
    };
  }, []);

  const handleToggleEngine = useCallback(() => {
    setEngineRunning((prev) => {
      const next = !prev;
      if (!next) setThrottlePct(0);
      return next;
    });
  }, []);

  const handleCameraPreset = useCallback((preset: VitzCameraPreset) => {
    const def = VITZ_CAMERA_PRESETS.find((p) => p.id === preset);
    if (def?.requiresHoodOpen) setHoodOpen(true);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const handleSelectPartFromList = useCallback(
    (partId: VitzPartId) => {
      setSelectedPartId(partId);
      const spec = VITZ_PARTS[partId];
      if (spec.cameraPreset === 'engine_bay' || spec.cameraPreset === 'engine_top') {
        setHoodOpen(true);
      }
      sceneRef.current?.focusOnPart(partId);
      if (tourActiveRef.current) {
        handleTourValidation(partId);
      }
    },
    [handleTourValidation]
  );

  const handleResetVisibility = useCallback(() => {
    setIsolatedPartId(null);
    setExplodePct(0);
    setShowLabels(false);
    sceneRef.current?.resetVisibility();
  }, []);

  const handleStartTour = useCallback(() => {
    setActiveTab('tour');
    setDockCollapsed(false);
    setHoodOpen(true);
    setIsolatedPartId(null);
    setExplodePct(0);
    setTourActive(true);
    const step =
      ENGINE_BAY_TOUR[
        Math.min(Math.max(tourProgressRef.current.currentStepIndex, 0), ENGINE_BAY_TOUR.length - 1)
      ];
    sceneRef.current?.focusOnPart(step.targetPartId);
    setTourFeedback({
      tone: 'info',
      text: coachLangRef.current === 'am' ? step.instructionAm : step.instructionEn,
    });
  }, []);

  const handleRestartTour = useCallback(() => {
    const fresh = createInitialTourProgress();
    setTourProgress(fresh);
    setHoodOpen(true);
    setIsolatedPartId(null);
    setExplodePct(0);
    setTourActive(true);
    const first = ENGINE_BAY_TOUR[0];
    sceneRef.current?.focusOnPart(first.targetPartId);
    setTourFeedback({
      tone: 'info',
      text: coachLangRef.current === 'am' ? first.instructionAm : first.instructionEn,
    });
  }, []);

  const handleAskCoach = useCallback(
    async (promptOverride?: string) => {
      const question = (promptOverride ?? coachInput).trim();
      if (!question || coachLoading) return;
      if (!promptOverride) setCoachInput('');
      setActiveTab('ai');
      setDockCollapsed(false);

      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', content: question },
      ]);
      setCoachLoading(true);

      const contextSummary = [
        'Vehicle: Toyota Vitz (XP130) 1NR-FE 1.3L Dual VVT-i',
        `Fault Mode: ${activeFault.label} (${activeFault.dtcCode || 'No DTC'})`,
        `Engine Running: ${engineRunning ? 'Yes' : 'No'} | Throttle: ${throttlePct}%`,
        `OBD-II (SIMULATED): RPM=${telemetry.rpm}, Coolant=${telemetry.coolantTempC.toFixed(1)}C, Voltage=${telemetry.batteryVoltageV.toFixed(1)}V, STFT=${telemetry.shortFuelTrimPct.toFixed(1)}%, MAF=${telemetry.mafGramsPerSec.toFixed(1)}g/s`,
        selectedPart ? `Selected Component: ${selectedPart.name} (${selectedPart.healthyRange})` : 'Selected Component: None',
        `Teaching Language: ${coachLang === 'am' ? 'Amharic (አማርኛ)' : 'English'}`,
      ].join('\n');

      try {
        const res = await fetch('/api/ai/teach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: `${question}\n\n${contextSummary}`,
            language: coachLang,
            mode: 'teach',
            telemetry: {
              rpm: telemetry.rpm,
              coolantTemp: telemetry.coolantTempC,
              batteryVoltage: telemetry.batteryVoltageV,
              dtcCodes: activeFault.dtcCode ? [activeFault.dtcCode] : [],
              faultScenario: faultMode,
              engineRunning,
              hoodOpen,
            },
            selectedComponent: selectedPart
              ? {
                  id: selectedPart.id,
                  name: selectedPart.name,
                  system: selectedPart.system,
                  functionSummary: selectedPart.healthyDesc,
                }
              : null,
          }),
        });
        if (res.ok && (res.headers?.get?.('content-type') || '').includes('application/json')) {
          const data = (await res.json()) as { reply?: string };
          if (data.reply?.trim()) {
            setMessages((prev) => [
              ...prev,
              { id: `a-${Date.now()}`, role: 'assistant', content: data.reply!.trim() },
            ]);
            setCoachLoading(false);
            return;
          }
        }
      } catch {
        // Fall through cleanly to local tutor engine
      }

      const localReply = runLocalChatReply(
        `${question} ${selectedPart?.name || ''} ${activeFault.dtcCode || ''}`,
        contextSummary,
        { language: coachLang, mode: 'teach' }
      );
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', content: localReply },
      ]);
      setCoachLoading(false);
    },
    [
      activeFault,
      coachInput,
      coachLang,
      coachLoading,
      engineRunning,
      faultMode,
      hoodOpen,
      selectedPart,
      telemetry,
      throttlePct,
    ]
  );

  const badgeTone =
    activeFault.severity === 'healthy'
      ? 'border-emerald-500/50 bg-emerald-950/95 text-emerald-300'
      : activeFault.severity === 'warning'
      ? 'border-amber-500/50 bg-amber-950/95 text-amber-300'
      : 'border-rose-500/50 bg-rose-950/95 text-rose-300';

  const tempTone =
    telemetry.coolantTempC >= 98
      ? 'text-rose-400'
      : telemetry.coolantTempC >= 82
      ? 'text-emerald-400'
      : 'text-sky-300';

  const voltTone =
    telemetry.batteryVoltageV < 12.1 || (engineRunning && telemetry.batteryVoltageV < 13.4)
      ? 'text-amber-400'
      : 'text-emerald-400';

  const trimTone =
    Math.abs(telemetry.shortFuelTrimPct) > 7 ? 'text-amber-400' : 'text-emerald-400';

  const tourPct = Math.round((tourProgress.completedStepNumbers.length / ENGINE_BAY_TOUR.length) * 100);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0f141d] text-slate-100">
      {/* Isolated Full-Viewport WebGL Container */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 h-full w-full"
        aria-label="Interactive 3D Toyota Vitz XP130 workshop viewport"
      />

      {/* Optional Projected 3D Component Labels */}
      {showLabels && projectedLabels.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden" aria-hidden="true">
          {projectedLabels.map((lbl) => {
            const spec = VITZ_PARTS[lbl.partId];
            if (!spec) return null;
            const isSelected = selectedPartId === lbl.partId;
            return (
              <div
                key={lbl.partId}
                style={{
                  transform: `translate(${Math.round(lbl.x)}px, ${Math.round(lbl.y)}px) translate(-50%, -120%)`,
                }}
                className={`absolute left-0 top-0 whitespace-nowrap rounded border px-1.5 py-0.5 text-[10px] font-semibold shadow ${
                  isSelected
                    ? 'border-sky-400 bg-sky-950/95 text-white'
                    : 'border-slate-600/80 bg-[#0d1421]/90 text-slate-200'
                }`}
              >
                {coachLang === 'am' ? spec.nameAm : spec.name.split(' (')[0]}
              </div>
            );
          })}
        </div>
      )}

      {webglError && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#0f141d] px-6 pb-48 text-center">
          <div className="max-w-md rounded-2xl border border-amber-500/40 bg-[#0e1522] p-5">
            <h2 className="text-sm font-bold text-amber-300">3D View Unavailable</h2>
            <p className="mt-1 text-xs text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {/* Top-Left Minimal Spec & Status Badge */}
      <div className="pointer-events-auto absolute left-3 top-3 z-20 flex max-w-[330px] flex-col gap-1.5 sm:left-4 sm:top-4">
        <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0e1522]/95 px-2.5 py-2 shadow-lg">
          <Link
            to={user ? '/dashboard' : '/'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-xs font-bold tracking-wide text-sky-400 sm:text-sm">
              TOYOTA VITZ (XP130)
            </h1>
            <p className="truncate text-[10px] text-slate-300 sm:text-[11px]">
              1NR-FE 1.3L • Procedural Educational Simulator
            </p>
          </div>
        </div>

        <div
          className={`inline-flex w-fit items-center gap-2 rounded-lg border px-2.5 py-1 text-[10px] font-semibold tracking-wide sm:text-[11px] ${badgeTone}`}
        >
          <span>{activeFault.statusLabel}</span>
        </div>

        {isolatedPartId && (
          <button
            type="button"
            onClick={handleResetVisibility}
            className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-sky-400/60 bg-sky-950/95 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Isolated: {VITZ_PARTS[isolatedPartId].name.split(' (')[0]} — Reset</span>
          </button>
        )}
      </div>

      {/* Hover Tooltip */}
      {hoveredPart && (
        <div
          className="pointer-events-none absolute left-4 top-28 z-20 rounded-lg border border-sky-500/40 bg-[#0e1522]/95 px-3 py-1.5 text-xs text-sky-200 shadow-lg"
          role="status"
          aria-live="polite"
        >
          {coachLang === 'am' ? 'ለማየት ይንኩ: ' : 'Click to inspect: '}
          <span className="font-semibold text-white">
            {coachLang === 'am' ? hoveredPart.nameAm : hoveredPart.name}
          </span>
        </div>
      )}

      {/* Top-Right Compact Navigation & 9 Camera Presets */}
      <div className="pointer-events-auto absolute right-3 top-3 z-20 flex max-w-[65vw] flex-wrap items-center justify-end gap-1.5 sm:right-4 sm:top-4 sm:gap-2">
        {/* Mobile camera preset dropdown */}
        <label className="sr-only" htmlFor="vitz-camera-select">
          Camera preset
        </label>
        <select
          id="vitz-camera-select"
          defaultValue="overview"
          onChange={(e) => handleCameraPreset(e.target.value as VitzCameraPreset)}
          className="rounded-lg border border-slate-700 bg-[#0e1522]/95 px-2 py-1.5 text-[11px] text-slate-200 lg:hidden"
        >
          {VITZ_CAMERA_PRESETS.map((preset) => (
            <option key={preset.id} value={preset.id}>
              {coachLang === 'am' ? preset.labelAm : preset.label}
            </option>
          ))}
        </select>

        {/* Desktop 9 camera preset bar */}
        <div className="hidden items-center gap-0.5 rounded-xl border border-slate-700/80 bg-[#0e1522]/95 p-1 lg:flex">
          <Camera className="mx-1 h-3.5 w-3.5 text-slate-400" />
          {VITZ_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleCameraPreset(preset.id)}
              className="rounded-md px-2 py-1 text-[10px] font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {coachLang === 'am' ? preset.labelAm : preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => sceneRef.current?.resetCamera()}
            aria-label="Reset camera view"
            className="rounded-md border border-slate-700 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-sky-300 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            Reset
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Enable engine sound' : 'Mute engine sound'}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-700/80 bg-[#0e1522]/95 text-slate-300 hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:h-9 sm:w-9"
          title={muted ? 'Enable engine audio' : 'Mute engine audio'}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-sky-400" />}
        </button>

        <Link
          to="/workshop/cvt"
          className="hidden items-center gap-1 rounded-lg border border-sky-500/40 bg-[#0b1f3a]/95 px-2.5 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 sm:flex"
        >
          <span>CVT Lab</span>
        </Link>

        <Link
          to="/campus"
          className="hidden items-center gap-1 rounded-lg border border-emerald-500/40 bg-[#0b261f]/95 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 md:flex"
        >
          <span>Campus</span>
        </Link>

        <button
          type="button"
          onClick={onSwitchToFullLab}
          className="flex items-center gap-1 rounded-lg border border-cyan-500/40 bg-[#0c2233]/95 px-2.5 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
        >
          <Layers className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Full Lab</span>
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-3 left-1/2 z-30 flex w-[96vw] max-w-[1040px] -translate-x-1/2 flex-col items-center sm:bottom-4">
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1 flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/90 bg-[#0e1522]/95 px-3.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          title="Shortcut: H"
          aria-expanded={!dockCollapsed}
        >
          {dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-sky-400" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!dockCollapsed && (
          <div className="pointer-events-auto max-h-[56vh] w-full overflow-y-auto rounded-2xl border border-slate-700/90 bg-[#0d1421]/95 p-3 shadow-2xl">
            {/* Dock Tab Row */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Workshop panels">
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'controls'}
                  onClick={() => setActiveTab('controls')}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    activeTab === 'controls'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Gauge className="h-3.5 w-3.5" />
                  <span>Controls &amp; OBD-II</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'inspector'}
                  onClick={() => setActiveTab('inspector')}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    activeTab === 'inspector'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Parts ({Object.keys(VITZ_PARTS).length})</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'tour'}
                  onClick={() => setActiveTab('tour')}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                    activeTab === 'tour'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Compass className="h-3.5 w-3.5" />
                  <span>12-Step Tour ({tourProgress.completedStepNumbers.length}/12)</span>
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'ai'}
                  onClick={() => setActiveTab('ai')}
                  className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                    activeTab === 'ai'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>AI Coach</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <div className="flex rounded border border-slate-700 bg-slate-900 p-0.5 text-[10px]">
                  <button
                    type="button"
                    onClick={() => setCoachLang('en')}
                    aria-pressed={coachLang === 'en'}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      coachLang === 'en' ? 'bg-sky-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    EN
                  </button>
                  <button
                    type="button"
                    onClick={() => setCoachLang('am')}
                    aria-pressed={coachLang === 'am'}
                    className={`rounded px-2 py-0.5 font-semibold ${
                      coachLang === 'am' ? 'bg-sky-600 text-white' : 'text-slate-400'
                    }`}
                  >
                    አማርኛ
                  </button>
                </div>
              </div>
            </div>

            {/* TAB 1: CONTROLS & LIVE SIMULATED OBD-II */}
            {activeTab === 'controls' && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="flex flex-col gap-2.5 lg:col-span-5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleToggleEngine}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        engineRunning
                          ? 'border-emerald-400 bg-emerald-600 text-white hover:bg-emerald-500'
                          : 'border-slate-600 bg-slate-800 text-slate-100 hover:bg-slate-700'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{engineRunning ? 'Stop Engine' : 'Start Engine'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setHoodOpen((h) => !h)}
                      className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        hoodOpen
                          ? 'border-sky-400 bg-sky-600 text-white hover:bg-sky-500'
                          : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {hoodOpen ? 'Hood: Open' : 'Hood: Closed'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                        <span>Throttle</span>
                        <span className="font-mono font-bold text-sky-400">{throttlePct}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Throttle percentage"
                        min={0}
                        max={100}
                        value={throttlePct}
                        disabled={!engineRunning}
                        onChange={(e) => setThrottlePct(Number(e.target.value))}
                        className="h-2 w-full cursor-pointer accent-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
                      />
                    </div>
                    <div>
                      <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                        <span>Exploded Engine</span>
                        <span className="font-mono font-bold text-cyan-300">{explodePct}%</span>
                      </div>
                      <input
                        type="range"
                        aria-label="Exploded engine view"
                        min={0}
                        max={100}
                        value={explodePct}
                        onChange={(e) => {
                          setExplodePct(Number(e.target.value));
                          if (Number(e.target.value) > 0) setHoodOpen(true);
                        }}
                        className="h-2 w-full cursor-pointer accent-cyan-400"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowLabels((v) => !v)}
                      aria-pressed={showLabels}
                      className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        showLabels
                          ? 'border-sky-400 bg-sky-600/30 text-white'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <Tag className="h-3 w-3" />
                      <span>{showLabels ? 'Labels: ON' : 'Labels: OFF'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleResetVisibility}
                      className="flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-300 hover:border-slate-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>Reset Visibility</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartTour}
                      className="flex items-center gap-1 rounded-md border border-emerald-500/50 bg-emerald-950/70 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                    >
                      <Compass className="h-3 w-3" />
                      <span>Start 12-Step Tour</span>
                    </button>
                  </div>

                  <div>
                    <label
                      htmlFor="vitz-fault-select"
                      className="mb-1 block text-[11px] text-slate-400"
                    >
                      Simulation Scenario (Healthy Baseline / Fault Injection)
                    </label>
                    <select
                      id="vitz-fault-select"
                      value={faultMode}
                      onChange={(e) => {
                        setFaultMode(e.target.value as VitzFaultMode);
                        setDtcNotice(null);
                      }}
                      className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 outline-none focus:border-sky-400"
                    >
                      {VITZ_FAULTS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.label} {f.dtcCode ? `(${f.dtcCode})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-col gap-2 lg:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/35 bg-amber-950/40 px-2.5 py-1 text-[10px] font-bold tracking-wide text-amber-300">
                    <span>SIMULATED — NOT REAL OBD-II DATA.</span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-200">
                        Active DTC: {activeFault.dtcCode || 'None'}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const res = evaluateClearDtcs(faultMode);
                          setDtcNotice(res.message);
                        }}
                        className="rounded border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-100 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                      >
                        Clear Codes
                      </button>
                    </div>
                  </div>
                  {dtcNotice && (
                    <div className="rounded-lg border border-slate-700 bg-slate-900/90 px-2.5 py-1 text-[11px] text-sky-200">
                      {dtcNotice}
                    </div>
                  )}
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Engine RPM
                      </div>
                      <div className="mt-1 font-mono text-lg font-bold text-white">
                        {telemetry.rpm}
                        <span className="ml-1 text-[11px] font-normal text-slate-400">RPM</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">Idle: 750 RPM</div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Coolant Temp
                      </div>
                      <div className={`mt-1 font-mono text-lg font-bold ${tempTone}`}>
                        {telemetry.coolantTempC.toFixed(1)}
                        <span className="ml-1 text-[11px] font-normal text-slate-400">°C</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {telemetry.coolingFanActive ? 'Fan: ON' : 'Normal: 88°C'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Battery Volt
                      </div>
                      <div className={`mt-1 font-mono text-lg font-bold ${voltTone}`}>
                        {telemetry.batteryVoltageV.toFixed(1)}
                        <span className="ml-1 text-[11px] font-normal text-slate-400">V</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        {engineRunning ? 'Charging' : 'Resting'}
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-2.5">
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        Short Fuel Trim
                      </div>
                      <div className={`mt-1 font-mono text-lg font-bold ${trimTone}`}>
                        {telemetry.shortFuelTrimPct > 0 ? '+' : ''}
                        {telemetry.shortFuelTrimPct.toFixed(1)}
                        <span className="ml-1 text-[11px] font-normal text-slate-400">%</span>
                      </div>
                      <div className="mt-0.5 text-[10px] text-slate-400">
                        MAF: {telemetry.mafGramsPerSec.toFixed(1)} g/s
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: SYSTEMS & BILINGUAL COMPONENT INSPECTOR */}
            {activeTab === 'inspector' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 md:col-span-7">
                  {selectedPart ? (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                            <span>{selectedPart.system}</span>
                            <span className="rounded border border-slate-600 bg-slate-800 px-1.5 py-0.5 text-[9px] text-amber-300">
                              {selectedPart.dataSource === 'simulated'
                                ? 'SIMULATED'
                                : 'EDUCATIONAL REF'}
                            </span>
                          </div>
                          <h3 className="text-sm font-bold text-white">
                            {coachLang === 'am' ? selectedPart.nameAm : selectedPart.name}
                          </h3>
                          <p className="text-[11px] text-slate-400">
                            <strong>{coachLang === 'am' ? 'ቦታ:' : 'Location:'}</strong>{' '}
                            {coachLang === 'am' ? selectedPart.locationAm : selectedPart.location}
                          </p>
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            onClick={() => sceneRef.current?.focusOnPart(selectedPart.id)}
                            className="flex items-center gap-1 rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                          >
                            <Focus className="h-3 w-3" />
                            <span>Focus</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setIsolatedPartId((prev) =>
                                prev === selectedPart.id ? null : selectedPart.id
                              )
                            }
                            aria-pressed={isolatedPartId === selectedPart.id}
                            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                              isolatedPartId === selectedPart.id
                                ? 'border-sky-400 bg-sky-600 text-white'
                                : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                            }`}
                          >
                            {isolatedPartId === selectedPart.id ? (
                              <>
                                <Eye className="h-3 w-3" />
                                <span>Show All</span>
                              </>
                            ) : (
                              <>
                                <EyeOff className="h-3 w-3" />
                                <span>Isolate</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              void handleAskCoach(
                                coachLang === 'am'
                                  ? `ስለ ${selectedPart.nameAm} የምርመራ እርምጃዎች አብራራልኝ።`
                                  : `Explain how to inspect and test ${selectedPart.name} on the Toyota Vitz 1NR-FE.`
                              )
                            }
                            className="rounded-md border border-sky-500/40 bg-sky-500/15 px-2 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                          >
                            Ask Coach
                          </button>
                        </div>
                      </div>

                      <p className="text-xs leading-relaxed text-slate-200">
                        {coachLang === 'am' ? selectedPart.amharicSummary : selectedPart.healthyDesc}
                      </p>

                      <div className="inline-flex items-center gap-1.5 rounded bg-slate-800 px-2 py-1 font-mono text-[11px] text-emerald-300">
                        <Activity className="h-3 w-3" />
                        <span>{selectedPart.healthyRange}</span>
                      </div>

                      <div className="grid grid-cols-1 gap-1.5 text-[11px] sm:grid-cols-2">
                        <div className="rounded border border-slate-700 bg-slate-800/70 px-2 py-1.5 text-slate-200">
                          <strong className="text-sky-300">
                            {coachLang === 'am' ? 'አሠራር:' : 'Operating Principle:'}
                          </strong>{' '}
                          {coachLang === 'am'
                            ? selectedPart.operatingPrincipleAm
                            : selectedPart.operatingPrinciple}
                        </div>
                        <div className="rounded border border-slate-700 bg-slate-800/70 px-2 py-1.5 text-sky-100">
                          <strong className="text-emerald-300">
                            {coachLang === 'am' ? 'ፍተሻ:' : 'Inspection:'}
                          </strong>{' '}
                          {coachLang === 'am'
                            ? selectedPart.inspectionAdviceAm
                            : selectedPart.inspectionAdvice}
                        </div>
                        <div className="rounded border border-slate-700 bg-slate-800/70 px-2 py-1.5 text-slate-200">
                          <strong className="text-rose-300">
                            {coachLang === 'am' ? 'የተለመዱ ችግሮች:' : 'Common Faults:'}
                          </strong>{' '}
                          {coachLang === 'am'
                            ? selectedPart.commonFaultsAm
                            : selectedPart.commonFaults}
                        </div>
                        <div className="rounded border border-amber-500/35 bg-amber-950/50 px-2 py-1.5 text-amber-200">
                          <strong>{coachLang === 'am' ? 'ደህንነት:' : 'Safety Warning:'}</strong>{' '}
                          {coachLang === 'am' ? selectedPart.safetyNoteAm : selectedPart.safetyNote}
                        </div>
                      </div>

                      {selectedPart.faultNotes?.[faultMode] && (
                        <div className="rounded-lg border border-amber-500/40 bg-amber-950/60 p-2 text-xs text-amber-200">
                          {selectedPart.faultNotes[faultMode]}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex h-full flex-col justify-center py-4">
                      <h3 className="text-sm font-bold text-sky-300">
                        {coachLang === 'am' ? 'የክፍል መፈተሻ ዝግጁ ነው' : 'Workshop Inspector Ready'}
                      </h3>
                      <p className="mt-1 text-xs text-slate-300">
                        {coachLang === 'am'
                          ? 'በቀጥታ በ3D ሞዴሉ ላይ ያለ ማንኛውንም ክፍል ይንኩ ወይም ከቀኝ ያለውን ዝርዝር ይምረጡ።'
                          : 'Click any component directly on the 3D Toyota Vitz XP130 or use the keyboard-accessible system list on the right to focus, isolate, and read EN/AM specs.'}
                      </p>
                    </div>
                  )}
                </div>

                {/* System Filter & Keyboard-Navigable Component List */}
                <div className="md:col-span-5">
                  <div className="mb-1.5 flex flex-wrap gap-1" role="group" aria-label="Filter by vehicle system">
                    <button
                      type="button"
                      onClick={() => setSystemFilter('all')}
                      aria-pressed={systemFilter === 'all'}
                      className={`rounded px-2 py-0.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        systemFilter === 'all'
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      All ({Object.keys(VITZ_PARTS).length})
                    </button>
                    {VITZ_SYSTEMS.map((sys) => (
                      <button
                        key={sys.id}
                        type="button"
                        onClick={() => setSystemFilter(sys.id)}
                        aria-pressed={systemFilter === sys.id}
                        className={`rounded px-2 py-0.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                          systemFilter === sys.id
                            ? 'bg-sky-600 text-white'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {coachLang === 'am' ? sys.labelAm : sys.labelEn}
                      </button>
                    ))}
                  </div>
                  <div
                    className="flex max-h-[168px] flex-wrap gap-1.5 overflow-y-auto pr-1"
                    role="listbox"
                    aria-label="Vehicle components"
                  >
                    {filteredParts.map((part) => (
                      <button
                        key={part.id}
                        type="button"
                        role="option"
                        aria-selected={selectedPartId === part.id}
                        onClick={() => handleSelectPartFromList(part.id)}
                        className={`rounded-md border px-2 py-1 text-[11px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                          selectedPartId === part.id
                            ? 'border-sky-400 bg-sky-600/30 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {coachLang === 'am' ? part.nameAm : part.name.split(' (')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: 12-STEP GUIDED ENGINE BAY LEARNING MODE */}
            {activeTab === 'tour' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-2 rounded-xl border border-emerald-500/35 bg-slate-900/90 p-3 md:col-span-7">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {coachLang === 'am'
                          ? `ደረጃ ${currentTourStep.stepNumber} / 12`
                          : `Step ${currentTourStep.stepNumber} of 12`}
                        {tourProgress.completed ? ' — COMPLETE' : ''}
                      </div>
                      <h3 className="text-sm font-bold text-white">
                        {coachLang === 'am' ? currentTourStep.titleAm : currentTourStep.titleEn}
                      </h3>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {!tourActive ? (
                        <button
                          type="button"
                          onClick={handleStartTour}
                          className="rounded-md bg-emerald-600 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        >
                          {tourProgress.completedStepNumbers.length > 0 ? 'Resume Tour' : 'Start Tour'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => sceneRef.current?.focusOnPart(currentTourStep.targetPartId)}
                          className="flex items-center gap-1 rounded-md border border-emerald-400/50 bg-emerald-950/70 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-900/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
                        >
                          <Focus className="h-3 w-3" />
                          <span>Focus Target</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleRestartTour}
                        className="rounded-md border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                      >
                        Restart
                      </button>
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full bg-emerald-500 transition-all"
                      style={{ width: `${tourPct}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>
                      {tourProgress.completedStepNumbers.length}/12 completed ({tourPct}%)
                    </span>
                    <span>Mistakes: {tourProgress.mistakes}</span>
                  </div>

                  <p className="text-xs leading-relaxed text-slate-200">
                    {coachLang === 'am'
                      ? currentTourStep.instructionAm
                      : currentTourStep.instructionEn}
                  </p>
                  <div className="rounded border border-amber-500/35 bg-amber-950/50 px-2 py-1 text-[11px] text-amber-200">
                    <strong>{coachLang === 'am' ? 'ደህንነት:' : 'Safety:'}</strong>{' '}
                    {coachLang === 'am'
                      ? currentTourStep.safetyReminderAm
                      : currentTourStep.safetyReminderEn}
                  </div>
                  {tourFeedback && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`rounded-lg border px-2.5 py-1.5 text-xs ${
                        tourFeedback.tone === 'ok'
                          ? 'border-emerald-500/50 bg-emerald-950/70 text-emerald-200'
                          : tourFeedback.tone === 'err'
                          ? 'border-rose-500/50 bg-rose-950/70 text-rose-200'
                          : 'border-sky-500/40 bg-sky-950/60 text-sky-200'
                      }`}
                    >
                      {tourFeedback.text}
                    </div>
                  )}
                </div>

                {/* 12-Step checklist */}
                <div className="grid max-h-[188px] grid-cols-2 gap-1.5 overflow-y-auto pr-1 md:col-span-5">
                  {ENGINE_BAY_TOUR.map((step, idx) => {
                    const done = tourProgress.completedStepNumbers.includes(step.stepNumber);
                    const isCurr = idx === tourProgress.currentStepIndex && !tourProgress.completed;
                    return (
                      <button
                        key={step.stepNumber}
                        type="button"
                        onClick={() => {
                          setTourProgress((prev) => ({
                            ...prev,
                            currentStepIndex: idx,
                            updatedAt: new Date().toISOString(),
                          }));
                          setTourActive(true);
                          setHoodOpen(true);
                          sceneRef.current?.focusOnPart(step.targetPartId);
                          setTourFeedback({
                            tone: 'info',
                            text: coachLang === 'am' ? step.instructionAm : step.instructionEn,
                          });
                        }}
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-left text-[10px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                          done
                            ? 'border-emerald-500/50 bg-emerald-950/60 text-emerald-200'
                            : isCurr
                            ? 'border-sky-400 bg-sky-950/60 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-3 w-3 shrink-0 text-emerald-400" />
                        ) : (
                          <span className="inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-full border border-slate-600 text-[9px]">
                            {step.stepNumber}
                          </span>
                        )}
                        <span className="truncate">
                          {coachLang === 'am' ? step.titleAm : step.titleEn}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* TAB 4: AI TROUBLESHOOTING COACH */}
            {activeTab === 'ai' && (
              <div className="flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-slate-400">
                    Simulated context attached: {activeFault.label} • {telemetry.rpm} RPM •{' '}
                    {telemetry.coolantTempC.toFixed(1)}°C • {telemetry.batteryVoltageV.toFixed(1)}V
                  </span>
                </div>

                <div className="max-h-28 space-y-2 overflow-y-auto rounded-xl border border-slate-800 bg-slate-950/90 p-2.5 text-xs">
                  {messages.map((msg) => (
                    <div
                      key={msg.id}
                      className={`rounded-lg px-2.5 py-1.5 ${
                        msg.role === 'user'
                          ? 'ml-8 bg-sky-600/25 text-sky-100'
                          : 'mr-8 bg-slate-800/90 text-slate-200'
                      }`}
                    >
                      {msg.content}
                    </div>
                  ))}
                  {coachLoading && (
                    <div className="mr-8 rounded-lg bg-slate-800/90 px-2.5 py-1.5 text-slate-400">
                      Analyzing simulated Toyota Vitz telemetry...
                    </div>
                  )}
                </div>

                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskCoach();
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={coachInput}
                    onChange={(e) => setCoachInput(e.target.value)}
                    placeholder={
                      coachLang === 'am'
                        ? 'ስለ Vitz 1NR-FE ሞተር፣ ባትሪ፣ ወይም ችግር ይጠይቁ...'
                        : 'Ask about 1NR-FE idle RPM, fuel trim, battery voltage, or active DTC...'
                    }
                    className="flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
                  />
                  <button
                    type="submit"
                    disabled={coachLoading || !coachInput.trim()}
                    className="flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500 disabled:opacity-50"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </div>
            )}

            <div className="mt-2 border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-400">
              Educational browser simulator only — values and specs are SIMULATED/EDUCATIONAL REFERENCE and not connected to a real vehicle. Always follow OEM manuals, rated jack stands, PPE, and qualified supervision.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

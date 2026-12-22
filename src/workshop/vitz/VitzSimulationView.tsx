import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Bot,
  Camera,
  ChevronDown,
  ChevronUp,
  Gauge,
  Layers,
  Power,
  Send,
  Volume2,
  VolumeX,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { runLocalChatReply } from '../../lib/localStore';
import { VitzSimulationScene } from './VitzSimulationScene';
import {
  evaluateClearDtcs,
  VITZ_CAMERA_PRESETS,
  VITZ_FAULTS,
  VITZ_PARTS,
  type VitzCameraPreset,
  type VitzFaultMode,
  type VitzPartId,
  type VitzTelemetry,
} from './vitzData';

interface VitzSimulationViewProps {
  onSwitchToFullLab: () => void;
}

type DockTab = 'controls' | 'inspector' | 'ai';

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
        'Toyota Vitz (XP130) 1NR-FE simulation ready. Start the engine, adjust throttle, or click any component to inspect its healthy specs. Switch language to አማርኛ anytime.',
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

  const activeFault = useMemo(
    () => VITZ_FAULTS.find((f) => f.id === faultMode) || VITZ_FAULTS[0],
    [faultMode]
  );

  const selectedPart = selectedPartId ? VITZ_PARTS[selectedPartId] : null;
  const hoveredPart = hoveredPartId ? VITZ_PARTS[hoveredPartId] : null;

  // Mount Three.js scene once with WebGL-unavailable fallback
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    try {
      const sim = new VitzSimulationScene(mount, {
        onSelectPart: (partId) => {
          setSelectedPartId(partId);
          if (partId) {
            setActiveTab('inspector');
            setDockCollapsed(false);
          }
        },
        onHoverPart: (partId) => {
          setHoveredPartId(partId);
        },
        onTelemetry: (next) => {
          setTelemetry(next);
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
        'WebGL 3D graphics are unavailable in this browser/session. Simulated OBD-II controls, component specs, and the bilingual AI Coach remain available below.'
      );
      return undefined;
    }
  }, []);

  // Push state updates cleanly without remounting WebGL
  useEffect(() => {
    sceneRef.current?.setState({
      engineRunning,
      hoodOpen,
      throttlePct,
      faultMode,
      selectedPartId,
    });
  }, [engineRunning, hoodOpen, throttlePct, faultMode, selectedPartId]);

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
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    if (preset === 'engine_bay') setHoodOpen(true);
    sceneRef.current?.setCameraPreset(preset);
  }, []);

  const handleSelectPartFromList = useCallback((partId: VitzPartId) => {
    setSelectedPartId(partId);
    sceneRef.current?.setState({ selectedPartId: partId });
    const spec = VITZ_PARTS[partId];
    if (spec.cameraPreset === 'engine_bay') setHoodOpen(true);
    sceneRef.current?.setCameraPreset(spec.cameraPreset);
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
        `OBD-II: RPM=${telemetry.rpm}, Coolant=${telemetry.coolantTempC.toFixed(1)}C, Voltage=${telemetry.batteryVoltageV.toFixed(1)}V, STFT=${telemetry.shortFuelTrimPct.toFixed(1)}%, MAF=${telemetry.mafGramsPerSec.toFixed(1)}g/s`,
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
      ? 'border-emerald-500/50 bg-emerald-950/90 text-emerald-300'
      : activeFault.severity === 'warning'
      ? 'border-amber-500/50 bg-amber-950/90 text-amber-300'
      : 'border-rose-500/50 bg-rose-950/90 text-rose-300';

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
    Math.abs(telemetry.shortFuelTrimPct) > 7
      ? 'text-amber-400'
      : 'text-emerald-400';

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0f141d] text-slate-100">
      {/* Isolated Full-Viewport WebGL Container */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />
      {webglError && (
        <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-[#0f141d] px-6 pb-48 text-center">
          <div className="max-w-md rounded-2xl border border-amber-500/40 bg-[#0e1522] p-5">
            <h2 className="text-sm font-bold text-amber-300">3D View Unavailable</h2>
            <p className="mt-1 text-xs text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {/* Top-Left Minimal Spec & Status Badge */}
      <div className="pointer-events-auto absolute left-4 top-4 z-20 flex max-w-[360px] flex-col gap-2">
        <div className="flex items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0e1522]/95 px-3 py-2 shadow-lg">
          <Link
            to={user ? '/dashboard' : '/'}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-white"
            aria-label="Back to dashboard"
          >
            <ArrowLeft className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold tracking-wide text-sky-400">
              TOYOTA VITZ (XP130)
            </h1>
            <p className="truncate text-[11px] text-slate-300">
              1NR-FE 1.3L Dual VVT-i • Workshop Simulation
            </p>
          </div>
        </div>

        <div
          className={`inline-flex w-fit items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] font-semibold tracking-wide ${badgeTone}`}
        >
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              activeFault.severity === 'healthy'
                ? 'bg-emerald-400'
                : activeFault.severity === 'warning'
                ? 'bg-amber-400'
                : 'bg-rose-400'
            }`}
          />
          <span>{activeFault.statusLabel}</span>
        </div>
      </div>

      {/* Hover Tooltip */}
      {hoveredPart && (
        <div className="pointer-events-none absolute left-4 top-28 z-20 rounded-lg border border-sky-500/40 bg-[#0e1522]/95 px-3 py-1.5 text-xs text-sky-200 shadow-lg">
          Click to inspect: <span className="font-semibold text-white">{hoveredPart.name}</span>
        </div>
      )}

      {/* Top-Right Compact Navigation & Camera Bar */}
      <div className="pointer-events-auto absolute right-4 top-4 z-20 flex flex-wrap items-center justify-end gap-2">
        <div className="hidden items-center gap-1 rounded-xl border border-slate-700/80 bg-[#0e1522]/95 p-1 md:flex">
          <Camera className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
          {VITZ_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => handleCameraPreset(preset.id)}
              className="rounded-lg px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              {preset.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => sceneRef.current?.resetCamera()}
            className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-sky-300 transition-colors hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            Reset Camera
          </button>
        </div>

        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          aria-label={muted ? 'Enable engine sound' : 'Mute engine sound'}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-700/80 bg-[#0e1522]/95 text-slate-300 hover:bg-slate-800 hover:text-white"
          title={muted ? 'Enable engine audio' : 'Mute engine audio'}
        >
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4 text-sky-400" />}
        </button>

        <Link
          to="/workshop/cvt"
          className="flex items-center gap-1.5 rounded-xl border border-sky-500/40 bg-[#0b1f3a]/95 px-3 py-2 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-900/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <span>CVT &amp; Lift Lab</span>
        </Link>

        <Link
          to="/campus"
          className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-[#0b261f]/95 px-3 py-2 text-xs font-semibold text-emerald-200 transition-colors hover:bg-emerald-900/60"
        >
          <span>AutoFix Campus</span>
        </Link>

        <button
          type="button"
          onClick={onSwitchToFullLab}
          className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-[#0c2233]/95 px-3 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-900/60"
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Full Diagnostic Lab</span>
        </button>
      </div>

      {/* Unified Collapsible Bottom Control Dock */}
      <div className="pointer-events-none absolute bottom-4 left-1/2 z-30 flex w-[95vw] max-w-[960px] -translate-x-1/2 flex-col items-center">
        {/* Collapse Toggle Handle */}
        <button
          type="button"
          onClick={() => setDockCollapsed((c) => !c)}
          className="pointer-events-auto mb-1 flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700/90 bg-[#0e1522]/95 px-3.5 py-1 text-[11px] font-semibold text-slate-300 hover:text-white"
          title="Shortcut: H"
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

        {/* Main Dock Body */}
        {!dockCollapsed && (
          <div className="pointer-events-auto w-full rounded-2xl border border-slate-700/90 bg-[#0d1421]/95 p-3 shadow-2xl">
            {/* Dock Tab Row */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab('controls')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'controls'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Gauge className="h-3.5 w-3.5" />
                  <span>Controls & OBD-II</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('inspector')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'inspector'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>Inspector</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('ai')}
                  className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    activeTab === 'ai'
                      ? 'bg-sky-600 text-white'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Bot className="h-3.5 w-3.5" />
                  <span>AI Coach</span>
                </button>
              </div>

              <div className="hidden items-center gap-2 text-[11px] text-slate-400 sm:flex">
                <span>Drag: Rotate</span>
                <span>•</span>
                <span>Right-drag: Pan</span>
                <span>•</span>
                <span>Scroll: Zoom</span>
                <span>•</span>
                <span>Click Parts: Inspect</span>
              </div>
            </div>

            {/* TAB 1: CONTROLS & LIVE OBD-II TELEMETRY */}
            {activeTab === 'controls' && (
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                <div className="flex flex-col gap-2.5 lg:col-span-5">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={handleToggleEngine}
                      className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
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
                      className={`flex-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        hoodOpen
                          ? 'border-sky-400 bg-sky-600 text-white hover:bg-sky-500'
                          : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {hoodOpen ? 'Hood: Open' : 'Hood: Closed'}
                    </button>
                  </div>

                  <div>
                    <div className="mb-1 flex items-center justify-between text-[11px] text-slate-300">
                      <span>Throttle / Accelerator</span>
                      <span className="font-mono font-bold text-sky-400">{throttlePct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={throttlePct}
                      disabled={!engineRunning}
                      onChange={(e) => setThrottlePct(Number(e.target.value))}
                      className="h-2 w-full cursor-pointer accent-sky-400 disabled:cursor-not-allowed disabled:opacity-45"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-[11px] text-slate-400">
                      Simulation Scenario (Healthy Baseline / Fault Injection)
                    </label>
                    <select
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

                {/* Live Simulated OBD-II Grid */}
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

            {/* TAB 2: COMPONENT INSPECTOR */}
            {activeTab === 'inspector' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="rounded-xl border border-slate-800 bg-slate-900/90 p-3 md:col-span-7">
                  {selectedPart ? (
                    <>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                            {selectedPart.system}
                          </div>
                          <h3 className="text-sm font-bold text-white">{selectedPart.name}</h3>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            void handleAskCoach(
                              coachLang === 'am'
                                ? `ስለ ${selectedPart.name} ጤናማ መለኪያ እና የምርመራ እርምጃዎች አብራራልኝ።`
                                : `Explain how to inspect and test ${selectedPart.name} on the Toyota Vitz 1NR-FE.`
                            )
                          }
                          className="rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/25"
                        >
                          Ask AI Coach
                        </button>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-200">
                        {coachLang === 'am' ? selectedPart.amharicSummary : selectedPart.healthyDesc}
                      </p>
                      <div className="mt-2 inline-flex items-center gap-1.5 rounded bg-slate-800 px-2 py-1 font-mono text-[11px] text-emerald-300">
                        <Activity className="h-3 w-3" />
                        <span>{selectedPart.healthyRange}</span>
                      </div>
                      <div className="mt-2 grid grid-cols-1 gap-1.5 text-[11px]">
                        <div className="rounded border border-slate-700 bg-slate-800/70 px-2 py-1 text-sky-200">
                          <strong>Inspection:</strong> {selectedPart.inspectionAdvice}
                        </div>
                        <div className="rounded border border-amber-500/35 bg-amber-950/50 px-2 py-1 text-amber-200">
                          <strong>Safety:</strong> {selectedPart.safetyNote}
                        </div>
                      </div>
                      {selectedPart.faultNotes?.[faultMode] && (
                        <div className="mt-2 rounded-lg border border-amber-500/40 bg-amber-950/60 p-2 text-xs text-amber-200">
                          {selectedPart.faultNotes[faultMode]}
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="flex h-full flex-col justify-center py-2">
                      <h3 className="text-sm font-bold text-sky-300">Workshop Inspector Ready</h3>
                      <p className="mt-1 text-xs text-slate-300">
                        Click directly on any part of the Toyota Vitz (Engine Block, Valve Cover,
                        Ignition Coils, 12V Battery, Alternator, Air Filter, Radiator, or Wheels)
                        to inspect healthy factory operating parameters.
                      </p>
                    </div>
                  )}
                </div>

                <div className="md:col-span-5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                    <span>Quick Jump to Part</span>
                    <div className="flex rounded border border-slate-700 bg-slate-900 p-0.5 text-[10px]">
                      <button
                        type="button"
                        onClick={() => setCoachLang('en')}
                        className={`rounded px-1.5 py-0.5 ${
                          coachLang === 'en' ? 'bg-sky-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        EN
                      </button>
                      <button
                        type="button"
                        onClick={() => setCoachLang('am')}
                        className={`rounded px-1.5 py-0.5 ${
                          coachLang === 'am' ? 'bg-sky-600 text-white' : 'text-slate-400'
                        }`}
                      >
                        አማ
                      </button>
                    </div>
                  </div>
                  <div className="flex max-h-[126px] flex-wrap gap-1.5 overflow-y-auto pr-1">
                    {(Object.keys(VITZ_PARTS) as VitzPartId[]).map((pid) => (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => handleSelectPartFromList(pid)}
                        className={`rounded-md border px-2 py-1 text-[11px] transition-colors ${
                          selectedPartId === pid
                            ? 'border-sky-400 bg-sky-600/30 text-white'
                            : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                        }`}
                      >
                        {VITZ_PARTS[pid].name.split(' (')[0]}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: AI TROUBLESHOOTING COACH */}
            {activeTab === 'ai' && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    Live context attached: {activeFault.label} • {telemetry.rpm} RPM •{' '}
                    {telemetry.coolantTempC.toFixed(1)}°C • {telemetry.batteryVoltageV.toFixed(1)}V
                  </span>
                  <div className="flex rounded border border-slate-700 bg-slate-900 p-0.5 text-[10px]">
                    <button
                      type="button"
                      onClick={() => setCoachLang('en')}
                      className={`rounded px-2 py-0.5 ${
                        coachLang === 'en' ? 'bg-sky-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      English
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoachLang('am')}
                      className={`rounded px-2 py-0.5 ${
                        coachLang === 'am' ? 'bg-sky-600 text-white' : 'text-slate-400'
                      }`}
                    >
                      አማርኛ
                    </button>
                  </div>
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
                      Analyzing live Toyota Vitz telemetry...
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
              Educational browser simulator only — values are SIMULATED and not connected to a real vehicle. Real servicing requires OEM manuals, rated jack stands, PPE, and qualified supervision.
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

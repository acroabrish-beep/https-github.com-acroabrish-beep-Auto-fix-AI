import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, Bot, Pause, Play, X } from 'lucide-react';
import {
  generateOscilloscopeSamples,
  OSCILLOSCOPE_SIGNAL_META,
} from '../sim/engineManagement';
import type {
  CircuitState,
  EngineManagementState,
  OscilloscopeSignalId,
} from '../trades/types';

interface OscilloscopeModalProps {
  open: boolean;
  onClose: () => void;
  ems: EngineManagementState;
  circuit: CircuitState;
  rpm: number;
  channelA: OscilloscopeSignalId;
  channelB: OscilloscopeSignalId;
  onChangeChannelA: (sig: OscilloscopeSignalId) => void;
  onChangeChannelB: (sig: OscilloscopeSignalId) => void;
  onAskAiAboutWaveform: (summaryText: string) => void;
}

const TIMEBASES_MS = [10, 25, 60, 200];
const VOLTS_PER_DIV = [0.5, 1, 2, 5, 10, 20];
const SIGNAL_OPTIONS = Object.values(OSCILLOSCOPE_SIGNAL_META);

export const OscilloscopeModal: React.FC<OscilloscopeModalProps> = ({
  open,
  onClose,
  ems,
  circuit,
  rpm,
  channelA,
  channelB,
  onChangeChannelA,
  onChangeChannelB,
  onAskAiAboutWaveform,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [windowMs, setWindowMs] = useState<number>(60);
  const [voltsPerDivA, setVoltsPerDivA] = useState<number>(
    OSCILLOSCOPE_SIGNAL_META[channelA].defaultVoltsPerDiv
  );
  const [voltsPerDivB, setVoltsPerDivB] = useState<number>(
    OSCILLOSCOPE_SIGNAL_META[channelB].defaultVoltsPerDiv
  );
  const [frozen, setFrozen] = useState(false);
  const [phaseSec, setPhaseSec] = useState(0);

  useEffect(() => {
    setVoltsPerDivA(OSCILLOSCOPE_SIGNAL_META[channelA].defaultVoltsPerDiv);
  }, [channelA]);

  useEffect(() => {
    setVoltsPerDivB(OSCILLOSCOPE_SIGNAL_META[channelB].defaultVoltsPerDiv);
  }, [channelB]);

  useEffect(() => {
    if (!open || frozen) return;
    let rafId = 0;
    let lastTs = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;
      setPhaseSec((p) => p + dt * 0.65);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open, frozen]);

  const samplesA = useMemo(
    () =>
      generateOscilloscopeSamples({
        signalId: channelA,
        ems,
        circuit,
        rpm,
        windowMs,
        phaseTimeSec: phaseSec,
        sampleCount: 280,
      }),
    [channelA, circuit, ems, phaseSec, rpm, windowMs]
  );

  const samplesB = useMemo(
    () =>
      generateOscilloscopeSamples({
        signalId: channelB,
        ems,
        circuit,
        rpm,
        windowMs,
        phaseTimeSec: phaseSec,
        sampleCount: 280,
      }),
    [channelB, circuit, ems, phaseSec, rpm, windowMs]
  );

  const statsA = useMemo(() => {
    const min = Math.min(...samplesA);
    const max = Math.max(...samplesA);
    return { min, max, vpp: Math.max(0, max - min) };
  }, [samplesA]);

  const statsB = useMemo(() => {
    const min = Math.min(...samplesB);
    const max = Math.max(...samplesB);
    return { min, max, vpp: Math.max(0, max - min) };
  }, [samplesB]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Dark lab graticule background
    ctx.fillStyle = '#060a10';
    ctx.fillRect(0, 0, w, h);

    // 10x8 divisions grid
    const cols = 10;
    const rows = 8;
    ctx.strokeStyle = '#152236';
    ctx.lineWidth = 1;
    for (let c = 1; c < cols; c++) {
      const x = (c / cols) * w;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let r = 1; r < rows; r++) {
      const y = (r / rows) * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Center 0V baseline axes
    const midY = h * 0.62;
    ctx.strokeStyle = '#253957';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(w, midY);
    ctx.stroke();

    const drawTrace = (samples: number[], vPerDiv: number, color: string) => {
      const pxPerDiv = h / rows;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      samples.forEach((v, idx) => {
        const x = (idx / (samples.length - 1)) * w;
        const y = midY - (v / vPerDiv) * pxPerDiv;
        const clampedY = Math.max(6, Math.min(h - 6, y));
        if (idx === 0) ctx.moveTo(x, clampedY);
        else ctx.lineTo(x, clampedY);
      });
      ctx.stroke();
    };

    drawTrace(samplesB, voltsPerDivB, '#22d3ee');
    drawTrace(samplesA, voltsPerDivA, '#ef4444');
  }, [open, samplesA, samplesB, voltsPerDivA, voltsPerDivB]);

  if (!open) return null;

  const metaA = OSCILLOSCOPE_SIGNAL_META[channelA];
  const metaB = OSCILLOSCOPE_SIGNAL_META[channelB];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Dual-Channel Automotive Lab Oscilloscope"
    >
      <div className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700 bg-[#0d131d] p-5 text-slate-100 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Activity className="h-5 w-5 text-red-400" />
            <div>
              <h2 className="text-base font-bold text-white">
                Dual-Channel Digital Storage Oscilloscope (Electude Level 1 Lab)
              </h2>
              <p className="text-xs text-slate-400">
                Key: <span className="font-mono font-bold text-amber-300">{circuit.keyState}</span> · RPM:{' '}
                <span className="font-mono font-bold tabular-nums text-cyan-300">
                  {Math.round(ems.canStartAndRun ? rpm : circuit.keyState === 'CRANK' ? 260 : 0)}
                </span>{' '}
                · Fuel Rail:{' '}
                <span className="font-mono font-bold tabular-nums text-emerald-300">
                  {ems.fuelRailPressureBar.toFixed(2)} bar
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFrozen((f) => !f)}
              className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                frozen
                  ? 'border-amber-500/60 bg-amber-500/20 text-amber-200'
                  : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              {frozen ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              <span>{frozen ? 'Resume Trigger' : 'Hold / Freeze'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close oscilloscope"
              className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Channel Controls */}
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-red-500/35 bg-[#090e16] p-2.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-red-400">
              <span>CHANNEL 1 (RED)</span>
              <span className="font-mono tabular-nums">
                {statsA.vpp.toFixed(2)} Vpp
              </span>
            </div>
            <select
              value={channelA}
              onChange={(e) => onChangeChannelA(e.target.value as OscilloscopeSignalId)}
              aria-label="Oscilloscope Channel 1 Signal"
              className="mt-1.5 w-full rounded border border-slate-700 bg-[#0d131d] px-2 py-1.5 text-xs text-white outline-none focus:border-red-400"
            >
              {SIGNAL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>{metaA.specRange}</span>
              <select
                value={voltsPerDivA}
                onChange={(e) => setVoltsPerDivA(Number(e.target.value))}
                aria-label="Channel 1 Volts per division"
                className="shrink-0 rounded border border-slate-700 bg-[#0d131d] px-1.5 py-0.5 font-mono text-red-300"
              >
                {VOLTS_PER_DIV.map((v) => (
                  <option key={v} value={v}>
                    {v}V/div
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-lg border border-cyan-500/35 bg-[#090e16] p-2.5">
            <div className="flex items-center justify-between text-[11px] font-bold text-cyan-300">
              <span>CHANNEL 2 (CYAN)</span>
              <span className="font-mono tabular-nums">
                {statsB.vpp.toFixed(2)} Vpp
              </span>
            </div>
            <select
              value={channelB}
              onChange={(e) => onChangeChannelB(e.target.value as OscilloscopeSignalId)}
              aria-label="Oscilloscope Channel 2 Signal"
              className="mt-1.5 w-full rounded border border-slate-700 bg-[#0d131d] px-2 py-1.5 text-xs text-white outline-none focus:border-cyan-400"
            >
              {SIGNAL_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.shortLabel}
                </option>
              ))}
            </select>
            <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] text-slate-400">
              <span>{metaB.specRange}</span>
              <select
                value={voltsPerDivB}
                onChange={(e) => setVoltsPerDivB(Number(e.target.value))}
                aria-label="Channel 2 Volts per division"
                className="shrink-0 rounded border border-slate-700 bg-[#0d131d] px-1.5 py-0.5 font-mono text-cyan-300"
              >
                {VOLTS_PER_DIV.map((v) => (
                  <option key={v} value={v}>
                    {v}V/div
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-slate-800 bg-[#090e16] p-2.5">
            <div>
              <span className="block text-[11px] font-bold text-slate-300">
                TIMEBASE (WINDOW)
              </span>
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {TIMEBASES_MS.map((ms) => (
                  <button
                    key={ms}
                    type="button"
                    onClick={() => setWindowMs(ms)}
                    className={`rounded px-1.5 py-1 font-mono text-[11px] font-bold ${
                      windowMs === ms
                        ? 'bg-amber-400 text-slate-950'
                        : 'border border-slate-700 bg-[#0d131d] text-slate-300 hover:text-white'
                    }`}
                  >
                    {ms}ms
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                onAskAiAboutWaveform(
                  `Oscilloscope Capture (${windowMs}ms): CH1 ${metaA.shortLabel} = ${statsA.vpp.toFixed(2)} Vpp (Min ${statsA.min.toFixed(2)}V / Max ${statsA.max.toFixed(2)}V) | CH2 ${metaB.shortLabel} = ${statsB.vpp.toFixed(2)} Vpp. Explain what this waveform proves and whether there is a fault.`
                );
                onClose();
              }}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>Ask AI Coach to Explain Waveform</span>
            </button>
          </div>
        </div>

        {/* Live Canvas Screen */}
        <div className="mt-3 overflow-hidden rounded-lg border border-slate-800 bg-[#060a10] p-2">
          <canvas
            ref={canvasRef}
            width={820}
            height={300}
            className="h-64 w-full rounded bg-[#060a10]"
          />
        </div>

        {/* Live Measured Cursor Strip */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className="rounded-lg border border-slate-800 bg-[#0b1018] p-2 font-mono">
            <span className="block text-[10px] text-slate-400">CH1 PEAK / MIN</span>
            <span className="font-bold tabular-nums text-red-300">
              {statsA.max.toFixed(2)}V / {statsA.min.toFixed(2)}V
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b1018] p-2 font-mono">
            <span className="block text-[10px] text-slate-400">CH2 PEAK / MIN</span>
            <span className="font-bold tabular-nums text-cyan-300">
              {statsB.max.toFixed(2)}V / {statsB.min.toFixed(2)}V
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b1018] p-2 font-mono">
            <span className="block text-[10px] text-slate-400">INJECTOR PULSE</span>
            <span className="font-bold tabular-nums text-emerald-300">
              {ems.injectorPulseMs.toFixed(2)} ms · {ems.injectorCoilOhm > 1000 ? 'OL Ω' : `${ems.injectorCoilOhm} Ω`}
            </span>
          </div>
          <div className="rounded-lg border border-slate-800 bg-[#0b1018] p-2 font-mono">
            <span className="block text-[10px] text-slate-400">CKP / 5V REF</span>
            <span className="font-bold tabular-nums text-amber-300">
              {ems.ckpHz} Hz · {ems.ecm5vRefV.toFixed(2)}V
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

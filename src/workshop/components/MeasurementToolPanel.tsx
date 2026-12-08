import React from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  ArrowLeftRight,
  Bot,
  CheckCircle2,
  Gauge,
  Ruler,
  ScanLine,
  ShieldAlert,
  Volume2,
  Zap,
} from 'lucide-react';
import { CIRCUIT_NODE_LABELS } from '../sim/circuit';
import type {
  CircuitNodeId,
  ComponentId,
  MeasurementReading,
  MultimeterMode,
  ToolId,
} from '../trades/types';

interface MeasurementToolPanelProps {
  activeTool: ToolId;
  multimeterMode: MultimeterMode;
  onChangeMultimeterMode: (mode: MultimeterMode) => void;
  redProbeNode: CircuitNodeId;
  blackProbeNode: CircuitNodeId;
  onChangeRedProbeNode: (node: CircuitNodeId) => void;
  onChangeBlackProbeNode: (node: CircuitNodeId) => void;
  onSwapProbes: () => void;
  lastMeasurement: MeasurementReading | null;
  onQuickProbe: (componentId: ComponentId) => void;
  onAskAiAboutReading: (reading: MeasurementReading) => void;
  onOpenOscilloscope?: () => void;
}

const MULTIMETER_MODES: Array<{ id: MultimeterMode; label: string; short: string }> = [
  { id: 'dc_volts', label: 'DC Volts (20V⎓)', short: 'V⎓' },
  { id: 'voltage_drop', label: 'Voltage Drop (mV)', short: 'mV' },
  { id: 'ac_volts', label: 'AC Volts (V~)', short: 'V~' },
  { id: 'resistance', label: 'Resistance (Ω)', short: 'Ω' },
  { id: 'continuity', label: 'Continuity (🔊)', short: '🔊' },
  { id: 'dc_amps', label: 'DC Amps (A⎓)', short: 'A⎓' },
  { id: 'charging_ripple', label: 'AC Ripple (mV)', short: 'mV~' },
];

const QUICK_PROBES_BY_TOOL: Partial<Record<ToolId, Array<{ id: ComponentId; label: string }>>> = {
  multimeter: [
    { id: 'battery', label: 'Battery (+)' },
    { id: 'alternator', label: 'Alt B+' },
    { id: 'main_fuse', label: 'Main Fuse' },
    { id: 'ground_strap', label: 'Ground Strap' },
    { id: 'starter_relay', label: 'Starter Relay' },
    { id: 'starter_motor', label: 'Starter B+' },
    { id: 'ignition_switch', label: 'Ign Switch' },
    { id: 'voltage_regulator', label: 'Regulator' },
  ],
  thickness_gauge: [
    { id: 'brake_pads', label: 'Brake Pads' },
    { id: 'brake_rotor', label: 'Brake Rotor' },
    { id: 'spark_plugs', label: 'Spark Plug Gap' },
    { id: 'oil_dipstick', label: 'Oil Dipstick' },
  ],
  compression_gauge: [
    { id: 'engine_block', label: 'Cylinder Compression' },
    { id: 'pistons', label: 'Piston Cylinder 1' },
    { id: 'oil_filter', label: 'Oil Pressure' },
    { id: 'radiator', label: 'Cooling Pressure' },
  ],
  torque_wrench: [
    { id: 'oil_drain_plug', label: 'Drain Plug (35 Nm)' },
    { id: 'spark_plugs', label: 'Spark Plugs (22 Nm)' },
    { id: 'brake_caliper', label: 'Caliper (34 Nm)' },
    { id: 'wheel_fl', label: 'Wheel Lugs (110 Nm)' },
  ],
  obd_scanner: [
    { id: 'obd_port', label: 'OBD-II ECU Scan' },
    { id: 'dashboard', label: 'Instrument Cluster' },
  ],
  oscilloscope: [
    { id: 'ckp_sensor', label: 'CKP 60-2' },
    { id: 'cmp_sensor', label: 'CMP Hall' },
    { id: 'fuel_injectors', label: 'Injector #1' },
    { id: 'ignition_coils', label: 'Ign Coil #1' },
    { id: 'tps_throttle', label: 'TPS Sweep' },
    { id: 'o2_sensor', label: 'O2 Lambda' },
  ],
  fuel_pressure_gauge: [
    { id: 'fuel_injectors', label: 'Fuel Rail (3.8 bar)' },
    { id: 'fuel_pump', label: 'Electric Fuel Pump' },
  ],
};

function getToolHeader(toolId: ToolId): { title: string; icon: React.ElementType; accent: string } {
  switch (toolId) {
    case 'multimeter':
      return { title: 'Digital Multimeter · DMM', icon: Zap, accent: 'text-amber-300' };
    case 'oscilloscope':
      return { title: '2-Ch Digital Lab Oscilloscope', icon: Activity, accent: 'text-red-400' };
    case 'fuel_pressure_gauge':
      return { title: 'EFI Fuel Rail Pressure Gauge', icon: Gauge, accent: 'text-emerald-300' };
    case 'thickness_gauge':
      return { title: 'Caliper & Feeler Gauge', icon: Ruler, accent: 'text-cyan-300' };
    case 'compression_gauge':
      return { title: 'Compression & Pressure Gauge', icon: Activity, accent: 'text-emerald-300' };
    case 'torque_wrench':
      return { title: 'Digital Torque Wrench', icon: Gauge, accent: 'text-amber-300' };
    default:
      return { title: 'OBD-II Diagnostic Scanner', icon: ScanLine, accent: 'text-cyan-300' };
  }
}

const NODE_OPTIONS = Object.entries(CIRCUIT_NODE_LABELS) as Array<
  [CircuitNodeId, { label: string; componentId: ComponentId }]
>;

export const MeasurementToolPanel: React.FC<MeasurementToolPanelProps> = ({
  activeTool,
  multimeterMode,
  onChangeMultimeterMode,
  redProbeNode,
  blackProbeNode,
  onChangeRedProbeNode,
  onChangeBlackProbeNode,
  onSwapProbes,
  lastMeasurement,
  onQuickProbe,
  onAskAiAboutReading,
  onOpenOscilloscope,
}) => {
  const { t } = useTranslation();

  const isMeasurementTool =
    activeTool === 'multimeter' ||
    activeTool === 'oscilloscope' ||
    activeTool === 'fuel_pressure_gauge' ||
    activeTool === 'thickness_gauge' ||
    activeTool === 'compression_gauge' ||
    activeTool === 'torque_wrench' ||
    activeTool === 'obd_scanner';

  if (!isMeasurementTool) return null;

  const { title, icon: HeaderIcon, accent } = getToolHeader(activeTool);
  const quickProbes = QUICK_PROBES_BY_TOOL[activeTool] || [];
  const matchesTool = lastMeasurement && lastMeasurement.toolId === activeTool;

  const statusBadgeStyle = !matchesTool
    ? 'border-slate-700 bg-slate-800 text-slate-300'
    : lastMeasurement.status === 'pass'
      ? 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300'
      : lastMeasurement.status === 'warning'
        ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
        : 'border-red-500/50 bg-red-500/15 text-red-300';

  const statusLabel = !matchesTool
    ? t('workshop.ready', { defaultValue: 'READY' })
    : lastMeasurement.safetyBlocked
      ? 'LIVE LOCK'
      : lastMeasurement.status === 'pass'
        ? t('workshop.pass_spec', { defaultValue: 'PASS / SPEC' })
        : lastMeasurement.status === 'warning'
          ? t('workshop.caution', { defaultValue: 'CAUTION' })
          : t('workshop.fault', { defaultValue: 'FAULT' });

  return (
    <div className="pointer-events-auto absolute bottom-14 left-3 z-20 w-[355px] max-w-[calc(100%-1.5rem)] rounded-xl border border-slate-700/90 bg-[#0e1520] p-3 text-slate-100 shadow-2xl xl:bottom-3">
      {/* Instrument Title Bar */}
      <div className="flex items-center justify-between gap-2 border-b border-slate-800 pb-2">
        <div className="flex items-center gap-1.5">
          <HeaderIcon className={`h-4 w-4 shrink-0 ${accent}`} />
          <span className="text-xs font-bold tracking-tight text-white">{title}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-[9px] text-slate-400">SIM</span>
          <span className={`rounded border px-1.5 py-0.5 font-mono text-[10px] font-bold ${statusBadgeStyle}`}>
            {statusLabel}
          </span>
        </div>
      </div>

      {/* Multimeter 6-Mode Selector + Red/Black Probe Node Placement */}
      {activeTool === 'multimeter' && (
        <div className="mt-2 space-y-2">
          <div className="grid grid-cols-6 gap-1 rounded-lg bg-[#090e16] p-1">
            {MULTIMETER_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onChangeMultimeterMode(m.id)}
                title={m.label}
                className={`rounded px-1 py-1 font-mono text-[11px] font-semibold transition-colors ${
                  multimeterMode === m.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {m.short}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5 rounded-lg border border-slate-800 bg-[#090e16] p-1.5 text-[10px]">
            <label className="block min-w-0">
              <span className="mb-0.5 block font-semibold text-red-400">
                {t('workshop.red_probe', { defaultValue: 'Red (+)' })}
              </span>
              <select
                value={redProbeNode}
                onChange={(e) => onChangeRedProbeNode(e.target.value as CircuitNodeId)}
                aria-label="Red positive probe test node"
                className="w-full rounded border border-red-500/40 bg-[#0e1520] px-1.5 py-1 font-mono text-[10px] text-white outline-none focus:border-red-400"
              >
                {NODE_OPTIONS.map(([id, info]) => (
                  <option key={id} value={id}>
                    {info.label}
                  </option>
                ))}
              </select>
            </label>

            <button
              type="button"
              onClick={onSwapProbes}
              title={t('workshop.swap_polarity', { defaultValue: 'Swap Red / Black Probe Polarity' })}
              aria-label="Swap Red and Black probes"
              className="mb-0.5 rounded border border-slate-700 bg-[#141d2b] p-1 text-cyan-300 hover:border-cyan-400 hover:text-white"
            >
              <ArrowLeftRight className="h-3.5 w-3.5" />
            </button>

            <label className="block min-w-0">
              <span className="mb-0.5 block font-semibold text-slate-300">
                {t('workshop.black_probe', { defaultValue: 'Black (-)' })}
              </span>
              <select
                value={blackProbeNode}
                onChange={(e) => onChangeBlackProbeNode(e.target.value as CircuitNodeId)}
                aria-label="Black COM probe test node"
                className="w-full rounded border border-slate-600 bg-[#0e1520] px-1.5 py-1 font-mono text-[10px] text-white outline-none focus:border-cyan-400"
              >
                {NODE_OPTIONS.map(([id, info]) => (
                  <option key={id} value={id}>
                    {info.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}

      {/* Digital LCD Readout */}
      <div
        className={`mt-2 rounded-lg border p-2.5 ${
          matchesTool && lastMeasurement.safetyBlocked
            ? 'border-red-500/70 bg-red-950/35'
            : 'border-slate-800 bg-[#080d14]'
        }`}
      >
        {matchesTool ? (
          <>
            <div className="flex items-baseline justify-between gap-2">
              <span className="truncate text-[11px] font-medium text-cyan-300">
                {lastMeasurement.componentName}
              </span>
              <span className="shrink-0 font-mono text-[10px] text-slate-400">
                {lastMeasurement.modeLabel}
              </span>
            </div>

            <div className="mt-1 flex items-baseline justify-between gap-2">
              <div
                className={`font-mono text-2xl font-bold tracking-tight tabular-nums ${
                  lastMeasurement.safetyBlocked
                    ? 'text-red-400'
                    : lastMeasurement.status === 'fault'
                      ? 'text-amber-300'
                      : 'text-emerald-300'
                }`}
              >
                {lastMeasurement.value}{' '}
                <span className="text-xs font-semibold text-slate-300">{lastMeasurement.unit}</span>
              </div>
              {lastMeasurement.status === 'pass' ? (
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              ) : (
                <ShieldAlert className="h-4 w-4 shrink-0 text-amber-400" />
              )}
            </div>

            <p className="mt-1 font-mono text-[10px] text-slate-400">
              Spec: {lastMeasurement.specRange}
            </p>
            <p className="mt-1.5 text-[11px] leading-snug text-amber-200">
              {lastMeasurement.summaryAm}
            </p>
            <p className="mt-0.5 text-[11px] leading-snug text-slate-300">
              {lastMeasurement.summaryEn}
            </p>

            <button
              type="button"
              onClick={() => onAskAiAboutReading(lastMeasurement)}
              className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border border-cyan-500/40 bg-cyan-500/15 py-1.5 text-[11px] font-semibold text-cyan-200 hover:bg-cyan-500/25"
            >
              <Bot className="h-3.5 w-3.5" />
              <span>{t('workshop.explain_reading', { defaultValue: 'Explain Reading (AI Coach)' })}</span>
            </button>
            {activeTool === 'oscilloscope' && onOpenOscilloscope && (
              <button
                type="button"
                onClick={onOpenOscilloscope}
                className="mt-1.5 flex w-full items-center justify-center gap-1.5 rounded-md border border-red-500/50 bg-red-500/15 py-1.5 text-[11px] font-bold text-red-200 hover:bg-red-500/25"
              >
                <Activity className="h-3.5 w-3.5" />
                <span>Open 2-Ch Live Oscilloscope</span>
              </button>
            )}
          </>
        ) : (
          <div className="py-2 text-center">
            <div className="flex items-center justify-center gap-1.5 font-mono text-sm font-bold text-slate-400">
              <Volume2 className="h-4 w-4 text-cyan-400" />
              <span>--.--</span>
            </div>
            <p className="mt-1 text-[11px] text-slate-400">
              {t('workshop.click_to_measure', {
                defaultValue: 'Click a 3D component or choose a test node below to measure live values.',
              })}
            </p>
          </div>
        )}
      </div>

      {/* Quick Test Probe Points */}
      {quickProbes.length > 0 && (
        <div className="mt-2">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            {t('workshop.quick_test_points', { defaultValue: 'Quick Test Points' })}
          </p>
          <div className="flex flex-wrap gap-1">
            {quickProbes.map((probe) => (
              <button
                key={probe.id}
                type="button"
                onClick={() => onQuickProbe(probe.id)}
                className="rounded border border-slate-700 bg-[#141d2b] px-2 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400 hover:text-white"
              >
                {probe.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

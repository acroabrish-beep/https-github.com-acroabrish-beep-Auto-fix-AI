import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Cpu,
  ShieldAlert,
  Wrench,
  X,
} from 'lucide-react';
import { CIRCUIT_NODE_LABELS } from '../sim/circuit';
import type {
  CircuitNodeId,
  CircuitState,
  ComponentId,
  EngineManagementState,
  IgnitionKeyState,
  MeasurementReading,
  MultimeterMode,
  OscilloscopeSignalId,
} from '../trades/types';
import { BreakoutBoxPanel } from './BreakoutBoxPanel';

interface CircuitDiagramPanelProps {
  open: boolean;
  onClose: () => void;
  circuit: CircuitState;
  ems?: EngineManagementState;
  disconnectedConnectors?: Set<ComponentId>;
  onToggleConnector?: (componentId: ComponentId) => void;
  onOpenScopeWithSignal?: (signalId: OscilloscopeSignalId) => void;
  redProbeNode: CircuitNodeId;
  blackProbeNode: CircuitNodeId;
  onSetRedProbeNode: (node: CircuitNodeId) => void;
  onSetBlackProbeNode: (node: CircuitNodeId) => void;
  onSwapProbes: () => void;
  onSelectComponent: (componentId: ComponentId) => void;
  onSelectKeyState?: (key: IgnitionKeyState) => void;
  lastMeasurement?: MeasurementReading | null;
  multimeterMode: MultimeterMode;
  onChangeMultimeterMode: (mode: MultimeterMode) => void;
  embedded?: boolean;
}

interface DiagramNodePos {
  id: CircuitNodeId;
  x: number;
  y: number;
  shortLabel: string;
  align?: 'top' | 'bottom' | 'left' | 'right';
}

const NODE_POSITIONS: DiagramNodePos[] = [
  { id: 'BAT_POS', x: 118, y: 120, shortLabel: 'BAT (+)', align: 'top' },
  { id: 'BAT_NEG', x: 118, y: 315, shortLabel: 'BAT (-)', align: 'bottom' },
  { id: 'CHASSIS_GND', x: 255, y: 315, shortLabel: 'CHASSIS GND', align: 'bottom' },
  { id: 'FUSIBLE_LINK_OUT', x: 220, y: 72, shortLabel: 'FUSIBLE 80A', align: 'top' },
  { id: 'ALT_B_PLUS', x: 350, y: 55, shortLabel: 'ALT B+', align: 'top' },
  { id: 'MAIN_FUSE_IN', x: 265, y: 120, shortLabel: 'FUSE IN', align: 'top' },
  { id: 'MAIN_FUSE_OUT', x: 380, y: 120, shortLabel: 'FUSE OUT', align: 'top' },
  { id: 'OBD_PIN16', x: 380, y: 195, shortLabel: 'OBD PIN 16', align: 'left' },
  { id: 'IGN_ACC', x: 525, y: 80, shortLabel: 'IGN ACC', align: 'top' },
  { id: 'ACCESSORY_BUS', x: 690, y: 80, shortLabel: 'ACC BUS', align: 'top' },
  { id: 'IGN_RUN', x: 525, y: 145, shortLabel: 'IGN RUN', align: 'top' },
  { id: 'ECU_IGN_RAIL', x: 690, y: 145, shortLabel: 'ECU / COILS', align: 'top' },
  { id: 'IGN_START', x: 525, y: 215, shortLabel: 'IGN START', align: 'bottom' },
  { id: 'STARTER_RELAY_OUT', x: 635, y: 215, shortLabel: 'RELAY OUT', align: 'top' },
  { id: 'STARTER_B', x: 690, y: 280, shortLabel: 'STARTER B+', align: 'bottom' },
];

export const CircuitDiagramPanel: React.FC<CircuitDiagramPanelProps> = ({
  open,
  onClose,
  circuit,
  ems,
  disconnectedConnectors = new Set<ComponentId>(),
  onToggleConnector,
  onOpenScopeWithSignal,
  redProbeNode,
  blackProbeNode,
  onSetRedProbeNode,
  onSetBlackProbeNode,
  onSwapProbes,
  onSelectComponent,
  onSelectKeyState,
  lastMeasurement = null,
  multimeterMode,
  onChangeMultimeterMode,
  embedded = false,
}) => {
  const [clickTarget, setClickTarget] = useState<'red' | 'black' | 'inspect'>('red');
  const [diagramTab, setDiagramTab] = useState<'starting' | 'ems' | 'breakout'>('starting');

  if (!open) return null;

  const cycleKey = () => {
    if (!onSelectKeyState) {
      onSelectComponent('ignition_switch');
      return;
    }
    const order: IgnitionKeyState[] = ['OFF', 'ACC', 'RUN', 'CRANK'];
    const idx = order.indexOf(circuit.keyState);
    const next = order[(idx + 1) % order.length];
    onSelectKeyState(next);
  };

  const findWire = (id: string) => circuit.wires.find((w) => w.id === id);
  const wNegGnd = findWire('w_neg_ground');
  const wPosMain = findWire('w_pos_main');
  const wMainFuse = findWire('w_main_fuse');
  const wIgnSwitch = findWire('w_ign_switch');
  const wStarter = findWire('w_starter_ctrl');
  const wAltBPlus = findWire('w_alt_b_plus');

  const getStroke = (wire?: ReturnType<typeof findWire>) => {
    if (!wire) return '#475569';
    if (wire.openCircuit) return '#ef4444';
    if (wire.faulted) return '#f59e0b';
    if (wire.energized) return '#38bdf8';
    return '#64748b';
  };

  const handleNodeClick = (nodeId: CircuitNodeId) => {
    if (clickTarget === 'red') {
      onSetRedProbeNode(nodeId);
    } else if (clickTarget === 'black') {
      onSetBlackProbeNode(nodeId);
    } else {
      const compId = CIRCUIT_NODE_LABELS[nodeId]?.componentId;
      if (compId) onSelectComponent(compId);
    }
  };

  const bodyContent = (
    <div className="flex flex-col gap-3">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2.5">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-cyan-400" />
          <div>
            <h3 className="text-sm font-bold text-white">
              Live 12V Starting, Charging &amp; Ground Schematic
            </h3>
            <p className="text-[11px] text-slate-400">
              Synchronized 1:1 with the 3D scene and Ohm&apos;s Law / KCL solver · Key:{' '}
              <span className="font-mono font-bold text-amber-300">{circuit.keyState}</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="rounded border border-amber-500/40 bg-amber-500/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-amber-300">
            SIMULATED EDUCATIONAL CIRCUIT
          </span>
          {!embedded && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close schematic"
              className="rounded-md border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Schematic Mode Tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-2">
        {[
          { id: 'starting', label: '12V Starting & Charging' },
          { id: 'ems', label: 'Engine Management ECM Wiring (Level 1)' },
          { id: 'breakout', label: '12-Pin ECM Breakout Box & Connectors' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setDiagramTab(tab.id as 'starting' | 'ems' | 'breakout')}
            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
              diagramTab === tab.id
                ? 'bg-cyan-500 text-slate-950'
                : 'border border-slate-700 bg-[#0b1018] text-slate-300 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Probe Placement Mode Selector */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#0b1018] p-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[11px] font-semibold text-slate-400">Click node to:</span>
          <button
            type="button"
            onClick={() => setClickTarget('red')}
            className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
              clickTarget === 'red'
                ? 'bg-red-600 text-white'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            Place Red (+) Probe
          </button>
          <button
            type="button"
            onClick={() => setClickTarget('black')}
            className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
              clickTarget === 'black'
                ? 'bg-slate-200 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            Place Black (-) Probe
          </button>
          <button
            type="button"
            onClick={() => setClickTarget('inspect')}
            className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
              clickTarget === 'inspect'
                ? 'bg-cyan-500 text-slate-950'
                : 'border border-slate-700 bg-slate-900 text-slate-300 hover:text-white'
            }`}
          >
            <Wrench className="h-3 w-3" />
            <span>Inspect Part</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {onSelectKeyState && (
            <button
              type="button"
              onClick={cycleKey}
              className="rounded border border-amber-500/40 bg-amber-500/15 px-2 py-1 font-mono text-[11px] font-bold text-amber-200 hover:bg-amber-500/25"
            >
              KEY: {circuit.keyState} (Cycle)
            </button>
          )}
          <button
            type="button"
            onClick={onSwapProbes}
            className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-400"
          >
            <ArrowLeftRight className="h-3 w-3" />
            <span>Swap (+/-)</span>
          </button>
          <select
            value={multimeterMode}
            onChange={(e) => onChangeMultimeterMode(e.target.value as MultimeterMode)}
            aria-label="Schematic multimeter mode"
            className="rounded border border-slate-700 bg-slate-900 px-2 py-1 font-mono text-[11px] text-amber-300 outline-none"
          >
            <option value="dc_volts">V⎓ DC Volts</option>
            <option value="voltage_drop">mV Voltage Drop</option>
            <option value="ac_volts">V~ AC Volts</option>
            <option value="charging_ripple">mV~ Ripple</option>
            <option value="dc_amps">A⎓ DC Amps</option>
            <option value="resistance">Ω Resistance</option>
            <option value="continuity">🔊 Continuity</option>
          </select>
        </div>
      </div>

      {/* Live Schematic Probe Readout */}
      {lastMeasurement && lastMeasurement.toolId === 'multimeter' && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
            lastMeasurement.status === 'pass'
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
              : lastMeasurement.status === 'fault'
                ? 'border-red-500/40 bg-red-500/10 text-red-200'
                : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
          }`}
        >
          <div className="min-w-0 flex-1">
            <span className="font-mono text-[11px] font-bold">
              {CIRCUIT_NODE_LABELS[redProbeNode]?.label || redProbeNode} (+) →{' '}
              {CIRCUIT_NODE_LABELS[blackProbeNode]?.label || blackProbeNode} (-):{' '}
            </span>
            <span className="text-[11px]">{lastMeasurement.summaryEn}</span>
          </div>
          <span className="shrink-0 rounded bg-[#070b12] px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-white">
            {lastMeasurement.value} {lastMeasurement.unit}
          </span>
        </div>
      )}

      {/* Interactive SVG Circuit Schematics & Breakout Box */}
      {diagramTab === 'breakout' && ems ? (
        <BreakoutBoxPanel
          ems={ems}
          disconnectedConnectors={disconnectedConnectors}
          onToggleConnector={(cid) => onToggleConnector?.(cid)}
          onProbePin={(nodeId, compId) => {
            onSetRedProbeNode(nodeId);
            onSelectComponent(compId);
          }}
          onSendToScope={(sigId) => {
            onClose();
            onOpenScopeWithSignal?.(sigId);
          }}
        />
      ) : diagramTab === 'ems' ? (
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#070b12] p-2">
          <svg
            viewBox="0 0 820 385"
            className="h-auto w-full min-w-[640px] select-none"
            role="img"
            aria-label="Electude Level 1 Engine Management ECM Wiring Diagram"
          >
            <rect width="820" height="385" fill="#070b12" />
            {/* Main Relay -> ECM Bus */}
            <rect x="35" y="40" width="120" height="44" rx="6" fill="#0f172a" stroke="#38bdf8" strokeWidth="1.5" />
            <text x="95" y="59" textAnchor="middle" className="fill-cyan-300 font-mono text-[10px] font-bold">IGN RUN / MAIN RELAY</text>
            <text x="95" y="74" textAnchor="middle" className="fill-white font-mono text-[10px]">{(circuit.nodeVoltages.IGN_RUN ?? 0).toFixed(2)} V</text>

            {/* ECM Central Unit */}
            <rect
              x="315"
              y="32"
              width="190"
              height="325"
              rx="10"
              fill="#0f172a"
              stroke={ems?.ecmPowered ? '#22c55e' : '#ef4444'}
              strokeWidth="2"
              className="cursor-pointer"
              onClick={() => onSelectComponent('ecm_ecu')}
            />
            <text x="410" y="58" textAnchor="middle" className="fill-white font-mono text-xs font-bold">
              ENGINE CONTROL MODULE
            </text>
            <text x="410" y="75" textAnchor="middle" className="fill-emerald-300 font-mono text-[10px]">
              5V Ref: {(ems?.ecm5vRefV ?? 0).toFixed(2)}V · {ems?.ecmPowered ? 'ONLINE' : 'OFFLINE'}
            </text>

            {/* Left Side: Sensors feeding ECM */}
            {[
              { y: 112, label: 'CKP 60-2 Sensor', node: 'CKP_SIG' as CircuitNodeId, cid: 'ckp_sensor' as ComponentId, fault: ems?.ckpFaulty },
              { y: 158, label: 'CMP Hall Sensor', node: 'CMP_SIG' as CircuitNodeId, cid: 'cmp_sensor' as ComponentId, fault: ems?.cmpFaulty },
              { y: 204, label: 'MAF Airflow', node: 'MAF_SIG' as CircuitNodeId, cid: 'maf_sensor' as ComponentId, fault: false },
              { y: 250, label: 'ECT Coolant NTC', node: 'ECT_SIG' as CircuitNodeId, cid: 'ect_sensor' as ComponentId, fault: ems?.ectFaulty },
              { y: 296, label: 'TPS Throttle', node: 'TPS_SIG' as CircuitNodeId, cid: 'tps_throttle' as ComponentId, fault: ems?.tpsFaulty },
              { y: 342, label: 'O2 Lambda B1S1', node: 'O2_SIG' as CircuitNodeId, cid: 'o2_sensor' as ComponentId, fault: false },
            ].map((s) => {
              const v = circuit.nodeVoltages[s.node] ?? 0;
              const unplugged = disconnectedConnectors.has(s.cid);
              return (
                <g key={s.node} className="cursor-pointer" onClick={() => handleNodeClick(s.node)}>
                  <line x1="195" y1={s.y} x2="315" y2={s.y} stroke={s.fault || unplugged ? '#ef4444' : '#38bdf8'} strokeWidth="2.5" strokeDasharray={unplugged ? '5 4' : undefined} />
                  <rect x="35" y={s.y - 16} width="160" height="32" rx="5" fill="#111827" stroke={s.fault || unplugged ? '#ef4444' : '#334155'} strokeWidth="1.5" />
                  <text x="115" y={s.y - 1} textAnchor="middle" className="fill-slate-100 font-mono text-[10px] font-bold">
                    {s.label} {unplugged ? '(UNPLUGGED)' : ''}
                  </text>
                  <text x="115" y={s.y + 11} textAnchor="middle" className="fill-amber-300 font-mono text-[9px]">
                    {v.toFixed(2)} V · Click to probe
                  </text>
                  <circle cx="315" cy={s.y} r="5.5" fill={redProbeNode === s.node ? '#ef4444' : '#06b6d4'} stroke="#fff" strokeWidth="1.2" />
                </g>
              );
            })}

            {/* Right Side: Actuators driven by ECM */}
            {[
              { y: 120, label: 'Fuel Pump & Relay', sub: `${(ems?.fuelRailPressureBar ?? 0).toFixed(2)} bar · ${(ems?.fuelPumpCurrentA ?? 0).toFixed(1)}A`, node: 'FUEL_PUMP_CTRL' as CircuitNodeId, cid: 'fuel_pump' as ComponentId, fault: ems?.fuelPumpFaulty },
              { y: 195, label: 'Injectors 1–4 Rail', sub: `${(ems?.injectorPulseMs ?? 0).toFixed(2)} ms · ${ems && ems.injectorCoilOhm > 1000 ? 'OL' : `${ems?.injectorCoilOhm ?? 12.4}Ω`}`, node: 'INJ_PULSE' as CircuitNodeId, cid: 'fuel_injectors' as ComponentId, fault: ems?.injectorFaulty },
              { y: 270, label: 'Ignition Coils 1–4', sub: `Primary ${(circuit.nodeVoltages.ECU_IGN_RAIL ?? 0).toFixed(2)} V`, node: 'ECU_IGN_RAIL' as CircuitNodeId, cid: 'ignition_coils' as ComponentId, fault: false },
            ].map((a) => {
              const unplugged = disconnectedConnectors.has(a.cid);
              return (
                <g key={a.node} className="cursor-pointer" onClick={() => handleNodeClick(a.node)}>
                  <line x1="505" y1={a.y} x2="615" y2={a.y} stroke={a.fault || unplugged ? '#ef4444' : '#22c55e'} strokeWidth="2.5" strokeDasharray={unplugged ? '5 4' : undefined} />
                  <rect x="615" y={a.y - 22} width="175" height="44" rx="6" fill="#111827" stroke={a.fault || unplugged ? '#ef4444' : '#334155'} strokeWidth="1.5" />
                  <text x="702" y={a.y - 3} textAnchor="middle" className="fill-white font-mono text-[10px] font-bold">
                    {a.label}
                  </text>
                  <text x="702" y={a.y + 12} textAnchor="middle" className="fill-cyan-300 font-mono text-[9px]">
                    {a.sub}
                  </text>
                  <circle cx="505" cy={a.y} r="5.5" fill={redProbeNode === a.node ? '#ef4444' : '#22c55e'} stroke="#fff" strokeWidth="1.2" />
                </g>
              );
            })}
            <line x1="155" y1="62" x2="315" y2="62" stroke={ems?.ecmPowered ? '#38bdf8' : '#475569'} strokeWidth="2.5" />
          </svg>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-slate-800 bg-[#070b12] p-2">
          <svg
            viewBox="0 0 800 375"
          className="h-auto w-full min-w-[640px] select-none"
          role="img"
          aria-label="Automotive 12V Starting and Charging Schematic"
        >
          <defs>
            <pattern id="grid-circuit" width="24" height="24" patternUnits="userSpaceOnUse">
              <path
                d="M 24 0 L 0 0 0 24"
                fill="none"
                stroke="#111b2a"
                strokeWidth="1"
              />
            </pattern>
          </defs>
          <rect width="800" height="375" fill="url(#grid-circuit)" />

          {/* Wire Traces */}
          {/* 1. BAT (-) -> CHASSIS GND */}
          <path
            d="M 118 315 L 255 315"
            fill="none"
            stroke={getStroke(wNegGnd)}
            strokeWidth={wNegGnd?.faulted ? 4 : 3}
            strokeDasharray={wNegGnd?.openCircuit ? '6 5' : undefined}
          />
          <text
            x="186"
            y="302"
            textAnchor="middle"
            className="fill-slate-400 font-mono text-[10px]"
          >
            GND Strap {wNegGnd?.openCircuit ? 'OPEN' : `${wNegGnd?.currentA.toFixed(1)}A / Δ${wNegGnd?.voltageDropV.toFixed(2)}V`}
          </text>

          {/* 2. BAT (+) -> MAIN FUSE IN */}
          <path
            d="M 118 120 L 265 120"
            fill="none"
            stroke={getStroke(wPosMain)}
            strokeWidth={wPosMain?.faulted ? 4 : 3}
            strokeDasharray={wPosMain?.openCircuit ? '6 5' : undefined}
          />
          <text
            x="192"
            y="108"
            textAnchor="middle"
            className="fill-slate-400 font-mono text-[10px]"
          >
            {wPosMain?.openCircuit ? 'OPEN' : `Δ${wPosMain?.voltageDropV.toFixed(2)}V`}
          </text>

          {/* 3. BAT (+) -> FUSIBLE LINK OUT -> ALT B+ */}
          <path
            d="M 118 120 L 145 72 L 220 72 L 350 55"
            fill="none"
            stroke={getStroke(wAltBPlus)}
            strokeWidth={wAltBPlus?.faulted ? 4 : 3}
            strokeDasharray={wAltBPlus?.openCircuit ? '6 5' : undefined}
          />
          <text
            x="285"
            y="45"
            textAnchor="middle"
            className="fill-cyan-300 font-mono text-[10px]"
          >
            {wAltBPlus?.openCircuit
              ? 'ALT LINE OPEN'
              : `ALT ${circuit.alternatorCurrentA.toFixed(1)}A (Δ${wAltBPlus?.voltageDropV.toFixed(2)}V)`}
          </text>

          {/* 4. 40A Main Fuse Link */}
          <path
            d="M 265 120 L 380 120"
            fill="none"
            stroke={getStroke(wMainFuse)}
            strokeWidth={3}
            strokeDasharray={circuit.mainFuseIntact ? undefined : '5 5'}
          />
          <rect
            x="298"
            y="107"
            width="48"
            height="26"
            rx="4"
            fill="#0f172a"
            stroke={circuit.mainFuseIntact ? '#22c55e' : '#ef4444'}
            strokeWidth="2"
            className="cursor-pointer"
            onClick={() => onSelectComponent('main_fuse')}
          />
          <text
            x="322"
            y="124"
            textAnchor="middle"
            className={`cursor-pointer font-mono text-[10px] font-bold ${
              circuit.mainFuseIntact ? 'fill-emerald-300' : 'fill-red-400'
            }`}
            onClick={() => onSelectComponent('main_fuse')}
          >
            {circuit.mainFuseIntact ? '40A OK' : 'BLOWN'}
          </text>

          {/* 5. MAIN_FUSE_OUT -> OBD_PIN16 */}
          <path
            d="M 380 120 L 380 195"
            fill="none"
            stroke={circuit.mainFuseIntact && !circuit.activeFaults.batteryDisconnected ? '#38bdf8' : '#475569'}
            strokeWidth="2.5"
          />

          {/* 6. MAIN_FUSE_OUT -> Ignition Switch branches */}
          <path
            d="M 380 120 L 455 120 L 525 80"
            fill="none"
            stroke={circuit.keyState === 'ACC' || circuit.keyState === 'RUN' ? '#38bdf8' : '#334155'}
            strokeWidth="2.5"
          />
          <path
            d="M 455 120 L 525 145"
            fill="none"
            stroke={getStroke(wIgnSwitch)}
            strokeWidth="2.5"
          />
          <path
            d="M 455 120 L 525 215"
            fill="none"
            stroke={circuit.keyState === 'CRANK' && !circuit.activeFaults.brokenWire ? '#f59e0b' : '#334155'}
            strokeWidth="2.5"
            strokeDasharray={circuit.activeFaults.brokenWire ? '5 4' : undefined}
          />
          {/* Ignition Switch housing (click to cycle OFF/ACC/RUN/CRANK) */}
          <rect
            x="432"
            y="95"
            width="46"
            height="50"
            rx="6"
            fill="#111827"
            stroke="#38bdf8"
            strokeWidth="1.5"
            className="cursor-pointer"
            onClick={cycleKey}
          />
          <text
            x="455"
            y="117"
            textAnchor="middle"
            className="cursor-pointer fill-slate-300 font-mono text-[9px] font-bold"
            onClick={cycleKey}
          >
            KEY
          </text>
          <text
            x="455"
            y="131"
            textAnchor="middle"
            className="cursor-pointer fill-amber-300 font-mono text-[9px] font-bold"
            onClick={cycleKey}
          >
            {circuit.keyState}
          </text>

          {/* 7. IGN_ACC -> ACCESSORY_BUS */}
          <path
            d="M 525 80 L 690 80"
            fill="none"
            stroke={circuit.accessoryCurrentA > 0 ? '#38bdf8' : '#334155'}
            strokeWidth="2.5"
          />
          <text x="608" y="72" textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
            {circuit.accessoryLoadOn ? `${circuit.accessoryCurrentA.toFixed(1)}A Load` : 'ACC OFF'}
          </text>

          {/* 8. IGN_RUN -> ECU_IGN_RAIL */}
          <path
            d="M 525 145 L 690 145"
            fill="none"
            stroke={circuit.ecuCurrentA > 0 ? '#34d399' : '#334155'}
            strokeWidth="2.5"
          />
          <text x="608" y="137" textAnchor="middle" className="fill-slate-400 font-mono text-[10px]">
            ECU {circuit.ecuCurrentA.toFixed(1)}A
          </text>

          {/* 9. IGN_START -> STARTER_RELAY_OUT -> STARTER_B + Heavy Battery B+ Cable */}
          <path
            d="M 525 215 L 635 215 L 690 280"
            fill="none"
            stroke={getStroke(wStarter)}
            strokeWidth="2.5"
            strokeDasharray={wStarter?.openCircuit ? '5 4' : undefined}
          />
          {/* Direct heavy positive cable BAT_POS -> STARTER_B */}
          <path
            d="M 118 120 L 118 255 L 690 255 L 690 280"
            fill="none"
            stroke={circuit.starterCurrentA > 10 ? '#f59e0b' : '#475569'}
            strokeWidth="3.5"
            opacity="0.7"
          />
          <rect
            x="560"
            y="202"
            width="52"
            height="24"
            rx="4"
            fill="#0f172a"
            stroke={circuit.activeFaults.starterCircuitFault ? '#ef4444' : '#38bdf8'}
            strokeWidth="1.5"
            className="cursor-pointer"
            onClick={() => onSelectComponent('starter_relay')}
          />
          <text
            x="586"
            y="218"
            textAnchor="middle"
            className="cursor-pointer fill-slate-200 font-mono text-[9px] font-bold"
            onClick={() => onSelectComponent('starter_relay')}
          >
            RELAY
          </text>
          <text x="580" y="272" textAnchor="middle" className="fill-amber-300 font-mono text-[10px]">
            Starter {circuit.starterCurrentA.toFixed(1)}A
          </text>

          {/* 12V Battery Block + R_int Box */}
          <rect
            x="45"
            y="148"
            width="102"
            height="140"
            rx="8"
            fill="#0f172a"
            stroke={circuit.activeFaults.weakBattery || circuit.activeFaults.dischargedBattery ? '#f59e0b' : '#38bdf8'}
            strokeWidth="2"
            className="cursor-pointer"
            onClick={() => onSelectComponent('battery')}
          />
          <text x="96" y="176" textAnchor="middle" className="fill-white font-mono text-xs font-bold">
            12V BATTERY
          </text>
          <text x="96" y="196" textAnchor="middle" className="fill-cyan-300 font-mono text-[11px]">
            OCV {circuit.batteryOcv.toFixed(2)}V
          </text>
          <text x="96" y="214" textAnchor="middle" className="fill-slate-300 font-mono text-[10px]">
            SoC {circuit.batterySocPct}%
          </text>
          <text x="96" y="232" textAnchor="middle" className="fill-amber-300 font-mono text-[10px]">
            R_int {circuit.batteryInternalResistanceOhm.toFixed(3)}Ω
          </text>
          <text x="96" y="252" textAnchor="middle" className="fill-slate-300 font-mono text-[10px]">
            I_bat {circuit.batteryCurrentA > 0 ? `+${circuit.batteryCurrentA.toFixed(1)}` : circuit.batteryCurrentA.toFixed(1)}A
          </text>
          <line x1="118" y1="120" x2="118" y2="148" stroke="#dc2626" strokeWidth="4" />
          <line x1="118" y1="288" x2="118" y2="315" stroke="#64748b" strokeWidth="4" />

          {/* Ground Symbol under CHASSIS_GND */}
          <line x1="255" y1="315" x2="255" y2="338" stroke="#94a3b8" strokeWidth="2" />
          <line x1="239" y1="338" x2="271" y2="338" stroke="#94a3b8" strokeWidth="2" />
          <line x1="244" y1="344" x2="266" y2="344" stroke="#94a3b8" strokeWidth="2" />
          <line x1="249" y1="350" x2="261" y2="350" stroke="#94a3b8" strokeWidth="2" />

          {/* Interactive Test Nodes */}
          {NODE_POSITIONS.map((node) => {
            const voltage = circuit.nodeVoltages[node.id] ?? 0;
            const isRed = redProbeNode === node.id;
            const isBlack = blackProbeNode === node.id;
            const labelY = node.align === 'bottom' ? node.y + 22 : node.y - 16;

            return (
              <g
                key={node.id}
                onClick={() => handleNodeClick(node.id)}
                className="cursor-pointer"
              >
                {isRed && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="15"
                    fill="none"
                    stroke="#ef4444"
                    strokeWidth="2.5"
                  />
                )}
                {isBlack && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r="11.5"
                    fill="none"
                    stroke="#e2e8f0"
                    strokeWidth="2.5"
                    strokeDasharray="3 2"
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="7"
                  fill={isRed ? '#dc2626' : isBlack ? '#0f172a' : voltage > 11.5 ? '#06b6d4' : '#334155'}
                  stroke="#f8fafc"
                  strokeWidth="1.5"
                />
                <text
                  x={node.x}
                  y={labelY}
                  textAnchor="middle"
                  className="fill-slate-200 font-mono text-[9px] font-bold"
                >
                  {node.shortLabel} ({voltage.toFixed(2)}V)
                </text>
                {isRed && (
                  <text
                    x={node.x - 16}
                    y={node.y + 4}
                    textAnchor="end"
                    className="fill-red-400 font-mono text-[10px] font-bold"
                  >
                    +
                  </text>
                )}
                {isBlack && (
                  <text
                    x={node.x + 16}
                    y={node.y + 4}
                    textAnchor="start"
                    className="fill-slate-200 font-mono text-[10px] font-bold"
                  >
                    -
                  </text>
                )}
              </g>
            );
          })}
        </svg>
        </div>
      )}

      {/* Live KCL Summary Strip */}
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div className="rounded-lg border border-slate-800 bg-[#0d1420] p-2">
          <p className="text-[10px] text-slate-400">System Bus (Main Out)</p>
          <p className="font-mono font-bold tabular-nums text-cyan-300">
            {circuit.systemBusVoltageV.toFixed(2)} V
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0d1420] p-2">
          <p className="text-[10px] text-slate-400">Alternator Output</p>
          <p className="font-mono font-bold tabular-nums text-emerald-300">
            {circuit.alternatorOutputV.toFixed(2)} V · {circuit.alternatorCurrentA.toFixed(1)} A
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0d1420] p-2">
          <p className="text-[10px] text-slate-400">Ground Strap Offset</p>
          <p
            className={`font-mono font-bold tabular-nums ${
              circuit.chassisGroundOffsetV > 0.2 ? 'text-amber-300' : 'text-slate-100'
            }`}
          >
            +{circuit.chassisGroundOffsetV.toFixed(2)} V
          </p>
        </div>
        <div className="rounded-lg border border-slate-800 bg-[#0d1420] p-2">
          <p className="text-[10px] text-slate-400">Total Load Power</p>
          <p className="font-mono font-bold tabular-nums text-white">
            {circuit.totalLoadCurrentA.toFixed(1)} A · {circuit.totalLoadPowerW.toFixed(0)} W
          </p>
        </div>
      </div>

      {circuit.hasActiveElectricalFault && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-semibold">Active Circuit Fault Detected:</span>
            {circuit.activeFaults.openMainFuse && <span>Open 40A Main Fuse</span>}
            {circuit.activeFaults.brokenWire && <span>Open Starter Control Wire</span>}
            {circuit.activeFaults.looseGround && <span>High-Resistance Chassis Ground</span>}
            {circuit.activeFaults.highResistanceTerminal && <span>Corroded Positive Clamp</span>}
            {circuit.activeFaults.chargingCircuitVoltageDrop && <span>High B+ Cable Drop</span>}
            {circuit.activeFaults.alternatorOvercharging && <span>Regulator Overcharging (&gt;15.5V)</span>}
            {circuit.activeFaults.alternatorUndercharging && <span>Alternator Undercharging</span>}
            {circuit.activeFaults.starterCircuitFault && <span>Starter Relay/Solenoid Open</span>}
            {(circuit.activeFaults.weakBattery || circuit.activeFaults.dischargedBattery) && (
              <span>Weak / Discharged Battery</span>
            )}
            {circuit.activeFaults.batteryDisconnected && <span>Battery Terminal Disconnected</span>}
          </div>
        </div>
      )}
    </div>
  );

  if (embedded) return bodyContent;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Interactive Electrical Circuit Schematic"
    >
      <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-xl border border-slate-700 bg-[#0d131d] p-5 text-slate-100 shadow-2xl">
        {bodyContent}
      </div>
    </div>
  );
};

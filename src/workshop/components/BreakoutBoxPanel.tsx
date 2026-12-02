import React from 'react';
import { Activity, Plug, PlugZap, Zap } from 'lucide-react';
import type {
  CircuitNodeId,
  ComponentId,
  EngineManagementState,
  OscilloscopeSignalId,
} from '../trades/types';

interface BreakoutBoxPanelProps {
  ems: EngineManagementState;
  disconnectedConnectors: Set<ComponentId>;
  onToggleConnector: (componentId: ComponentId) => void;
  onProbePin: (nodeId: CircuitNodeId, componentId: ComponentId) => void;
  onSendToScope: (signalId: OscilloscopeSignalId) => void;
}

const HARNESS_CONNECTORS: Array<{ id: ComponentId; label: string }> = [
  { id: 'ecm_ecu', label: 'ECM 32-Pin' },
  { id: 'fuel_pump', label: 'Fuel Pump' },
  { id: 'fuel_injectors', label: 'Injectors 1–4' },
  { id: 'ckp_sensor', label: 'CKP 60-2' },
  { id: 'cmp_sensor', label: 'CMP Hall' },
  { id: 'maf_sensor', label: 'MAF Meter' },
  { id: 'tps_throttle', label: 'TPS Throttle' },
  { id: 'ect_sensor', label: 'ECT Temp' },
  { id: 'o2_sensor', label: 'O2 Lambda' },
];

export const BreakoutBoxPanel: React.FC<BreakoutBoxPanelProps> = ({
  ems,
  disconnectedConnectors,
  onToggleConnector,
  onProbePin,
  onSendToScope,
}) => {
  return (
    <div className="space-y-3">
      {/* Harness Connector Unplug / Replug Strip (Electude Level 1 Pin-Out Isolation) */}
      <div className="rounded-lg border border-slate-800 bg-[#0b1018] p-2.5">
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-cyan-300">
            Harness Connector Disconnects (Tap to Unplug / Replug)
          </span>
          <span className="font-mono text-[10px] text-slate-400">
            {disconnectedConnectors.size} Unplugged
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {HARNESS_CONNECTORS.map((conn) => {
            const unplugged = disconnectedConnectors.has(conn.id);
            return (
              <button
                key={conn.id}
                type="button"
                onClick={() => onToggleConnector(conn.id)}
                className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  unplugged
                    ? 'border-red-500/60 bg-red-500/15 text-red-200'
                    : 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200 hover:border-cyan-400'
                }`}
              >
                {unplugged ? (
                  <PlugZap className="h-3 w-3 text-red-400" />
                ) : (
                  <Plug className="h-3 w-3 text-emerald-400" />
                )}
                <span>{conn.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 12-Pin ECM Breakout Box Grid */}
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {ems.breakoutPins.map((pin) => {
          const isFault = pin.status === 'fault' || pin.status === 'open';
          const isPulsing = pin.status === 'pulsing';
          return (
            <div
              key={pin.pin}
              className={`rounded-lg border p-2.5 text-xs ${
                isFault
                  ? 'border-red-500/45 bg-red-500/10'
                  : isPulsing
                    ? 'border-cyan-500/40 bg-cyan-500/10'
                    : 'border-slate-800 bg-[#0d1420]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] font-bold text-white">
                  PIN {String(pin.pin).padStart(2, '0')} · {pin.label}
                </span>
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                    isFault
                      ? 'bg-red-500/20 text-red-300'
                      : isPulsing
                        ? 'bg-cyan-500/20 text-cyan-200'
                        : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {pin.status}
                </span>
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className="font-mono text-lg font-bold tabular-nums text-amber-300">
                  {pin.voltageV.toFixed(2)} V
                </span>
                <span className="font-mono text-[10px] text-slate-400">{pin.wireColor}</span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400">Spec: {pin.specText}</p>

              <div className="mt-2 flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onProbePin(pin.nodeId, pin.componentId)}
                  className="flex flex-1 items-center justify-center gap-1 rounded border border-amber-500/40 bg-amber-500/15 py-1 text-[10px] font-bold text-amber-200 hover:bg-amber-500/25"
                >
                  <Zap className="h-3 w-3" /> Probe (DMM)
                </button>
                {pin.signalId && (
                  <button
                    type="button"
                    onClick={() => onSendToScope(pin.signalId!)}
                    className="flex flex-1 items-center justify-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/15 py-1 text-[10px] font-bold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Activity className="h-3 w-3" /> Scope
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

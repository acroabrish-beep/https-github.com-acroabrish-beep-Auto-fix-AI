import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  KeyRound,
  Layers,
  Lock,
  Power,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  LAB_MODULES_REGISTRY,
  VEHICLE_SYSTEMS,
  WORKSHOP_COMPONENTS,
} from '../trades/automotiveData';
import type {
  ComponentId,
  IgnitionKeyState,
  VehicleSystemId,
} from '../trades/types';

interface WorkshopLeftPanelProps {
  selectedComponentId: ComponentId | null;
  highlightedComponentId: ComponentId | null;
  removedComponents: Set<ComponentId>;
  faultedComponents?: Set<ComponentId>;
  onSelectComponent: (id: ComponentId) => void;
  hoodOpen: boolean;
  onToggleHood: () => void;
  doorFLOpen: boolean;
  onToggleDoorFL: () => void;
  doorFROpen: boolean;
  onToggleDoorFR: () => void;
  trunkOpen: boolean;
  onToggleTrunk: () => void;
  liftRaised: boolean;
  onToggleLift: () => void;
  engineHoisted: boolean;
  onToggleHoist: () => void;
  xrayMode: boolean;
  onToggleXray: () => void;
  engineRunning: boolean;
  onToggleEngine: () => void;
  keyState: IgnitionKeyState;
  onSelectKeyState: (key: IgnitionKeyState) => void;
  accessoryLoadOn: boolean;
  onToggleAccessoryLoad: () => void;
  onOpenCircuitDiagram: () => void;
}

const KEY_POSITIONS: IgnitionKeyState[] = ['OFF', 'ACC', 'RUN', 'CRANK'];

export const WorkshopLeftPanel: React.FC<WorkshopLeftPanelProps> = ({
  selectedComponentId,
  highlightedComponentId,
  removedComponents,
  faultedComponents,
  onSelectComponent,
  hoodOpen,
  onToggleHood,
  doorFLOpen,
  onToggleDoorFL,
  doorFROpen,
  onToggleDoorFR,
  trunkOpen,
  onToggleTrunk,
  liftRaised,
  onToggleLift,
  engineHoisted,
  onToggleHoist,
  xrayMode,
  onToggleXray,
  engineRunning,
  onToggleEngine,
  keyState,
  onSelectKeyState,
  accessoryLoadOn,
  onToggleAccessoryLoad,
  onOpenCircuitDiagram,
}) => {
  const { t } = useTranslation();
  const [expandedSystem, setExpandedSystem] = useState<VehicleSystemId>('electrical');
  const [showModulesList, setShowModulesList] = useState(false);

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-r border-slate-800 bg-[#101620] text-slate-200">
      {/* Quick Vehicle & Ignition Key Controls */}
      <div className="border-b border-slate-800 p-3">
        <p className="mb-2 text-xs font-semibold text-slate-400">
          {t('workshop.vehicle_controls', { defaultValue: 'Vehicle & Bay Controls' })}
        </p>

        {/* Ignition Key Switch Strip */}
        <div className="mb-2 rounded-lg border border-slate-800 bg-[#0b1018] p-1.5">
          <div className="mb-1 flex items-center justify-between text-[10px] font-semibold text-slate-400">
            <span className="flex items-center gap-1">
              <KeyRound className="h-3 w-3 text-amber-400" />
              <span>{t('workshop.ignition_key', { defaultValue: 'Ignition Key' })}</span>
            </span>
            <span className="font-mono text-amber-300">{keyState}</span>
          </div>
          <div className="grid grid-cols-4 gap-1">
            {KEY_POSITIONS.map((ks) => (
              <button
                key={ks}
                type="button"
                onClick={() => onSelectKeyState(ks)}
                className={`rounded px-1 py-1 font-mono text-[10px] font-bold transition-colors ${
                  keyState === ks
                    ? ks === 'CRANK'
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-cyan-500 text-slate-950'
                    : 'bg-[#151d2b] text-slate-300 hover:text-white'
                }`}
              >
                {ks}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <button
            type="button"
            onClick={onToggleHood}
            className={`rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              hoodOpen
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            {hoodOpen ? 'Close Hood' : 'Open Hood'}
          </button>
          <button
            type="button"
            onClick={onToggleLift}
            className={`rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              liftRaised
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            {liftRaised ? 'Lower Lift' : 'Raise Lift'}
          </button>
          <button
            type="button"
            onClick={onToggleDoorFL}
            className={`rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              doorFLOpen
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            {doorFLOpen ? 'Close L Door' : 'Open L Door'}
          </button>
          <button
            type="button"
            onClick={onToggleDoorFR}
            className={`rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              doorFROpen
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            {doorFROpen ? 'Close R Door' : 'Open R Door'}
          </button>
          <button
            type="button"
            onClick={onToggleTrunk}
            className={`rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              trunkOpen
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            {trunkOpen ? 'Close Trunk' : 'Open Trunk'}
          </button>
          <button
            type="button"
            onClick={onToggleXray}
            className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              xrayMode
                ? 'border-cyan-500/60 bg-cyan-500/15 text-cyan-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{xrayMode ? 'Solid Body' : 'X-Ray View'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleHoist}
            className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              engineHoisted
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>{engineHoisted ? 'Lower Engine' : 'Hoist Engine'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleEngine}
            className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              engineRunning
                ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            <Power className="h-3.5 w-3.5" />
            <span>{engineRunning ? 'Stop Engine' : 'Run Engine'}</span>
          </button>
          <button
            type="button"
            onClick={onToggleAccessoryLoad}
            className={`flex items-center justify-center gap-1 rounded-md border px-2 py-1.5 font-medium transition-colors whitespace-nowrap ${
              accessoryLoadOn
                ? 'border-amber-500/60 bg-amber-500/15 text-amber-200'
                : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700'
            }`}
          >
            <Zap className="h-3.5 w-3.5" />
            <span>{accessoryLoadOn ? 'Load ON (12A)' : '12A Load'}</span>
          </button>
          <button
            type="button"
            onClick={onOpenCircuitDiagram}
            className="flex items-center justify-center gap-1 rounded-md border border-cyan-500/40 bg-cyan-500/15 px-2 py-1.5 font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span>{t('workshop.schematic', { defaultValue: 'Schematic' })}</span>
          </button>
        </div>
      </div>

      {/* Systems & Components Explorer */}
      <div className="flex items-center gap-2 border-b border-slate-800 px-3 py-2.5">
        <Layers className="h-4 w-4 text-cyan-400" />
        <h2 className="text-xs font-semibold text-white">
          {t('workshop.systems_components', { defaultValue: 'Vehicle Systems & Components' })}
        </h2>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {VEHICLE_SYSTEMS.map((sys) => {
          const isOpen = expandedSystem === sys.id;
          return (
            <div key={sys.id} className="rounded-lg border border-slate-800/80 bg-[#131b27]">
              <button
                type="button"
                onClick={() => setExpandedSystem(sys.id)}
                className="flex w-full items-center justify-between px-2.5 py-2 text-left text-xs font-semibold text-slate-100 hover:bg-slate-800/50"
              >
                <span className="truncate">{sys.name}</span>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                )}
              </button>

              {isOpen && (
                <div className="space-y-0.5 border-t border-slate-800/80 p-1.5">
                  {sys.componentIds.map((cid) => {
                    const meta = WORKSHOP_COMPONENTS[cid];
                    if (!meta) return null;
                    const isSelected = selectedComponentId === cid;
                    const isStepTarget = highlightedComponentId === cid;
                    const isRemoved = removedComponents.has(cid);
                    const isFaulted = faultedComponents?.has(cid) ?? false;
                    return (
                      <button
                        key={cid}
                        type="button"
                        onClick={() => onSelectComponent(cid)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-cyan-500/20 font-semibold text-cyan-200'
                            : isStepTarget
                              ? 'bg-amber-500/15 text-amber-200'
                              : isFaulted
                                ? 'bg-red-500/10 text-red-200 hover:bg-red-500/20'
                                : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                        }`}
                      >
                        <span className="truncate">{meta.name}</span>
                        {isRemoved ? (
                          <span className="shrink-0 font-mono text-[10px] text-amber-400">OUT</span>
                        ) : isFaulted ? (
                          <span className="shrink-0 font-mono text-[10px] text-red-400">FAULT</span>
                        ) : isStepTarget ? (
                          <span className="shrink-0 font-mono text-[10px] text-amber-300">STEP</span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}

        {/* Curriculum Roadmap Drawer (Honest Planned Status) */}
        <div className="rounded-lg border border-slate-800/80 bg-[#0d131c]">
          <button
            type="button"
            onClick={() => setShowModulesList((v) => !v)}
            className="flex w-full items-center justify-between px-2.5 py-2 text-left text-[11px] font-semibold text-slate-400 hover:text-slate-200"
          >
            <span>Lab Curriculum Modules</span>
            {showModulesList ? (
              <ChevronDown className="h-3.5 w-3.5" />
            ) : (
              <ChevronRight className="h-3.5 w-3.5" />
            )}
          </button>
          {showModulesList && (
            <div className="space-y-1 border-t border-slate-800 p-2">
              {LAB_MODULES_REGISTRY.map((mod) => (
                <div
                  key={mod.id}
                  className="flex items-center justify-between gap-1.5 rounded bg-[#131b27] px-2 py-1.5 text-[11px]"
                >
                  <span
                    className={`truncate ${
                      mod.status === 'active' ? 'font-semibold text-emerald-300' : 'text-slate-400'
                    }`}
                  >
                    {mod.name}
                  </span>
                  {mod.status === 'active' ? (
                    <span className="shrink-0 font-mono text-[9px] font-bold text-emerald-400">
                      ACTIVE
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-0.5 font-mono text-[9px] text-slate-500">
                      <Lock className="h-2.5 w-2.5" />
                      PLANNED
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </aside>
  );
};

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Activity,
  ArrowLeft,
  Cable,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Gauge,
  Info,
  Layers,
  Lock,
  Power,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Unlock,
  Wrench,
} from 'lucide-react';
import {
  CVT_CAMERA_PRESETS,
  CVT_FAULTS,
  CVT_PARTS,
  CVT_RUBRIC_ITEMS,
  CVT_TOOLS,
  FACTORY_LUG_TORQUE_NM,
  FACTORY_TOE_SPEC_DEG,
  FACTORY_TOE_TOL_DEG,
  getRecommendedStarLugs,
  labelByLang,
  TOYOTA_WIRE_LEGEND,
} from './cvtData';
import type {
  CvtCameraPreset,
  CvtDockTab,
  CvtFaultScenario,
  CvtGear,
  CvtKinematics,
  CvtPartId,
  CvtXrayMode,
} from './cvtTypes';
import { CvtWorkshopScene } from './CvtWorkshopScene';
import { useCvtStore } from './useCvtStore';

const GEARS: CvtGear[] = ['P', 'R', 'N', 'D', 'S', 'B'];
const CONNECTOR_IDS: CvtPartId[] = [
  'pnp_switch',
  'speed_sensor_nt',
  'speed_sensor_nout',
  'cvt_temp_sensor',
  'solenoid_pack',
  'abs_sensor_fl',
];

export const CvtSimulationView: React.FC = () => {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CvtWorkshopScene | null>(null);
  const [webglError, setWebglError] = useState<string | null>(null);
  const [liveKinematics, setLiveKinematics] = useState<CvtKinematics>({
    engineRpm: 760,
    turbineRpm: 600,
    primaryRpm: 600,
    secondaryRpm: 290,
    pulleyRatio: 2.05,
    primarySheaveOffset: 0.2,
    secondarySheaveOffset: 0.8,
    linePressureMpa: 0.72,
    fluidTempC: 102,
    beltSlipPct: 14,
    vehicleSpeedKmh: 8.1,
    activeDtcs: [],
  });

  const store = useCvtStore();
  const lang = store.language;
  const L = (en: string, am: string) => labelByLang(lang, en, am);

  const score = store.getScore();
  const selectedPart = store.selectedPartId ? CVT_PARTS[store.selectedPartId] : null;
  const hoveredPart = store.hoveredPartId ? CVT_PARTS[store.hoveredPartId] : null;

  const activeFaultDef = useMemo(
    () => CVT_FAULTS.find((f) => f.id === store.faultScenario) || CVT_FAULTS[0],
    [store.faultScenario]
  );

  const recommendedLugs = useMemo(
    () =>
      store.wheelReinstalled
        ? getRecommendedStarLugs(store.lugsTorqued)
        : !store.wheelRemoved
        ? getRecommendedStarLugs(store.lugsLoosened)
        : [],
    [store.wheelReinstalled, store.wheelRemoved, store.lugsTorqued, store.lugsLoosened]
  );

  const toeInSpec = Math.abs(store.tieRodToeDeg - FACTORY_TOE_SPEC_DEG) <= FACTORY_TOE_TOL_DEG;

  // Mount Three.js scene once
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;
    const init = useCvtStore.getState();
    try {
      const sim = new CvtWorkshopScene(
        mount,
        {
          engineRunning: init.engineRunning,
          gear: init.gear,
          throttlePct: init.throttlePct,
          faultScenario: init.faultScenario,
          xrayMode: init.xrayMode,
          explodeAmount: init.explodeAmount,
          selectedPartId: init.selectedPartId,
          fluidReplaced: init.fluidReplaced,
          beltServiced: init.beltServiced,
          wireSpliced: init.wireSpliced,
          detachedConnectors: init.detachedConnectors,
          liftRaised: init.liftRaised,
          liftArmsLocked: init.liftArmsLocked,
          lugsLoosened: init.lugsLoosened,
          wheelRemoved: init.wheelRemoved,
          wheelReinstalled: init.wheelReinstalled,
          lugsTorqued: init.lugsTorqued,
          tieRodToeDeg: init.tieRodToeDeg,
        },
        {
          onSelectPart: (partId) => useCvtStore.getState().handlePartClick(partId),
          onHoverPart: (partId) => useCvtStore.getState().setHoveredPart(partId),
          onKinematics: (k) => setLiveKinematics(k),
        }
      );
      sceneRef.current = sim;
      setWebglError(null);
      return () => {
        sim.dispose();
        sceneRef.current = null;
      };
    } catch {
      setWebglError(
        L(
          'WebGL 3D rendering is unavailable in this browser. All simulated CVT controls, DMM/OBD-II tools, alignment checks, and the grading rubric remain usable below.',
          'WebGL 3D በዚህ ብራውዘር ውስጥ አልተገኘም። ሁሉም የCVT መቆጣጠሪያዎች፣ DMM/OBD-II መሳሪያዎች እና ነጥብ መመዘኛ ከታች ይሰራሉ።'
        )
      );
      return undefined;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Push Zustand changes into Three.js scene without remounting
  useEffect(() => {
    sceneRef.current?.setState({
      engineRunning: store.engineRunning,
      gear: store.gear,
      throttlePct: store.throttlePct,
      faultScenario: store.faultScenario,
      xrayMode: store.xrayMode,
      explodeAmount: store.explodeAmount,
      selectedPartId: store.selectedPartId,
      fluidReplaced: store.fluidReplaced,
      beltServiced: store.beltServiced,
      wireSpliced: store.wireSpliced,
      detachedConnectors: store.detachedConnectors,
      liftRaised: store.liftRaised,
      liftArmsLocked: store.liftArmsLocked,
      lugsLoosened: store.lugsLoosened,
      wheelRemoved: store.wheelRemoved,
      wheelReinstalled: store.wheelReinstalled,
      lugsTorqued: store.lugsTorqued,
      tieRodToeDeg: store.tieRodToeDeg,
    });
  }, [
    store.engineRunning,
    store.gear,
    store.throttlePct,
    store.faultScenario,
    store.xrayMode,
    store.explodeAmount,
    store.selectedPartId,
    store.fluidReplaced,
    store.beltServiced,
    store.wireSpliced,
    store.detachedConnectors,
    store.liftRaised,
    store.liftArmsLocked,
    store.lugsLoosened,
    store.wheelRemoved,
    store.wheelReinstalled,
    store.lugsTorqued,
    store.tieRodToeDeg,
  ]);

  // Shortcut 'H' to toggle dock collapse (zen view)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && /INPUT|TEXTAREA|SELECT/.test(target.tagName)) return;
      if (e.key === 'h' || e.key === 'H') {
        useCvtStore.getState().setDockCollapsed(!useCvtStore.getState().dockCollapsed);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleCameraPreset = (preset: CvtCameraPreset) => {
    sceneRef.current?.setCameraPreset(preset);
  };

  const handleFaultChange = (scenario: CvtFaultScenario) => {
    store.setFaultScenario(scenario);
    if (scenario === 'slipping_belt') handleCameraPreset('cvt_cutaway');
    else if (scenario === 'open_circuit_sensor') handleCameraPreset('harness');
    else if (scenario === 'tire_alignment') handleCameraPreset('wheel_lift');
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#0c121d] text-slate-100">
      {/* Dedicated WebGL Mount */}
      <div ref={canvasMountRef} className="absolute inset-0 h-full w-full" />

      {/* WebGL Unavailable Fallback */}
      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center bg-[#0c121d] p-6 pb-72">
          <div className="max-w-lg rounded-2xl border border-amber-500/40 bg-[#111827] p-5 text-center">
            <ShieldAlert className="mx-auto mb-2 h-8 w-8 text-amber-400" />
            <h2 className="text-sm font-bold text-amber-200">
              {L('3D Canvas Unavailable — Interactive Controls Active', '3D ምስል የለም — መቆጣጠሪያዎች ይሰራሉ')}
            </h2>
            <p className="mt-1 text-xs text-slate-300">{webglError}</p>
          </div>
        </div>
      )}

      {/* Minimal Top-Left Header Badge (Unobstructed Viewport) */}
      <header className="pointer-events-auto absolute left-3 top-3 z-20 flex flex-wrap items-center gap-2 rounded-xl border border-slate-700/80 bg-[#0d1421]/92 px-3 py-2 shadow-lg">
        <Link
          to="/workshop"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-semibold text-slate-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">{L('Vitz Lab', 'Vitz ላብ')}</span>
        </Link>
        <div className="pr-1">
          <div className="flex items-center gap-1.5">
            <h1 className="text-xs font-bold uppercase tracking-wide text-sky-400 sm:text-sm">
              {L('Vitz K410/K310 CVT Bay', 'Vitz K410/K310 CVT ዎርክሾፕ')}
            </h1>
            <span className="rounded border border-amber-500/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-200">
              SIMULATED
            </span>
          </div>
          <p className="text-[10px] text-slate-400">
            {L(activeFaultDef.labelEn, activeFaultDef.labelAm)}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => store.setLanguage(lang === 'en' ? 'am' : 'en')}
            className="rounded-lg border border-emerald-500/40 bg-emerald-600/20 px-2 py-1 text-[11px] font-bold text-emerald-200 hover:bg-emerald-600/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400"
          >
            {lang === 'en' ? 'አማርኛ' : 'English'}
          </button>
          <button
            type="button"
            onClick={() => store.setActiveTab('rubric')}
            className="inline-flex items-center gap-1 rounded-lg border border-sky-500/40 bg-sky-600/20 px-2 py-1 text-[11px] font-bold text-sky-200 hover:bg-sky-600/35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            <ClipboardCheck className="h-3.5 w-3.5" />
            <span>{score}/100</span>
          </button>
        </div>
      </header>

      {/* Subtle Hover Tooltip near Top-Center */}
      {hoveredPart && (
        <div className="pointer-events-none absolute left-1/2 top-3 z-20 hidden -translate-x-1/2 rounded-lg border border-sky-500/40 bg-[#0d1421]/92 px-3 py-1.5 text-center text-xs shadow md:block">
          <span className="font-semibold text-sky-300">
            {L(hoveredPart.nameEn, hoveredPart.nameAm)}
          </span>
          <span className="ml-2 text-[10px] text-slate-400">
            {L('Click to interact', 'ለመንካት ይጫኑ')}
          </span>
        </div>
      )}

      {/* Unified Collapsible Bottom Control Dock (Zero Side-Panel Clutter) */}
      <div className="pointer-events-none fixed bottom-3 left-1/2 z-30 flex w-[min(960px,96vw)] -translate-x-1/2 flex-col items-center">
        {/* Collapse / Expand Toggle Handle */}
        <button
          type="button"
          onClick={() => store.setDockCollapsed(!store.dockCollapsed)}
          aria-expanded={!store.dockCollapsed}
          className="pointer-events-auto mb-1 inline-flex items-center gap-1.5 rounded-t-lg border border-b-0 border-slate-700 bg-[#0d1421]/95 px-3 py-1 text-[11px] font-semibold text-slate-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
        >
          {store.dockCollapsed ? (
            <>
              <ChevronUp className="h-3.5 w-3.5 text-sky-400" />
              <span>{L('Show Controls (H)', 'መቆጣጠሪያዎችን አሳይ (H)')}</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
              <span>{L('Hide Controls (H)', 'መቆጣጠሪያዎችን ደብቅ (H)')}</span>
            </>
          )}
        </button>

        {!store.dockCollapsed && (
          <section className="pointer-events-auto w-full rounded-2xl border border-slate-700/90 bg-[#0d1421]/95 p-3 shadow-2xl">
            {/* Compact Top Row: Tabs + Camera Presets + Reset */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
              <nav className="flex flex-wrap gap-1" aria-label="Workshop Modules">
                {(
                  [
                    { id: 'cvt', icon: Sliders, en: 'CVT & Gear', am: 'CVT እና ማርሽ' },
                    { id: 'harness', icon: Cable, en: 'Harness & DMM', am: 'ሽቦ እና DMM' },
                    { id: 'alignment', icon: Wrench, en: 'Lift & Alignment', am: 'ሊፍት እና አላይመንት' },
                    { id: 'inspector', icon: Info, en: 'Inspector', am: 'መረጃ' },
                    { id: 'rubric', icon: ClipboardCheck, en: `Rubric (${score})`, am: `ነጥብ (${score})` },
                  ] as Array<{ id: CvtDockTab; icon: React.ComponentType<{ className?: string }>; en: string; am: string }>
                ).map((tab) => {
                  const Icon = tab.icon;
                  const active = store.activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => store.setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? 'bg-sky-600 text-white'
                          : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{L(tab.en, tab.am)}</span>
                    </button>
                  );
                })}
              </nav>

              <div className="flex flex-wrap items-center gap-1">
                <Camera className="mr-0.5 h-3.5 w-3.5 text-slate-400" />
                {CVT_CAMERA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleCameraPreset(preset.id)}
                    className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300 hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                  >
                    {L(preset.labelEn, preset.labelAm)}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => sceneRef.current?.resetCamera()}
                  title={L('Reset Camera', 'ካሜራ መልስ')}
                  className="inline-flex items-center gap-1 rounded border border-slate-600 bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-sky-300 hover:bg-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>{L('Reset', 'መልስ')}</span>
                </button>
              </div>
            </div>

            {/* Secondary Row: Virtual Tools & Fault Scenario Selector */}
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                <span className="mr-1 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {L('Tools:', 'መሳሪያዎች:')}
                </span>
                {CVT_TOOLS.map((tool) => {
                  const active = store.selectedTool === tool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => store.setSelectedTool(tool.id)}
                      title={L(tool.labelEn, tool.labelAm)}
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                        active
                          ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      {L(tool.shortEn, tool.shortAm)}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5">
                <label htmlFor="cvt-fault-select" className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  {L('Scenario:', 'ሁኔታ:')}
                </label>
                <select
                  id="cvt-fault-select"
                  value={store.faultScenario}
                  onChange={(e) => handleFaultChange(e.target.value as CvtFaultScenario)}
                  className="rounded-md border border-slate-700 bg-slate-900 px-2 py-1 text-[11px] text-slate-100 outline-none focus:border-sky-400"
                >
                  {CVT_FAULTS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {L(f.labelEn, f.labelAm)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* TAB 1: CVT & GEAR */}
            {store.activeTab === 'cvt' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-2 md:col-span-5">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => store.setEngineRunning(!store.engineRunning)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
                        store.engineRunning
                          ? 'border-emerald-500 bg-emerald-600/25 text-emerald-200'
                          : 'border-slate-600 bg-slate-800 text-slate-300'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      <span>{store.engineRunning ? L('Engine ON', 'ሞተር በርቷል') : L('Start Engine', 'ሞተር አስነሳ')}</span>
                    </button>

                    <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5">
                      {GEARS.map((g) => (
                        <button
                          key={g}
                          type="button"
                          aria-pressed={store.gear === g}
                          onClick={() => store.setGear(g)}
                          className={`rounded px-2 py-1 text-xs font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 ${
                            store.gear === g ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {g}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-1 flex justify-between text-[11px] text-slate-300">
                      <span>{L('Throttle', 'ነዳጅ / ትሮትል')}</span>
                      <span className="font-mono font-bold text-sky-300">{store.throttlePct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={store.throttlePct}
                      onChange={(e) => store.setThrottlePct(Number(e.target.value))}
                      className="w-full accent-sky-400"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-[10px]">
                      <Layers className="ml-1 h-3 w-3 text-slate-400" />
                      {(['solid', 'xray', 'wireframe'] as CvtXrayMode[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          aria-pressed={store.xrayMode === m}
                          onClick={() => store.setXrayMode(m)}
                          className={`rounded px-1.5 py-0.5 font-semibold uppercase ${
                            store.xrayMode === m ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          {m}
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-1 items-center gap-2 text-[10px] text-slate-300">
                      <span>{L('Explode', 'ፍታት')}</span>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={Math.round(store.explodeAmount * 100)}
                        onChange={(e) => store.setExplodeAmount(Number(e.target.value) / 100)}
                        className="w-full accent-sky-400"
                      />
                    </div>
                  </div>
                </div>

                <div className="md:col-span-4">
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-slate-800 bg-slate-950/90 p-2 text-center font-mono">
                    <div>
                      <div className="text-[9px] text-slate-400">ENGINE</div>
                      <div className="text-xs font-bold text-white">{liveKinematics.engineRpm}</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">RATIO</div>
                      <div className="text-xs font-bold text-sky-300">{liveKinematics.pulleyRatio}:1</div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">PRESSURE</div>
                      <div className={`text-xs font-bold ${liveKinematics.linePressureMpa < 0.9 && store.engineRunning ? 'text-rose-400' : 'text-emerald-300'}`}>
                        {liveKinematics.linePressureMpa} MPa
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">PRI / SEC</div>
                      <div className="text-[11px] font-bold text-slate-200">
                        {liveKinematics.primaryRpm}/{liveKinematics.secondaryRpm}
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">BELT SLIP</div>
                      <div className={`text-xs font-bold ${liveKinematics.beltSlipPct > 5 ? 'text-rose-400' : 'text-emerald-300'}`}>
                        {liveKinematics.beltSlipPct}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[9px] text-slate-400">CVT TEMP</div>
                      <div className={`text-xs font-bold ${liveKinematics.fluidTempC > 105 ? 'text-amber-400' : 'text-slate-200'}`}>
                        {liveKinematics.fluidTempC}°C
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-1.5 md:col-span-3">
                  <button
                    type="button"
                    onClick={() => store.scanObdDtcs()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-600/20 px-2.5 py-1.5 text-[11px] font-bold text-sky-200 hover:bg-sky-600/35"
                  >
                    <Activity className="h-3.5 w-3.5" />
                    <span>{L('Scan OBD-II DTCs', 'OBD-II ኮዶችን አንብብ')}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => store.replaceCvtFluid()}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      store.fluidReplaced
                        ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
                        : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {store.fluidReplaced
                      ? L('✓ CVT Fluid TC/FE Replaced', '✓ CVT ዘይት ተቀይሯል')
                      : L('Replace CVT Fluid TC/FE', 'CVT Fluid TC/FE ቀይር')}
                  </button>
                  <button
                    type="button"
                    onClick={() => store.serviceCvtBelt()}
                    className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      store.beltServiced
                        ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
                        : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                    }`}
                  >
                    {store.beltServiced
                      ? L('✓ Belt & Pulleys Serviced', '✓ ቀበቶ እና ፑሊ ተጠግኗል')
                      : L('Service Belt & Pulley Faces', 'ቀበቶ እና ፑሊ ጠግን')}
                  </button>
                </div>
              </div>
            )}

            {/* TAB 2: HARNESS & DMM */}
            {store.activeTab === 'harness' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-5">
                  <div className="flex flex-wrap gap-1">
                    {CONNECTOR_IDS.map((cid) => {
                      const detached = store.detachedConnectors.includes(cid);
                      return (
                        <button
                          key={cid}
                          type="button"
                          onClick={() => {
                            store.setSelectedPart(cid);
                            if (store.selectedTool === 'multimeter') {
                              store.probeConnectorWithDmm(cid);
                            }
                          }}
                          className={`rounded border px-2 py-1 text-[10px] font-semibold ${
                            store.selectedPartId === cid
                              ? 'border-sky-400 bg-sky-600/30 text-white'
                              : detached
                              ? 'border-amber-500/50 bg-amber-950/60 text-amber-200'
                              : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          {cid.replace('speed_sensor_', '').replace('_sensor', '').toUpperCase()}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {store.selectedPartId && CONNECTOR_IDS.includes(store.selectedPartId) && (
                      <>
                        <button
                          type="button"
                          onClick={() => store.probeConnectorWithDmm(store.selectedPartId!)}
                          className="rounded-lg bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-sky-500"
                        >
                          {L('Probe with DMM', 'በDMM ፈትሽ')}
                        </button>
                        <button
                          type="button"
                          onClick={() => store.toggleConnectorPlug(store.selectedPartId!)}
                          className="rounded-lg border border-slate-600 bg-slate-800 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          {store.detachedConnectors.includes(store.selectedPartId)
                            ? L('Re-seat Plug', 'ፕላጉን መልስ')
                            : L('Unplug', 'ፕላግ ንቀል')}
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => store.spliceBrokenWire()}
                      className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                        store.wireSpliced
                          ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
                          : 'border-amber-500/50 bg-amber-600/20 text-amber-200 hover:bg-amber-600/35'
                      }`}
                    >
                      {store.wireSpliced
                        ? L('✓ NOUT Wire Spliced', '✓ ሽቦው ተጠግኗል')
                        : L('Splice Broken NOUT Wire', 'የተቋረጠውን NOUT ሽቦ ጠግን')}
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {TOYOTA_WIRE_LEGEND.slice(0, 6).map((w) => (
                      <span
                        key={w.code}
                        className="inline-flex items-center gap-1 rounded border border-slate-800 bg-slate-950 px-1.5 py-0.5 text-[9px] text-slate-300"
                      >
                        <span className="h-2 w-2 rounded-sm" style={{ backgroundColor: w.hex }} />
                        {w.code}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Virtual Digital Multimeter Readout */}
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-2.5 font-mono md:col-span-4">
                  <div className="flex items-center justify-between text-[10px] text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Gauge className="h-3 w-3 text-sky-400" />
                      DMM (SIMULATED)
                    </span>
                    <span className={store.lastDmmReading?.openLoop ? 'font-bold text-rose-400' : 'text-emerald-400'}>
                      {store.lastDmmReading?.openLoop ? 'OPEN LOOP' : 'READY'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-baseline justify-between">
                    <span className="text-sm font-bold text-sky-300">
                      {store.lastDmmReading?.voltage ?? '--- V'}
                    </span>
                    <span className={`text-xs font-bold ${store.lastDmmReading?.openLoop ? 'text-rose-400' : 'text-emerald-300'}`}>
                      {store.lastDmmReading?.resistance ?? '--- Ω'}
                    </span>
                  </div>
                  <p className="mt-1 font-sans text-[10px] text-slate-300">
                    {store.lastDmmReading
                      ? L(store.lastDmmReading.noteEn, store.lastDmmReading.noteAm)
                      : L('Select a harness plug (e.g. NOUT) and click Probe with DMM.', 'ኮኔክተር (ለምሳሌ NOUT) መርጠው በDMM ይፈትሹ።')}
                  </p>
                </div>

                {/* OBD-II Scanner Panel */}
                <div className="flex flex-col justify-between gap-1.5 rounded-xl border border-slate-700 bg-slate-950 p-2.5 md:col-span-3">
                  <div className="text-[10px] font-bold text-slate-400">OBD-II (SIMULATED)</div>
                  <div className="font-mono text-xs font-bold text-amber-300">
                    {store.scannedDtcs.length > 0 ? store.scannedDtcs.join(', ') : L('No DTCs Scanned', 'ኮድ የለም')}
                  </div>
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => store.scanObdDtcs()}
                      className="flex-1 rounded bg-sky-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-sky-500"
                    >
                      {L('Scan', 'አንብብ')}
                    </button>
                    <button
                      type="button"
                      onClick={() => store.clearObdDtcs()}
                      className="flex-1 rounded border border-slate-600 bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
                    >
                      {L('Clear', 'አጽዳ')}
                    </button>
                  </div>
                  <p className="text-[10px] text-slate-400 line-clamp-2">
                    {L(store.obdMessageEn, store.obdMessageAm)}
                  </p>
                </div>
              </div>
            )}

            {/* TAB 3: LIFT, WHEEL & ALIGNMENT */}
            {store.activeTab === 'alignment' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="space-y-1.5 md:col-span-4">
                  <div className="flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => store.toggleLiftArmsLocked()}
                      className={`inline-flex flex-1 items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                        store.liftArmsLocked
                          ? 'border-emerald-500 bg-emerald-600/25 text-emerald-200'
                          : 'border-amber-500/50 bg-amber-600/20 text-amber-200'
                      }`}
                    >
                      {store.liftArmsLocked ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                      <span>{store.liftArmsLocked ? L('Arms Locked', 'ተቆልፏል') : L('Lock Arms', 'መቆለፊያ ቆልፍ')}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => store.toggleLiftRaised()}
                      className={`flex-1 rounded-lg border px-2 py-1.5 text-[11px] font-bold ${
                        store.liftRaised
                          ? 'border-sky-400 bg-sky-600/30 text-sky-100'
                          : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {store.liftRaised ? L('Lower Lift', 'ሊፍት አውርድ') : L('Raise Lift', 'ሊፍት አንሳ')}
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    {!store.wheelRemoved ? (
                      <button
                        type="button"
                        onClick={() => store.removeWheel()}
                        className="flex-1 rounded-lg border border-slate-600 bg-slate-800 px-2 py-1 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                      >
                        {L(`Remove Wheel (${store.lugsLoosened.length}/4)`, `ጎማ አውጣ (${store.lugsLoosened.length}/4)`)}
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => store.reinstallWheel()}
                        className="flex-1 rounded-lg bg-emerald-600 px-2 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                      >
                        {L('Reinstall Wheel', 'ጎማ መልስ')}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => store.balanceWheel()}
                      className={`flex-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                        store.wheelBalanced
                          ? 'border-emerald-500/50 bg-emerald-600/25 text-emerald-200'
                          : 'border-slate-600 bg-slate-800 text-slate-200 hover:bg-slate-700'
                      }`}
                    >
                      {store.wheelBalanced ? L('✓ Balanced', '✓ ባላንስ ሆኗል') : L('Balance Wheel', 'ጎማ ባላንስ')}
                    </button>
                  </div>
                </div>

                {/* Star-Pattern 4x100mm Lug Matrix */}
                <div className="rounded-xl border border-slate-800 bg-slate-950 p-2 md:col-span-4">
                  <div className="mb-1 flex items-center justify-between text-[10px] text-slate-400">
                    <span>
                      {store.wheelReinstalled
                        ? L(`Star Torque (${FACTORY_LUG_TORQUE_NM} N·m)`, `ቶርክ (${FACTORY_LUG_TORQUE_NM} N·m)`)
                        : L('Star Loosen (4×100mm)', 'መስቀል ፍታ (4×100mm)')}
                    </span>
                    <span className="font-mono text-sky-300">
                      {store.wheelReinstalled ? `${store.lugsTorqued.length}/4` : `${store.lugsLoosened.length}/4`}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1">
                    {['Top #1', 'Bot #2', 'Left #3', 'Right #4'].map((lbl, idx) => {
                      const done = store.wheelReinstalled
                        ? store.lugsTorqued.includes(idx)
                        : store.lugsLoosened.includes(idx);
                      const rec = recommendedLugs.includes(idx);
                      return (
                        <button
                          key={lbl}
                          type="button"
                          onClick={() => store.interactWithLug(idx)}
                          className={`rounded border px-1 py-1 text-[10px] font-bold ${
                            done
                              ? 'border-emerald-500/60 bg-emerald-600/25 text-emerald-200'
                              : rec
                              ? 'border-sky-400 bg-sky-500/20 text-sky-200'
                              : 'border-slate-700 bg-slate-900 text-slate-400'
                          }`}
                        >
                          {lbl}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tread Depth Gauge & Tie-Rod Toe Adjuster */}
                <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950 p-2 md:col-span-4">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => store.measureTreadDepth()}
                      className="rounded bg-sky-600 px-2 py-1 text-[10px] font-bold text-white hover:bg-sky-500"
                    >
                      {L('Read Tread', 'ጥልቀት ለካ')}
                    </button>
                    {store.treadReading && (
                      <span
                        className={`font-mono text-[10px] font-bold ${
                          store.treadReading.unsafe ? 'text-rose-400' : 'text-emerald-300'
                        }`}
                      >
                        In {store.treadReading.innerMm} / Mid {store.treadReading.centerMm} / Out {store.treadReading.outerMm} mm
                      </span>
                    )}
                  </div>
                  <div>
                    <div className="flex justify-between text-[10px]">
                      <span className="text-slate-300">
                        {L('Tie-Rod Toe (0.00° ± 0.10°)', 'ታይ-ሮድ ቶ (0.00° ± 0.10°)')}
                      </span>
                      <span className={`font-mono font-bold ${toeInSpec ? 'text-emerald-300' : 'text-amber-300'}`}>
                        {store.tieRodToeDeg >= 0 ? '+' : ''}
                        {store.tieRodToeDeg.toFixed(2)}°
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={Math.round(store.tieRodToeDeg * 100)}
                      onChange={(e) => store.setTieRodToeDeg(Number(e.target.value) / 100)}
                      className="w-full accent-sky-400"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* TAB 4: COMPONENT INSPECTOR */}
            {store.activeTab === 'inspector' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                {selectedPart ? (
                  <>
                    <div className="md:col-span-7">
                      <div className="text-xs font-bold text-sky-300">
                        {L(selectedPart.nameEn, selectedPart.nameAm)}
                      </div>
                      <div className="text-[10px] uppercase tracking-wide text-slate-400">
                        {L(selectedPart.systemEn, selectedPart.systemAm)}
                        {selectedPart.wireColor ? ` • ${selectedPart.wireColor}` : ''}
                      </div>
                      <p className="mt-1 text-[11px] text-slate-200">
                        {L(selectedPart.descEn, selectedPart.descAm)}
                      </p>
                    </div>
                    <div className="space-y-1.5 text-[11px] md:col-span-5">
                      <div className="rounded-lg border border-slate-700 bg-slate-950 p-2">
                        <span className="font-bold text-emerald-300">{L('Spec: ', 'መስፈርት: ')}</span>
                        {L(selectedPart.specEn, selectedPart.specAm)}
                      </div>
                      <div className="rounded-lg border border-amber-500/40 bg-amber-950/50 p-2 text-amber-100">
                        <span className="font-bold">{L('Safety: ', 'ደህንነት: ')}</span>
                        {L(selectedPart.safetyEn, selectedPart.safetyAm)}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="py-3 text-center text-xs text-slate-400 md:col-span-12">
                    {L(
                      'Click any 3D CVT component, wiring connector, lift lock, lug nut, or suspension part to inspect its bilingual specs & safety notes.',
                      'ማንኛውንም የ3D CVT ክፍል፣ የሽቦ ኮኔክተር፣ የሊፍት መቆለፊያ ወይም ጎማ በመንካት መረጃውንና የደህንነት መመሪያውን ይመልከቱ።'
                    )}
                  </div>
                )}
              </div>
            )}

            {/* TAB 5: STUDENT GRADING RUBRIC & LOG */}
            {store.activeTab === 'rubric' && (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
                <div className="max-h-36 space-y-1 overflow-y-auto pr-1 md:col-span-7">
                  {CVT_RUBRIC_ITEMS.map((item) => {
                    const done = store.completedChecks.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`flex items-center justify-between rounded-lg border px-2 py-1 text-[11px] ${
                          done
                            ? 'border-emerald-500/40 bg-emerald-950/50 text-emerald-200'
                            : 'border-slate-800 bg-slate-950 text-slate-300'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <CheckCircle2 className={`h-3.5 w-3.5 shrink-0 ${done ? 'text-emerald-400' : 'text-slate-600'}`} />
                          <span>{L(item.labelEn, item.labelAm)}</span>
                        </span>
                        <span className="font-mono text-[10px] font-bold">
                          {done ? `+${item.points}` : item.points} pts
                        </span>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-col justify-between gap-2 md:col-span-5">
                  <div className="rounded-xl border border-slate-700 bg-slate-950 p-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-white">{L('Total Score', 'ጠቅላላ ነጥብ')}</span>
                      <span className="font-mono font-bold text-sky-400">{score} / 100</span>
                    </div>
                    <div className="mt-1 flex gap-3 text-[10px] text-slate-400">
                      <span>{L('Mistakes', 'ስህተቶች')}: <strong className="text-amber-300">{store.mistakes}</strong></span>
                      <span>{L('Safety', 'ደህንነት')}: <strong className="text-rose-400">{store.safetyViolations}</strong></span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => store.resetAll()}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-[11px] font-bold text-slate-200 hover:bg-slate-700"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>{L('Reset Simulation & Rubric', 'ሲሙሌሽኑን ዳግም ጀምር')}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Slim Latest Event & Simulation Disclaimer Footer */}
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-1.5 text-[10px] text-slate-400">
              <span className={
                store.eventLog[0]?.severity === 'safety'
                  ? 'font-semibold text-rose-300'
                  : store.eventLog[0]?.severity === 'pass'
                  ? 'text-emerald-300'
                  : store.eventLog[0]?.severity === 'warn'
                  ? 'text-amber-300'
                  : 'text-slate-300'
              }>
                {store.eventLog[0]
                  ? L(store.eventLog[0].messageEn, store.eventLog[0].messageAm)
                  : ''}
              </span>
              <span className="text-slate-500">
                {L('Educational Simulator — NOT Real Vehicle Data', 'የትምህርት ሲሙሌሽን — እውነተኛ የመኪና ዳታ አይደለም')}
              </span>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

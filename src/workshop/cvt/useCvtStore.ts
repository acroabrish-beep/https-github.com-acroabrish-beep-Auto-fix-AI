import { create } from 'zustand';
import {
  CVT_PARTS,
  CVT_RUBRIC_ITEMS,
  FACTORY_LUG_TORQUE_NM,
  FACTORY_TOE_SPEC_DEG,
  FACTORY_TOE_TOL_DEG,
  getDmmReadingForPart,
  getTreadReading,
  isNextLugStarValid,
} from './cvtData';
import type {
  CvtDockTab,
  CvtFaultScenario,
  CvtGear,
  CvtLanguage,
  CvtPartId,
  CvtToolId,
  CvtXrayMode,
  DmmReading,
  SimEventEntry,
  TreadReading,
} from './cvtTypes';

const STORAGE_KEY = 'autofix_vitz_cvt_sim_v1';

interface PersistedSnapshot {
  language: CvtLanguage;
  faultScenario: CvtFaultScenario;
  completedChecks: string[];
  mistakes: number;
  safetyViolations: number;
  fluidReplaced: boolean;
  beltServiced: boolean;
  wireSpliced: boolean;
  liftRaised: boolean;
  liftArmsLocked: boolean;
  lugsLoosened: number[];
  wheelRemoved: boolean;
  wheelReinstalled: boolean;
  tieRodToeDeg: number;
  wheelBalanced: boolean;
  lugsTorqued: number[];
}

function loadPersisted(): Partial<PersistedSnapshot> {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return {};
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<PersistedSnapshot>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePersisted(state: PersistedSnapshot): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / private mode failures cleanly
  }
}

function computeRubricScore(completedChecks: string[]): number {
  let total = 0;
  for (const item of CVT_RUBRIC_ITEMS) {
    if (completedChecks.includes(item.id)) total += item.points;
  }
  return Math.min(100, total);
}

function makeEvent(
  severity: SimEventEntry['severity'],
  messageEn: string,
  messageAm: string
): SimEventEntry {
  return {
    id: `evt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    severity,
    messageEn,
    messageAm,
  };
}

export interface CvtStoreState {
  // Core UI & view
  language: CvtLanguage;
  activeTab: CvtDockTab;
  dockCollapsed: boolean;
  selectedTool: CvtToolId;
  selectedPartId: CvtPartId | null;
  hoveredPartId: CvtPartId | null;
  xrayMode: CvtXrayMode;
  explodeAmount: number;

  // Powertrain & fault state
  engineRunning: boolean;
  gear: CvtGear;
  throttlePct: number;
  faultScenario: CvtFaultScenario;

  // Fault 1: CVT belt / fluid
  fluidReplaced: boolean;
  beltServiced: boolean;

  // Fault 2: Harness / DMM / OBD-II
  detachedConnectors: CvtPartId[];
  wireSpliced: boolean;
  lastDmmReading: DmmReading | null;
  scannedDtcs: string[];
  obdMessageEn: string;
  obdMessageAm: string;

  // Fault 3: Two-post lift / wheel / alignment
  liftRaised: boolean;
  liftArmsLocked: boolean;
  lugsLoosened: number[];
  wheelRemoved: boolean;
  wheelReinstalled: boolean;
  treadReading: TreadReading | null;
  tieRodToeDeg: number;
  wheelBalanced: boolean;
  lugsTorqued: number[];

  // Rubric & grading
  completedChecks: string[];
  mistakes: number;
  safetyViolations: number;
  eventLog: SimEventEntry[];

  // Actions
  setLanguage: (lang: CvtLanguage) => void;
  setActiveTab: (tab: CvtDockTab) => void;
  setDockCollapsed: (collapsed: boolean) => void;
  setSelectedTool: (tool: CvtToolId) => void;
  setSelectedPart: (partId: CvtPartId | null) => void;
  setHoveredPart: (partId: CvtPartId | null) => void;
  setXrayMode: (mode: CvtXrayMode) => void;
  setExplodeAmount: (val: number) => void;
  setEngineRunning: (on: boolean) => void;
  setGear: (gear: CvtGear) => void;
  setThrottlePct: (pct: number) => void;
  setFaultScenario: (scenario: CvtFaultScenario) => void;

  // Service actions
  replaceCvtFluid: () => void;
  serviceCvtBelt: () => void;
  toggleConnectorPlug: (partId: CvtPartId) => void;
  probeConnectorWithDmm: (partId: CvtPartId) => void;
  spliceBrokenWire: () => void;
  scanObdDtcs: () => void;
  clearObdDtcs: () => void;

  toggleLiftArmsLocked: () => void;
  toggleLiftRaised: () => void;
  interactWithLug: (lugIdx: number) => void;
  removeWheel: () => void;
  reinstallWheel: () => void;
  measureTreadDepth: () => void;
  setTieRodToeDeg: (deg: number) => void;
  balanceWheel: () => void;

  handlePartClick: (partId: CvtPartId) => void;
  getScore: () => number;
  resetAll: () => void;
}

const persisted = loadPersisted();

function snapshotOf(s: CvtStoreState): PersistedSnapshot {
  return {
    language: s.language,
    faultScenario: s.faultScenario,
    completedChecks: s.completedChecks,
    mistakes: s.mistakes,
    safetyViolations: s.safetyViolations,
    fluidReplaced: s.fluidReplaced,
    beltServiced: s.beltServiced,
    wireSpliced: s.wireSpliced,
    liftRaised: s.liftRaised,
    liftArmsLocked: s.liftArmsLocked,
    lugsLoosened: s.lugsLoosened,
    wheelRemoved: s.wheelRemoved,
    wheelReinstalled: s.wheelReinstalled,
    tieRodToeDeg: s.tieRodToeDeg,
    wheelBalanced: s.wheelBalanced,
    lugsTorqued: s.lugsTorqued,
  };
}

function addCheck(list: string[], id: string): string[] {
  return list.includes(id) ? list : [...list, id];
}

export const useCvtStore = create<CvtStoreState>((set, get) => {
  const pushAndSave = (updater: (s: CvtStoreState) => Partial<CvtStoreState>) => {
    set((s) => {
      const patch = updater(s);
      const next = { ...s, ...patch };
      savePersisted(snapshotOf(next));
      return patch;
    });
  };

  return {
    language: persisted.language === 'am' ? 'am' : 'en',
    activeTab: 'cvt',
    dockCollapsed: false,
    selectedTool: 'inspect',
    selectedPartId: null,
    hoveredPartId: null,
    xrayMode: 'xray',
    explodeAmount: 0,

    engineRunning: true,
    gear: 'D',
    throttlePct: 18,
    faultScenario: persisted.faultScenario ?? 'slipping_belt',

    fluidReplaced: Boolean(persisted.fluidReplaced),
    beltServiced: Boolean(persisted.beltServiced),

    detachedConnectors: [],
    wireSpliced: Boolean(persisted.wireSpliced),
    lastDmmReading: null,
    scannedDtcs: [],
    obdMessageEn: 'Ready — click Scan DTCs with OBD-II Scanner (SIMULATED).',
    obdMessageAm: 'ዝግጁ — በOBD-II ስካነር ኮዶችን ያንብቡ (SIMULATED)።',

    liftRaised: Boolean(persisted.liftRaised),
    liftArmsLocked: Boolean(persisted.liftArmsLocked),
    lugsLoosened: Array.isArray(persisted.lugsLoosened) ? persisted.lugsLoosened : [],
    wheelRemoved: Boolean(persisted.wheelRemoved),
    wheelReinstalled: Boolean(persisted.wheelReinstalled),
    treadReading: null,
    tieRodToeDeg:
      typeof persisted.tieRodToeDeg === 'number'
        ? persisted.tieRodToeDeg
        : (persisted.faultScenario ?? 'slipping_belt') === 'tire_alignment'
        ? 0.65
        : 0.0,
    wheelBalanced: Boolean(persisted.wheelBalanced),
    lugsTorqued: Array.isArray(persisted.lugsTorqued) ? persisted.lugsTorqued : [],

    completedChecks: Array.isArray(persisted.completedChecks) ? persisted.completedChecks : [],
    mistakes: typeof persisted.mistakes === 'number' ? persisted.mistakes : 0,
    safetyViolations:
      typeof persisted.safetyViolations === 'number' ? persisted.safetyViolations : 0,
    eventLog: [
      makeEvent(
        'info',
        'Toyota Vitz K410/K310 Super CVT-i Bay ready. All diagnostics and specs are SIMULATED.',
        'የToyota Vitz K410/K310 CVT ዎርክሾፕ ዝግጁ ነው። ሁሉም ንባቦች SIMULATED ናቸው።'
      ),
    ],

    setLanguage: (language) => pushAndSave(() => ({ language })),
    setActiveTab: (activeTab) => set({ activeTab, dockCollapsed: false }),
    setDockCollapsed: (dockCollapsed) => set({ dockCollapsed }),
    setSelectedTool: (selectedTool) => set({ selectedTool }),
    setSelectedPart: (selectedPartId) => set({ selectedPartId }),
    setHoveredPart: (hoveredPartId) => set({ hoveredPartId }),
    setXrayMode: (xrayMode) => set({ xrayMode }),
    setExplodeAmount: (val) => set({ explodeAmount: Math.max(0, Math.min(1, val)) }),
    setEngineRunning: (engineRunning) =>
      set((s) => ({
        engineRunning,
        eventLog: [
          makeEvent(
            'info',
            engineRunning ? '1NZ-FE Engine started (SIMULATED).' : '1NZ-FE Engine stopped.',
            engineRunning ? '1NZ-FE ሞተር ተነስቷል (SIMULATED)።' : '1NZ-FE ሞተር ጠፍቷል።'
          ),
          ...s.eventLog.slice(0, 19),
        ],
      })),
    setGear: (gear) =>
      set((s) => ({
        gear,
        eventLog: [
          makeEvent('info', `Shifted selector to ${gear}.`, `ማርሽ ወደ ${gear} ተቀይሯል።`),
          ...s.eventLog.slice(0, 19),
        ],
      })),
    setThrottlePct: (pct) => set({ throttlePct: Math.max(0, Math.min(100, pct)) }),

    setFaultScenario: (faultScenario) =>
      pushAndSave((s) => ({
        faultScenario,
        scannedDtcs: [],
        lastDmmReading: null,
        treadReading: null,
        fluidReplaced: faultScenario === 'slipping_belt' ? false : s.fluidReplaced,
        beltServiced: faultScenario === 'slipping_belt' ? false : s.beltServiced,
        wireSpliced: faultScenario === 'open_circuit_sensor' ? false : s.wireSpliced,
        tieRodToeDeg: faultScenario === 'tire_alignment' ? 0.65 : 0.0,
        wheelBalanced: faultScenario === 'tire_alignment' ? false : s.wheelBalanced,
        eventLog: [
          makeEvent(
            'info',
            `Loaded scenario: ${faultScenario === 'none' ? 'Healthy Baseline' : faultScenario.replace(/_/g, ' ')}.`,
            `ሁኔታ ተቀይሯል: ${faultScenario === 'none' ? 'ጤናማ ሁኔታ' : faultScenario.replace(/_/g, ' ')}።`
          ),
          ...s.eventLog.slice(0, 19),
        ],
      })),

    replaceCvtFluid: () =>
      pushAndSave((s) => {
        const nextFluid = true;
        const done = nextFluid && s.beltServiced && s.faultScenario === 'slipping_belt';
        return {
          fluidReplaced: nextFluid,
          completedChecks: done ? addCheck(s.completedChecks, 'f1_fluid') : s.completedChecks,
          eventLog: [
            makeEvent(
              'pass',
              'Replaced degraded fluid with fresh Toyota CVT Fluid TC/FE (SIMULATED).',
              'ያረጀውን ዘይት በአዲስ CVT Fluid TC/FE ተተክቷል (SIMULATED)።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    serviceCvtBelt: () =>
      pushAndSave((s) => {
        const nextBelt = true;
        const done = s.fluidReplaced && nextBelt && s.faultScenario === 'slipping_belt';
        return {
          beltServiced: nextBelt,
          completedChecks: done ? addCheck(s.completedChecks, 'f1_fluid') : s.completedChecks,
          eventLog: [
            makeEvent(
              'pass',
              'Serviced steel push-belt & inspected variator pulley faces (SIMULATED).',
              'የብረት ፑሽ-ቤልቱ እና የፑሊ ፊቶች ተፈትሸው ተጠግነዋል (SIMULATED)።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    toggleConnectorPlug: (partId) =>
      set((s) => {
        const isOut = s.detachedConnectors.includes(partId);
        const next = isOut
          ? s.detachedConnectors.filter((id) => id !== partId)
          : [...s.detachedConnectors, partId];
        return {
          detachedConnectors: next,
          eventLog: [
            makeEvent(
              'info',
              `${isOut ? 'Re-seated' : 'Unplugged'} ${CVT_PARTS[partId].nameEn}.`,
              `${CVT_PARTS[partId].nameAm} ${isOut ? 'ተመልሶ ተሰክቷል' : 'ተነቅሏል'}።`
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    probeConnectorWithDmm: (partId) =>
      pushAndSave((s) => {
        const reading = getDmmReadingForPart({
          partId,
          faultScenario: s.faultScenario,
          wireSpliced: s.wireSpliced,
          detached: s.detachedConnectors.includes(partId),
        });
        const detectedOpen =
          partId === 'speed_sensor_nout' &&
          s.faultScenario === 'open_circuit_sensor' &&
          reading.openLoop;
        return {
          lastDmmReading: reading,
          completedChecks: detectedOpen
            ? addCheck(s.completedChecks, 'f2_dmm')
            : s.completedChecks,
          eventLog: [
            makeEvent(
              reading.openLoop ? 'warn' : 'pass',
              `DMM Probe [${CVT_PARTS[partId].nameEn}]: ${reading.voltage} | ${reading.resistance}`,
              `DMM ልኬት [${CVT_PARTS[partId].nameAm}]: ${reading.voltage} | ${reading.resistance}`
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    spliceBrokenWire: () =>
      pushAndSave((s) => {
        const checks =
          s.faultScenario === 'open_circuit_sensor'
            ? addCheck(s.completedChecks, 'f2_splice')
            : s.completedChecks;
        return {
          wireSpliced: true,
          detachedConnectors: s.detachedConnectors.filter((id) => id !== 'speed_sensor_nout'),
          completedChecks: checks,
          lastDmmReading: getDmmReadingForPart({
            partId: 'speed_sensor_nout',
            faultScenario: s.faultScenario,
            wireSpliced: true,
            detached: false,
          }),
          eventLog: [
            makeEvent(
              'pass',
              'Spliced & heat-shrunk broken NOUT (G/Y) sensor wire and re-seated connector.',
              'የተቋረጠው የNOUT (G/Y) ሽቦ ተጠግኖ ኮኔክተሩ ተመልሶ ተሰክቷል።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    scanObdDtcs: () =>
      pushAndSave((s) => {
        const dtcs: string[] = [];
        if (s.faultScenario === 'slipping_belt' && !(s.fluidReplaced && s.beltServiced)) {
          dtcs.push('P0868', 'P2714');
        }
        if (
          (s.faultScenario === 'open_circuit_sensor' && !s.wireSpliced) ||
          s.detachedConnectors.includes('speed_sensor_nout')
        ) {
          dtcs.push('P0720');
          if (s.faultScenario === 'open_circuit_sensor' && !s.wireSpliced) {
            dtcs.push('P0705');
          }
        }
        let checks = s.completedChecks;
        if (dtcs.includes('P0868')) checks = addCheck(checks, 'f1_obd');
        if (dtcs.includes('P0720')) checks = addCheck(checks, 'f2_obd');
        const msgEn =
          dtcs.length > 0
            ? `SIMULATED DTCs found: ${dtcs.join(', ')}. Diagnose & repair before clearing.`
            : 'SIMULATED OBD-II: Zero active DTCs stored.';
        const msgAm =
          dtcs.length > 0
            ? `SIMULATED ኮዶች ተገኝተዋል: ${dtcs.join(', ')}። ከማጽዳትዎ በፊት ይጠግኑ።`
            : 'SIMULATED OBD-II: ምንም ንቁ ኮድ የለም።';
        return {
          scannedDtcs: dtcs,
          completedChecks: checks,
          obdMessageEn: msgEn,
          obdMessageAm: msgAm,
          eventLog: [makeEvent(dtcs.length > 0 ? 'warn' : 'pass', msgEn, msgAm), ...s.eventLog.slice(0, 19)],
        };
      }),

    clearObdDtcs: () =>
      set((s) => {
        const remaining: string[] = [];
        if (s.faultScenario === 'slipping_belt' && !(s.fluidReplaced && s.beltServiced)) {
          remaining.push('P0868', 'P2714');
        }
        if (
          (s.faultScenario === 'open_circuit_sensor' && !s.wireSpliced) ||
          s.detachedConnectors.includes('speed_sensor_nout')
        ) {
          remaining.push('P0720');
        }
        if (remaining.length > 0) {
          const msgEn = `SIMULATED: Clear sent, but ${remaining.join(', ')} returned because the fault is still active.`;
          const msgAm = `SIMULATED: ኮዱ ተሰርዟል፣ ግን ብልሽቱ ስላልተጠገነ ${remaining.join(', ')} ተመልሷል።`;
          return {
            scannedDtcs: remaining,
            obdMessageEn: msgEn,
            obdMessageAm: msgAm,
            eventLog: [makeEvent('warn', msgEn, msgAm), ...s.eventLog.slice(0, 19)],
          };
        }
        return {
          scannedDtcs: [],
          obdMessageEn: 'SIMULATED: All DTCs cleared cleanly.',
          obdMessageAm: 'SIMULATED: ሁሉም ኮዶች በተሳካ ሁኔታ ተሰርዘዋል።',
          eventLog: [
            makeEvent(
              'pass',
              'SIMULATED: All CVT DTCs cleared cleanly.',
              'SIMULATED: ሁሉም የCVT ኮዶች ተሰርዘዋል።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    toggleLiftArmsLocked: () =>
      pushAndSave((s) => {
        const nextLocked = !s.liftArmsLocked;
        const checks =
          nextLocked && s.liftRaised && s.faultScenario === 'tire_alignment'
            ? addCheck(s.completedChecks, 'f3_safety_lift')
            : s.completedChecks;
        return {
          liftArmsLocked: nextLocked,
          completedChecks: checks,
          eventLog: [
            makeEvent(
              nextLocked ? 'pass' : 'warn',
              nextLocked ? 'Two-post lift arm safety locks engaged.' : 'Lift arm safety locks released.',
              nextLocked ? 'የሊፍት መቆለፊያዎች ተቆልፈዋል።' : 'የሊፍት መቆለፊያዎች ተፈተዋል።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    toggleLiftRaised: () =>
      pushAndSave((s) => {
        const raising = !s.liftRaised;
        if (raising && !s.liftArmsLocked) {
          return {
            safetyViolations: s.safetyViolations + 1,
            mistakes: s.mistakes + 1,
            eventLog: [
              makeEvent(
                'safety',
                'SAFETY VIOLATION: Engage Lift Arm Safety Locks before raising the Vitz!',
                'የደህንነት ጥሰት: መኪናውን ከማንሳትዎ በፊት የሊፍት መቆለፊያዎችን ይቆልፉ!'
              ),
              ...s.eventLog.slice(0, 19),
            ],
          };
        }
        const checks =
          raising && s.liftArmsLocked && s.faultScenario === 'tire_alignment'
            ? addCheck(s.completedChecks, 'f3_safety_lift')
            : s.completedChecks;
        return {
          liftRaised: raising,
          completedChecks: checks,
          eventLog: [
            makeEvent(
              'pass',
              raising ? 'Vehicle raised safely on two-post lift.' : 'Vehicle lowered to bay floor.',
              raising ? 'መኪናው በሊፍት ላይ በደህንነት ተነስቷል።' : 'መኪናው ወደ መሬት ወርዷል።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    interactWithLug: (lugIdx) =>
      pushAndSave((s) => {
        if (!s.liftRaised || !s.liftArmsLocked) {
          return {
            safetyViolations: s.safetyViolations + 1,
            mistakes: s.mistakes + 1,
            eventLog: [
              makeEvent(
                'safety',
                'SAFETY VIOLATION: Raise lift and lock safety arms before loosening or torquing lug nuts.',
                'የደህንነት ጥሰት: ቦልት ከመፍታትዎ በፊት ሊፍቱን አንስተው ይቆልፉ።'
              ),
              ...s.eventLog.slice(0, 19),
            ],
          };
        }

        // Torquing phase after wheel reinstalled
        if (s.wheelReinstalled) {
          if (s.selectedTool !== 'torque_wrench') {
            return {
              mistakes: s.mistakes + 1,
              eventLog: [
                makeEvent(
                  'warn',
                  `Equip Torque Wrench (${FACTORY_LUG_TORQUE_NM} N·m) to tighten lug nuts.`,
                  `ቦልቶቹን ለማጥበቅ ቶርክ ሬንች (${FACTORY_LUG_TORQUE_NM} N·m) ይምረጡ።`
                ),
                ...s.eventLog.slice(0, 19),
              ],
            };
          }
          if (s.lugsTorqued.includes(lugIdx)) return {};
          if (!isNextLugStarValid(s.lugsTorqued, lugIdx)) {
            return {
              mistakes: s.mistakes + 1,
              eventLog: [
                makeEvent(
                  'warn',
                  'Use STAR / CROSS pattern when torquing lug nuts (opposite pairs: 1↔2, 3↔4).',
                  'ቦልቶቹን በኮከብ/መስቀል ቅደም ተከተል ያጥብቁ (1↔2፣ 3↔4)።'
                ),
                ...s.eventLog.slice(0, 19),
              ],
            };
          }
          const nextTorqued = [...s.lugsTorqued, lugIdx];
          const allDone = nextTorqued.length === 4;
          return {
            lugsTorqued: nextTorqued,
            completedChecks:
              allDone && s.faultScenario === 'tire_alignment'
                ? addCheck(s.completedChecks, 'f3_torque')
                : s.completedChecks,
            eventLog: [
              makeEvent(
                'pass',
                allDone
                  ? `All 4 lug nuts torqued to ${FACTORY_LUG_TORQUE_NM} N·m in star pattern (SIMULATED).`
                  : `Lug #${lugIdx + 1} torqued to ${FACTORY_LUG_TORQUE_NM} N·m (${nextTorqued.length}/4).`,
                allDone
                  ? `4ቱም ቦልቶች በ${FACTORY_LUG_TORQUE_NM} N·m በመስቀል ቅደም ተከተል ተጠብቀዋል።`
                  : `ቦልት #${lugIdx + 1} በ${FACTORY_LUG_TORQUE_NM} N·m ተጠብቋል (${nextTorqued.length}/4)።`
              ),
              ...s.eventLog.slice(0, 19),
            ],
          };
        }

        // Loosening phase before wheel removal
        if (s.wheelRemoved) return {};
        if (s.lugsLoosened.includes(lugIdx)) return {};
        if (!isNextLugStarValid(s.lugsLoosened, lugIdx)) {
          return {
            mistakes: s.mistakes + 1,
            eventLog: [
              makeEvent(
                'warn',
                'Follow STAR / CROSS pattern when loosening lug nuts (opposite pairs: 1↔2, 3↔4).',
                'ቦልቶቹን በመስቀል ቅደም ተከተል ይፍቱ (1↔2፣ 3↔4)።'
              ),
              ...s.eventLog.slice(0, 19),
            ],
          };
        }
        const nextLoosened = [...s.lugsLoosened, lugIdx];
        return {
          lugsLoosened: nextLoosened,
          eventLog: [
            makeEvent(
              'pass',
              `Lug #${lugIdx + 1} loosened (${nextLoosened.length}/4 in star pattern).`,
              `ቦልት #${lugIdx + 1} ተፈትቷል (${nextLoosened.length}/4 በመስቀል ቅደም ተከተል)።`
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    removeWheel: () =>
      pushAndSave((s) => {
        if (!s.liftRaised || !s.liftArmsLocked) {
          return {
            safetyViolations: s.safetyViolations + 1,
            mistakes: s.mistakes + 1,
            eventLog: [
              makeEvent(
                'safety',
                'SAFETY VIOLATION: Raise & lock two-post lift before removing the wheel!',
                'የደህንነት ጥሰት: ጎማ ከመፍታትዎ በፊት ሊፍቱን አንስተው ይቆልፉ!'
              ),
              ...s.eventLog.slice(0, 19),
            ],
          };
        }
        if (s.lugsLoosened.length < 4) {
          return {
            mistakes: s.mistakes + 1,
            eventLog: [
              makeEvent(
                'warn',
                'Loosen all 4 lug nuts in star pattern before removing the 185/60R15 wheel.',
                'ጎማውን ከማውጣትዎ በፊት 4ቱንም ቦልቶች በመስቀል ቅደም ተከተል ይፍቱ።'
              ),
              ...s.eventLog.slice(0, 19),
            ],
          };
        }
        return {
          wheelRemoved: true,
          wheelReinstalled: false,
          lugsTorqued: [],
          completedChecks:
            s.faultScenario === 'tire_alignment'
              ? addCheck(s.completedChecks, 'f3_star_remove')
              : s.completedChecks,
          eventLog: [
            makeEvent(
              'pass',
              '185/60R15 wheel removed — MacPherson strut, rotor, and tie-rod end exposed.',
              '185/60R15 ጎማ ተፈትቷል — ስትራት፣ ፍሬን ዲስክ እና ታይ-ሮድ ታይተዋል።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    reinstallWheel: () =>
      pushAndSave((s) => ({
        wheelRemoved: false,
        wheelReinstalled: true,
        lugsTorqued: [],
        eventLog: [
          makeEvent(
            'info',
            `Wheel mounted on 4×100mm hub. Torque all 4 lugs in star pattern to ${FACTORY_LUG_TORQUE_NM} N·m.`,
            `ጎማው ተገጥሟል። 4ቱንም ቦልቶች በመስቀል ቅደም ተከተል በ${FACTORY_LUG_TORQUE_NM} N·m ያጥብቁ።`
          ),
          ...s.eventLog.slice(0, 19),
        ],
      })),

    measureTreadDepth: () =>
      pushAndSave((s) => {
        const reading = getTreadReading({
          faultScenario: s.faultScenario,
          toeDeg: s.tieRodToeDeg,
        });
        return {
          treadReading: reading,
          completedChecks:
            s.faultScenario === 'tire_alignment'
              ? addCheck(s.completedChecks, 'f3_tread')
              : s.completedChecks,
          eventLog: [
            makeEvent(
              reading.unsafe ? 'warn' : 'pass',
              `Tread Gauge: In ${reading.innerMm}mm / Mid ${reading.centerMm}mm / Out ${reading.outerMm}mm`,
              `የጎማ ጥልቀት: ውስጥ ${reading.innerMm}mm / መካከል ${reading.centerMm}mm / ውጭ ${reading.outerMm}mm`
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    setTieRodToeDeg: (deg) =>
      pushAndSave((s) => {
        const clamped = Number(Math.max(-1.0, Math.min(1.0, deg)).toFixed(2));
        const inSpec = Math.abs(clamped - FACTORY_TOE_SPEC_DEG) <= FACTORY_TOE_TOL_DEG;
        const doneAlignAndBalance = inSpec && s.wheelBalanced && s.faultScenario === 'tire_alignment';
        return {
          tieRodToeDeg: clamped,
          completedChecks: doneAlignAndBalance
            ? addCheck(s.completedChecks, 'f3_align_balance')
            : s.completedChecks,
        };
      }),

    balanceWheel: () =>
      pushAndSave((s) => {
        const inSpec = Math.abs(s.tieRodToeDeg - FACTORY_TOE_SPEC_DEG) <= FACTORY_TOE_TOL_DEG;
        const doneAlignAndBalance = inSpec && s.faultScenario === 'tire_alignment';
        return {
          wheelBalanced: true,
          completedChecks: doneAlignAndBalance
            ? addCheck(s.completedChecks, 'f3_align_balance')
            : s.completedChecks,
          eventLog: [
            makeEvent(
              'pass',
              '185/60R15 wheel spin-balanced (0g / 0g dynamic target — SIMULATED).',
              'የ185/60R15 ጎማ ባላንስ ተደርጓል (SIMULATED)።'
            ),
            ...s.eventLog.slice(0, 19),
          ],
        };
      }),

    handlePartClick: (partId) => {
      const s = get();
      set({ selectedPartId: partId });

      // Tool-contextual interactions
      if (partId === 'lift_locks') {
        s.toggleLiftArmsLocked();
        set({ activeTab: 'alignment', dockCollapsed: false });
        return;
      }
      if (partId.startsWith('lug_')) {
        const idx = Number(partId.replace('lug_', ''));
        if (!Number.isNaN(idx)) {
          s.interactWithLug(idx);
          set({ activeTab: 'alignment', dockCollapsed: false });
          return;
        }
      }
      if (partId === 'tread_surface' && s.selectedTool === 'tread_gauge') {
        s.measureTreadDepth();
        set({ activeTab: 'alignment', dockCollapsed: false });
        return;
      }
      if (partId === 'tie_rod_end') {
        set({ activeTab: 'alignment', dockCollapsed: false });
        return;
      }
      if (
        partId === 'pnp_switch' ||
        partId === 'speed_sensor_nt' ||
        partId === 'speed_sensor_nout' ||
        partId === 'cvt_temp_sensor' ||
        partId === 'solenoid_pack' ||
        partId === 'abs_sensor_fl'
      ) {
        if (s.selectedTool === 'multimeter') {
          s.probeConnectorWithDmm(partId);
          set({ activeTab: 'harness', dockCollapsed: false });
          return;
        }
        if (s.selectedTool === 'wire_repair' && partId === 'speed_sensor_nout') {
          s.spliceBrokenWire();
          set({ activeTab: 'harness', dockCollapsed: false });
          return;
        }
        if (s.selectedTool === 'obd_scanner') {
          s.scanObdDtcs();
          set({ activeTab: 'harness', dockCollapsed: false });
          return;
        }
        set({ activeTab: 'inspector', dockCollapsed: false });
        return;
      }

      if (s.selectedTool === 'obd_scanner') {
        s.scanObdDtcs();
        set({ activeTab: 'harness', dockCollapsed: false });
        return;
      }

      set({ activeTab: 'inspector', dockCollapsed: false });
    },

    getScore: () => computeRubricScore(get().completedChecks),

    resetAll: () => {
      try {
        if (typeof window !== 'undefined' && window.localStorage) {
          window.localStorage.removeItem(STORAGE_KEY);
        }
      } catch {
        // Ignore storage failure cleanly
      }
      set({
        activeTab: 'cvt',
        dockCollapsed: false,
        selectedTool: 'inspect',
        selectedPartId: null,
        xrayMode: 'xray',
        explodeAmount: 0,
        engineRunning: true,
        gear: 'D',
        throttlePct: 18,
        faultScenario: 'slipping_belt',
        fluidReplaced: false,
        beltServiced: false,
        detachedConnectors: [],
        wireSpliced: false,
        lastDmmReading: null,
        scannedDtcs: [],
        obdMessageEn: 'Ready — click Scan DTCs with OBD-II Scanner (SIMULATED).',
        obdMessageAm: 'ዝግጁ — በOBD-II ስካነር ኮዶችን ያንብቡ (SIMULATED)።',
        liftRaised: false,
        liftArmsLocked: false,
        lugsLoosened: [],
        wheelRemoved: false,
        wheelReinstalled: false,
        treadReading: null,
        tieRodToeDeg: 0.0,
        wheelBalanced: false,
        lugsTorqued: [],
        completedChecks: [],
        mistakes: 0,
        safetyViolations: 0,
        eventLog: [
          makeEvent(
            'info',
            'Simulation reset. All progress cleared.',
            'ሲሙሌሽኑ ዳግም ተጀምሯል።'
          ),
        ],
      });
    },
  };
});

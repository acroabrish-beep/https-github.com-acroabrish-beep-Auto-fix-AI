import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  ArrowLeft,
  ArrowUpDown,
  Camera,
  Cpu,
  Flame,
  Fuel,
  Gauge,
  GraduationCap,
  Hammer,
  Hand,
  Maximize2,
  Minimize2,
  Power,
  RefreshCw,
  Ruler,
  ScanLine,
  Volume2,
  VolumeX,
  Waves,
  Wrench,
  X,
  Zap,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { labService } from '../services/lab/labService';
import { listCourseMaterials } from '../services/ai/courseMaterials';
import { extractPdfText } from '../services/ai/pdfExtract';
import type { ChatUploadedMaterial } from '../services/ai/chat';
import type { LabAttemptInput } from '../types';
import {
  FAULT_SCENARIOS,
  PRACTICAL_TASKS,
  WORKSHOP_COMPONENTS,
  WORKSHOP_TOOLS,
  computeMeasurementReading,
} from '../workshop/trades/automotiveData';
import {
  COMPONENT_TO_DEFAULT_NODES,
  solveElectricalCircuit,
  type CircuitFaultOverrides,
} from '../workshop/sim/circuit';
import {
  solveMechanicalState,
  TORQUE_SPEC_NM,
  validateElectudeStepInteraction,
} from '../workshop/sim/mechanical';
import { solveEngineManagement } from '../workshop/sim/engineManagement';
import { TRADE_LIST } from '../workshop/trades/tradeRegistry';
import type {
  CameraPreset,
  CircuitNodeId,
  CircuitState,
  ComponentId,
  FaultScenarioId,
  IgnitionKeyState,
  LiveTelemetry,
  MeasurementReading,
  MechanicalState,
  MistakeRecord,
  MultimeterMode,
  OscilloscopeSignalId,
  ToolId,
  TradeId,
  WorkOrderRecord,
  WorkshopProgressRecord,
} from '../workshop/trades/types';
import { CarWorkshopScene } from '../workshop/three/carWorkshopScene';
import { workshopAudio } from '../workshop/audio/workshopAudio';
import { WorkshopLeftPanel } from '../workshop/components/WorkshopLeftPanel';
import {
  WorkshopRightPanel,
  type RightPanelTab,
} from '../workshop/components/WorkshopRightPanel';
import { MeasurementToolPanel } from '../workshop/components/MeasurementToolPanel';
import { DiagnosticDashboardModal } from '../workshop/components/DiagnosticDashboardModal';
import { CertificateModal } from '../workshop/components/CertificateModal';
import { LanguageSwitcher } from '../components/layout/LanguageSwitcher';
import { CircuitDiagramPanel } from '../workshop/components/CircuitDiagramPanel';
import { OscilloscopeModal } from '../workshop/components/OscilloscopeModal';
import {
  loadCustomExercises,
  subscribeToCustomExercises,
} from '../workshop/training/exerciseStore';
import type { WorkshopExercise } from '../workshop/training/exerciseSchema';
import { evaluateDtcClearGate } from '../workshop/training/dtcClearGate';

const PROGRESS_STORAGE_KEY = 'autofix_workshop_progress_v1';

function loadWorkshopProgress(): WorkshopProgressRecord {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (raw) return JSON.parse(raw) as WorkshopProgressRecord;
  } catch {
    // ignore storage errors
  }
  return {
    completedTaskIds: [],
    bestScores: {},
    quizScores: {},
    inspectedComponents: [],
    certificatesEarned: [],
    lastUpdatedAt: new Date().toISOString(),
  };
}

function saveWorkshopProgress(record: WorkshopProgressRecord) {
  try {
    localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage errors
  }
}

const TOOL_ICONS: Record<ToolId, React.ElementType> = {
  inspect: Hand,
  wrench: Wrench,
  screwdriver: Hammer,
  torque_wrench: Gauge,
  jack: ArrowUpDown,
  obd_scanner: ScanLine,
  multimeter: Zap,
  oscilloscope: Waves,
  fuel_pressure_gauge: Fuel,
  thickness_gauge: Ruler,
  compression_gauge: Activity,
  engine_hoist: Activity,
};

const CAMERA_PRESET_BUTTONS: Array<{ id: CameraPreset; label: string }> = [
  { id: 'exterior', label: 'Exterior' },
  { id: 'engine_bay', label: 'Engine Bay' },
  { id: 'wiring', label: 'Wiring & Sensors' },
  { id: 'interior', label: 'Interior' },
  { id: 'undercarriage', label: 'Undercarriage' },
  { id: 'wheel_brake', label: 'Brakes & Wheel' },
  { id: 'cutaway_top', label: 'Top View' },
];

const SINGLE_STEP_SWAP_COMPONENTS = new Set<ComponentId>([
  'oil_filter',
  'brake_pads',
  'battery',
  'thermostat_housing',
  'air_filter',
  'ecm_ecu',
  'fuel_pump',
  'fuel_injectors',
  'ckp_sensor',
  'cmp_sensor',
  'maf_sensor',
  'tps_throttle',
  'ect_sensor',
  'o2_sensor',
]);

const MYSTERY_LEVEL1_SCENARIOS: FaultScenarioId[] = [
  'fuel_pump_no_start',
  'ckp_sensor_no_start',
  'injector_open_misfire',
  'ect_sensor_open',
  'tps_signal_fault',
];

const NO_START_SCENARIOS = new Set<FaultScenarioId>([
  'fuel_pump_no_start',
  'ckp_sensor_no_start',
  'open_fuse',
  'broken_wire',
  'starter_circuit_fault',
  'discharged_battery',
]);

const COMPONENT_SCOPE_MAP: Partial<Record<ComponentId, OscilloscopeSignalId>> = {
  ckp_sensor: 'ckp',
  cmp_sensor: 'cmp',
  fuel_injectors: 'injector_1',
  ignition_coils: 'ignition_1',
  tps_throttle: 'tps',
  o2_sensor: 'o2_lambda',
  alternator: 'alt_ripple',
};

function mapInjectedComponentsToFaults(injected: Set<ComponentId>): CircuitFaultOverrides {
  const ov: CircuitFaultOverrides = {};
  if (injected.has('battery')) ov.weakBattery = true;
  if (injected.has('battery_pos')) ov.highResistanceTerminal = true;
  if (injected.has('battery_neg') || injected.has('ground_strap')) ov.looseGround = true;
  if (injected.has('main_fuse')) ov.openMainFuse = true;
  if (injected.has('fusible_link')) ov.chargingCircuitVoltageDrop = true;
  if (injected.has('starter_relay') || injected.has('starter_motor')) ov.starterCircuitFault = true;
  if (injected.has('alternator')) ov.alternatorUndercharging = true;
  if (injected.has('voltage_regulator')) ov.alternatorOvercharging = true;
  return ov;
}

export const WorkshopEmulator: React.FC = () => {
  const { taskId } = useParams<{ taskId?: string }>();
  const [searchParams] = useSearchParams();
  const materialIdParam = searchParams.get('materialId') || '';
  const courseIdParam = searchParams.get('courseId') || '';
  const urlLangParam = searchParams.get('lang') || '';
  const { t, i18n } = useTranslation();
  const { user, profile } = useAuth();

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<CarWorkshopScene | null>(null);
  const rpmAnimRef = useRef<number | null>(null);
  const [activeCourseMaterial, setActiveCourseMaterial] = useState<ChatUploadedMaterial | null>(null);

  // Trade selection (modular multi-trade registry)
  const [activeTrade, setActiveTrade] = useState<TradeId>('automotive');

  // Instructor-generated exercises are merged with the built-in curriculum.
  const [customExercises, setCustomExercises] = useState<WorkshopExercise[]>(() =>
    loadCustomExercises()
  );
  const allTasks = useMemo(
    () => [...PRACTICAL_TASKS, ...customExercises],
    [customExercises]
  );

  // Task & practical workflow state
  const initialTask =
    allTasks.find((tsk) => tsk.id === taskId) || allTasks[0];
  const [activeTaskId, setActiveTaskId] = useState<string>(initialTask.id);
  const activeTask = useMemo(
    () => allTasks.find((tsk) => tsk.id === activeTaskId) || allTasks[0],
    [activeTaskId, allTasks]
  );

  const [currentStepIndex, setCurrentStepIndex] = useState(0);
  const [taskCompleted, setTaskCompleted] = useState(false);
  const [mistakes, setMistakes] = useState(0);
  const [mistakeLog, setMistakeLog] = useState<MistakeRecord[]>([]);
  const [challengeMode, setChallengeMode] = useState(false);
  const [taskStartedAt, setTaskStartedAt] = useState<number>(() => Date.now());
  const [stepFeedback, setStepFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  // Workshop tool, UI & camera state
  const [activeTool, setActiveTool] = useState<ToolId>('inspect');
  const [rightTab, setRightTab] = useState<RightPanelTab>('practice');
  const [focusMode, setFocusMode] = useState(false);
  const [mobileDrawer, setMobileDrawer] = useState<'none' | 'left' | 'right'>('none');
  const [muted, setMuted] = useState(false);
  const [diagModalOpen, setDiagModalOpen] = useState(false);
  const [circuitDiagramOpen, setCircuitDiagramOpen] = useState(false);
  const [scopeOpen, setScopeOpen] = useState(false);
  const [scopeChA, setScopeChA] = useState<OscilloscopeSignalId>('ckp');
  const [scopeChB, setScopeChB] = useState<OscilloscopeSignalId>('injector_1');
  const [certModalOpen, setCertModalOpen] = useState(false);
  const [obdScanned, setObdScanned] = useState(false);
  const [multimeterMode, setMultimeterMode] = useState<MultimeterMode>('dc_volts');
  const [redProbeNode, setRedProbeNode] = useState<CircuitNodeId>('BAT_POS');
  const [blackProbeNode, setBlackProbeNode] = useState<CircuitNodeId>('BAT_NEG');
  const [lastMeasurement, setLastMeasurement] = useState<MeasurementReading | null>(null);
  const [queuedTutorPrompt, setQueuedTutorPrompt] = useState<{
    id: number;
    text: string;
    mode?: 'teach' | 'self_study' | 'socratic' | 'diagnose' | 'quiz';
  } | null>(null);

  // Appwrite online persistence verification banner state
  const [saveStatus, setSaveStatus] = useState<{
    state: 'idle' | 'saving' | 'verified' | 'offline' | 'error';
    message?: string;
  }>({ state: 'idle' });
  const [lastAttemptInput, setLastAttemptInput] = useState<LabAttemptInput | null>(null);

  // Vehicle 3D physical & electrical circuit state
  const [hoodOpen, setHoodOpen] = useState(false);
  const [doorFLOpen, setDoorFLOpen] = useState(false);
  const [doorFROpen, setDoorFROpen] = useState(false);
  const [trunkOpen, setTrunkOpen] = useState(false);
  const [liftRaised, setLiftRaised] = useState(false);
  const [engineHoisted, setEngineHoisted] = useState(false);
  const [xrayMode, setXrayMode] = useState(false);
  const [keyState, setKeyState] = useState<IgnitionKeyState>('RUN');
  const [accessoryLoadOn, setAccessoryLoadOn] = useState(false);
  const [engineRunning, setEngineRunning] = useState(
    !NO_START_SCENARIOS.has(initialTask.linkedFaultScenario || 'low_oil')
  );
  const [oilDraining, setOilDraining] = useState(false);
  const [oilRefilled, setOilRefilled] = useState(false);
  const [torquedComponents, setTorquedComponents] = useState<Partial<Record<ComponentId, number>>>({});
  const [removedComponents, setRemovedComponents] = useState<Set<ComponentId>>(
    () => new Set()
  );
  const [repairedComponents, setRepairedComponents] = useState<Set<ComponentId>>(
    () => new Set()
  );
  const [injectedFaultsSet, setInjectedFaultsSet] = useState<Set<ComponentId>>(
    () => new Set()
  );
  const [disconnectedConnectors, setDisconnectedConnectors] = useState<Set<ComponentId>>(
    () => new Set()
  );
  const [clearedDtcs, setClearedDtcs] = useState(false);
  const [invoiceCompleted, setInvoiceCompleted] = useState(false);
  const [replacedHistory, setReplacedHistory] = useState<ComponentId[]>([]);
  const [selectedComponentId, setSelectedComponentId] =
    useState<ComponentId | null>('engine_block');
  const [hoveredComponentId, setHoveredComponentId] =
    useState<ComponentId | null>(null);

  // Simulated diagnostic scenario & RPM override
  const [faultScenario, setFaultScenario] = useState<FaultScenarioId>(
    initialTask.linkedFaultScenario || 'low_oil'
  );
  const [manualRpm, setManualRpm] = useState<number | null>(null);
  const [progress, setProgress] = useState<WorkshopProgressRecord>(() =>
    loadWorkshopProgress()
  );

  const injectedFaultOverrides = useMemo(
    () => mapInjectedComponentsToFaults(injectedFaultsSet),
    [injectedFaultsSet]
  );

  const emsCanStartAndRun =
    !disconnectedConnectors.has('ecm_ecu') &&
    !removedComponents.has('ecm_ecu') &&
    !(injectedFaultsSet.has('ecm_ecu') && !repairedComponents.has('ecm_ecu')) &&
    !(faultScenario === 'fuel_pump_no_start' && !repairedComponents.has('fuel_pump')) &&
    !(injectedFaultsSet.has('fuel_pump') && !repairedComponents.has('fuel_pump')) &&
    !disconnectedConnectors.has('fuel_pump') &&
    !removedComponents.has('fuel_pump') &&
    !(faultScenario === 'ckp_sensor_no_start' && !repairedComponents.has('ckp_sensor')) &&
    !(injectedFaultsSet.has('ckp_sensor') && !repairedComponents.has('ckp_sensor')) &&
    !disconnectedConnectors.has('ckp_sensor') &&
    !removedComponents.has('ckp_sensor');

  const canEngineSustainRun =
    engineRunning &&
    emsCanStartAndRun &&
    (keyState === 'RUN' || keyState === 'CRANK') &&
    !removedComponents.has('battery_neg') &&
    !removedComponents.has('battery') &&
    !removedComponents.has('main_fuse') &&
    !removedComponents.has('ignition_coils') &&
    !removedComponents.has('spark_plugs') &&
    !(faultScenario === 'open_fuse' && !repairedComponents.has('main_fuse'));

  // Deterministic mechanical & fluid physics solver coupled with electrical circuit
  const mechanical: MechanicalState = useMemo(() => {
    const baseScenario = FAULT_SCENARIOS[faultScenario];
    const targetRpm = !canEngineSustainRun
      ? 0
      : manualRpm !== null
        ? manualRpm
        : baseScenario.telemetry.idleRpm || 820;
    return solveMechanicalState({
      faultScenario,
      engineRunning: canEngineSustainRun,
      rpm: targetRpm,
      hoodOpen,
      liftRaised,
      oilDraining,
      oilRefilled,
      activeTaskId: activeTask.id,
      removedComponents,
      repairedComponents,
      torquedComponents,
    });
  }, [
    faultScenario,
    canEngineSustainRun,
    manualRpm,
    hoodOpen,
    liftRaised,
    oilDraining,
    oilRefilled,
    activeTask.id,
    removedComponents,
    repairedComponents,
    torquedComponents,
  ]);

  // Single-source-of-truth deterministic circuit physics solver
  const circuit: CircuitState = useMemo(() => {
    const baseScenario = FAULT_SCENARIOS[faultScenario];
    const targetRpm =
      manualRpm !== null
        ? manualRpm
        : canEngineSustainRun
          ? baseScenario.telemetry.idleRpm || 820
          : 0;
    return solveElectricalCircuit({
      faultScenario,
      keyState,
      engineRunning: canEngineSustainRun,
      rpm: targetRpm,
      accessoryLoadOn,
      removedComponents,
      repairedComponents,
      disconnectedConnectors,
      injectedFaults: injectedFaultOverrides,
      clearedDtcs,
      coolantTempC: mechanical.coolantTempC,
      oilPressurePsi: mechanical.oilPressurePsi,
    });
  }, [
    faultScenario,
    keyState,
    canEngineSustainRun,
    manualRpm,
    accessoryLoadOn,
    removedComponents,
    repairedComponents,
    disconnectedConnectors,
    injectedFaultOverrides,
    clearedDtcs,
    mechanical.coolantTempC,
    mechanical.oilPressurePsi,
  ]);

  // Electude Level 1 Engine Management Systems solver (sensors, fuel rail, 12-pin breakout, scope)
  const ems = useMemo(
    () =>
      solveEngineManagement({
        faultScenario,
        circuit,
        coolantTempC: mechanical.coolantTempC,
        rpm: manualRpm !== null ? manualRpm : circuit.rpm,
        disconnectedConnectors,
        removedComponents,
        repairedComponents,
        injectedFaults: injectedFaultsSet,
      }),
    [
      faultScenario,
      circuit,
      mechanical.coolantTempC,
      manualRpm,
      disconnectedConnectors,
      removedComponents,
      repairedComponents,
      injectedFaultsSet,
    ]
  );

  // If circuit power is lost while in RUN (e.g., pulling main fuse or ground strap), stall engine cleanly
  useEffect(() => {
    if (engineRunning && keyState === 'RUN' && !circuit.engineRunning) {
      setEngineRunning(false);
      setManualRpm(null);
    }
  }, [engineRunning, keyState, circuit.engineRunning]);

  const telemetry: LiveTelemetry = useMemo(
    () => ({
      rpm: manualRpm !== null && keyState === 'CRANK' ? manualRpm : circuit.rpm,
      speedKmh: 0,
      coolantTemp: circuit.coolantTempC,
      batteryVoltage: circuit.batteryTerminalVoltageV,
      alternatorVoltage: circuit.alternatorOutputV,
      starterCurrentA: circuit.starterCurrentA,
      batteryCurrentA: circuit.batteryCurrentA,
      socPct: circuit.batterySocPct,
      oilPressurePsi: circuit.oilPressurePsi,
      fuelLevel: circuit.fuelLevelPct,
      warningLights: circuit.warningLights,
      dtcCodes: circuit.dtcCodes,
      keyState: circuit.keyState,
    }),
    [circuit, keyState, manualRpm]
  );

  const workOrder: WorkOrderRecord = useMemo(() => {
    const scenario = FAULT_SCENARIOS[faultScenario];
    const complaintMap: Partial<Record<FaultScenarioId, string>> = {
      fuel_pump_no_start:
        'Customer reports: Engine cranks on starter (~265 RPM) but fails to fire. No fuel pump prime noise.',
      ckp_sensor_no_start:
        'Towed in: Cranks strongly (~265 RPM) with zero ignition spark or injector pulse. Verify CKP sync.',
      injector_open_misfire:
        'Rough idle & misfire under throttle load. MIL illuminated with P0202 Cylinder 2 circuit open.',
      ect_sensor_open:
        'Hard warm start, radiator fan stuck high, rich fuel trim smell. MIL ON (P0118).',
      tps_signal_fault:
        'Limp-home throttle mode, dead pedal response. MIL ON (P0122 low TPS voltage).',
    };
    return {
      orderNumber: `WO-L1-${faultScenario.toUpperCase()}`,
      vehicleLabel: '2.0L DOHC EFI Sedan (TVET Bay #1)',
      customerComplaint:
        complaintMap[faultScenario] || `${scenario.name}: ${scenario.description}`,
      replacedParts: replacedHistory,
      clearedCodes:
        clearedDtcs || (circuit.dtcCodes.length === 0 && !ems.hasActiveEmsFault),
      verifiedRun:
        !circuit.hasActiveElectricalFault &&
        !mechanical.hasActiveMechanicalFault &&
        !ems.hasActiveEmsFault &&
        disconnectedConnectors.size === 0 &&
        engineRunning,
      invoiceCompleted,
    };
  }, [
    circuit.dtcCodes.length,
    circuit.hasActiveElectricalFault,
    clearedDtcs,
    disconnectedConnectors.size,
    ems.hasActiveEmsFault,
    engineRunning,
    faultScenario,
    invoiceCompleted,
    mechanical.hasActiveMechanicalFault,
    replacedHistory,
  ]);

  const faultedComponents: Set<ComponentId> = useMemo(() => {
    const out = new Set<ComponentId>(injectedFaultsSet);
    disconnectedConnectors.forEach((cid) => out.add(cid));
    if (circuit.activeFaults.weakBattery || circuit.activeFaults.dischargedBattery) {
      out.add('battery');
    }
    if (circuit.activeFaults.highResistanceTerminal) out.add('battery_pos');
    if (circuit.activeFaults.looseGround) {
      out.add('battery_neg');
      out.add('ground_strap');
    }
    if (circuit.activeFaults.openMainFuse) out.add('main_fuse');
    if (circuit.activeFaults.chargingCircuitVoltageDrop) out.add('fusible_link');
    if (circuit.activeFaults.brokenWire) {
      out.add('starter_relay');
      out.add('ignition_switch');
    }
    if (circuit.activeFaults.starterCircuitFault) {
      out.add('starter_motor');
      out.add('starter_relay');
    }
    if (circuit.activeFaults.alternatorUndercharging) out.add('alternator');
    if (circuit.activeFaults.alternatorOvercharging) out.add('voltage_regulator');
    if (faultScenario === 'misfire_p0301' && !repairedComponents.has('spark_plugs')) {
      out.add('spark_plugs');
      out.add('ignition_coils');
    }
    if (faultScenario === 'overheating_p0117') {
      if (mechanical.thermostatFaulty) out.add('thermostat_housing');
      if (!repairedComponents.has('coolant_reservoir')) out.add('coolant_reservoir');
    }
    if (faultScenario === 'worn_brakes' && !repairedComponents.has('brake_pads')) {
      out.add('brake_pads');
    }
    if (faultScenario === 'low_oil' && (!mechanical.oilFilterNew || !mechanical.oilClean)) {
      out.add('oil_filter');
    }
    if (activeTask.id === 'air-filter' && !repairedComponents.has('air_filter')) {
      out.add('air_filter');
    }
    if (ems.fuelPumpFaulty) out.add('fuel_pump');
    if (ems.ckpFaulty) out.add('ckp_sensor');
    if (ems.cmpFaulty) out.add('cmp_sensor');
    if (ems.injectorFaulty) out.add('fuel_injectors');
    if (ems.ectFaulty) out.add('ect_sensor');
    if (ems.tpsFaulty) out.add('tps_throttle');
    if (!ems.ecmPowered && disconnectedConnectors.has('ecm_ecu')) out.add('ecm_ecu');
    return out;
  }, [
    activeTask.id,
    circuit.activeFaults,
    disconnectedConnectors,
    ems.ckpFaulty,
    ems.cmpFaulty,
    ems.ecmPowered,
    ems.ectFaulty,
    ems.fuelPumpFaulty,
    ems.injectorFaulty,
    ems.tpsFaulty,
    faultScenario,
    injectedFaultsSet,
    mechanical.oilClean,
    mechanical.oilFilterNew,
    mechanical.thermostatFaulty,
    repairedComponents,
  ]);

  // Refs for stable callbacks without tearing down Three.js canvas or hook TDZ issues
  const interactionHandlerRef = useRef<(id: ComponentId | null) => void>(() => {});
  const selectKeyHandlerRef = useRef<(key: IgnitionKeyState) => void>(() => {});

  const selectedComponentMeta = selectedComponentId
    ? WORKSHOP_COMPONENTS[selectedComponentId]
    : null;

  const currentStep = !taskCompleted ? activeTask.steps[currentStepIndex] : undefined;
  const score = Math.max(40, 100 - mistakes * 10);

  const submitLabAttempt = useCallback(async (attemptInput: LabAttemptInput) => {
    setLastAttemptInput(attemptInput);
    setSaveStatus({ state: 'saving' });
    try {
      const res = await labService.saveLabAttempt(attemptInput);
      if (res.verifiedOnline) {
        setSaveStatus({
          state: 'verified',
          message: res.row?.$id ? `Row ${res.row.$id}` : undefined,
        });
      } else {
        setSaveStatus({
          state: 'offline',
          message: res.error,
        });
      }
    } catch (err) {
      setSaveStatus({
        state: 'error',
        message: err instanceof Error ? err.message : 'Save failed',
      });
    }
  }, []);

  // Helper to mark task completed & persist progress
  const markTaskCompleted = useCallback(
    (finalScore: number, totalMistakes: number) => {
      setTaskCompleted(true);
      setProgress((prev) => {
        const completedSet = new Set(prev.completedTaskIds);
        completedSet.add(activeTask.id);
        const next: WorkshopProgressRecord = {
          ...prev,
          completedTaskIds: Array.from(completedSet),
          bestScores: {
            ...prev.bestScores,
            [activeTask.id]: Math.max(prev.bestScores[activeTask.id] || 0, finalScore),
          },
          lastUpdatedAt: new Date().toISOString(),
        };
        saveWorkshopProgress(next);
        return next;
      });

      if (user?.$id) {
        const durationSec = Math.max(10, Math.round((Date.now() - taskStartedAt) / 1000));
        void submitLabAttempt({
          userId: user.$id,
          moduleId: activeTask.id,
          exerciseId: `workshop-3d-${activeTask.id}`,
          score: finalScore,
          durationSec,
          mistakes: totalMistakes,
          passed: finalScore >= 70,
          completedAt: new Date().toISOString(),
        });
      }
    },
    [activeTask.id, submitLabAttempt, taskStartedAt, user?.$id]
  );

  const takeMeasurement = useCallback(
    (
      cid: ComponentId,
      modeOverride?: MultimeterMode,
      probeOverride?: { red?: CircuitNodeId; black?: CircuitNodeId }
    ): MeasurementReading | null => {
      workshopAudio.unlock();
      const isMeasTool =
        activeTool === 'multimeter' ||
        activeTool === 'oscilloscope' ||
        activeTool === 'fuel_pressure_gauge' ||
        activeTool === 'thickness_gauge' ||
        activeTool === 'compression_gauge' ||
        activeTool === 'torque_wrench' ||
        activeTool === 'obd_scanner';
      if (!isMeasTool) return null;

      const activeMode = modeOverride || multimeterMode;
      const defaultPair = COMPONENT_TO_DEFAULT_NODES[cid];
      const nextRed = probeOverride?.red ?? defaultPair?.red ?? redProbeNode;
      const nextBlack = probeOverride?.black ?? defaultPair?.black ?? blackProbeNode;

      if (activeTool === 'multimeter') {
        if (nextRed !== redProbeNode) setRedProbeNode(nextRed);
        if (nextBlack !== blackProbeNode) setBlackProbeNode(nextBlack);
      }

      if (activeTool === 'oscilloscope') {
        const mappedSig = COMPONENT_SCOPE_MAP[cid];
        if (mappedSig) setScopeChA(mappedSig);
      }

      const reading = computeMeasurementReading({
        toolId: activeTool,
        multimeterMode: activeMode,
        componentId: cid,
        telemetry,
        faultScenario,
        removedComponents,
        repairedComponents,
        mechanical,
        circuit,
        ems,
        redNodeId: nextRed,
        blackNodeId: nextBlack,
      });
      setLastMeasurement(reading);

      if (activeTool === 'multimeter') {
        workshopAudio.playMultimeterBeep(
          activeMode === 'continuity' && reading.status === 'pass'
        );
      } else if (
        activeTool === 'thickness_gauge' ||
        activeTool === 'compression_gauge' ||
        activeTool === 'fuel_pressure_gauge' ||
        activeTool === 'oscilloscope'
      ) {
        workshopAudio.playGaugePulse();
      } else if (activeTool === 'torque_wrench') {
        workshopAudio.playTorqueClick();
      } else if (activeTool === 'obd_scanner') {
        workshopAudio.playObdScan();
      }
      return reading;
    },
    [
      activeTool,
      blackProbeNode,
      circuit,
      ems,
      faultScenario,
      mechanical,
      multimeterMode,
      redProbeNode,
      removedComponents,
      repairedComponents,
      telemetry,
    ]
  );

  // Keep live DMM / Fuel Gauge / Scope HUD reading synchronized when circuit or EMS state changes
  useEffect(() => {
    if (
      activeTool !== 'multimeter' &&
      activeTool !== 'fuel_pressure_gauge' &&
      activeTool !== 'oscilloscope'
    ) {
      return;
    }
    setLastMeasurement((prev) => {
      const targetComp =
        prev?.componentId ||
        selectedComponentId ||
        (activeTool === 'fuel_pressure_gauge'
          ? 'fuel_pump'
          : activeTool === 'oscilloscope'
            ? 'ckp_sensor'
            : 'battery');
      return computeMeasurementReading({
        toolId: activeTool,
        multimeterMode,
        componentId: targetComp,
        telemetry,
        faultScenario,
        removedComponents,
        repairedComponents,
        mechanical,
        circuit,
        ems,
        redNodeId: redProbeNode,
        blackNodeId: blackProbeNode,
      });
    });
  }, [
    activeTool,
    multimeterMode,
    redProbeNode,
    blackProbeNode,
    circuit,
    mechanical,
    ems,
    telemetry,
    faultScenario,
    removedComponents,
    repairedComponents,
    selectedComponentId,
  ]);

  const recordMistake = useCallback(
    (cid: ComponentId, toolId: ToolId, reason: string) => {
      workshopAudio.playWarning();
      setMistakes((m) => m + 1);
      setMistakeLog((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          stepId: currentStep?.id || 'free-bay',
          stepTitle: currentStep?.title || WORKSHOP_COMPONENTS[cid]?.name || cid,
          componentId: cid,
          toolId,
          reason,
          timestamp: Date.now(),
        },
        ...prev.slice(0, 9),
      ]);
      setStepFeedback({ ok: false, message: reason });
    },
    [currentStep]
  );

  // Core 3D component interaction logic (tool + step verification + dismantling)
  const handleComponentInteraction = useCallback(
    (cid: ComponentId | null) => {
      if (!cid) return;
      workshopAudio.unlock();
      setSelectedComponentId(cid);

      const meta = WORKSHOP_COMPONENTS[cid];
      if (!meta) return;

      // Track inspected components
      setProgress((prev) => {
        if (prev.inspectedComponents.includes(cid)) return prev;
        const next: WorkshopProgressRecord = {
          ...prev,
          inspectedComponents: [...prev.inspectedComponents, cid],
          lastUpdatedAt: new Date().toISOString(),
        };
        saveWorkshopProgress(next);
        return next;
      });

      // Live measurement instrument readout whenever a gauge/scanner/multimeter/scope/torque tool is active
      let freshMeasurement: MeasurementReading | null = null;
      if (
        activeTool === 'multimeter' ||
        activeTool === 'oscilloscope' ||
        activeTool === 'fuel_pressure_gauge' ||
        activeTool === 'thickness_gauge' ||
        activeTool === 'compression_gauge' ||
        activeTool === 'torque_wrench' ||
        activeTool === 'obd_scanner'
      ) {
        freshMeasurement = takeMeasurement(cid);
      }

      // Handle global tool side effects cleanly
      if (activeTool === 'obd_scanner' && (cid === 'obd_port' || cid === 'dashboard')) {
        setObdScanned(true);
        setDiagModalOpen(true);
      } else if (activeTool === 'jack') {
        workshopAudio.playLiftHum();
        setLiftRaised((prev) => !prev);
      } else if (activeTool === 'engine_hoist' && cid === 'engine_block') {
        workshopAudio.playLiftHum();
        setHoodOpen(true);
        setEngineHoisted((prev) => !prev);
      } else if (activeTool === 'inspect') {
        if (cid === 'hood') setHoodOpen((v) => !v);
        else if (cid === 'door_fl') setDoorFLOpen((v) => !v);
        else if (cid === 'door_fr') setDoorFROpen((v) => !v);
        else if (cid === 'trunk') setTrunkOpen((v) => !v);
        else if (cid === 'ignition_switch') {
          const nextKey: IgnitionKeyState =
            keyState === 'OFF'
              ? 'ACC'
              : keyState === 'ACC'
                ? 'RUN'
                : keyState === 'RUN'
                  ? 'CRANK'
                  : 'OFF';
          selectKeyHandlerRef.current(nextKey);
        }
      }

      // Check active practical step with Electude cause-and-effect guards
      if (!taskCompleted && currentStep) {
        const electudeCheck = validateElectudeStepInteraction({
          step: currentStep,
          clickedComponentId: cid,
          activeTool,
          multimeterMode,
          measurement: freshMeasurement,
          circuit,
          mechanical,
          liftRaised,
          hoodOpen,
          removedComponents,
        });

        if (!electudeCheck.allowed && electudeCheck.reason) {
          recordMistake(cid, activeTool, electudeCheck.reason);
          return;
        }

        const matchesPart =
          currentStep.targetComponentId === cid ||
          (currentStep.requiredToolId === 'jack' && activeTool === 'jack');
        const matchesTool = currentStep.requiredToolId === activeTool;

        if (matchesPart && matchesTool) {
          // Play realistic tool sound & apply 3D physical change
          if (activeTool === 'wrench' || activeTool === 'screwdriver') {
            workshopAudio.playRatchet();
          } else if (activeTool === 'torque_wrench') {
            workshopAudio.playTorqueClick();
          }
          workshopAudio.playSuccess();

          // Apply physical animation state for this step
          if (currentStep.actionType === 'open' && cid === 'hood') setHoodOpen(true);
          if (currentStep.actionType === 'lift' && activeTool === 'jack') setLiftRaised(true);
          if (currentStep.actionType === 'lift' && activeTool === 'engine_hoist') {
            setHoodOpen(true);
            setEngineHoisted(true);
          }

          if (currentStep.actionType === 'remove') {
            if (SINGLE_STEP_SWAP_COMPONENTS.has(cid)) {
              // Single-step swap (remove worn unit & fit fresh replacement)
              setRemovedComponents((prev) => {
                const next = new Set(prev);
                next.delete(cid);
                return next;
              });
              setRepairedComponents((prev) => new Set(prev).add(cid));
              setInjectedFaultsSet((prev) => {
                const next = new Set(prev);
                next.delete(cid);
                return next;
              });
              setReplacedHistory((prev) => (prev.includes(cid) ? prev : [...prev, cid]));
            } else {
              setRemovedComponents((prev) => new Set(prev).add(cid));
              if (cid === 'oil_drain_plug') {
                setOilDraining(true);
                setOilRefilled(false);
              }
            }
          } else if (
            currentStep.actionType === 'install' ||
            currentStep.actionType === 'torque'
          ) {
            setRemovedComponents((prev) => {
              const next = new Set(prev);
              next.delete(cid);
              if (cid === 'spark_plugs') next.delete('ignition_coils');
              if (cid === 'brake_caliper') next.delete('brake_pads');
              if (cid === 'valve_cover') setEngineHoisted(false);
              return next;
            });
            setRepairedComponents((prev) => {
              const next = new Set(prev).add(cid);
              if (cid === 'spark_plugs') next.add('ignition_coils');
              if (cid === 'battery_neg' && activeTask.id === 'electrical-faults') {
                next.add('battery');
                next.add('ground_strap');
              }
              if (cid === 'oil_filler_cap' && activeTask.id === 'oil-change') {
                next.add('oil_filter');
              }
              return next;
            });
            setInjectedFaultsSet((prev) => {
              const next = new Set(prev);
              next.delete(cid);
              return next;
            });
            if (currentStep.actionType === 'torque') {
              setTorquedComponents((prev) => ({
                ...prev,
                [cid]: TORQUE_SPEC_NM[cid] || 25,
              }));
            }
            if (cid === 'oil_drain_plug') {
              setOilDraining(false);
            }
            if (cid === 'oil_filler_cap' && activeTask.id === 'oil-change') {
              setOilRefilled(true);
              setLiftRaised(false);
              setFaultScenario('healthy');
            }
          }

          // Clear linked fault when final step completes
          const isLastStep = currentStepIndex === activeTask.steps.length - 1;
          setStepFeedback({ ok: true, message: currentStep.expectedFeedback });

          if (isLastStep) {
            setFaultScenario('healthy');
            setEngineHoisted(false);
            setOilDraining(false);
            markTaskCompleted(score, mistakes);
          } else {
            const nextStep = activeTask.steps[currentStepIndex + 1];
            setCurrentStepIndex((i) => i + 1);
            if (nextStep?.cameraPreset) {
              sceneRef.current?.setCameraPreset(nextStep.cameraPreset);
            }
          }
          return;
        }

        // If student clicked the target part with the wrong tool, give constructive coaching & log mistake
        if (matchesPart && !matchesTool) {
          const reqToolName =
            WORKSHOP_TOOLS.find((tl) => tl.id === currentStep.requiredToolId)?.name ||
            currentStep.requiredToolId;
          recordMistake(
            cid,
            activeTool,
            currentStep.wrongToolFeedback ||
              `Wrong tool for "${meta.name}". Select "${reqToolName}" from the bottom dock.`
          );
          return;
        }
      }

      // Free exploration dismantling/reassembly when not blocked by active step mismatch
      if (
        meta.removable &&
        (activeTool === 'wrench' || activeTool === 'screwdriver' || activeTool === 'torque_wrench')
      ) {
        if (activeTool === 'torque_wrench') {
          workshopAudio.playTorqueClick();
          setTorquedComponents((prev) => ({
            ...prev,
            [cid]: TORQUE_SPEC_NM[cid] || 25,
          }));
        } else {
          workshopAudio.playRatchet();
        }

        setRemovedComponents((prev) => {
          const next = new Set(prev);
          if (next.has(cid)) {
            next.delete(cid);
            if (cid === 'oil_drain_plug') setOilDraining(false);
          } else {
            next.add(cid);
            if (cid === 'oil_drain_plug') {
              setOilDraining(true);
              setOilRefilled(false);
            }
          }
          return next;
        });
      }
    },
    [
      activeTask,
      activeTool,
      circuit,
      currentStep,
      currentStepIndex,
      hoodOpen,
      keyState,
      liftRaised,
      markTaskCompleted,
      mechanical,
      mistakes,
      multimeterMode,
      recordMistake,
      removedComponents,
      score,
      takeMeasurement,
      taskCompleted,
    ]
  );

  useEffect(() => {
    interactionHandlerRef.current = handleComponentInteraction;
  }, [handleComponentInteraction]);

  // Mount Three.js scene once
  useEffect(() => {
    if (!canvasMountRef.current) return;
    const scene = new CarWorkshopScene(canvasMountRef.current, {
      onComponentClick: (cid) => interactionHandlerRef.current(cid),
      onComponentHover: (cid) => setHoveredComponentId(cid),
    });
    sceneRef.current = scene;

    return () => {
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // Push React state updates into Three.js scene smoothly (including 3D Multimeter, circuit wires, key & probes)
  useEffect(() => {
    const activeDmmReading =
      lastMeasurement && lastMeasurement.toolId === 'multimeter' ? lastMeasurement : null;
    sceneRef.current?.setState({
      hoodOpen,
      doorFLOpen,
      doorFROpen,
      trunkOpen,
      liftRaised,
      engineHoisted,
      xrayMode,
      engineRunning: telemetry.rpm > 0,
      rpm: telemetry.rpm,
      keyState,
      oilDraining,
      overheating: telemetry.coolantTemp >= 105,
      removedComponents,
      faultedComponents,
      selectedComponent: selectedComponentId,
      highlightedComponent: !taskCompleted && !challengeMode ? currentStep?.targetComponentId || null : null,
      activeTool,
      multimeterMode,
      redProbeNode,
      blackProbeNode,
      circuit,
      ems,
      disconnectedConnectors,
      probedComponent: activeDmmReading ? activeDmmReading.componentId : selectedComponentId,
      probedComponentName: activeDmmReading
        ? activeDmmReading.componentName
        : selectedComponentId
          ? WORKSHOP_COMPONENTS[selectedComponentId]?.name || ''
          : '',
      measurementValue: activeDmmReading ? activeDmmReading.value : '',
      measurementUnit: activeDmmReading ? activeDmmReading.unit : '',
      measurementStatus: activeDmmReading ? activeDmmReading.status : 'warning',
    });
  }, [
    hoodOpen,
    doorFLOpen,
    doorFROpen,
    trunkOpen,
    liftRaised,
    engineHoisted,
    xrayMode,
    telemetry.rpm,
    telemetry.coolantTemp,
    keyState,
    oilDraining,
    removedComponents,
    faultedComponents,
    selectedComponentId,
    taskCompleted,
    challengeMode,
    currentStep?.targetComponentId,
    activeTool,
    multimeterMode,
    redProbeNode,
    blackProbeNode,
    circuit,
    ems,
    disconnectedConnectors,
    lastMeasurement,
  ]);

  // Unlock browser AudioContext on first user interaction & keep procedural engine sound synced to RPM
  useEffect(() => {
    const unlock = () => workshopAudio.unlock();
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      if (rpmAnimRef.current !== null) {
        cancelAnimationFrame(rpmAnimRef.current);
      }
      workshopAudio.stopEngineSound();
    };
  }, []);

  useEffect(() => {
    workshopAudio.updateEngineSound({
      running: telemetry.rpm > 0,
      rpm: telemetry.rpm,
      overheating: telemetry.coolantTemp >= 105,
      misfire: faultScenario === 'misfire_p0301',
    });
  }, [telemetry.rpm, telemetry.coolantTemp, faultScenario, muted]);

  const handleSelectTask = useCallback((nextId: string) => {
    const found = allTasks.find((tsk) => tsk.id === nextId);
    if (!found) return;
    const scenario = found.linkedFaultScenario || 'healthy';
    setActiveTaskId(found.id);
    setCurrentStepIndex(0);
    setTaskCompleted(false);
    setMistakes(0);
    setMistakeLog([]);
    setTaskStartedAt(Date.now());
    setStepFeedback(null);
    setLastMeasurement(null);
    setSaveStatus({ state: 'idle' });
    setRemovedComponents(new Set());
    setRepairedComponents(new Set());
    setInjectedFaultsSet(new Set());
    setDisconnectedConnectors(new Set());
    setTorquedComponents({});
    setClearedDtcs(false);
    setInvoiceCompleted(false);
    setReplacedHistory([]);
    setOilDraining(false);
    setOilRefilled(false);
    setEngineHoisted(false);
    setLiftRaised(false);
    setHoodOpen(false);
    setKeyState('RUN');
    setEngineRunning(!NO_START_SCENARIOS.has(scenario));
    setFaultScenario(scenario);
    sceneRef.current?.setCameraPreset(found.recommendedCamera);
  }, [allTasks]);

  const handleResetTask = useCallback(() => {
    handleSelectTask(activeTask.id);
  }, [activeTask.id, handleSelectTask]);

  const handleLeftSelectComponent = useCallback((cid: ComponentId) => {
    setSelectedComponentId(cid);
    setRightTab('inspector');
    const meta = WORKSHOP_COMPONENTS[cid];
    if (meta) {
      if (
        meta.system === 'engine' ||
        meta.system === 'engine_management' ||
        meta.system === 'lubrication' ||
        meta.system === 'cooling' ||
        meta.system === 'ignition' ||
        meta.system === 'electrical'
      ) {
        setHoodOpen(true);
      }
      if (meta.system === 'interior') {
        setDoorFLOpen(true);
      }
      sceneRef.current?.setCameraPreset(meta.cameraPreset);
    }
  }, []);

  const handleToggleRemoveManual = useCallback((cid: ComponentId) => {
    workshopAudio.playRatchet();
    setRemovedComponents((prev) => {
      const next = new Set(prev);
      if (next.has(cid)) next.delete(cid);
      else next.add(cid);
      return next;
    });
  }, []);

  const handleToggleConnector = useCallback((cid: ComponentId) => {
    workshopAudio.unlock();
    workshopAudio.playRatchet();
    setDisconnectedConnectors((prev) => {
      const next = new Set(prev);
      const isNowUnplugged = !next.has(cid);
      if (isNowUnplugged) next.add(cid);
      else next.delete(cid);
      const metaName = WORKSHOP_COMPONENTS[cid]?.name || cid;
      setStepFeedback({
        ok: !isNowUnplugged,
        message: isNowUnplugged
          ? `${metaName} harness connector UNPLUGGED — isolated for Breakout Box pin resistance / continuity testing.`
          : `${metaName} harness connector snapped back in cleanly.`,
      });
      return next;
    });
    setClearedDtcs(false);
  }, []);

  const handleOpenScopeWithSignal = useCallback((signalId: OscilloscopeSignalId) => {
    workshopAudio.unlock();
    setActiveTool('oscilloscope');
    setScopeChA(signalId);
    setScopeOpen(true);
  }, []);

  const handleRepairComponent = useCallback((cid: ComponentId) => {
    workshopAudio.unlock();
    workshopAudio.playSuccess();
    setRepairedComponents((prev) => {
      const next = new Set(prev).add(cid);
      if (cid === 'spark_plugs') next.add('ignition_coils');
      return next;
    });
    setInjectedFaultsSet((prev) => {
      const next = new Set(prev);
      next.delete(cid);
      return next;
    });
    setDisconnectedConnectors((prev) => {
      const next = new Set(prev);
      next.delete(cid);
      return next;
    });
    setRemovedComponents((prev) => {
      const next = new Set(prev);
      next.delete(cid);
      if (cid === 'spark_plugs') next.delete('ignition_coils');
      return next;
    });
    setReplacedHistory((prev) => (prev.includes(cid) ? prev : [...prev, cid]));
    if (cid === 'oil_filter') {
      setOilDraining(false);
      setOilRefilled(true);
    }
    const metaName = WORKSHOP_COMPONENTS[cid]?.name || cid;
    setStepFeedback({
      ok: true,
      message: `${metaName} repaired / replaced cleanly. Re-test live readings and verify system recovery.`,
    });
  }, []);

  const handleInjectFaultComponent = useCallback((cid: ComponentId) => {
    workshopAudio.unlock();
    workshopAudio.playWarning();
    setInjectedFaultsSet((prev) => new Set(prev).add(cid));
    setRepairedComponents((prev) => {
      const next = new Set(prev);
      next.delete(cid);
      return next;
    });
    setClearedDtcs(false);
    setInvoiceCompleted(false);
    const metaName = WORKSHOP_COMPONENTS[cid]?.name || cid;
    setStepFeedback({
      ok: false,
      message: `Fault injected on ${metaName}. Use the Digital Multimeter, Oscilloscope, or Breakout Box to trace the circuit.`,
    });
  }, []);

  const handleLaunchMysteryLevel1 = useCallback(() => {
    workshopAudio.unlock();
    workshopAudio.playWarning();
    const candidates = MYSTERY_LEVEL1_SCENARIOS.filter((s) => s !== faultScenario);
    const picked =
      candidates[Math.floor(Math.random() * candidates.length)] || 'fuel_pump_no_start';
    setFaultScenario(picked);
    setRemovedComponents(new Set());
    setRepairedComponents(new Set());
    setInjectedFaultsSet(new Set());
    setDisconnectedConnectors(new Set());
    setReplacedHistory([]);
    setInvoiceCompleted(false);
    setObdScanned(false);
    setClearedDtcs(false);
    setManualRpm(null);
    setKeyState('RUN');
    setHoodOpen(true);
    setEngineRunning(!NO_START_SCENARIOS.has(picked));
    sceneRef.current?.setCameraPreset('engine_bay');
    setStepFeedback({
      ok: false,
      message:
        'Electude Level 1 Mystery Fault dispatched! Check Work Order, scan OBD-II, probe 12-Pin Breakout Box / Fuel Gauge / Scope, and repair root cause.',
    });
  }, [faultScenario]);

  const handleCompleteWorkOrderInvoice = useCallback((): { ok: boolean; message: string } => {
    if (circuit.hasActiveElectricalFault || ems.hasActiveEmsFault || mechanical.hasActiveMechanicalFault) {
      return {
        ok: false,
        message: 'Active fault still remains — repair all electrical, EMS, and mechanical faults before closing Work Order.',
      };
    }
    if (disconnectedConnectors.size > 0) {
      return {
        ok: false,
        message: 'One or more harness connectors are still unplugged — reconnect all plugs before road test.',
      };
    }
    if (!engineRunning) {
      return {
        ok: false,
        message: 'Start and verify the engine idling normally before signing off the repair invoice.',
      };
    }
    if (circuit.dtcCodes.length > 0) {
      return {
        ok: false,
        message: 'Clear stored OBD-II DTCs after verifying repair.',
      };
    }
    workshopAudio.playSuccess();
    setInvoiceCompleted(true);
    setClearedDtcs(true);
    return {
      ok: true,
      message: 'Work Order verified & Customer Invoice signed off cleanly! Vehicle ready for release.',
    };
  }, [
    circuit.dtcCodes.length,
    circuit.hasActiveElectricalFault,
    disconnectedConnectors.size,
    ems.hasActiveEmsFault,
    engineRunning,
    mechanical.hasActiveMechanicalFault,
  ]);

  const handleProbeComponentNode = useCallback(
    (cid: ComponentId) => {
      setActiveTool('multimeter');
      setSelectedComponentId(cid);
      setHoodOpen(true);
      const pair = COMPONENT_TO_DEFAULT_NODES[cid] || {
        red: 'MAIN_FUSE_OUT' as CircuitNodeId,
        black: 'CHASSIS_GND' as CircuitNodeId,
      };
      setRedProbeNode(pair.red);
      setBlackProbeNode(pair.black);
      const meta = WORKSHOP_COMPONENTS[cid];
      if (meta) sceneRef.current?.setCameraPreset(meta.cameraPreset);
      takeMeasurement(cid, multimeterMode, pair);
    },
    [multimeterMode, takeMeasurement]
  );

  const handleSwapProbes = useCallback(() => {
    workshopAudio.unlock();
    const nextRed = blackProbeNode;
    const nextBlack = redProbeNode;
    setRedProbeNode(nextRed);
    setBlackProbeNode(nextBlack);
    if (activeTool === 'multimeter') {
      const cid = selectedComponentId || 'battery';
      takeMeasurement(cid, multimeterMode, { red: nextRed, black: nextBlack });
    }
  }, [activeTool, blackProbeNode, multimeterMode, redProbeNode, selectedComponentId, takeMeasurement]);

  const handleClearDtcs = useCallback(() => {
    const decision = evaluateDtcClearGate({
      storedDtcCount: circuit.dtcCodes.length,
      hasElectricalFault: circuit.hasActiveElectricalFault,
      hasMechanicalFault: mechanical.hasActiveMechanicalFault,
      hasEmsFault: ems.hasActiveEmsFault,
      disconnectedConnectorCount: disconnectedConnectors.size,
      injectedFaultCount: injectedFaultsSet.size,
    });
    setClearedDtcs(decision.canClear);
    return decision.canClear;
  }, [
    circuit.dtcCodes.length,
    circuit.hasActiveElectricalFault,
    disconnectedConnectors.size,
    ems.hasActiveEmsFault,
    injectedFaultsSet.size,
    mechanical.hasActiveMechanicalFault,
  ]);

  const cancelRpmSweep = useCallback(() => {
    if (rpmAnimRef.current !== null) {
      cancelAnimationFrame(rpmAnimRef.current);
      rpmAnimRef.current = null;
    }
  }, []);

  const startEngineWithCrank = useCallback(() => {
    workshopAudio.unlock();
    cancelRpmSweep();

    const crankCheck = solveElectricalCircuit({
      faultScenario,
      keyState: 'CRANK',
      engineRunning: false,
      rpm: 0,
      accessoryLoadOn,
      removedComponents,
      repairedComponents,
      disconnectedConnectors,
      injectedFaults: injectedFaultOverrides,
      clearedDtcs,
    });

    if (crankCheck.crankOutcome === 'no_power') {
      workshopAudio.playDeadBatteryClick();
      setKeyState('CRANK');
      setEngineRunning(false);
      setStepFeedback({
        ok: false,
        message:
          'No crank / no power: Check battery terminals, Main Fuse (40A), Ignition Switch, and Starter Relay continuity.',
      });
      setTimeout(() => setKeyState('RUN'), 380);
      return false;
    }

    if (crankCheck.crankOutcome === 'solenoid_chatter') {
      workshopAudio.playDeadBatteryClick();
      setKeyState('CRANK');
      setEngineRunning(false);
      setStepFeedback({
        ok: false,
        message: `Starter solenoid chatter (${crankCheck.batteryTerminalVoltageV.toFixed(2)}V under load): Battery state of charge too low or severe terminal resistance.`,
      });
      setTimeout(() => setKeyState('RUN'), 520);
      return false;
    }

    if (crankCheck.crankOutcome === 'slow_crank') {
      workshopAudio.playDeadBatteryClick();
      setKeyState('CRANK');
      setEngineRunning(false);
      setManualRpm(210);
      setStepFeedback({
        ok: false,
        message: `Slow crank at ~210 RPM (${crankCheck.batteryTerminalVoltageV.toFixed(2)}V under ${crankCheck.starterCurrentA.toFixed(0)}A draw): Weak battery or high resistance cable/ground.`,
      });
      setTimeout(() => {
        setManualRpm(null);
        setKeyState('RUN');
      }, 650);
      return false;
    }

    // Engine Management crank-without-start (Fuel Pump 0 bar, CKP open, or ECM unplugged)
    if (!emsCanStartAndRun) {
      workshopAudio.playStarterCrank();
      setKeyState('CRANK');
      setEngineRunning(false);
      setManualRpm(265);
      setStepFeedback({
        ok: false,
        message:
          ems.noStartReason ||
          'Engine cranks cleanly (~265 RPM) but fails to fire — check Fuel Rail Pressure Gauge & CKP Scope waveform!',
      });
      setTimeout(() => {
        setManualRpm(null);
        setKeyState('RUN');
      }, 820);
      return false;
    }

    // Normal electrical cranking -> engine starts
    workshopAudio.playStarterCrank();
    setKeyState('CRANK');
    setEngineRunning(true);

    const idleRpm = FAULT_SCENARIOS[faultScenario].telemetry.idleRpm || 820;
    const startTs = performance.now();
    const step = (now: number) => {
      const elapsed = (now - startTs) / 1000;
      if (elapsed < 0.56) {
        const crankPulse = 390 + Math.sin(elapsed * 40) * 55;
        setManualRpm(crankPulse);
      } else if (elapsed < 0.82) {
        setKeyState('RUN');
        const tVal = (elapsed - 0.56) / 0.26;
        setManualRpm(440 + (1820 - 440) * Math.sin((tVal * Math.PI) / 2));
      } else if (elapsed < 1.38) {
        const tVal = (elapsed - 0.82) / 0.56;
        setManualRpm(1820 + (idleRpm - 1820) * tVal);
      } else {
        setManualRpm(null);
        rpmAnimRef.current = null;
        return;
      }
      rpmAnimRef.current = requestAnimationFrame(step);
    };
    rpmAnimRef.current = requestAnimationFrame(step);
    return true;
  }, [
    accessoryLoadOn,
    cancelRpmSweep,
    clearedDtcs,
    disconnectedConnectors,
    ems.noStartReason,
    emsCanStartAndRun,
    faultScenario,
    injectedFaultOverrides,
    removedComponents,
    repairedComponents,
  ]);

  const handleSelectKeyState = useCallback(
    (nextKey: IgnitionKeyState) => {
      workshopAudio.unlock();
      if (nextKey === 'OFF' || nextKey === 'ACC') {
        cancelRpmSweep();
        setKeyState(nextKey);
        setEngineRunning(false);
        setManualRpm(null);
      } else if (nextKey === 'RUN') {
        setKeyState('RUN');
      } else {
        startEngineWithCrank();
      }
    },
    [cancelRpmSweep, startEngineWithCrank]
  );

  useEffect(() => {
    selectKeyHandlerRef.current = handleSelectKeyState;
  }, [handleSelectKeyState]);

  const toggleEngineRunning = useCallback(() => {
    workshopAudio.unlock();
    if (engineRunning) {
      cancelRpmSweep();
      setEngineRunning(false);
      setManualRpm(null);
      setKeyState('OFF');
    } else {
      startEngineWithCrank();
    }
  }, [cancelRpmSweep, engineRunning, startEngineWithCrank]);

  const triggerAcceleration = useCallback(() => {
    workshopAudio.unlock();
    if (removedComponents.has('battery_neg') || !circuit.mainFuseIntact) {
      workshopAudio.playDeadBatteryClick();
      setStepFeedback({
        ok: false,
        message: 'Cannot accelerate: Battery negative or main fuse circuit is open.',
      });
      return;
    }

    if (!engineRunning) {
      const started = startEngineWithCrank();
      if (!started) return;
    }

    cancelRpmSweep();
    workshopAudio.triggerThrottleSurge(1250);
    const idleRpm = FAULT_SCENARIOS[faultScenario].telemetry.idleRpm || 820;
    const startRpm = Math.max(idleRpm, telemetry.rpm || idleRpm);
    const peakRpm = 4950;
    const startTs = performance.now();

    const step = (now: number) => {
      const elapsed = (now - startTs) / 1000;
      if (elapsed < 0.62) {
        const tVal = elapsed / 0.62;
        const eased = 1 - Math.pow(1 - tVal, 2.2);
        setManualRpm(startRpm + (peakRpm - startRpm) * eased);
      } else if (elapsed < 0.88) {
        setManualRpm(peakRpm - Math.sin((elapsed - 0.62) * 24) * 65);
      } else if (elapsed < 2.2) {
        const tVal = (elapsed - 0.88) / 1.32;
        const eased = 1 - Math.pow(1 - tVal, 2);
        setManualRpm(peakRpm + (idleRpm - peakRpm) * eased);
      } else {
        setManualRpm(null);
        rpmAnimRef.current = null;
        return;
      }
      rpmAnimRef.current = requestAnimationFrame(step);
    };
    rpmAnimRef.current = requestAnimationFrame(step);
  }, [
    cancelRpmSweep,
    circuit.mainFuseIntact,
    engineRunning,
    faultScenario,
    removedComponents,
    startEngineWithCrank,
    telemetry.rpm,
  ]);

  const toggleMute = () => {
    workshopAudio.unlock();
    const nextMuted = !muted;
    workshopAudio.muted = nextMuted;
    setMuted(nextMuted);
    if (nextMuted) {
      workshopAudio.stopEngineSound();
    }
  };

  const langCode = (['en', 'am', 'om', 'sid'].includes(i18n.language)
    ? i18n.language
    : 'en') as 'en' | 'am' | 'om' | 'sid';

  useEffect(() => {
    return subscribeToCustomExercises(() => setCustomExercises(loadCustomExercises()));
  }, []);

  useEffect(() => {
    if (urlLangParam && ['en', 'am', 'om', 'sid'].includes(urlLangParam) && i18n.language !== urlLangParam) {
      void i18n.changeLanguage(urlLangParam);
    }
  }, [i18n, urlLangParam]);

  useEffect(() => {
    if (!materialIdParam && !courseIdParam) return;
    let cancelled = false;
    (async () => {
      try {
        const list = await listCourseMaterials(
          courseIdParam ? { courseId: courseIdParam } : {}
        );
        const match =
          (materialIdParam && list.find((m) => m.$id === materialIdParam)) ||
          (courseIdParam && list.find((m) => m.courseId === courseIdParam)) ||
          list[0];
        if (!match || cancelled) return;

        const extracted = (
          match.extractedText ||
          (await extractPdfText(match.$id, match.fileId, match.bucketId))
        ).trim();
        if (cancelled) return;

        const materialContext: ChatUploadedMaterial = {
          id: match.$id,
          title: match.title,
          courseId: match.courseId,
          workshopTaskId: match.workshopTaskId,
          extractedText: extracted || `${match.title}\n${match.description || ''}`,
        };
        setActiveCourseMaterial(materialContext);

        // If user arrived via /workshop without explicit :taskId, select linked or keyword-matched 3D task
        if (!taskId) {
          let suggestedTaskId = match.workshopTaskId || '';
          if (!suggestedTaskId) {
            const haystack = `${match.title} ${match.description || ''} ${extracted.slice(0, 600)}`.toLowerCase();
            if (/brake|pad|caliper|rotor/.test(haystack)) suggestedTaskId = 'brake-pads';
            else if (/battery|alternator|charging|starter|volt|ohm|multimeter/.test(haystack)) suggestedTaskId = 'battery-service';
            else if (/overheat|thermostat|coolant|radiator/.test(haystack)) suggestedTaskId = 'overheating-diag';
            else if (/spark|misfire|coil|ignition/.test(haystack)) suggestedTaskId = 'spark-plugs';
            else if (/fuel|injector|ckp|sensor|ecu|ecm/.test(haystack)) suggestedTaskId = 'ems-no-start-fuel';
            else if (/oil|lubrication|filter/.test(haystack)) suggestedTaskId = 'oil-change';
          }
          if (suggestedTaskId && allTasks.some((p) => p.id === suggestedTaskId)) {
            setActiveTaskId(suggestedTaskId);
          }
        }

        setRightTab('ai');
        setQueuedTutorPrompt({
          id: Date.now(),
          mode: 'teach',
          text:
            (urlLangParam || i18n.language) === 'am'
              ? `ይህን የተጫነ የአስተማሪ ፋይል ("${match.title}") መሠረት በማድረግ በ3D Workshop ውስጥ ደረጃ በደረጃ በአማርኛ ምራኝ።`
              : `Guide me step-by-step in the 3D Workshop strictly using the uploaded course file "${match.title}".`,
        });
      } catch {
        // Ignore non-fatal course context loading errors
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [courseIdParam, i18n.language, materialIdParam, taskId, urlLangParam]);

  const hoveredName = hoveredComponentId
    ? WORKSHOP_COMPONENTS[hoveredComponentId]?.name
    : null;
  const activeToolMeta = WORKSHOP_TOOLS.find((t) => t.id === activeTool);

  return (
    <div className="flex h-screen w-screen flex-col overflow-hidden bg-[#0b0f17] font-['Plus_Jakarta_Sans',sans-serif] text-slate-100">
      {/* Top Workshop Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0f1520] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <Link
            to={user ? '/dashboard' : '/'}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#151d2b] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{user ? 'Dashboard' : 'Home'}</span>
          </Link>

          <div className="hidden sm:block">
            <h1 className="text-sm font-bold tracking-tight text-white whitespace-nowrap">
              AutoFix AI Virtual TVET Workshop
            </h1>
          </div>

          {/* Modular Trade Selector */}
          <select
            value={activeTrade}
            onChange={(e) => setActiveTrade(e.target.value as TradeId)}
            aria-label="Select TVET trade"
            className="rounded-lg border border-slate-700 bg-[#141c29] px-2.5 py-1.5 text-xs font-medium text-cyan-200 outline-none focus:border-cyan-400"
          >
            {TRADE_LIST.map((tr) => (
              <option key={tr.id} value={tr.id}>
                {tr.name} {tr.status === 'blueprint' ? '(Blueprint Ready)' : ''}
              </option>
            ))}
          </select>

          <div className="hidden md:block">
            <LanguageSwitcher tone="dark" />
          </div>
        </div>

        {/* Camera Presets */}
        <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-[#0b1018] p-1 xl:flex">
          <Camera className="mx-1.5 h-3.5 w-3.5 text-slate-400" />
          {CAMERA_PRESET_BUTTONS.map((cam) => (
            <button
              key={cam.id}
              type="button"
              onClick={() => {
                if (cam.id === 'engine_bay') setHoodOpen(true);
                if (cam.id === 'interior') setDoorFLOpen(true);
                if (cam.id === 'undercarriage') setLiftRaised(true);
                sceneRef.current?.setCameraPreset(cam.id);
              }}
              className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-300 transition-colors hover:bg-slate-800 hover:text-white whitespace-nowrap"
            >
              {cam.label}
            </button>
          ))}
        </div>

        {/* Right Utility Actions */}
        <div className="flex items-center gap-2">
          <Link
            to="/workshop?mode=vitz"
            className="flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 whitespace-nowrap"
          >
            <span>Vitz 1NR-FE</span>
          </Link>

          <span
            className="hidden xl:inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-2 py-1 text-[10px] font-semibold tracking-wide text-amber-200"
            title={t('workshop.sim_disclaimer')}
          >
            SIMULATED LAB
          </span>

          {saveStatus.state !== 'idle' && (
            <div className="hidden lg:flex items-center gap-1.5 rounded border border-slate-700 bg-[#141c29] px-2 py-1 text-[10px]">
              {saveStatus.state === 'saving' && (
                <span className="text-cyan-300">{t('workshop.save_saving')}</span>
              )}
              {saveStatus.state === 'verified' && (
                <span className="flex items-center gap-1 text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" />
                  <span>{t('workshop.save_verified')}</span>
                </span>
              )}
              {(saveStatus.state === 'offline' || saveStatus.state === 'error') && (
                <>
                  <span className="flex items-center gap-1 text-amber-300" title={saveStatus.message}>
                    <AlertTriangle className="h-3 w-3" />
                    <span>
                      {saveStatus.state === 'offline'
                        ? t('workshop.save_offline')
                        : t('workshop.save_error')}
                    </span>
                  </span>
                  {lastAttemptInput && (
                    <button
                      type="button"
                      onClick={() => void submitLabAttempt(lastAttemptInput)}
                      className="flex items-center gap-0.5 rounded bg-amber-500/20 px-1.5 py-0.5 font-semibold text-amber-200 hover:bg-amber-500/30"
                    >
                      <RefreshCw className="h-2.5 w-2.5" />
                      <span>{t('workshop.retry_sync')}</span>
                    </button>
                  )}
                </>
              )}
            </div>
          )}

          <Link
            to="/instructor/studio"
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25 whitespace-nowrap"
          >
            <GraduationCap className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Instructor Studio</span>
          </Link>

          <button
            type="button"
            onClick={() => setCircuitDiagramOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-3 py-1.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/25 whitespace-nowrap"
          >
            <Cpu className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t('workshop.schematic')}</span>
          </button>

          <button
            type="button"
            onClick={() => setScopeOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-500/25 whitespace-nowrap"
          >
            <Waves className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Scope</span>
          </button>

          <button
            type="button"
            onClick={() => setDiagModalOpen(true)}
            className="flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
          >
            <Gauge className="h-3.5 w-3.5" />
            <span>{t('workshop.diagnostics_obd')}</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute workshop audio' : 'Mute workshop audio'}
            className="rounded-lg border border-slate-800 bg-[#141c29] p-1.5 text-slate-300 hover:text-white"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setFocusMode((f) => !f)}
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#141c29] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-700 whitespace-nowrap"
          >
            {focusMode ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
            <span className="hidden sm:inline">{focusMode ? 'Show Panels' : 'Focus 3D'}</span>
          </button>
        </div>
      </header>

      {/* Modular Non-Automotive Trade Blueprint Notice (if another trade selected) */}
      {activeTrade !== 'automotive' ? (
        <main className="flex flex-1 items-center justify-center p-8">
          <div className="max-w-xl rounded-xl border border-slate-800 bg-[#111824] p-8 text-center">
            <Cpu className="mx-auto h-10 w-10 text-cyan-400" />
            <h2 className="mt-4 text-xl font-bold text-white">
              {TRADE_LIST.find((t) => t.id === activeTrade)?.name}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {TRADE_LIST.find((t) => t.id === activeTrade)?.description}
            </p>
            <p className="mt-3 text-xs text-slate-400">
              This workshop architecture uses a modular trade registry so new 3D equipment benches
              plug cleanly into the same inspection, tooling, diagnostic, and AI coach pipeline.
            </p>
            <button
              type="button"
              onClick={() => setActiveTrade('automotive')}
              className="mt-6 rounded-lg bg-cyan-500 px-5 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
            >
              Return to Automotive 3D Workshop
            </button>
          </div>
        </main>
      ) : (
        <>
          {/* Main 3-Column Workshop Body */}
          <div className="relative flex min-h-0 flex-1 overflow-hidden">
            {/* Left Panel: Systems & Components */}
            {!focusMode && (
              <div className="hidden h-full w-64 shrink-0 lg:block xl:w-72">
                <WorkshopLeftPanel
                  selectedComponentId={selectedComponentId}
                  highlightedComponentId={
                    !taskCompleted && !challengeMode ? currentStep?.targetComponentId || null : null
                  }
                  removedComponents={removedComponents}
                  faultedComponents={faultedComponents}
                  onSelectComponent={handleLeftSelectComponent}
                  hoodOpen={hoodOpen}
                  onToggleHood={() => setHoodOpen((v) => !v)}
                  doorFLOpen={doorFLOpen}
                  onToggleDoorFL={() => setDoorFLOpen((v) => !v)}
                  doorFROpen={doorFROpen}
                  onToggleDoorFR={() => setDoorFROpen((v) => !v)}
                  trunkOpen={trunkOpen}
                  onToggleTrunk={() => setTrunkOpen((v) => !v)}
                  liftRaised={liftRaised}
                  onToggleLift={() => {
                    workshopAudio.playLiftHum();
                    setLiftRaised((v) => !v);
                  }}
                  engineHoisted={engineHoisted}
                  onToggleHoist={() => {
                    workshopAudio.playLiftHum();
                    setHoodOpen(true);
                    setEngineHoisted((v) => !v);
                  }}
                  xrayMode={xrayMode}
                  onToggleXray={() => setXrayMode((v) => !v)}
                  engineRunning={engineRunning}
                  onToggleEngine={toggleEngineRunning}
                  keyState={keyState}
                  onSelectKeyState={handleSelectKeyState}
                  accessoryLoadOn={accessoryLoadOn}
                  onToggleAccessoryLoad={() => setAccessoryLoadOn((v) => !v)}
                  onOpenCircuitDiagram={() => setCircuitDiagramOpen(true)}
                />
              </div>
            )}

            {/* Center: Unobstructed Interactive 3D Three.js Viewport */}
            <main className="relative min-w-0 flex-1 bg-[#0b111a]">
              <div ref={canvasMountRef} className="h-full w-full" />

              {/* Compact Top-Left Active Tool & Hover Readout (no backdrop-blur over WebGL) */}
              <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
                <div className="rounded-lg border border-slate-700/80 bg-[#0e1520]/95 px-3 py-1.5 text-xs text-slate-200 shadow-lg">
                  <span className="text-slate-400">Active Tool:</span>{' '}
                  <strong className="text-amber-300">{activeToolMeta?.name}</strong>
                  {hoveredName && (
                    <>
                      <span className="mx-2 text-slate-600">·</span>
                      <span className="text-cyan-300">{hoveredName}</span>
                    </>
                  )}
                </div>

                {!taskCompleted && currentStep && (
                  <div className="max-w-md rounded-lg border border-cyan-500/35 bg-[#0e1520]/95 px-3 py-1.5 text-xs text-slate-200 shadow-lg">
                    <span className="font-mono font-bold text-cyan-300">
                      STEP {currentStepIndex + 1}/{activeTask.steps.length}
                    </span>{' '}
                    <span className="text-slate-300">— {currentStep.title}</span>
                  </div>
                )}

                {activeCourseMaterial && (
                  <div className="pointer-events-auto flex max-w-md items-center gap-2 rounded-lg border border-brand-teal/40 bg-[#0e1520]/95 px-3 py-1.5 text-xs text-brand-teal shadow-lg">
                    <span className="truncate font-semibold">
                      Course File: {activeCourseMaterial.title}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFocusMode(false);
                        setRightTab('ai');
                      }}
                      className="shrink-0 rounded bg-brand-teal px-2 py-0.5 text-[10px] font-bold text-slate-950"
                    >
                      AI Guide
                    </button>
                  </div>
                )}
              </div>

              {/* Compact Top-Right Live Telemetry Strip + Engine Start & Accelerate Controls */}
              <div className="pointer-events-auto absolute right-3 top-3 flex items-center gap-2 rounded-lg border border-slate-700/80 bg-[#0e1520]/95 px-2.5 py-1.5 font-mono text-xs tabular-nums text-slate-200 shadow-lg">
                <button
                  type="button"
                  onClick={toggleEngineRunning}
                  title={engineRunning ? 'Stop Engine' : 'Crank & Start Engine'}
                  className={`flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-sans font-semibold transition-colors ${
                    engineRunning
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                      : 'bg-slate-800 text-slate-300 border border-slate-700 hover:text-white'
                  }`}
                >
                  <Power className="h-3 w-3" />
                  <span>{engineRunning ? 'ON' : 'Start'}</span>
                </button>
                <button
                  type="button"
                  onClick={triggerAcceleration}
                  title="Click to accelerate engine (throttle rev + induction roar)"
                  className={`flex items-center gap-1 rounded px-2.5 py-0.5 text-[11px] font-sans font-bold transition-colors ${
                    manualRpm && manualRpm > 1400
                      ? 'bg-amber-400 text-slate-950'
                      : 'border border-amber-500/50 bg-amber-500/20 text-amber-300 hover:bg-amber-500/30'
                  }`}
                >
                  <Flame className="h-3 w-3" />
                  <span>Accelerate</span>
                </button>
                <span className="hidden text-slate-600 sm:inline">|</span>
                <span>
                  <span className="text-slate-400">RPM </span>
                  <strong className="text-cyan-300">{Math.round(telemetry.rpm)}</strong>
                </span>
                <span className="hidden text-slate-600 md:inline">|</span>
                <span className="hidden md:inline">
                  <span className="text-slate-400">TEMP </span>
                  <strong
                    className={
                      telemetry.coolantTemp >= 105 ? 'text-red-400' : 'text-emerald-300'
                    }
                  >
                    {telemetry.coolantTemp.toFixed(0)}°C
                  </strong>
                </span>
                <span className="hidden text-slate-600 sm:inline">|</span>
                <span className="hidden sm:inline">
                  <span className="text-slate-400">BAT </span>
                  <strong
                    className={
                      telemetry.batteryVoltage < 12.1 ? 'text-amber-300' : 'text-emerald-300'
                    }
                  >
                    {telemetry.batteryVoltage.toFixed(1)}V
                  </strong>
                </span>
                <span className="hidden text-slate-600 lg:inline">|</span>
                <span className="hidden lg:inline">
                  <span className="text-slate-400">OIL </span>
                  <strong
                    className={
                      telemetry.oilPressurePsi < 22 ? 'text-red-400' : 'text-slate-100'
                    }
                  >
                    {telemetry.oilPressurePsi.toFixed(0)} PSI
                  </strong>
                </span>
              </div>

              {/* Digital Measurement Instrument LCD HUD (Multimeter, Caliper/Feeler, Compression, Torque, OBD-II) */}
              <MeasurementToolPanel
                activeTool={activeTool}
                multimeterMode={multimeterMode}
                onChangeMultimeterMode={(nextMode) => {
                  setMultimeterMode(nextMode);
                  const cid = lastMeasurement?.componentId || selectedComponentId || 'battery';
                  takeMeasurement(cid, nextMode);
                }}
                redProbeNode={redProbeNode}
                blackProbeNode={blackProbeNode}
                onChangeRedProbeNode={(node) => {
                  setRedProbeNode(node);
                  const cid = lastMeasurement?.componentId || selectedComponentId || 'battery';
                  takeMeasurement(cid, multimeterMode, { red: node, black: blackProbeNode });
                }}
                onChangeBlackProbeNode={(node) => {
                  setBlackProbeNode(node);
                  const cid = lastMeasurement?.componentId || selectedComponentId || 'battery';
                  takeMeasurement(cid, multimeterMode, { red: redProbeNode, black: node });
                }}
                onSwapProbes={handleSwapProbes}
                lastMeasurement={lastMeasurement}
                onQuickProbe={(cid) => {
                  setSelectedComponentId(cid);
                  const meta = WORKSHOP_COMPONENTS[cid];
                  if (meta) {
                    if (
                      meta.system === 'engine' ||
                      meta.system === 'engine_management' ||
                      meta.system === 'lubrication' ||
                      meta.system === 'cooling' ||
                      meta.system === 'ignition' ||
                      meta.system === 'electrical'
                    ) {
                      setHoodOpen(true);
                    }
                    sceneRef.current?.setCameraPreset(meta.cameraPreset);
                  }
                  takeMeasurement(cid);
                }}
                onOpenOscilloscope={() => setScopeOpen(true)}
                onAskAiAboutReading={(reading) => {
                  setFocusMode(false);
                  setRightTab('ai');
                  if (typeof window !== 'undefined' && window.innerWidth < 768) {
                    setMobileDrawer('right');
                  }
                  setQueuedTutorPrompt({
                    id: Date.now(),
                    mode: 'diagnose',
                    text: `የ${reading.componentName} መለኪያ (${reading.modeLabel}) ውጤት ${reading.value} ${reading.unit} [${reading.status.toUpperCase()}] አሳይቷል። ይህ ምን ማለት እንደሆነና ቀጣዩን ጥገና በአማርኛ አስተምረኝ።`,
                  });
                }}
              />

              {/* Quick Camera Strip + Mobile Drawer Toggles for Smaller Screens */}
              <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 xl:hidden">
                <div className="flex flex-wrap gap-1">
                  {CAMERA_PRESET_BUTTONS.slice(0, 4).map((cam) => (
                    <button
                      key={cam.id}
                      type="button"
                      onClick={() => sceneRef.current?.setCameraPreset(cam.id)}
                      className="rounded-md border border-slate-700 bg-[#0e1520]/95 px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:border-cyan-400"
                    >
                      {cam.label}
                    </button>
                  ))}
                </div>
                {!focusMode && (
                  <div className="flex items-center gap-1.5 lg:hidden">
                    <button
                      type="button"
                      onClick={() => setMobileDrawer((d) => (d === 'left' ? 'none' : 'left'))}
                      className="rounded-md border border-slate-700 bg-[#0e1520]/95 px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-cyan-400"
                    >
                      Systems
                    </button>
                    <button
                      type="button"
                      onClick={() => setMobileDrawer((d) => (d === 'right' ? 'none' : 'right'))}
                      className="md:hidden rounded-md border border-cyan-500/40 bg-[#0e1520]/95 px-2.5 py-1 text-[11px] font-semibold text-cyan-200 hover:border-cyan-400"
                    >
                      Practice &amp; AI
                    </button>
                  </div>
                )}
              </div>
            </main>

            {/* Mobile/Tablet Overlay Drawers for Left & Right Panels */}
            {!focusMode && mobileDrawer === 'left' && (
              <div className="fixed inset-y-0 left-0 z-40 flex w-72 flex-col bg-[#101620] shadow-2xl lg:hidden">
                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                  <span className="text-xs font-bold text-white">Vehicle Systems</span>
                  <button
                    type="button"
                    onClick={() => setMobileDrawer('none')}
                    aria-label="Close systems drawer"
                    className="rounded p-1 text-slate-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  <WorkshopLeftPanel
                    selectedComponentId={selectedComponentId}
                    highlightedComponentId={
                      !taskCompleted && !challengeMode ? currentStep?.targetComponentId || null : null
                    }
                    removedComponents={removedComponents}
                    faultedComponents={faultedComponents}
                    onSelectComponent={(cid) => {
                      handleLeftSelectComponent(cid);
                      setMobileDrawer('none');
                    }}
                    hoodOpen={hoodOpen}
                    onToggleHood={() => setHoodOpen((v) => !v)}
                    doorFLOpen={doorFLOpen}
                    onToggleDoorFL={() => setDoorFLOpen((v) => !v)}
                    doorFROpen={doorFROpen}
                    onToggleDoorFR={() => setDoorFROpen((v) => !v)}
                    trunkOpen={trunkOpen}
                    onToggleTrunk={() => setTrunkOpen((v) => !v)}
                    liftRaised={liftRaised}
                    onToggleLift={() => {
                      workshopAudio.playLiftHum();
                      setLiftRaised((v) => !v);
                    }}
                    engineHoisted={engineHoisted}
                    onToggleHoist={() => {
                      workshopAudio.playLiftHum();
                      setHoodOpen(true);
                      setEngineHoisted((v) => !v);
                    }}
                    xrayMode={xrayMode}
                    onToggleXray={() => setXrayMode((v) => !v)}
                    engineRunning={engineRunning}
                    onToggleEngine={toggleEngineRunning}
                    keyState={keyState}
                    onSelectKeyState={handleSelectKeyState}
                    accessoryLoadOn={accessoryLoadOn}
                    onToggleAccessoryLoad={() => setAccessoryLoadOn((v) => !v)}
                    onOpenCircuitDiagram={() => {
                      setMobileDrawer('none');
                      setCircuitDiagramOpen(true);
                    }}
                  />
                </div>
              </div>
            )}

            {!focusMode && mobileDrawer === 'right' && (
              <div className="fixed inset-y-0 right-0 z-40 flex w-80 max-w-[92vw] flex-col bg-[#101620] shadow-2xl md:hidden">
                <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
                  <span className="text-xs font-bold text-white">Practice &amp; AI Coach</span>
                  <button
                    type="button"
                    onClick={() => setMobileDrawer('none')}
                    aria-label="Close practice drawer"
                    className="rounded p-1 text-slate-400 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  <WorkshopRightPanel
                    activeTab={rightTab}
                    onTabChange={setRightTab}
                    activeTask={activeTask}
                    taskList={allTasks}
                    onSelectTask={handleSelectTask}
                    currentStepIndex={currentStepIndex}
                    taskCompleted={taskCompleted}
                    stepFeedback={stepFeedback}
                    mistakes={mistakes}
                    mistakeLog={mistakeLog}
                    score={score}
                    challengeMode={challengeMode}
                    onToggleChallengeMode={() => setChallengeMode((v) => !v)}
                    onResetTask={handleResetTask}
                    onFocusStepTarget={(preset) => {
                      if (preset) sceneRef.current?.setCameraPreset(preset);
                      setMobileDrawer('none');
                    }}
                    selectedComponent={selectedComponentMeta}
                    removedComponents={removedComponents}
                    repairedComponents={repairedComponents}
                    faultedComponents={faultedComponents}
                    onToggleRemoveComponent={handleToggleRemoveManual}
                    onRepairComponent={handleRepairComponent}
                    onInjectFaultComponent={handleInjectFaultComponent}
                    onProbeComponentNode={handleProbeComponentNode}
                    activeTool={activeTool}
                    lastMeasurement={lastMeasurement}
                    queuedTutorPrompt={queuedTutorPrompt}
                    telemetry={telemetry}
                    circuit={circuit}
                    mechanical={mechanical}
                    ems={ems}
                    disconnectedConnectors={disconnectedConnectors}
                    onToggleConnector={handleToggleConnector}
                    onOpenScopeWithSignal={handleOpenScopeWithSignal}
                    faultScenario={faultScenario}
                    engineRunning={engineRunning}
                    liftRaised={liftRaised}
                    hoodOpen={hoodOpen}
                    language={langCode}
                    uploadedMaterial={activeCourseMaterial}
                    progress={progress}
                    onQuizComplete={(tId, qScore) => {
                      setProgress((prev) => {
                        const next: WorkshopProgressRecord = {
                          ...prev,
                          quizScores: { ...prev.quizScores, [tId]: qScore },
                          lastUpdatedAt: new Date().toISOString(),
                        };
                        saveWorkshopProgress(next);
                        return next;
                      });
                    }}
                    onOpenCertificate={() => setCertModalOpen(true)}
                  />
                </div>
              </div>
            )}

            {/* Right Panel: Instructions, Part Details, AI Coach, Quiz */}
            {!focusMode && (
              <div className="hidden h-full w-80 shrink-0 md:block xl:w-96">
                <WorkshopRightPanel
                  activeTab={rightTab}
                  onTabChange={setRightTab}
                  activeTask={activeTask}
                  taskList={allTasks}
                  onSelectTask={handleSelectTask}
                  currentStepIndex={currentStepIndex}
                  taskCompleted={taskCompleted}
                  stepFeedback={stepFeedback}
                  mistakes={mistakes}
                  mistakeLog={mistakeLog}
                  score={score}
                  challengeMode={challengeMode}
                  onToggleChallengeMode={() => setChallengeMode((v) => !v)}
                  onResetTask={handleResetTask}
                  onFocusStepTarget={(preset) => {
                    if (preset) sceneRef.current?.setCameraPreset(preset);
                  }}
                  selectedComponent={selectedComponentMeta}
                  removedComponents={removedComponents}
                  repairedComponents={repairedComponents}
                  faultedComponents={faultedComponents}
                  onToggleRemoveComponent={handleToggleRemoveManual}
                  onRepairComponent={handleRepairComponent}
                  onInjectFaultComponent={handleInjectFaultComponent}
                  onProbeComponentNode={handleProbeComponentNode}
                  activeTool={activeTool}
                  lastMeasurement={lastMeasurement}
                  queuedTutorPrompt={queuedTutorPrompt}
                  telemetry={telemetry}
                  circuit={circuit}
                  mechanical={mechanical}
                  ems={ems}
                  disconnectedConnectors={disconnectedConnectors}
                  onToggleConnector={handleToggleConnector}
                  onOpenScopeWithSignal={handleOpenScopeWithSignal}
                  faultScenario={faultScenario}
                  engineRunning={engineRunning}
                  liftRaised={liftRaised}
                  hoodOpen={hoodOpen}
                  language={langCode}
                  uploadedMaterial={activeCourseMaterial}
                  progress={progress}
                  onQuizComplete={(tId, qScore) => {
                    setProgress((prev) => {
                      const next: WorkshopProgressRecord = {
                        ...prev,
                        quizScores: { ...prev.quizScores, [tId]: qScore },
                        lastUpdatedAt: new Date().toISOString(),
                      };
                      saveWorkshopProgress(next);
                      return next;
                    });
                  }}
                  onOpenCertificate={() => setCertModalOpen(true)}
                />
              </div>
            )}
          </div>

          {/* Bottom Panel: Workshop Tools & Task Progress Dock */}
          <footer className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-slate-800 bg-[#0f1520] px-4 py-2.5">
            <div className="flex flex-1 items-center gap-1.5 overflow-x-auto pb-0.5">
              {WORKSHOP_TOOLS.map((tool) => {
                const Icon = TOOL_ICONS[tool.id];
                const isSelected = activeTool === tool.id;
                const isNeededForStep =
                  !taskCompleted && currentStep?.requiredToolId === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(tool.id);
                      if (tool.id === 'multimeter') {
                        workshopAudio.unlock();
                        setHoodOpen(true);
                        const probeCid: ComponentId =
                          selectedComponentId &&
                          selectedComponentId !== 'engine_block' &&
                          selectedComponentId !== 'hood'
                            ? selectedComponentId
                            : 'battery';
                        const pair = COMPONENT_TO_DEFAULT_NODES[probeCid] || {
                          red: redProbeNode,
                          black: blackProbeNode,
                        };
                        setRedProbeNode(pair.red);
                        setBlackProbeNode(pair.black);
                        const reading = computeMeasurementReading({
                          toolId: 'multimeter',
                          multimeterMode,
                          componentId: probeCid,
                          telemetry,
                          faultScenario,
                          removedComponents,
                          repairedComponents,
                          mechanical,
                          circuit,
                          ems,
                          redNodeId: pair.red,
                          blackNodeId: pair.black,
                        });
                        setLastMeasurement(reading);
                        workshopAudio.playMultimeterBeep(
                          multimeterMode === 'continuity' && reading.status === 'pass'
                        );
                      } else if (tool.id === 'oscilloscope' || tool.id === 'fuel_pressure_gauge') {
                        workshopAudio.unlock();
                        setHoodOpen(true);
                        const targetCid: ComponentId =
                          tool.id === 'fuel_pressure_gauge'
                            ? 'fuel_pump'
                            : selectedComponentId && COMPONENT_SCOPE_MAP[selectedComponentId]
                              ? selectedComponentId
                              : 'ckp_sensor';
                        const reading = computeMeasurementReading({
                          toolId: tool.id,
                          multimeterMode,
                          componentId: targetCid,
                          telemetry,
                          faultScenario,
                          removedComponents,
                          repairedComponents,
                          mechanical,
                          circuit,
                          ems,
                        });
                        setLastMeasurement(reading);
                        workshopAudio.playGaugePulse();
                      }
                    }}
                    title={tool.description}
                    className={`flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      isSelected
                        ? 'border-amber-400 bg-amber-500 text-slate-950 font-bold'
                        : isNeededForStep
                          ? 'border-cyan-400/70 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                          : 'border-slate-800 bg-[#151d2b] text-slate-300 hover:border-slate-700 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{tool.shortName}</span>
                  </button>
                );
              })}
            </div>

            <div className="hidden items-center gap-3 sm:flex">
              <div className="w-36">
                <div className="flex justify-between text-[11px] text-slate-400">
                  <span>Task Progress</span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {Math.round(
                      ((taskCompleted ? activeTask.steps.length : currentStepIndex) /
                        activeTask.steps.length) *
                        100
                    )}
                    %
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full bg-cyan-400 transition-all"
                    style={{
                      width: `${
                        ((taskCompleted ? activeTask.steps.length : currentStepIndex) /
                          activeTask.steps.length) *
                        100
                      }%`,
                    }}
                  />
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFocusMode(false);
                  setRightTab('ai');
                }}
                className="rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25 whitespace-nowrap"
              >
                AI Coach
              </button>
            </div>
          </footer>
        </>
      )}

      {/* Diagnostic Simulator Modal */}
      <DiagnosticDashboardModal
        open={diagModalOpen}
        onClose={() => setDiagModalOpen(false)}
        telemetry={telemetry}
        circuit={circuit}
        mechanical={mechanical}
        ems={ems}
        workOrder={workOrder}
        onLaunchMysteryLevel1={handleLaunchMysteryLevel1}
        onCompleteWorkOrderInvoice={handleCompleteWorkOrderInvoice}
        keyState={keyState}
        onSelectKeyState={handleSelectKeyState}
        accessoryLoadOn={accessoryLoadOn}
        onToggleAccessoryLoad={() => setAccessoryLoadOn((v) => !v)}
        engineRunning={engineRunning}
        onToggleEngine={toggleEngineRunning}
        onAccelerate={triggerAcceleration}
        onRpmChange={(r) => {
          cancelRpmSweep();
          setManualRpm(r);
        }}
        faultScenario={faultScenario}
        onSelectScenario={(sc) => {
          setFaultScenario(sc);
          setManualRpm(null);
          setObdScanned(false);
          setClearedDtcs(false);
          setInvoiceCompleted(false);
          setEngineRunning(!NO_START_SCENARIOS.has(sc));
        }}
        onJumpToRepairTask={(tId) => handleSelectTask(tId)}
        obdScanned={obdScanned}
        onRunObdScan={() => {
          workshopAudio.playObdScan();
          setObdScanned(true);
        }}
        onClearDtcs={handleClearDtcs}
      />

      {/* Interactive 2D Electrical Schematic & Live Node Probe Panel */}
      <CircuitDiagramPanel
        open={circuitDiagramOpen}
        onClose={() => setCircuitDiagramOpen(false)}
        circuit={circuit}
        ems={ems}
        disconnectedConnectors={disconnectedConnectors}
        onToggleConnector={handleToggleConnector}
        onOpenScopeWithSignal={(sig) => {
          setCircuitDiagramOpen(false);
          handleOpenScopeWithSignal(sig);
        }}
        redProbeNode={redProbeNode}
        blackProbeNode={blackProbeNode}
        onSetRedProbeNode={(node) => {
          setActiveTool('multimeter');
          setRedProbeNode(node);
          takeMeasurement(selectedComponentId || 'battery', multimeterMode, {
            red: node,
            black: blackProbeNode,
          });
        }}
        onSetBlackProbeNode={(node) => {
          setActiveTool('multimeter');
          setBlackProbeNode(node);
          takeMeasurement(selectedComponentId || 'battery', multimeterMode, {
            red: redProbeNode,
            black: node,
          });
        }}
        onSwapProbes={handleSwapProbes}
        onSelectComponent={(cid) => {
          setCircuitDiagramOpen(false);
          handleLeftSelectComponent(cid);
        }}
        onSelectKeyState={handleSelectKeyState}
        multimeterMode={multimeterMode}
        onChangeMultimeterMode={(mode) => {
          setMultimeterMode(mode);
          if (activeTool === 'multimeter') {
            takeMeasurement(selectedComponentId || 'battery', mode, {
              red: redProbeNode,
              black: blackProbeNode,
            });
          }
        }}
        lastMeasurement={lastMeasurement}
      />

      {/* Dual-Channel Digital Storage Oscilloscope Modal */}
      <OscilloscopeModal
        open={scopeOpen}
        onClose={() => setScopeOpen(false)}
        ems={ems}
        circuit={circuit}
        rpm={telemetry.rpm}
        channelA={scopeChA}
        channelB={scopeChB}
        onChangeChannelA={setScopeChA}
        onChangeChannelB={setScopeChB}
        onAskAiAboutWaveform={(summaryText) => {
          setScopeOpen(false);
          setFocusMode(false);
          setRightTab('ai');
          if (typeof window !== 'undefined' && window.innerWidth < 768) {
            setMobileDrawer('right');
          }
          setQueuedTutorPrompt({
            id: Date.now(),
            mode: 'diagnose',
            text: `የOscilloscope ሞገድ ትንተና፦ ${summaryText}። ይህን የሞተር ሲግናል (CKP/CMP/Injector/TPS) እንዴት እንደምንመረምርና ምን ችግር እንዳለ በአማርኛ አስተምረኝ።`,
          });
        }}
      />

      {/* Virtual TVET Certificate Modal */}
      <CertificateModal
        open={certModalOpen}
        onClose={() => setCertModalOpen(false)}
        studentName={profile?.fullName || user?.name || 'Automotive TVET Trainee'}
        progress={progress}
        tasks={allTasks}
      />
    </div>
  );
};

export default WorkshopEmulator;

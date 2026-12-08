import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Activity,
  Award,
  BookOpen,
  Bot,
  CheckCircle2,
  ClipboardCheck,
  Crosshair,
  HelpCircle,
  Plug,
  PlugZap,
  RotateCcw,
  ShieldAlert,
  Wrench,
  Zap,
} from 'lucide-react';
import {
  CIRCUIT_NODE_LABELS,
  COMPONENT_TO_DEFAULT_NODES,
} from '../sim/circuit';
import {
  PRACTICAL_TASKS,
  WORKSHOP_COMPONENTS,
  WORKSHOP_TOOLS,
} from '../trades/automotiveData';
import {
  localizeComponent,
  localizeStep,
  localizeTaskTitle,
} from '../trades/bilingualContent';
import type {
  CameraPreset,
  CircuitState,
  ComponentId,
  EngineManagementState,
  LiveTelemetry,
  MeasurementReading,
  MechanicalState,
  MistakeRecord,
  OscilloscopeSignalId,
  PracticalTask,
  QuizQuestion,
  ToolId,
  WorkshopComponentMeta,
  WorkshopProgressRecord,
} from '../trades/types';
import { AITutorDrawer } from './AITutorDrawer';
import type { ChatUploadedMaterial } from '../../services/ai/chat';

export type RightPanelTab = 'practice' | 'inspector' | 'ai' | 'quiz';

const FAULTABLE_ELECTRICAL_COMPONENTS = new Set<ComponentId>([
  'battery',
  'battery_pos',
  'battery_neg',
  'ground_strap',
  'main_fuse',
  'fusible_link',
  'starter_relay',
  'starter_motor',
  'alternator',
  'voltage_regulator',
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

const REPAIRABLE_MECHANICAL_COMPONENTS = new Set<ComponentId>([
  'oil_filter',
  'spark_plugs',
  'ignition_coils',
  'thermostat_housing',
  'coolant_reservoir',
  'brake_pads',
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

const COMPONENT_TO_SCOPE_SIGNAL: Partial<Record<ComponentId, OscilloscopeSignalId>> = {
  ckp_sensor: 'ckp',
  cmp_sensor: 'cmp',
  fuel_injectors: 'injector_1',
  ignition_coils: 'ignition_1',
  tps_throttle: 'tps',
  o2_sensor: 'o2_lambda',
  alternator: 'alt_ripple',
};

const CHALLENGE_PROGRESSION: Record<string, string> = {
  'oil-change': 'overheating-diag',
  'engine-inspection': 'spark-plugs',
  'spark-plugs': 'electrical-faults',
  'brake-pads': 'suspension-inspect',
  'battery-service': 'starting-circuit-diag',
  'overheating-diag': 'electrical-faults',
  'suspension-inspect': 'brake-pads',
  'air-filter': 'oil-change',
  'electrical-faults': 'starting-circuit-diag',
  'starting-circuit-diag': 'charging-system-diag',
  'charging-system-diag': 'ems-no-start-fuel',
  'ems-no-start-fuel': 'ems-ckp-scope',
  'ems-ckp-scope': 'ems-injector-diag',
  'ems-injector-diag': 'ems-sensor-bench',
  'ems-sensor-bench': 'ems-no-start-fuel',
};

interface WorkshopRightPanelProps {
  activeTab: RightPanelTab;
  onTabChange: (tab: RightPanelTab) => void;
  activeTask: PracticalTask;
  /** Built-in plus instructor-generated tasks. Defaults to the built-in list. */
  taskList?: PracticalTask[];
  onSelectTask: (taskId: string) => void;
  currentStepIndex: number;
  taskCompleted: boolean;
  stepFeedback: { ok: boolean; message: string } | null;
  mistakes: number;
  mistakeLog?: MistakeRecord[];
  score: number;
  challengeMode?: boolean;
  onToggleChallengeMode?: () => void;
  onResetTask: () => void;
  onFocusStepTarget: (preset?: CameraPreset) => void;
  selectedComponent: WorkshopComponentMeta | null;
  removedComponents: Set<ComponentId>;
  repairedComponents: Set<ComponentId>;
  faultedComponents: Set<ComponentId>;
  onToggleRemoveComponent: (id: ComponentId) => void;
  onRepairComponent: (id: ComponentId) => void;
  onInjectFaultComponent: (id: ComponentId) => void;
  onProbeComponentNode: (id: ComponentId) => void;
  activeTool: ToolId;
  lastMeasurement?: MeasurementReading | null;
  queuedTutorPrompt?: { id: number; text: string; mode?: 'teach' | 'self_study' | 'socratic' | 'diagnose' | 'quiz' } | null;
  telemetry: LiveTelemetry;
  circuit: CircuitState;
  mechanical?: MechanicalState;
  ems?: EngineManagementState;
  disconnectedConnectors?: Set<ComponentId>;
  onToggleConnector?: (id: ComponentId) => void;
  onOpenScopeWithSignal?: (signalId: OscilloscopeSignalId) => void;
  faultScenario: string;
  engineRunning: boolean;
  liftRaised: boolean;
  hoodOpen: boolean;
  language: 'en' | 'am' | 'om' | 'sid';
  uploadedMaterial?: ChatUploadedMaterial | null;
  progress: WorkshopProgressRecord;
  onQuizComplete: (taskId: string, quizScore: number) => void;
  onOpenCertificate: () => void;
}

export const WorkshopRightPanel: React.FC<WorkshopRightPanelProps> = ({
  activeTab,
  onTabChange,
  activeTask,
  taskList,
  onSelectTask,
  currentStepIndex,
  taskCompleted,
  stepFeedback,
  mistakes,
  mistakeLog = [],
  score,
  challengeMode = false,
  onToggleChallengeMode,
  onResetTask,
  onFocusStepTarget,
  selectedComponent,
  removedComponents,
  repairedComponents,
  faultedComponents,
  onToggleRemoveComponent,
  onRepairComponent,
  onInjectFaultComponent,
  onProbeComponentNode,
  activeTool,
  lastMeasurement = null,
  queuedTutorPrompt = null,
  telemetry,
  circuit,
  mechanical,
  ems,
  disconnectedConnectors = new Set<ComponentId>(),
  onToggleConnector,
  onOpenScopeWithSignal,
  faultScenario,
  engineRunning,
  liftRaised,
  hoodOpen,
  language,
  uploadedMaterial = null,
  progress,
  onQuizComplete,
  onOpenCertificate,
}) => {
  const { t } = useTranslation();
  const [showHint, setShowHint] = useState(false);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  useEffect(() => {
    setShowHint(false);
    setQuizAnswers({});
    setQuizSubmitted(false);
  }, [activeTask.id]);

  const allTasks = taskList && taskList.length > 0 ? taskList : PRACTICAL_TASKS;
  const currentStep = activeTask.steps[currentStepIndex];
  const displayStep = currentStep ? localizeStep(currentStep, language) : undefined;
  const displayComponent = selectedComponent
    ? localizeComponent(selectedComponent, language)
    : null;
  const isAmharic = language === 'am';
  const requiredTool = currentStep
    ? WORKSHOP_TOOLS.find((tool) => tool.id === currentStep.requiredToolId)
    : undefined;
  const targetMeta = currentStep
    ? WORKSHOP_COMPONENTS[currentStep.targetComponentId]
    : undefined;

  const nextRecommendedTaskId = CHALLENGE_PROGRESSION[activeTask.id] || allTasks[0].id;
  const nextRecommendedTask =
    allTasks.find((tk) => tk.id === nextRecommendedTaskId) || allTasks[0];

  // Dynamic live-state bay verification quiz question tied to current telemetry & mistakes
  const liveBayQuizQuestion: QuizQuestion = React.useMemo(() => {
    if (circuit.activeFaults.openMainFuse || activeTask.id === 'starting-circuit-diag') {
      const fuseOk = circuit.mainFuseIntact;
      return {
        id: `live-bay-${activeTask.id}`,
        question: fuseOk
          ? `Live Bay Check: Main Fuse 40A is now repaired (MAIN_FUSE_OUT = ${circuit.nodeVoltages.MAIN_FUSE_OUT.toFixed(2)}V). Why did OBD-II communication and starter cranking fail before repair?`
          : `Live Bay Check: MAIN_FUSE_OUT currently reads ${circuit.nodeVoltages.MAIN_FUSE_OUT.toFixed(2)}V while BAT_POS reads ${circuit.nodeVoltages.BAT_POS.toFixed(2)}V. What does this voltage measurement prove?`,
        options: [
          'The 40A Main Fuse has an open circuit blocking B+ power downstream',
          'The brake rotor thickness is below 22.0 mm',
          'The oil filler cap needs venting',
          'Alternator ripple is normal',
        ],
        correctIndex: 0,
        explanation:
          'When upstream BAT_POS has ~12.6V and downstream MAIN_FUSE_OUT reads 0.00V, there is an open circuit across the fuse element (no current can reach Ignition Switch or OBD Pin 16).',
      };
    }
    if (circuit.activeFaults.chargingCircuitVoltageDrop || activeTask.id === 'charging-system-diag') {
      const drop = Math.max(0, circuit.nodeVoltages.ALT_B_PLUS - circuit.nodeVoltages.BAT_POS);
      return {
        id: `live-bay-${activeTask.id}`,
        question: `Live Bay Check: ALT_B_PLUS = ${circuit.nodeVoltages.ALT_B_PLUS.toFixed(2)}V and BAT_POS = ${circuit.nodeVoltages.BAT_POS.toFixed(2)}V (ΔV = ${drop.toFixed(2)}V). What is the Electude-style root cause when ΔV > 0.40V?`,
        options: [
          'Corroded / high-resistance B+ charging cable or fusible link',
          'Low tire pressure on front left wheel',
          'Spark plug gap is 0.80 mm',
          'Oil level is at 4.2L MAX',
        ],
        correctIndex: 0,
        explanation: `By Ohm's Law (V_drop = I × R), ${circuit.alternatorCurrentA.toFixed(1)}A flowing through excessive B+ cable/fusible-link resistance creates a ${drop.toFixed(2)}V loss before reaching the battery.`,
      };
    }
    if (mechanical && (activeTask.id === 'oil-change' || faultScenario === 'low_oil')) {
      return {
        id: `live-bay-${activeTask.id}`,
        question: `Live Bay Check: Oil level is currently ${mechanical.oilLevelLiters.toFixed(1)}L and oil gallery pressure reads ${mechanical.oilPressurePsi} PSI. Why must the top Oil Filler Cap be opened before draining from the bottom sump?`,
        options: [
          'To vent crankcase air so oil drains smoothly without vacuum glugging',
          'To increase alternator output voltage above 14V',
          'To bypass the thermostat housing',
          'To disconnect Chassis Ground',
        ],
        correctIndex: 0,
        explanation:
          'Air entering from the top filler opening prevents negative pressure buildup inside the crankcase, ensuring complete, steady draining before torquing the drain plug to 35 Nm.',
      };
    }
    if (mechanical && (activeTask.id === 'overheating-diag' || faultScenario === 'overheating_p0117')) {
      return {
        id: `live-bay-${activeTask.id}`,
        question: `Live Bay Check: Coolant temperature is ${mechanical.coolantTempC}°C at ${mechanical.coolingPressureBar} bar (${mechanical.thermostatFaulty ? 'thermostat stuck at 6%' : 'thermostat opening normally'}). Which measurement confirms a stuck-closed thermostat?`,
        options: [
          'Hot engine (114°C) paired with a cool lower radiator hose & high cooling pressure',
          'Battery voltage reading 12.68V at rest',
          'Brake pad lining measuring 11.0 mm',
          'Cylinder compression balanced at 176 PSI',
        ],
        correctIndex: 0,
        explanation:
          'A thermostat stuck closed prevents hot coolant from circulating into the radiator, causing engine temperature and pressure to spike while the radiator stays comparatively cool.',
      };
    }
    if (ems && (activeTask.id.startsWith('ems-') || faultScenario === 'fuel_pump_no_start' || faultScenario === 'ckp_sensor_no_start')) {
      return {
        id: `live-bay-${activeTask.id}`,
        question: `Live EMS Bench: Fuel rail reads ${ems.fuelRailPressureBar.toFixed(2)} bar, CKP signal is ${ems.ckpSignalVpp.toFixed(1)} Vpp, and Injector pulse is ${ems.injectorPulseMs.toFixed(2)} ms. Which combination is REQUIRED for the ECM to fire fuel injectors and start?`,
        options: [
          'Healthy ECM power/5V ref, 3.5–4.2 bar fuel pressure, AND live CKP 60-2 crank sync pulses',
          'Disconnecting the ECT sensor so it defaults to -40°C',
          'Setting the multimeter to Continuity while key is ON',
          'Leaving the 40A Main Fuse removed',
        ],
        correctIndex: 0,
        explanation:
          'Electude Level 1 Engine Management requires ECM B+ power, fuel rail pressure (~3.80 bar), and a valid CKP 60-2 RPM trigger before injector and coil drivers fire.',
      };
    }
    return {
      id: `live-bay-${activeTask.id}`,
      question: `Live Bay Check: Current system bus reads ${circuit.systemBusVoltageV.toFixed(2)}V (Key: ${circuit.keyState}, Mistakes logged: ${mistakes}). Before using Continuity (🔊) or Resistance (Ω) on any component, what voltage must the circuit read?`,
      options: [
        '≤ 0.50V (de-energized with Key OFF / Battery Negative disconnected)',
        '13.8V – 14.4V with engine running',
        'At least 12.6V across BAT_POS and BAT_NEG',
        'Above 15.5V overcharge',
      ],
      correctIndex: 0,
      explanation:
        'An ohmmeter injects its own low test current; live vehicle voltage (>0.5V) corrupts resistance readings and trips the DMM safety lockout.',
    };
  }, [activeTask.id, circuit, ems, faultScenario, mechanical, mistakes]);

  const combinedQuizQuestions = React.useMemo(
    () => [...activeTask.quiz, liveBayQuizQuestion],
    [activeTask.quiz, liveBayQuizQuestion]
  );

  const handleTaskChange = (taskId: string) => {
    setShowHint(false);
    setQuizAnswers({});
    setQuizSubmitted(false);
    onSelectTask(taskId);
  };

  const handleSubmitQuiz = () => {
    setQuizSubmitted(true);
    const total = combinedQuizQuestions.length;
    if (total === 0) return;
    const correct = combinedQuizQuestions.filter(
      (q) => quizAnswers[q.id] === q.correctIndex
    ).length;
    onQuizComplete(activeTask.id, Math.round((correct / total) * 100));
  };

  const nodePair = selectedComponent
    ? COMPONENT_TO_DEFAULT_NODES[selectedComponent.id]
    : undefined;

  return (
    <aside className="flex h-full w-full flex-col overflow-hidden border-l border-slate-800 bg-[#101620] text-slate-200">
      {/* Top Tabs */}
      <div className="grid grid-cols-4 gap-1 border-b border-slate-800 bg-[#0c1119] p-1.5">
        {[
          { id: 'practice', label: t('workshop.tab_practice', { defaultValue: 'Practice' }), icon: Wrench },
          { id: 'inspector', label: t('workshop.tab_inspector', { defaultValue: 'Part Info' }), icon: BookOpen },
          { id: 'ai', label: t('workshop.tab_ai', { defaultValue: 'AI Coach' }), icon: Bot },
          { id: 'quiz', label: t('workshop.tab_quiz', { defaultValue: 'Quiz' }), icon: ClipboardCheck },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => onTabChange(id as RightPanelTab)}
            className={`flex items-center justify-center gap-1 rounded-md px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
              activeTab === id
                ? 'bg-cyan-500 font-semibold text-slate-950'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* Tab Body */}
      <div className="flex-1 overflow-y-auto p-3.5">
        {activeTab === 'practice' && (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="practical-task-select"
                className="mb-1.5 block text-xs font-semibold text-slate-400"
              >
                {t('workshop.practical_exercise', { defaultValue: 'Practical Training Exercise' })}
              </label>
              <select
                id="practical-task-select"
                value={activeTask.id}
                onChange={(e) => handleTaskChange(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0b1018] px-3 py-2 text-xs font-medium text-white outline-none focus:border-cyan-400"
              >
                {allTasks.map((task) => {
                  const done = progress.completedTaskIds.includes(task.id);
                  return (
                    <option key={task.id} value={task.id}>
                      {done ? '✓ ' : ''}
                      {task.featured ? '★ ' : ''}
                      {localizeTaskTitle(task, language)} ({task.difficulty})
                    </option>
                  );
                })}
              </select>
              <p className="mt-2 text-xs leading-relaxed text-slate-400">{activeTask.summary}</p>

              {/* Guided vs Diagnostic Challenge Mode Toggle */}
              {onToggleChallengeMode && (
                <div className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-slate-800 bg-[#0b1018] p-1">
                  <button
                    type="button"
                    onClick={() => challengeMode && onToggleChallengeMode()}
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      !challengeMode
                        ? 'bg-cyan-500 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Guided Step-by-Step
                  </button>
                  <button
                    type="button"
                    onClick={() => !challengeMode && onToggleChallengeMode()}
                    className={`rounded px-2 py-1 text-[11px] font-semibold transition-colors ${
                      challengeMode
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Diagnostic Challenge
                  </button>
                </div>
              )}
            </div>

            {/* Score & Mistakes Bar */}
            <div className="grid grid-cols-3 gap-2 rounded-lg border border-slate-800 bg-[#141c28] p-2.5 text-center text-xs">
              <div>
                <p className="text-slate-400">Step</p>
                <p className="font-mono font-bold tabular-nums text-white">
                  {taskCompleted ? activeTask.steps.length : currentStepIndex + 1}/
                  {activeTask.steps.length}
                </p>
              </div>
              <div>
                <p className="text-slate-400">Score (Pass ≥ 70%)</p>
                <p className="font-mono font-bold tabular-nums text-cyan-300">{score}%</p>
              </div>
              <div>
                <p className="text-slate-400">Mistakes</p>
                <p className="font-mono font-bold tabular-nums text-amber-300">{mistakes}</p>
              </div>
            </div>

            {stepFeedback && (
              <div
                className={`rounded-lg border p-3 text-xs leading-relaxed ${
                  stepFeedback.ok
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                }`}
              >
                <p>{stepFeedback.message}</p>
                {!stepFeedback.ok && (
                  <button
                    type="button"
                    onClick={() => onTabChange('ai')}
                    className="mt-1.5 text-[11px] font-bold text-cyan-300 hover:underline"
                  >
                    Ask AI Coach why this failed →
                  </button>
                )}
              </div>
            )}

            {!taskCompleted && currentStep ? (
              <div className="rounded-xl border border-cyan-500/30 bg-[#131c29] p-3.5">
                <div className="flex items-center justify-between gap-2 text-xs text-cyan-300">
                  <span className="font-semibold">
                    {isAmharic ? 'ደረጃ' : 'Step'} {currentStepIndex + 1}: {displayStep?.title || currentStep.title}
                  </span>
                  {!challengeMode && (
                    <button
                      type="button"
                      onClick={() => onFocusStepTarget(currentStep.cameraPreset)}
                      title="Focus camera on target component"
                      className="flex items-center gap-1 rounded border border-cyan-500/40 px-2 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/15"
                    >
                      <Crosshair className="h-3 w-3" /> Focus
                    </button>
                  )}
                </div>

                <p className="mt-2 text-xs leading-relaxed text-slate-100">
                  {challengeMode
                    ? `Objective: Complete "${currentStep.title}" by selecting the appropriate tool and isolating the target system using live readings and schematics.`
                    : displayStep?.instruction || currentStep.instruction}
                </p>

                {!challengeMode ? (
                  <div className="mt-3 space-y-1.5 rounded-lg bg-[#0b1018] p-2.5 text-xs">
                    <p className="text-slate-400">
                      Required Tool:{' '}
                      <strong className="text-amber-300">
                        {requiredTool?.name || currentStep.requiredToolId}
                      </strong>
                    </p>
                    <p className="text-slate-400">
                      Target Part:{' '}
                      <strong className="text-cyan-300">
                        {targetMeta?.name || currentStep.targetComponentId}
                      </strong>
                    </p>
                  </div>
                ) : (
                  <div className="mt-3 rounded-lg border border-amber-500/30 bg-[#0b1018] p-2.5 text-[11px] text-amber-200">
                    Challenge Mode active: Tool &amp; part spoilers hidden. Inspect readings in Multimeter / OBD-II / Schematic to decide your next action.
                  </div>
                )}

                <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/25 bg-amber-500/10 p-2.5 text-xs text-amber-100">
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{displayStep?.safetyNote || currentStep.safetyNote}</span>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setShowHint((h) => !h)}
                    className="flex items-center gap-1 text-xs font-medium text-cyan-300 hover:underline"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    {showHint ? 'Hide Hint' : 'Show Hint'}
                  </button>
                  <button
                    type="button"
                    onClick={() => onTabChange('ai')}
                    className="text-xs font-medium text-slate-300 hover:text-white"
                  >
                    Ask AI Coach →
                  </button>
                </div>

                {showHint && (
                  <p className="mt-2 rounded-md bg-slate-900 p-2.5 text-xs text-slate-300">
                    {displayStep?.hint || currentStep.hint}
                  </p>
                )}
              </div>
            ) : (
              <div className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-center">
                <CheckCircle2 className="mx-auto h-8 w-8 text-emerald-400" />
                <h3 className="mt-2 text-sm font-bold text-white">Practical Task Completed!</h3>
                <p className="mt-1 font-mono text-xs text-emerald-300">
                  Final Score: {score}% · Mistakes: {mistakes}
                </p>
                <div className="mt-3 flex flex-wrap justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => onTabChange('quiz')}
                    className="rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                  >
                    Take Module Quiz
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTaskChange(nextRecommendedTask.id)}
                    className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    Next Challenge: {nextRecommendedTask.title} →
                  </button>
                  <button
                    type="button"
                    onClick={onResetTask}
                    className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800"
                  >
                    Practice Again
                  </button>
                </div>
              </div>
            )}

            {mistakeLog.length > 0 && (
              <div className="rounded-lg border border-slate-800 bg-[#0d131d] p-2.5 text-[11px]">
                <p className="font-semibold text-amber-300">Recent Diagnostic Mistakes</p>
                <ul className="mt-1.5 space-y-1 text-slate-300">
                  {mistakeLog.slice(-2).map((m) => (
                    <li key={m.id} className="leading-snug">
                      • <span className="text-slate-400">{m.stepTitle}:</span> {m.reason}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Step Checklist */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-400">Procedure Sequence</p>
                <button
                  type="button"
                  onClick={onResetTask}
                  className="flex items-center gap-1 text-xs text-slate-400 hover:text-white"
                >
                  <RotateCcw className="h-3 w-3" /> Reset
                </button>
              </div>
              {activeTask.steps.map((step, idx) => {
                const done = taskCompleted || idx < currentStepIndex;
                const active = !taskCompleted && idx === currentStepIndex;
                return (
                  <div
                    key={step.id}
                    className={`flex items-center gap-2 rounded-lg border px-2.5 py-2 text-xs ${
                      done
                        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
                        : active
                          ? 'border-cyan-500/50 bg-cyan-500/10 font-semibold text-white'
                          : 'border-slate-800/80 bg-[#0d121b] text-slate-500'
                    }`}
                  >
                    <span className="font-mono text-[11px] tabular-nums">
                      {done ? '✓' : `0${idx + 1}`}
                    </span>
                    <span className="truncate">{localizeStep(step, language).title}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {activeTab === 'inspector' && (
          <div className="space-y-4">
            {selectedComponent ? (
              <>
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-medium text-cyan-400">
                      System: {selectedComponent.system.toUpperCase()}
                    </p>
                    <span
                      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                        removedComponents.has(selectedComponent.id)
                          ? 'bg-amber-500/20 text-amber-300'
                          : faultedComponents.has(selectedComponent.id)
                            ? 'bg-red-500/20 text-red-300'
                            : repairedComponents.has(selectedComponent.id)
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      {removedComponents.has(selectedComponent.id)
                        ? 'DISCONNECTED'
                        : faultedComponents.has(selectedComponent.id)
                          ? 'FAULT ACTIVE'
                          : repairedComponents.has(selectedComponent.id)
                            ? 'REPAIRED'
                            : 'INSTALLED'}
                    </span>
                  </div>
                  <h3 className="mt-1 text-base font-bold text-white">
                    {displayComponent?.name || selectedComponent.name}
                  </h3>
                  <p className="mt-2 text-xs leading-relaxed text-slate-300">
                    {displayComponent?.functionSummary || selectedComponent.functionSummary}
                  </p>
                </div>

                {/* Live Electrical Circuit Node Telemetry */}
                {nodePair && (
                  <div className="rounded-lg border border-cyan-500/30 bg-[#0b1320] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-300">Live Circuit Nodes</span>
                      <button
                        type="button"
                        onClick={() => onProbeComponentNode(selectedComponent.id)}
                        className="flex items-center gap-1 rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-950 hover:bg-amber-300"
                      >
                        <Zap className="h-3 w-3" /> Probe Here
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px]">
                      <div className="rounded bg-[#090e16] p-1.5">
                        <span className="block text-[9px] text-red-400">
                          RED (+): {CIRCUIT_NODE_LABELS[nodePair.red].label}
                        </span>
                        <span className="font-bold text-white">
                          {(circuit.nodeVoltages[nodePair.red] ?? 0).toFixed(2)} V
                        </span>
                      </div>
                      <div className="rounded bg-[#090e16] p-1.5">
                        <span className="block text-[9px] text-slate-400">
                          BLK (-): {CIRCUIT_NODE_LABELS[nodePair.black].label}
                        </span>
                        <span className="font-bold text-white">
                          {(circuit.nodeVoltages[nodePair.black] ?? 0).toFixed(2)} V
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {/* Live Mechanical & Fluid State Card */}
                {mechanical && (
                  <div className="rounded-lg border border-slate-800 bg-[#0d1420] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-emerald-300">Live Part Telemetry &amp; Spec</span>
                      {mechanical.torquedComponents[selectedComponent.id] ? (
                        <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                          TORQUED {mechanical.torquedComponents[selectedComponent.id]} Nm
                        </span>
                      ) : selectedComponent.torqueSpec ? (
                        <span className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                          Spec: {selectedComponent.torqueSpec}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                      {(selectedComponent.system === 'lubrication' ||
                        selectedComponent.id === 'engine_block') && (
                        <>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">OIL LEVEL</span>
                            <span className={mechanical.oilLevelLiters < 3.6 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                              {mechanical.oilLevelLiters.toFixed(1)} L ({mechanical.oilClean ? 'Clean' : 'Degraded'})
                            </span>
                          </div>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">GALLERY PSI</span>
                            <span className="text-white font-bold">{mechanical.oilPressurePsi} PSI</span>
                          </div>
                        </>
                      )}
                      {selectedComponent.system === 'cooling' && (
                        <>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">COOLANT TEMP</span>
                            <span className={mechanical.coolantTempC >= 105 ? 'text-red-400 font-bold' : 'text-emerald-300 font-bold'}>
                              {mechanical.coolantTempC} °C ({mechanical.thermostatOpenPct}% open)
                            </span>
                          </div>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">PRESSURE / LVL</span>
                            <span className="text-white font-bold">
                              {mechanical.coolingPressureBar} bar · {mechanical.coolantLevelPct}%
                            </span>
                          </div>
                        </>
                      )}
                      {selectedComponent.system === 'ignition' && (
                        <>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">PLUG GAP / Ω</span>
                            <span className={mechanical.sparkPlugGapMm > 0.9 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                              {mechanical.sparkPlugGapMm.toFixed(2)} mm · {mechanical.ignitionCoilPrimaryOhm.toFixed(2)} Ω
                            </span>
                          </div>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">CYL 1-4 PSI</span>
                            <span className="text-white font-bold">
                              {mechanical.cylinderCompressionPsi.join('/')}
                            </span>
                          </div>
                        </>
                      )}
                      {selectedComponent.system === 'brakes' && (
                        <>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">PAD LINING</span>
                            <span className={mechanical.brakePadThicknessMm < 3.0 ? 'text-red-400 font-bold' : 'text-emerald-300 font-bold'}>
                              {mechanical.brakePadThicknessMm.toFixed(1)} mm (Min 3.0)
                            </span>
                          </div>
                          <div className="rounded bg-[#090e16] p-1.5">
                            <span className="block text-[9px] text-slate-400">ROTOR DISC</span>
                            <span className="text-white font-bold">{mechanical.brakeRotorThicknessMm.toFixed(1)} mm</span>
                          </div>
                        </>
                      )}
                      {(selectedComponent.id === 'air_filter' || selectedComponent.id === 'air_filter_box') && (
                        <div className="col-span-2 rounded bg-[#090e16] p-1.5">
                          <span className="block text-[9px] text-slate-400">INTAKE AIRFLOW</span>
                          <span className={mechanical.airFilterFlowPct < 80 ? 'text-amber-300 font-bold' : 'text-emerald-300 font-bold'}>
                            {mechanical.airFilterFlowPct}% nominal airflow
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* Engine Management Live Sensor/Actuator Card */}
                {ems && selectedComponent.system === 'engine_management' && (
                  <div className="rounded-lg border border-cyan-500/35 bg-[#0b1320] p-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-300">
                        Electude L1 Live EMS Telemetry
                      </span>
                      <span className="font-mono text-[10px] text-slate-400">
                        5V Ref: {ems.ecm5vRefV.toFixed(2)}V
                      </span>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-2 font-mono text-[11px] tabular-nums">
                      <div className="rounded bg-[#090e16] p-1.5">
                        <span className="block text-[9px] text-slate-400">FUEL RAIL</span>
                        <span className={ems.fuelRailPressureBar < 3.0 ? 'font-bold text-red-400' : 'font-bold text-emerald-300'}>
                          {ems.fuelRailPressureBar.toFixed(2)} bar
                        </span>
                      </div>
                      <div className="rounded bg-[#090e16] p-1.5">
                        <span className="block text-[9px] text-slate-400">CKP / INJECTOR</span>
                        <span className={ems.ckpFaulty || ems.injectorFaulty ? 'font-bold text-red-400' : 'font-bold text-cyan-300'}>
                          {ems.ckpSignalVpp.toFixed(1)}Vpp · {ems.injectorPulseMs.toFixed(2)}ms
                        </span>
                      </div>
                      <div className="rounded bg-[#090e16] p-1.5">
                        <span className="block text-[9px] text-slate-400">ECT / MAF</span>
                        <span className={ems.ectFaulty ? 'font-bold text-amber-300' : 'font-bold text-white'}>
                          {ems.ectTempC}°C ({ems.ectVoltageV.toFixed(2)}V) · {ems.mafGramsPerSec.toFixed(1)}g/s
                        </span>
                      </div>
                      <div className="rounded bg-[#090e16] p-1.5">
                        <span className="block text-[9px] text-slate-400">TPS / O2 B1S1</span>
                        <span className={ems.tpsFaulty ? 'font-bold text-red-400' : 'font-bold text-white'}>
                          {ems.tpsPct}% ({ems.tpsVoltageV.toFixed(2)}V) · {ems.o2VoltageV.toFixed(2)}V
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                <div className="rounded-lg border border-slate-800 bg-[#141c28] p-3 text-xs">
                  <p className="flex items-center justify-between font-semibold text-white">
                    <span>Practical TVET Explanation</span>
                    {isAmharic && <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">አማርኛ</span>}
                  </p>
                  <p className="mt-1.5 leading-relaxed text-slate-300">
                    {displayComponent?.practicalExplanation || selectedComponent.practicalExplanation}
                  </p>
                </div>

                <div className="rounded-lg border border-slate-800 bg-[#141c28] p-3 text-xs">
                  <p className="flex items-center justify-between font-semibold text-white">
                    <span>Workshop Inspection Guide</span>
                    {isAmharic && <span className="rounded bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-bold text-cyan-300">አማርኛ</span>}
                  </p>
                  <p className="mt-1.5 leading-relaxed text-slate-300">
                    {displayComponent?.inspectionTips || selectedComponent.inspectionTips}
                  </p>
                  {selectedComponent.torqueSpec && (
                    <p className="mt-2 font-mono text-cyan-300">
                      Torque Spec: {selectedComponent.torqueSpec}
                    </p>
                  )}
                </div>

                {selectedComponent.safetyWarning && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs text-amber-200">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{selectedComponent.safetyWarning}</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-2">
                  {selectedComponent.removable && (
                    <button
                      type="button"
                      onClick={() => onToggleRemoveComponent(selectedComponent.id)}
                      className="rounded-lg border border-cyan-500/50 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                    >
                      {removedComponents.has(selectedComponent.id)
                        ? 'Reconnect / Install'
                        : 'Disconnect / Remove'}
                    </button>
                  )}

                  {selectedComponent.system === 'engine_management' && onToggleConnector && (
                    <button
                      type="button"
                      onClick={() => onToggleConnector(selectedComponent.id)}
                      className={`flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold ${
                        disconnectedConnectors.has(selectedComponent.id)
                          ? 'border-red-500/50 bg-red-500/15 text-red-200 hover:bg-red-500/25'
                          : 'border-slate-700 bg-[#141c28] text-slate-200 hover:border-cyan-400'
                      }`}
                    >
                      {disconnectedConnectors.has(selectedComponent.id) ? (
                        <>
                          <PlugZap className="h-3.5 w-3.5" /> Replug Harness
                        </>
                      ) : (
                        <>
                          <Plug className="h-3.5 w-3.5" /> Unplug Connector
                        </>
                      )}
                    </button>
                  )}

                  {COMPONENT_TO_SCOPE_SIGNAL[selectedComponent.id] && onOpenScopeWithSignal && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenScopeWithSignal(COMPONENT_TO_SCOPE_SIGNAL[selectedComponent.id]!)
                      }
                      className="flex items-center justify-center gap-1 rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                    >
                      <Activity className="h-3.5 w-3.5" /> Probe on Scope
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onTabChange('ai')}
                    className="rounded-lg bg-cyan-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                  >
                    Ask AI Tutor
                  </button>

                  {(FAULTABLE_ELECTRICAL_COMPONENTS.has(selectedComponent.id) ||
                    REPAIRABLE_MECHANICAL_COMPONENTS.has(selectedComponent.id)) && (
                    <button
                      type="button"
                      onClick={() => onRepairComponent(selectedComponent.id)}
                      className="rounded-lg border border-emerald-500/50 bg-emerald-500/15 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
                    >
                      Repair / Replace Part
                    </button>
                  )}

                  {FAULTABLE_ELECTRICAL_COMPONENTS.has(selectedComponent.id) && (
                    <button
                      type="button"
                      onClick={() => onInjectFaultComponent(selectedComponent.id)}
                      className="rounded-lg border border-red-500/50 bg-red-500/15 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/25"
                    >
                      Inject Fault
                    </button>
                  )}
                </div>
              </>
            ) : (
              <div className="rounded-xl border border-slate-800 bg-[#141c28] p-4 text-center text-xs text-slate-400">
                Click any component on the 3D car or choose one from the Systems explorer on the
                left to inspect its function, circuit nodes, torque spec, and repair actions.
              </div>
            )}
          </div>
        )}

        {activeTab === 'ai' && (
          <AITutorDrawer
            selectedComponent={selectedComponent}
            activeTask={activeTask}
            currentStepIndex={currentStepIndex}
            activeTool={activeTool}
            lastMeasurement={lastMeasurement}
            queuedTutorPrompt={queuedTutorPrompt}
            telemetry={telemetry}
            circuit={circuit}
            mechanical={mechanical}
            mistakes={mistakes}
            mistakeLog={mistakeLog}
            stepFeedback={stepFeedback}
            challengeMode={challengeMode}
            faultScenario={faultScenario}
            engineRunning={engineRunning}
            liftRaised={liftRaised}
            hoodOpen={hoodOpen}
            removedComponents={removedComponents as unknown as Set<string>}
            language={language}
            uploadedMaterial={uploadedMaterial}
          />
        )}

        {activeTab === 'quiz' && (
          <div className="space-y-4">
            <div className="rounded-lg border border-slate-800 bg-[#141c28] p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-white">TVET Workshop Progress</span>
                <span className="font-mono tabular-nums text-cyan-300">
                  {progress.completedTaskIds.length}/{allTasks.length} Modules
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-cyan-400 transition-all"
                  style={{
                    width: `${(progress.completedTaskIds.length / allTasks.length) * 100}%`,
                  }}
                />
              </div>
              <button
                type="button"
                onClick={onOpenCertificate}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 py-2 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
              >
                <Award className="h-4 w-4" /> View Virtual TVET Certificate
              </button>
            </div>

            <div className="space-y-3">
              <h3 className="text-xs font-semibold text-white">
                Knowledge &amp; Live State Check: {activeTask.title}
              </h3>

              {combinedQuizQuestions.map((q, qIdx) => (
                <div
                  key={q.id}
                  className="rounded-lg border border-slate-800 bg-[#131b27] p-3 text-xs"
                >
                  <p className="font-medium text-slate-100">
                    {qIdx + 1}. {q.question}
                  </p>
                  <div className="mt-2 space-y-1.5">
                    {q.options.map((opt, oIdx) => {
                      const chosen = quizAnswers[q.id] === oIdx;
                      const isCorrect = q.correctIndex === oIdx;
                      let stateStyle = chosen
                        ? 'border-cyan-500 bg-cyan-500/15 text-white'
                        : 'border-slate-800 bg-[#0b1018] text-slate-300 hover:border-slate-700';

                      if (quizSubmitted) {
                        if (isCorrect) {
                          stateStyle = 'border-emerald-500 bg-emerald-500/15 text-emerald-200';
                        } else if (chosen && !isCorrect) {
                          stateStyle = 'border-red-500 bg-red-500/15 text-red-200';
                        }
                      }

                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() =>
                            setQuizAnswers((prev) => ({ ...prev, [q.id]: oIdx }))
                          }
                          className={`block w-full rounded-md border px-2.5 py-2 text-left transition-colors ${stateStyle}`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  {quizSubmitted && (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-300">
                      {q.explanation}
                    </p>
                  )}
                </div>
              ))}

              <button
                type="button"
                onClick={handleSubmitQuiz}
                className="w-full rounded-lg bg-cyan-500 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
              >
                Check Quiz Answers
              </button>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};

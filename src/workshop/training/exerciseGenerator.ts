import { WORKSHOP_COMPONENTS, WORKSHOP_TOOLS } from '../trades/automotiveData';
import { AM_ACTION_LABELS, amComponentName, amToolName } from '../trades/bilingualTerms';
import type {
  CameraPreset,
  ComponentId,
  FaultScenarioId,
  PracticalStep,
  QuizQuestion,
  ToolId,
} from '../trades/types';
import {
  ExerciseGenerationError,
  type ExerciseGenerationInput,
  type GeneratedExercise,
  type WorkshopExercise,
} from './exerciseSchema';

type ActionType = PracticalStep['actionType'];

/**
 * Deterministic TVET course-document → practical exercise generator.
 *
 * It needs no network access, so it also works in offline workshop labs.
 * Instructors can optionally use the AI tutor afterwards to expand or
 * translate individual steps.
 */

const COMPONENT_KEYWORDS: Array<[ComponentId, string[]]> = [
  ['oil_filter', ['oil filter', 'oil-filter', 'filter wrench', 'የዘይት ማጣሪያ']],
  ['oil_filler_cap', ['oil filler cap', 'filler cap', 'oil cap', 'የዘይት መሙያ']],
  ['oil_drain_plug', ['drain plug', 'sump plug', 'oil pan bolt', 'oil drain', 'የዘይት ማስወጫ']],
  ['oil_dipstick', ['dipstick', 'dip stick', 'ዲፕስቲክ']],
  ['spark_plugs', ['spark plug', 'spark plugs', 'ስፓርክ ፕላግ']],
  ['ignition_coils', ['ignition coil', 'coil pack', 'ኢግኒሽን ኮይል']],
  ['air_filter', ['air filter', 'air cleaner', 'የአየር ማጣሪያ']],
  ['brake_pads', ['brake pad', 'brake pads', 'የብሬክ ፓድ']],
  ['brake_rotor', ['brake rotor', 'brake disc', 'rotor thickness', 'የብሬክ ሮተር']],
  ['brake_caliper', ['brake caliper', 'caliper', 'ካሊፐር']],
  ['battery_neg', ['negative terminal', 'negative cable', 'አሉታዊ ተርሚናል']],
  ['battery_pos', ['positive terminal', 'positive cable', 'አዎንታዊ ተርሚናል']],
  ['battery', ['battery', 'ባትሪ']],
  ['radiator', ['radiator', 'ራዲያተር']],
  ['coolant_reservoir', ['coolant', 'reservoir', 'ቀዘቀዣ ፈሳሽ']],
  ['thermostat_housing', ['thermostat', 'ተርሞስታት']],
  ['alternator', ['alternator', 'charging system', 'አልተርኔተር']],
  ['starter_motor', ['starter motor', 'starter', 'ስታርተር']],
  ['main_fuse', ['main fuse', 'fuse', 'ፊውዝ']],
  ['ground_strap', ['ground strap', 'ground cable', 'earth strap', 'የመሬት ግንኙነት']],
  ['ecm_ecu', ['ecm', 'ecu', 'engine control module', 'ኢሲዩ']],
  ['obd_port', ['obd', 'diagnostic port', 'dlc', 'data link']],
  ['valve_cover', ['valve cover', 'rocker cover', 'የቫልቭ ክዳን']],
  ['pistons', ['piston', 'pistons', 'ፒስቶን']],
  ['crankshaft', ['crankshaft', 'ክራንክሻፍት']],
  ['valves', ['valve clearance', 'valves', 'ቫልቭ']],
  ['engine_block', ['engine block', 'cylinder block', 'ሞተር ብሎክ']],
  ['transmission', ['transmission', 'gearbox', 'ትራንስሚሽን']],
  ['wheel_fl', ['wheel', 'tire', ' tyre', 'ጎማ']],
  ['suspension_strut', ['suspension strut', 'strut', 'shock absorber', 'ስትራት']],
  ['control_arm', ['control arm', 'ball joint', 'lower arm']],
  ['dashboard', ['dashboard', 'instrument cluster', 'warning light', 'ዳሽቦርድ']],
  ['exhaust', ['exhaust', 'muffler', 'ጭስ ማውጫ']],
  ['fuel_pump', ['fuel pump', 'ነዳጅ ፓምፕ']],
  ['fuel_injectors', ['fuel injector', 'injector', 'ኢንጀክተር']],
  ['ckp_sensor', ['ckp', 'crank sensor', 'crankshaft position']],
  ['cmp_sensor', ['cmp', 'cam sensor', 'camshaft position']],
  ['maf_sensor', ['maf', 'mass air flow']],
  ['tps_throttle', ['throttle body', 'throttle position', 'tps', 'ትሮትል']],
  ['ect_sensor', ['ect', 'coolant temperature sensor']],
  ['o2_sensor', ['o2 sensor', 'oxygen sensor', 'lambda sensor']],
  ['door_fl', ['front left door', 'door panel', 'በር']],
  ['trunk', ['trunk', 'boot lid', 'ትራንክ']],
  ['hood', ['hood', 'bonnet', 'ካፖርት', 'ክዳን']],
];

const TOOL_KEYWORDS: Array<[ToolId, string[]]> = [
  ['torque_wrench', ['torque wrench', 'torque to', 'torque spec', 'ቶርክ']],
  ['oscilloscope', ['oscilloscope', 'waveform', 'signal trace', 'ኦሲሎስኮፕ']],
  ['obd_scanner', ['obd', 'scanner', 'scan tool', 'dtc', 'fault code', 'ስካነር']],
  ['multimeter', ['multimeter', 'voltage drop', 'resistance', 'continuity', 'probe', 'voltage', 'ሙልቲሜትር']],
  ['compression_gauge', ['compression gauge', 'compression test']],
  ['fuel_pressure_gauge', ['fuel pressure', 'pressure gauge']],
  ['thickness_gauge', ['thickness gauge', 'micrometer', 'vernier caliper']],
  ['engine_hoist', ['engine hoist', 'hoist', 'crane', 'ክሬን']],
  ['jack', ['hydraulic jack', 'jack stands', 'jack', 'lift the vehicle', 'raise the vehicle', 'ሊፍት', 'ጃክ']],
  ['screwdriver', ['screwdriver', 'screw', 'ስክሪው']],
  ['wrench', ['socket', 'spanner', 'wrench', 'ratchet', 'ቁልፍ', 'ስፓና']],
  ['inspect', ['inspect', 'visual check', 'by hand', 'እጅ']],
];

const DEFAULT_SAFETY: Record<string, string> = {
  electrical:
    'Disconnect the negative battery terminal first, wear insulated gloves, and never short a live circuit.',
  brakes:
    'Never work under a vehicle supported only by a jack. Use rated jack stands, chock the wheels, and wear eye protection.',
  lubricant:
    'Used oil is hot and toxic. Wear gloves, keep the drain pan centred, and dispose of used oil responsibly.',
  cooling:
    'Never open a hot cooling system. Let the engine cool completely and wear gloves when handling coolant.',
  ignition:
    'Wait for the engine to cool and disconnect the battery before working on ignition components.',
  default:
    'Wear PPE, chock the wheels, set Park/Neutral, and use rated stands whenever the vehicle is lifted.',
};

const FALLBACK_COMPONENT_SEQUENCE: ComponentId[] = [
  'hood',
  'engine_block',
  'oil_dipstick',
  'oil_drain_plug',
  'oil_filter',
  'oil_filler_cap',
  'battery',
  'brake_pads',
];

function cleanMarkdownLine(line: string): string {
  return line
    .replace(/\*\*(.*?)\*\*/g, '$1')
    .replace(/__(.*?)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*(?:step\s*)?\d{1,2}[.):\-]\s+/i, '')
    .replace(/^\s*#{1,6}\s+/, '')
    .replace(/^\s*[-*•]\s+/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function slugify(value: string): string {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9\u1200-\u137f]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'instructor-exercise'
  );
}

function shorten(value: string, max = 88): string {
  const trimmed = value.trim().replace(/[.;:]$/, '');
  if (trimmed.length <= max) return trimmed;
  return `${trimmed.slice(0, max - 1).trimEnd()}…`;
}

function firstSentence(value: string): string {
  const match = value.match(/^(.{12,180}?[.!?])(\s|$)/);
  return match ? match[1] : shorten(value, 180);
}

function inferComponent(text: string, fallbackIndex: number): ComponentId {
  const lower = text.toLowerCase();
  for (const [id, terms] of COMPONENT_KEYWORDS) {
    if (terms.some((term) => lower.includes(term))) return id;
  }
  return FALLBACK_COMPONENT_SEQUENCE[fallbackIndex % FALLBACK_COMPONENT_SEQUENCE.length];
}

function inferTool(text: string, action: ActionType, component: ComponentId): ToolId {
  const lower = text.toLowerCase();
  for (const [id, terms] of TOOL_KEYWORDS) {
    if (terms.some((term) => lower.includes(term))) return id;
  }
  if (component === 'air_filter' || component === 'door_fl') return 'screwdriver';
  switch (action) {
    case 'torque':
      return 'torque_wrench';
    case 'lift':
      return 'jack';
    case 'scan':
      return 'obd_scanner';
    case 'measure':
      return 'multimeter';
    case 'open':
    case 'inspect':
      return 'inspect';
    default:
      return 'wrench';
  }
}

function inferAction(text: string): ActionType {
  const lower = text.toLowerCase();
  if (/torque|nm\b|newton/.test(lower)) return 'torque';
  if (/lift|raise|jack up|hoist/.test(lower)) return 'lift';
  if (/scan|read (the )?(codes|dtc)|fault code|obd/.test(lower)) return 'scan';
  if (/measure|test|probe|voltage|resistance|continuity|reading/.test(lower)) return 'measure';
  if (/open|unlatch|release the hood/.test(lower)) return 'open';
  if (/remove|drain|loosen|unscrew|disconnect|unbolt|extract|take off/.test(lower)) return 'remove';
  if (/install|refit|replace|refill|reconnect|reassemble|fit|renew|tighten/.test(lower)) return 'install';
  return 'inspect';
}

function inferCategory(components: ComponentId[]): WorkshopExercise['category'] {
  const set = new Set(components);
  if (
    ['brake_pads', 'brake_rotor', 'brake_caliper', 'suspension_strut', 'control_arm', 'wheel_fl'].some(
      (id) => set.has(id as ComponentId)
    )
  ) {
    return 'brakes_suspension';
  }
  if (['spark_plugs', 'ignition_coils'].some((id) => set.has(id as ComponentId))) return 'ignition';
  if (
    ['battery', 'battery_neg', 'battery_pos', 'alternator', 'starter_motor', 'main_fuse', 'ground_strap', 'ecm_ecu', 'obd_port'].some(
      (id) => set.has(id as ComponentId)
    )
  ) {
    return 'electrical';
  }
  if (['oil_filter', 'oil_filler_cap', 'oil_drain_plug', 'oil_dipstick', 'air_filter'].some((id) => set.has(id as ComponentId))) {
    return 'maintenance';
  }
  if (['radiator', 'coolant_reservoir', 'thermostat_housing', 'ect_sensor'].some((id) => set.has(id as ComponentId))) {
    return 'diagnostics';
  }
  return 'engine';
}

function inferFaultScenario(components: ComponentId[]): FaultScenarioId {
  const set = new Set(components);
  if (['radiator', 'coolant_reservoir', 'thermostat_housing', 'ect_sensor'].some((id) => set.has(id as ComponentId))) {
    return 'overheating_p0117';
  }
  if (['brake_pads', 'brake_rotor', 'brake_caliper'].some((id) => set.has(id as ComponentId))) return 'worn_brakes';
  if (['spark_plugs', 'ignition_coils', 'fuel_injectors'].some((id) => set.has(id as ComponentId))) return 'misfire_p0301';
  if (set.has('fuel_pump')) return 'fuel_pump_no_start';
  if (set.has('ckp_sensor')) return 'ckp_sensor_no_start';
  if (
    ['battery', 'battery_neg', 'battery_pos', 'alternator', 'starter_motor', 'main_fuse', 'ground_strap'].some((id) =>
      set.has(id as ComponentId)
    )
  ) {
    return 'weak_battery_p0562';
  }
  return 'healthy';
}

function safetyForComponent(component: ComponentId): string {
  const meta = WORKSHOP_COMPONENTS[component];
  if (meta?.safetyWarning) return meta.safetyWarning;
  const system = meta?.system;
  if (system === 'electrical') return DEFAULT_SAFETY.electrical;
  if (system === 'brakes' || system === 'suspension') return DEFAULT_SAFETY.brakes;
  if (system === 'lubrication' || component === 'oil_filter' || component === 'oil_drain_plug') {
    return DEFAULT_SAFETY.lubricant;
  }
  if (system === 'cooling') return DEFAULT_SAFETY.cooling;
  if (system === 'ignition') return DEFAULT_SAFETY.ignition;
  return DEFAULT_SAFETY.default;
}

function cameraForComponent(component: ComponentId): CameraPreset {
  return WORKSHOP_COMPONENTS[component]?.cameraPreset || 'exterior';
}

function toolName(id: ToolId): string {
  return WORKSHOP_TOOLS.find((tool) => tool.id === id)?.name || id.replace(/_/g, ' ');
}

function actionFeedback(action: ActionType, componentName: string): string {
  switch (action) {
    case 'open':
      return `${componentName} opened. You now have access to the working area.`;
    case 'remove':
      return `${componentName} removed successfully.`;
    case 'install':
      return `${componentName} installed and seated correctly.`;
    case 'torque':
      return `${componentName} tightened to the specified torque.`;
    case 'measure':
      return `Measurement captured from ${componentName}. Compare it with the manufacturer specification.`;
    case 'scan':
      return `Diagnostic scan completed on ${componentName}. Review the stored DTCs.`;
    case 'lift':
      return 'Vehicle lifted safely with the mechanical locks engaged.';
    default:
      return `${componentName} inspected. Record any wear, leaks, or damage you observe.`;
  }
}

function buildAmharicFields(
  component: ComponentId,
  tool: ToolId,
  action: ActionType
): Pick<
  PracticalStep,
  'titleAm' | 'instructionAm' | 'hintAm' | 'safetyNoteAm' | 'expectedFeedbackAm' | 'wrongToolFeedbackAm'
> {
  const componentName = amComponentName(component);
  const toolLabel = amToolName(tool);
  const actionLabel = AM_ACTION_LABELS[action];
  return {
    titleAm: `${actionLabel}፦ ${componentName}`,
    instructionAm: `${toolLabel} በመጠቀም ${componentName} ላይ '${actionLabel}' ተግባርን በትክክል ያከናውኑ።`,
    hintAm: `ትክክለኛውን መሣሪያ ይምረጡ፤ ከዚያ ${componentName} ላይ ይጫኑ።`,
    safetyNoteAm:
      'የደህንነት ማስታወሻ፦ ተሽከርካሪው ተቆልፎና ሞተሩ ቀዝቅዞ መሆኑን ያረጋግጡ፤ የግል መከላከያ መሣሪያ ይጠቀሙ።',
    expectedFeedbackAm: `ተከናውኗል! ${componentName} ላይ የተጠበቀው ተግባር ተጠናቅቋል።`,
    wrongToolFeedbackAm: `ለዚህ ደረጃ ${toolLabel} መጠቀም አለብዎ።`,
  };
}

function extractSafetyLine(text: string): string | undefined {
  const lines = text.split(/\r?\n/);
  const found = lines.find((line) => /safety|warning|caution|danger|⚠|ደህንነት/i.test(line));
  if (!found) return undefined;
  const cleaned = cleanMarkdownLine(found);
  return cleaned.length >= 12 ? cleaned.slice(0, 220) : undefined;
}

interface Candidate {
  text: string;
  kind: 'numbered' | 'heading' | 'bullet';
}

function extractCandidates(documentText: string): Candidate[] {
  const lines = documentText.split(/\r?\n/);
  const numbered: Candidate[] = [];
  const headings: Candidate[] = [];
  const bullets: Candidate[] = [];

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const numberedMatch = line.match(/^\s*(?:step\s*)?(\d{1,2})[.):\-]\s+(.+)$/i);
    const headingMatch = line.match(/^\s*#{2,4}\s+(.+)$/);
    const bulletMatch = line.match(/^\s*[-*•]\s+(.+)$/);

    let candidate: Candidate | null = null;
    if (numberedMatch && !/^\d{4}/.test(line)) {
      candidate = { text: cleanMarkdownLine(numberedMatch[2]), kind: 'numbered' };
    } else if (headingMatch) {
      candidate = { text: cleanMarkdownLine(headingMatch[1]), kind: 'heading' };
    } else if (bulletMatch) {
      candidate = { text: cleanMarkdownLine(bulletMatch[1]), kind: 'bullet' };
    }
    if (!candidate) continue;
    if (candidate.text.length < 8 || candidate.text.length > 300) continue;
    if (/^(objective|duration|assessment|quiz|learning outcome|materials? required|references?|introduction|overview)\b/i.test(candidate.text)) {
      continue;
    }
    if (candidate.kind === 'numbered') numbered.push(candidate);
    else if (candidate.kind === 'heading') headings.push(candidate);
    else bullets.push(candidate);
  }

  if (numbered.length >= 3) return numbered;
  if (headings.length >= 3) return headings;
  if (bullets.length >= 3) return bullets;
  return [...numbered, ...headings, ...bullets];
}

function buildOptions(
  correct: string,
  pool: string[],
  seed: number
): { options: string[]; correctIndex: number } {
  const unique = [correct, ...pool].filter(
    (value, index, arr) => value && arr.indexOf(value) === index
  );
  const options = unique.slice(0, 4);
  const extras = ['Visual inspection', 'Torque wrench', 'OBD-II scanner', 'Hydraulic lift'];
  for (const extra of extras) {
    if (options.length >= 4) break;
    if (!options.includes(extra)) options.push(extra);
  }
  const shift = seed % options.length;
  const rotated = [...options.slice(shift), ...options.slice(0, shift)];
  return { options: rotated, correctIndex: rotated.indexOf(correct) };
}

function buildQuiz(steps: PracticalStep[]): QuizQuestion[] {
  if (steps.length === 0) return [];
  const quiz: QuizQuestion[] = [];
  const first = steps[0];
  const toolNames = WORKSHOP_TOOLS.map((tool) => tool.name);
  const toolCorrect = toolName(first.requiredToolId);
  const toolOptions = buildOptions(toolCorrect, toolNames, 1);
  quiz.push({
    id: 'gen-q-tool',
    question: `Which workshop tool is required for "${first.title}"?`,
    options: toolOptions.options,
    correctIndex: toolOptions.correctIndex,
    explanation: `The procedure specifies the ${toolCorrect} for this step. Using the wrong tool can damage fasteners or create a safety hazard.`,
  });

  const second = steps[1] || first;
  const componentCorrect = WORKSHOP_COMPONENTS[second.targetComponentId]?.name || second.targetComponentId;
  const componentOptions = buildOptions(
    componentCorrect,
    steps.map((step) => WORKSHOP_COMPONENTS[step.targetComponentId]?.name || step.targetComponentId),
    2
  );
  quiz.push({
    id: 'gen-q-component',
    question: `Which vehicle component is being worked on in "${second.title}"?`,
    options: componentOptions.options,
    correctIndex: componentOptions.correctIndex,
    explanation: `The step targets the ${componentCorrect}. Confirm the part on the 3D vehicle before removing or testing anything.`,
  });

  const safetyOptions = buildOptions(
    'Wear PPE, chock the wheels, set Park/Neutral, and use rated stands when lifting.',
    [
      'Rev the engine to check for noise first.',
      'Disconnect the radiator hose while the engine is hot.',
      'Rest the vehicle on the jack only while working underneath.',
    ],
    3
  );
  quiz.push({
    id: 'gen-q-safety',
    question: 'Before starting this practical exercise, which safety preparation is correct?',
    options: safetyOptions.options,
    correctIndex: safetyOptions.correctIndex,
    explanation:
      'A secured vehicle, wheel chocks, rated stands and personal protective equipment prevent the most common workshop injuries.',
  });

  return quiz;
}

export function generateExerciseFromDocument(input: ExerciseGenerationInput): GeneratedExercise {
  const documentText = (input.documentText || '').trim();
  if (documentText.length < 60) {
    throw new ExerciseGenerationError(
      'The uploaded document is too short. Provide at least a short TVET procedure (60+ characters).'
    );
  }

  const lines = documentText.split(/\r?\n/).map((line) => line.trim());
  const firstHeading = lines.find((line) => /^#\s+/.test(line));
  const firstMeaningful = lines.find((line) => line.length > 3);
  const rawTitle = input.title || (firstHeading ? cleanMarkdownLine(firstHeading) : firstMeaningful || 'Instructor Practical');
  const materialTitle = input.materialTitle || rawTitle;
  const warnings: string[] = [];

  const candidates = extractCandidates(documentText);
  const maxSteps = Math.min(Math.max(input.maxSteps ?? 10, 3), 14);
  const matchedKeywords = new Set<string>();

  let stepTexts = candidates.slice(0, maxSteps).map((candidate) => candidate.text);
  if (stepTexts.length < 3) {
    warnings.push('Few structured steps were found; a scaffold procedure was generated from the document topic.');
    const inferred: ComponentId[] = [];
    const lower = documentText.toLowerCase();
    for (const [id, terms] of COMPONENT_KEYWORDS) {
      if (terms.some((term) => lower.includes(term)) && !inferred.includes(id)) inferred.push(id);
      if (inferred.length >= 6) break;
    }
    const sequence = inferred.length >= 3 ? inferred : FALLBACK_COMPONENT_SEQUENCE.slice(0, 6);
    stepTexts = sequence.map((component, index) => {
      const meta = WORKSHOP_COMPONENTS[component];
      const verb = index === 0 ? 'Open and inspect' : index === sequence.length - 1 ? 'Verify and install' : 'Inspect and service';
      return `${verb} the ${meta?.name || component}`;
    });
  }

  const steps: PracticalStep[] = stepTexts.map((text, index) => {
    const component = inferComponent(text, index);
    const action = inferAction(text);
    const tool = inferTool(text, action, component);
    const meta = WORKSHOP_COMPONENTS[component];
    const componentName = meta?.name || component;
    const toolLabel = toolName(tool);
    matchedKeywords.add(component);
    matchedKeywords.add(tool);

    const safety = extractSafetyLine(text) || safetyForComponent(component);
    const instruction = `${text.replace(/[.;]$/, '')}. Select ${toolLabel} and click ${componentName}.`;

    const step: PracticalStep = {
      id: `gen-${index + 1}`,
      title: shorten(text, 80),
      instruction,
      hint: `${meta?.inspectionTips || 'Confirm the part is clean, secure, and within specification.'} Focus: ${componentName}.`,
      safetyNote: safety,
      targetComponentId: component,
      requiredToolId: tool,
      actionType: action,
      expectedFeedback: actionFeedback(action, componentName),
      wrongToolFeedback: `Select the ${toolLabel} tool for this step.`,
      whyItMatters: meta?.practicalExplanation,
      cameraPreset: cameraForComponent(component),
      ...buildAmharicFields(component, tool, action),
    };
    return step;
  });

  const components = steps.map((step) => step.targetComponentId);
  const category = inferCategory(components);
  const linkedFaultScenario = input.linkedFaultScenario || inferFaultScenario(components);
  const exerciseTitle = shorten(rawTitle, 70);
  const summaryParagraph = lines.find(
    (line) =>
      line.length > 40 &&
      !/^\d/.test(line) &&
      !/^#/.test(line) &&
      !/^[-*•]/.test(line)
  );
  const summary = summaryParagraph
    ? shorten(cleanMarkdownLine(summaryParagraph), 220)
    : `Instructor practical generated from "${materialTitle}" covering ${components.length} hands-on workshop steps.`;

  const exercise: WorkshopExercise = {
    id: `custom-${slugify(exerciseTitle)}`,
    title: exerciseTitle,
    category,
    difficulty: 'Beginner',
    estimatedMinutes: Math.max(5, steps.length * 3),
    featured: false,
    summary,
    linkedFaultScenario,
    recommendedCamera: steps[0]?.cameraPreset || 'exterior',
    steps,
    quiz: buildQuiz(steps),
    metadata: {
      source: 'instructor-upload',
      materialTitle,
      createdAt: new Date().toISOString(),
      language: 'bilingual',
      tags: Array.from(new Set([category, ...Array.from(matchedKeywords).slice(0, 6)])),
      passScore: 70,
      generatedBy: 'document-parser',
    },
  };

  return { exercise, warnings, matchedKeywords: Array.from(matchedKeywords) };
}

export const __testables = {
  cleanMarkdownLine,
  inferAction,
  inferComponent,
  inferTool,
  extractCandidates,
  slugify,
};

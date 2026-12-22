import type {
  AttemptLogEntry,
  CampusLanguage,
  CampusToolId,
  PracticalTaskDef,
} from './types';

export interface TaskMachineState {
  taskId: string;
  currentStepIndex: number;
  completedStepIds: string[];
  score: number;
  maxScore: number;
  mistakes: number;
  safetyViolations: number;
  completed: boolean;
  log: AttemptLogEntry[];
  lastError: string | null;
  lastMessage: string | null;
  startedAt: string;
}

export function createInitialTaskState(task: PracticalTaskDef): TaskMachineState {
  const maxScore = task.steps.reduce((sum, s) => sum + s.points, 0);
  return {
    taskId: task.id,
    currentStepIndex: 0,
    completedStepIds: [],
    score: 0,
    maxScore,
    mistakes: 0,
    safetyViolations: 0,
    completed: false,
    log: [],
    lastError: null,
    lastMessage: null,
    startedAt: new Date().toISOString(),
  };
}

export function applyTaskAction(params: {
  task: PracticalTaskDef;
  state: TaskMachineState;
  toolId: CampusToolId;
  partId: string;
  language: CampusLanguage;
  safetyContext?: { jackedUp?: boolean };
}): { nextState: TaskMachineState; advanced: boolean; error: string | null } {
  const { task, state, toolId, partId, language, safetyContext } = params;
  if (state.completed) {
    return { nextState: state, advanced: false, error: null };
  }

  const step = task.steps[state.currentStepIndex];
  if (!step) {
    return { nextState: { ...state, completed: true }, advanced: false, error: null };
  }

  const now = new Date().toISOString();

  // Check preconditions first (e.g. safety step skipped or wrong order!)
  const missingPreconditions = step.preconditions.filter(
    (pid) => !state.completedStepIds.includes(pid)
  );
  if (missingPreconditions.length > 0) {
    const isSafetyMiss = step.isSafetyStep || missingPreconditions.some((id) =>
      task.steps.find((s) => s.id === id)?.isSafetyStep
    );
    const msg =
      language === 'am' ? step.preconditionMessageAm : step.preconditionMessageEn;
    const entry: AttemptLogEntry = {
      id: `log-${Date.now()}-${state.log.length}`,
      timestamp: now,
      stepId: step.id,
      action: isSafetyMiss ? 'safety_violation' : 'precondition_failed',
      toolId,
      partId,
      pointsDelta: -step.penalty,
      message: msg,
    };
    return {
      advanced: false,
      error: msg,
      nextState: {
        ...state,
        score: Math.max(0, state.score - step.penalty),
        mistakes: state.mistakes + 1,
        safetyViolations: state.safetyViolations + (isSafetyMiss ? 1 : 0),
        log: [...state.log, entry],
        lastError: msg,
        lastMessage: null,
      },
    };
  }

  // Block under-vehicle step if safetyContext explicitly indicates vehicle is NOT supported on jack stands
  if (
    step.requiresJackStands &&
    partId === step.targetPart &&
    safetyContext &&
    safetyContext.jackedUp === false
  ) {
    const msg =
      language === 'am'
        ? 'የደህንነት ጥሰት (Safety Violation)! ከመኪናው ስር ከመሥራትዎ በፊት መኪናውን በJack & Stands ይደግፉ።'
        : 'Safety violation! Support the vehicle on rated Jack Stands before working underneath (use Jack & Stands on the Chassis Jack Point or toggle Lift).';
    const entry: AttemptLogEntry = {
      id: `log-${Date.now()}-${state.log.length}`,
      timestamp: now,
      stepId: step.id,
      action: 'safety_violation',
      toolId,
      partId,
      pointsDelta: -step.penalty,
      message: msg,
    };
    return {
      advanced: false,
      error: msg,
      nextState: {
        ...state,
        score: Math.max(0, state.score - step.penalty),
        mistakes: state.mistakes + 1,
        safetyViolations: state.safetyViolations + 1,
        log: [...state.log, entry],
        lastError: msg,
        lastMessage: null,
      },
    };
  }

  // Wrong target part check (also detects trying to jump ahead past a safety step!)
  if (partId !== step.targetPart) {
    const futureStep = task.steps
      .slice(state.currentStepIndex + 1)
      .find((s) => s.targetPart === partId);
    const skippedSafety = Boolean(step.isSafetyStep && futureStep);
    const msg = skippedSafety
      ? language === 'am'
        ? `የደህንነት ጥሰት (Safety Violation)! መጀመሪያ "${step.titleAm}" ማጠናቀቅ አለብዎት።`
        : `Safety violation! Complete "${step.titleEn}" before working on this part.`
      : language === 'am'
      ? step.wrongPartMessageAm
      : step.wrongPartMessageEn;

    const entry: AttemptLogEntry = {
      id: `log-${Date.now()}-${state.log.length}`,
      timestamp: now,
      stepId: step.id,
      action: skippedSafety ? 'safety_violation' : 'wrong_part',
      toolId,
      partId,
      pointsDelta: -step.penalty,
      message: msg,
    };
    return {
      advanced: false,
      error: msg,
      nextState: {
        ...state,
        score: Math.max(0, state.score - step.penalty),
        mistakes: state.mistakes + 1,
        safetyViolations: state.safetyViolations + (skippedSafety ? 1 : 0),
        log: [...state.log, entry],
        lastError: msg,
        lastMessage: null,
      },
    };
  }

  // Wrong tool check
  if (toolId !== step.requiredTool) {
    const msg = language === 'am' ? step.wrongToolMessageAm : step.wrongToolMessageEn;
    const entry: AttemptLogEntry = {
      id: `log-${Date.now()}-${state.log.length}`,
      timestamp: now,
      stepId: step.id,
      action: 'wrong_tool',
      toolId,
      partId,
      pointsDelta: -step.penalty,
      message: msg,
    };
    return {
      advanced: false,
      error: msg,
      nextState: {
        ...state,
        score: Math.max(0, state.score - step.penalty),
        mistakes: state.mistakes + 1,
        log: [...state.log, entry],
        lastError: msg,
        lastMessage: null,
      },
    };
  }

  // Step passed!
  const successMsg =
    language === 'am'
      ? `ደረጃ ተጠናቀቀ: ${step.titleAm} (+${step.points} ነጥብ)`
      : `Step completed: ${step.titleEn} (+${step.points} pts)`;

  const entry: AttemptLogEntry = {
    id: `log-${Date.now()}-${state.log.length}`,
    timestamp: now,
    stepId: step.id,
    action: 'step_pass',
    toolId,
    partId,
    pointsDelta: step.points,
    message: successMsg,
  };

  const nextCompletedIds = [...state.completedStepIds, step.id];
  const nextIndex = state.currentStepIndex + 1;
  const done = nextIndex >= task.steps.length;

  return {
    advanced: true,
    error: null,
    nextState: {
      ...state,
      currentStepIndex: done ? task.steps.length - 1 : nextIndex,
      completedStepIds: nextCompletedIds,
      score: Math.min(state.maxScore, state.score + step.points),
      completed: done,
      log: [...state.log, entry],
      lastError: null,
      lastMessage: successMsg,
    },
  };
}

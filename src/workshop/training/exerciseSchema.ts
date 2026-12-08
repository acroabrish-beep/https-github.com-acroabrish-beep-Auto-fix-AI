import type { FaultScenarioId, PracticalTask } from '../trades/types';

/** Metadata attached to workshop exercises created outside the built-in dataset. */
export interface ExerciseMetadata {
  source: 'instructor-upload' | 'instructor-manual' | 'builtin';
  materialTitle: string;
  createdAt: string;
  /** Practical exercises are always generated with an English + Amharic pair. */
  language: 'bilingual';
  tags: string[];
  passScore: number;
  generatedBy: 'document-parser' | 'manual';
}

/**
 * The workshop `Exercise` schema: a regular practical task plus provenance
 * metadata. Storing it alongside the built-in tasks means instructor-created
 * exercises flow through the exact same 3D, tool, diagnostic and scoring
 * pipeline. Instructor-uploaded TVET course documents are parsed into this
 * shape by `exerciseGenerator.ts`.
 */
export interface WorkshopExercise extends PracticalTask {
  metadata: ExerciseMetadata;
}

export interface ExerciseGenerationInput {
  documentText: string;
  title?: string;
  materialTitle?: string;
  linkedFaultScenario?: FaultScenarioId;
  maxSteps?: number;
}

export interface GeneratedExercise {
  exercise: WorkshopExercise;
  warnings: string[];
  matchedKeywords: string[];
}

export interface ExerciseValidationResult {
  valid: boolean;
  errors: string[];
}

export class ExerciseGenerationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ExerciseGenerationError';
  }
}

export function validateExercise(value: unknown): ExerciseValidationResult {
  const errors: string[] = [];
  if (!value || typeof value !== 'object') {
    return { valid: false, errors: ['Exercise must be an object.'] };
  }
  const ex = value as Partial<WorkshopExercise>;
  if (!ex.id || typeof ex.id !== 'string') errors.push('Missing exercise id.');
  if (!ex.title || typeof ex.title !== 'string') errors.push('Missing exercise title.');
  if (!Array.isArray(ex.steps) || ex.steps.length < 1) errors.push('Exercise needs at least one step.');
  if (Array.isArray(ex.steps)) {
    ex.steps.forEach((step, index) => {
      if (!step?.id) errors.push(`Step ${index + 1} is missing an id.`);
      if (!step?.targetComponentId) errors.push(`Step ${index + 1} is missing a target component.`);
      if (!step?.requiredToolId) errors.push(`Step ${index + 1} is missing a required tool.`);
    });
  }
  if (!Array.isArray(ex.quiz)) errors.push('Exercise quiz must be an array.');
  return { valid: errors.length === 0, errors };
}

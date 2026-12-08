import { describe, expect, it } from 'vitest';
import { generateExerciseFromDocument } from './exerciseGenerator';
import { ExerciseGenerationError, validateExercise } from './exerciseSchema';

const OIL_CHANGE_DOC = `# Engine Oil and Filter Service

Objective: Perform a safe engine oil and filter change on a 4-cylinder petrol engine.

Procedure:
1. Open the hood and check the engine is cool.
2. Remove the oil filler cap to vent the crankcase.
3. Raise the vehicle with the hydraulic jack and place jack stands.
4. Remove the drain plug with a socket wrench and drain the old oil.
5. Remove the oil filter with a filter wrench and install a new oil filter.
6. Torque the drain plug to 35 Nm with a torque wrench.
7. Refill 5W-30 engine oil and install the oil filler cap.
8. Check the oil level with the dipstick and start the engine.

Safety: Used oil is hot. Wear gloves and dispose of it responsibly.
`;

const ELECTRICAL_DOC = `# Battery and Charging System Inspection

## Test the battery
## Check the alternator output
## Inspect the ground strap
## Scan the OBD-II port for fault codes
`;

describe('generateExerciseFromDocument', () => {
  it('turns a TVET oil-change procedure into a bilingual workshop exercise', () => {
    const result = generateExerciseFromDocument({ documentText: OIL_CHANGE_DOC });
    const ex = result.exercise;

    expect(ex.steps.length).toBeGreaterThanOrEqual(6);
    expect(ex.title).toContain('Engine Oil');
    expect(ex.metadata.source).toBe('instructor-upload');
    expect(ex.metadata.language).toBe('bilingual');
    expect(ex.quiz.length).toBeGreaterThanOrEqual(2);

    const drainStep = ex.steps.find((step) => step.targetComponentId === 'oil_drain_plug');
    expect(drainStep).toBeDefined();
    expect(drainStep?.requiredToolId).toBe('wrench');
    expect(drainStep?.titleAm).toBeTruthy();
    expect(drainStep?.instructionAm).toBeTruthy();
    expect(drainStep?.safetyNoteAm).toBeTruthy();

    const torqueStep = ex.steps.find((step) => step.actionType === 'torque');
    expect(torqueStep).toBeDefined();
    expect(torqueStep?.requiredToolId).toBe('torque_wrench');

    expect(ex.linkedFaultScenario).toBeDefined();
    expect(validateExercise(ex).valid).toBe(true);
  });

  it('parses markdown headings when no numbered list exists', () => {
    const result = generateExerciseFromDocument({ documentText: ELECTRICAL_DOC });
    expect(result.exercise.steps.length).toBe(4);
    expect(result.exercise.steps[0].targetComponentId).toBe('battery');
    expect(result.exercise.category).toBe('electrical');
    expect(result.exercise.steps.some((step) => step.requiredToolId === 'obd_scanner')).toBe(true);
  });

  it('scaffolds a usable exercise when the document has no structured steps', () => {
    const result = generateExerciseFromDocument({
      documentText:
        'In this module trainees will learn how to inspect the brake pads and the brake rotor on the front wheel. Always use jack stands.',
    });
    expect(result.exercise.steps.length).toBeGreaterThanOrEqual(3);
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.exercise.steps.some((step) => step.targetComponentId === 'brake_pads')).toBe(true);
  });

  it('rejects documents that are too short', () => {
    expect(() => generateExerciseFromDocument({ documentText: 'Oil change' })).toThrow(
      ExerciseGenerationError
    );
  });

  it('honours the requested title and fault scenario', () => {
    const result = generateExerciseFromDocument({
      documentText: OIL_CHANGE_DOC,
      title: 'Oil Service Practical',
      linkedFaultScenario: 'low_oil',
    });
    expect(result.exercise.title).toBe('Oil Service Practical');
    expect(result.exercise.linkedFaultScenario).toBe('low_oil');
  });

  it('keeps every generated step wired to a real component and tool', () => {
    const { exercise } = generateExerciseFromDocument({ documentText: OIL_CHANGE_DOC });
    const validTools = new Set([
      'inspect', 'wrench', 'screwdriver', 'torque_wrench', 'jack', 'obd_scanner',
      'multimeter', 'oscilloscope', 'fuel_pressure_gauge', 'thickness_gauge',
      'compression_gauge', 'engine_hoist',
    ]);
    for (const step of exercise.steps) {
      expect(step.targetComponentId).toMatch(/^[a-z_]+$/);
      expect(validTools.has(step.requiredToolId)).toBe(true);
      expect(step.instruction.length).toBeGreaterThan(10);
      expect(step.safetyNote.length).toBeGreaterThan(10);
    }
  });
});

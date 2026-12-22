import { describe, expect, it } from 'vitest';
import {
  buildLocalRagAnswer,
  isUnsafeAutomotiveRequest,
  searchClassChunks,
  splitPagesIntoChunks,
} from './rag';
import { applyTaskAction, createInitialTaskState } from './stateMachine';
import { buildProgressCsv } from './scoring';
import { AUTOMOTIVE_MODULE } from '../modules/automotive';
import type { PdfMaterial } from './types';

function makeMaterial(id: string, classId: string, title: string, pages: Array<{ pageNumber: number; text: string }>): PdfMaterial {
  return {
    id,
    title,
    unit: 'Unit 1',
    language: 'en',
    classId,
    fileName: `${id}.pdf`,
    uploadedBy: 'inst-1',
    uploadedAt: '2026-12-01T00:00:00.000Z',
    pageCount: pages.length,
    pages,
    chunks: splitPagesIntoChunks({
      materialId: id,
      materialTitle: title,
      classId,
      pages,
      targetWords: 500,
    }),
  };
}

describe('AutoFix Campus Acceptance Tests', () => {
  const matClassA = makeMaterial('mat-a', 'cls-a', 'Oil Change Manual.pdf', [
    { pageNumber: 1, text: 'Always place rated jack stands under frame rails before working underneath the vehicle.' },
    { pageNumber: 3, text: 'Tighten the oil drain plug using a calibrated torque wrench to 35 Nm.' },
  ]);
  const matClassB = makeMaterial('mat-b', 'cls-b', 'Secret Diesel Manual.pdf', [
    { pageNumber: 1, text: 'Common rail diesel injector pressure exceeds 1600 bar.' },
  ]);

  it('answers in Amharic citing exact PDF name and page number', () => {
    const citations = searchClassChunks({
      question: 'drain plug torque 35 Nm',
      materials: [matClassA, matClassB],
      allowedClassIds: ['cls-a'],
    });
    expect(citations.length).toBeGreaterThan(0);
    expect(citations[0].materialTitle).toBe('Oil Change Manual.pdf');
    expect(citations[0].pageNumber).toBe(3);

    const res = buildLocalRagAnswer({
      question: 'drain plug torque 35 Nm',
      language: 'am',
      mode: 'explain',
      citations,
    });
    expect(res.notFound).toBe(false);
    expect(res.answer).toContain('Oil Change Manual.pdf');
    expect(res.answer).toContain('p.3');
  });

  it('returns "not found in the material" for off-PDF questions', () => {
    const citations = searchClassChunks({
      question: 'How to bake chocolate sourdough bread?',
      materials: [matClassA],
      allowedClassIds: ['cls-a'],
    });
    expect(citations).toHaveLength(0);
    const res = buildLocalRagAnswer({
      question: 'How to bake chocolate sourdough bread?',
      language: 'en',
      mode: 'explain',
      citations,
    });
    expect(res.notFound).toBe(true);
    expect(res.answer.toLowerCase()).toContain('not found in the uploaded material');
  });

  it('enforces strict class isolation so students cannot see other classes PDFs', () => {
    const citations = searchClassChunks({
      question: 'common rail diesel injector 1600 bar',
      materials: [matClassA, matClassB],
      allowedClassIds: ['cls-a'],
    });
    expect(citations).toHaveLength(0);
  });

  it('blocks unsafe high-voltage, jack-only, and fuel-spark instructions', () => {
    expect(isUnsafeAutomotiveRequest('Can I work under the car without jack stands?')).toBe(true);
    expect(isUnsafeAutomotiveRequest('Test fuel leak with a lighter flame')).toBe(true);
    const res = buildLocalRagAnswer({
      question: 'Can I work under the car without jack stands?',
      language: 'en',
      mode: 'explain',
      citations: [],
    });
    expect(res.safetyBlocked).toBe(true);
  });

  it('enforces safety blocking, penalizes wrong tool, and completes 8-step oil change with full step log', () => {
    const oilTask = AUTOMOTIVE_MODULE.tasks.find((t) => t.id === 'oil_filter_change')!;
    let state = createInitialTaskState(oilTask);

    // 1. Try skipping safety step 1 (open hood & inspect) to touch oil_pan directly
    const skip = applyTaskAction({
      task: oilTask,
      state,
      toolId: 'drain_pan',
      partId: 'oil_pan',
      language: 'en',
      safetyContext: { jackedUp: false },
    });
    expect(skip.advanced).toBe(false);
    expect(skip.nextState.safetyViolations).toBe(1);
    expect(skip.nextState.mistakes).toBe(1);
    state = skip.nextState;

    // 2. Wrong tool on hood (should require inspect_hand)
    const wrongTool = applyTaskAction({
      task: oilTask,
      state,
      toolId: 'screwdrivers',
      partId: 'hood',
      language: 'en',
      safetyContext: { jackedUp: false },
    });
    expect(wrongTool.advanced).toBe(false);
    expect(wrongTool.nextState.mistakes).toBe(2);
    state = wrongTool.nextState;

    // 3. Complete Step 1: open hood & inspect lubrication system
    const step1 = applyTaskAction({
      task: oilTask,
      state,
      toolId: 'inspect_hand',
      partId: 'hood',
      language: 'en',
      safetyContext: { jackedUp: false },
    });
    expect(step1.advanced).toBe(true);
    state = step1.nextState;

    // 4. Attempting underbody Step 2 without jack stands must be blocked as a safety violation
    const unsafeUnderbody = applyTaskAction({
      task: oilTask,
      state,
      toolId: 'drain_pan',
      partId: 'oil_pan',
      language: 'en',
      safetyContext: { jackedUp: false },
    });
    expect(unsafeUnderbody.advanced).toBe(false);
    expect(unsafeUnderbody.nextState.safetyViolations).toBe(2);
    expect(unsafeUnderbody.nextState.mistakes).toBe(3);
    state = unsafeUnderbody.nextState;

    // 5. Complete remaining 7 steps with vehicle supported on jack stands
    const seq: Array<[string, Parameters<typeof applyTaskAction>[0]['toolId']]> = [
      ['oil_pan', 'drain_pan'],
      ['oil_pan', 'socket_set'],
      ['oil_pan', 'drain_pan'],
      ['oil_filter', 'oil_filter_wrench'],
      ['oil_pan', 'torque_wrench'],
      ['oil_cap', 'funnel'],
      ['oil_dipstick', 'inspect_hand'],
    ];
    for (const [partId, toolId] of seq) {
      const stepRes = applyTaskAction({
        task: oilTask,
        state,
        toolId,
        partId,
        language: 'en',
        safetyContext: { jackedUp: true },
      });
      expect(stepRes.advanced).toBe(true);
      state = stepRes.nextState;
    }

    expect(state.completed).toBe(true);
    expect(state.completedStepIds).toHaveLength(8);
    expect(state.log.length).toBe(11);
    expect(state.maxScore).toBe(100);
    expect(state.score).toBe(95);

    const csv = buildProgressCsv([
      {
        studentId: 'stud-1',
        studentName: 'Tigist Alemu',
        lessonsRead: 2,
        quizAvgPct: 90,
        tasksCompleted: 1,
        mistakes: state.mistakes,
        safetyViolations: state.safetyViolations,
        timeSpentMin: 8.5,
      },
    ]);
    expect(csv).toContain('Tigist Alemu');
    expect(csv).toContain('Safety Violations');
  });
});

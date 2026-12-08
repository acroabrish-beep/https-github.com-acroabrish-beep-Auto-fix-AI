import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CUSTOM_EXERCISES_STORAGE_KEY,
  deleteCustomExercise,
  loadCustomExercises,
  saveCustomExercise,
} from './exerciseStore';
import type { WorkshopExercise } from './exerciseSchema';

function makeExercise(id = 'custom-test'): WorkshopExercise {
  return {
    id,
    title: 'Instructor Oil Service',
    category: 'maintenance',
    difficulty: 'Beginner',
    estimatedMinutes: 9,
    summary: 'Generated practical for the oil service module.',
    linkedFaultScenario: 'low_oil',
    recommendedCamera: 'engine_bay',
    steps: [
      {
        id: 'gen-1',
        title: 'Open the hood',
        instruction: 'Open the hood.',
        hint: 'Use the inspect tool.',
        safetyNote: 'Engine must be cool.',
        targetComponentId: 'hood',
        requiredToolId: 'inspect',
        actionType: 'open',
        expectedFeedback: 'Hood opened.',
        titleAm: 'ካፖርቱን ይክፈቱ',
        instructionAm: 'ካፖርቱን ይክፈቱ።',
        hintAm: 'የመመርመሪያ እጅ ይጠቀሙ።',
        safetyNoteAm: 'ሞተሩ ቀዝቅዞ መሆን አለበት።',
      },
    ],
    quiz: [
      {
        id: 'gen-q-tool',
        question: 'Which tool?',
        options: ['Inspect', 'Wrench', 'Jack', 'Scanner'],
        correctIndex: 0,
        explanation: 'Inspect is used to open the hood by hand.',
      },
    ],
    metadata: {
      source: 'instructor-upload',
      materialTitle: 'Sample TVET material',
      createdAt: '2026-01-01T00:00:00.000Z',
      language: 'bilingual',
      tags: ['maintenance'],
      passScore: 70,
      generatedBy: 'document-parser',
    },
  };
}

class MemoryStorage {
  private map = new Map<string, string>();
  getItem(key: string): string | null {
    return this.map.has(key) ? (this.map.get(key) as string) : null;
  }
  setItem(key: string, value: string): void {
    this.map.set(key, value);
  }
  removeItem(key: string): void {
    this.map.delete(key);
  }
  clear(): void {
    this.map.clear();
  }
}

describe('exerciseStore', () => {
  beforeEach(() => {
    vi.stubGlobal('window', {
      localStorage: new MemoryStorage(),
      dispatchEvent: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    vi.stubGlobal(
      'CustomEvent',
      class {
        type: string;
        constructor(type: string) {
          this.type = type;
        }
      }
    );
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('starts empty', () => {
    expect(loadCustomExercises()).toEqual([]);
  });

  it('saves, reloads and deletes an exercise', () => {
    const saved = saveCustomExercise(makeExercise());
    expect(saved.id).toBe('custom-test');
    expect(window.localStorage.getItem(CUSTOM_EXERCISES_STORAGE_KEY)).toBeTruthy();

    const loaded = loadCustomExercises();
    expect(loaded).toHaveLength(1);
    expect(loaded[0].title).toBe('Instructor Oil Service');

    deleteCustomExercise(saved.id);
    expect(loadCustomExercises()).toEqual([]);
  });

  it('de-duplicates ids instead of overwriting an earlier exercise', () => {
    saveCustomExercise(makeExercise());
    const second = saveCustomExercise(makeExercise());
    expect(second.id).toBe('custom-test-2');
    expect(loadCustomExercises()).toHaveLength(2);
  });

  it('rejects invalid exercises', () => {
    const invalid = { ...makeExercise(), steps: [] } as unknown as WorkshopExercise;
    expect(() => saveCustomExercise(invalid)).toThrow(/invalid exercise/i);
  });

  it('ignores corrupt localStorage data', () => {
    window.localStorage.setItem(CUSTOM_EXERCISES_STORAGE_KEY, 'not-json');
    expect(loadCustomExercises()).toEqual([]);
  });
});

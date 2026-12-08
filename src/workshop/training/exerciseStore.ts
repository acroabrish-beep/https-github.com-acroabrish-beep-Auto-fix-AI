import { validateExercise, type WorkshopExercise } from './exerciseSchema';

/**
 * Local persistence for instructor-created exercises. The store is
 * intentionally small and event-driven so the Workshop page, the Instructor
 * Studio and future trade modules stay in sync without a global state library.
 */
export const CUSTOM_EXERCISES_STORAGE_KEY = 'autofix_workshop_custom_exercises_v1';
export const CUSTOM_EXERCISES_EVENT = 'autofix:custom-exercises-changed';

function canUseStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

export function loadCustomExercises(): WorkshopExercise[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(CUSTOM_EXERCISES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item) => validateExercise(item).valid) as WorkshopExercise[];
  } catch {
    return [];
  }
}

function persist(exercises: WorkshopExercise[]): void {
  if (!canUseStorage()) return;
  window.localStorage.setItem(CUSTOM_EXERCISES_STORAGE_KEY, JSON.stringify(exercises));
  window.dispatchEvent(new CustomEvent(CUSTOM_EXERCISES_EVENT));
}

export function saveCustomExercise(exercise: WorkshopExercise): WorkshopExercise {
  const validation = validateExercise(exercise);
  if (!validation.valid) {
    throw new Error(`Cannot save invalid exercise: ${validation.errors.join(' ')}`);
  }
  const existing = loadCustomExercises();
  let id = exercise.id;
  let suffix = 2;
  while (existing.some((item) => item.id === id)) {
    id = `${exercise.id}-${suffix}`;
    suffix += 1;
  }
  const saved: WorkshopExercise = {
    ...exercise,
    id,
    metadata: { ...exercise.metadata, createdAt: new Date().toISOString() },
  };
  persist([saved, ...existing]);
  return saved;
}

export function deleteCustomExercise(id: string): void {
  persist(loadCustomExercises().filter((exercise) => exercise.id !== id));
}

export function clearCustomExercises(): void {
  persist([]);
}

export function subscribeToCustomExercises(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener(CUSTOM_EXERCISES_EVENT, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CUSTOM_EXERCISES_EVENT, listener);
    window.removeEventListener('storage', listener);
  };
}

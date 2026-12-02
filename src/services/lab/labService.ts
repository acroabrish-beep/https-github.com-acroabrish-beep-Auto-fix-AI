import { Permission, Role } from 'appwrite';
import {
  account,
  ID,
  Query,
  tablesDB,
  DATABASE_ID,
  LAB_ATTEMPTS_TABLE_ID,
} from '../../lib/appwrite';
import { workflowRealtime } from '../realtime/workflowRealtime';
import type { LabAttempt, LabAttemptInput } from '../../types';

const OFFLINE_KEY = 'autofix_ai_lab_attempts_v1';

function readOfflineAttempts(): LabAttemptInput[] {
  try {
    if (typeof localStorage === 'undefined') return [];

    const raw = localStorage.getItem(OFFLINE_KEY);
    if (!raw) return [];

    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed as LabAttemptInput[] : [];
  } catch {
    return [];
  }
}

function saveOfflineAttempt(attempt: LabAttemptInput): void {
  const attempts = readOfflineAttempts();

  try {
    if (typeof localStorage === 'undefined') {
      throw new Error('Local storage is unavailable.');
    }

    attempts.push(attempt);
    localStorage.setItem(OFFLINE_KEY, JSON.stringify(attempts));
  } catch (error) {
    console.error('Could not save offline lab attempt:', error);
    throw error;
  }
}

function buildProgress(
  attempts: Array<LabAttempt | LabAttemptInput>,
  offline: boolean,
) {
  return {
    attempts,
    completed: attempts.length,
    bestScore: attempts.reduce(
      (best, attempt) => Math.max(best, attempt.score),
      0,
    ),
    passed: attempts.some((attempt) => attempt.passed),
    offline,
  };
}

function emitLabWorkflowEvent(attempt: LabAttemptInput) {
  try {
    workflowRealtime.publishEvent({
      type: 'lab_attempts:create',
      collection: 'lab_attempts',
      action: 'create',
      title: '3D Workshop Lab Completed',
      summary: `Module ${attempt.moduleId} (${attempt.exerciseId}) — Score ${attempt.score}% (${attempt.passed ? 'Passed' : 'Completed'})`,
      actorId: attempt.userId,
      targetUserId: attempt.userId,
      documentId: `${attempt.moduleId}-${attempt.exerciseId}`,
    });
  } catch {
    // non-blocking
  }
}

export const labService = {
  async saveLabAttempt(attempt: LabAttemptInput): Promise<{
    saved: boolean;
    verifiedOnline: boolean;
    offline: boolean;
    error?: string;
    row?: LabAttempt;
  }> {
    if (!attempt.userId || !attempt.moduleId || !attempt.exerciseId) {
      throw new Error('A signed-in user, module ID, and exercise ID are required.');
    }

    // Verify the actual Appwrite session before writing online.
    let currentUser;

    try {
      currentUser = await account.get();
    } catch (error) {
      console.warn('Appwrite session unavailable; saving attempt locally.', error);
      saveOfflineAttempt(attempt);
      emitLabWorkflowEvent(attempt);
      return {
        saved: true,
        verifiedOnline: false,
        offline: true,
        error: error instanceof Error ? error.message : 'Appwrite session unavailable.',
      };
    }

    // Never allow the supplied user ID to differ from the authenticated account.
    if (currentUser.$id !== attempt.userId) {
      throw new Error('The lab attempt user does not match the signed-in account.');
    }

    try {
      const created = await tablesDB.createRow<LabAttempt>({
        databaseId: DATABASE_ID,
        tableId: LAB_ATTEMPTS_TABLE_ID,
        rowId: ID.unique(),
        data: attempt,
        // Each attempt is readable only by its authenticated owner.
        permissions: [
          Permission.read(Role.user(currentUser.$id)),
        ],
      });

      // Verify persistence with a real server read-back of the created row.
      const verifiedRow = await tablesDB.getRow<LabAttempt>({
        databaseId: DATABASE_ID,
        tableId: LAB_ATTEMPTS_TABLE_ID,
        rowId: created.$id,
      });

      if (
        !verifiedRow ||
        verifiedRow.userId !== currentUser.$id ||
        verifiedRow.moduleId !== attempt.moduleId ||
        verifiedRow.score !== attempt.score
      ) {
        throw new Error('Appwrite read-back verification failed: persisted row mismatch.');
      }

      emitLabWorkflowEvent(attempt);
      return { saved: true, verifiedOnline: true, offline: false, row: verifiedRow };
    } catch (error) {
      console.warn('Appwrite lab save/verification failed; keeping this attempt locally.', error);
      saveOfflineAttempt(attempt);
      emitLabWorkflowEvent(attempt);
      return {
        saved: true,
        verifiedOnline: false,
        offline: true,
        error: error instanceof Error ? error.message : 'Appwrite lab save failed.',
      };
    }
  },

  async getModuleLabProgress(
    userId: string,
    moduleId: string,
  ): Promise<{
    attempts: Array<LabAttempt | LabAttemptInput>;
    completed: number;
    bestScore: number;
    passed: boolean;
    offline: boolean;
  }> {
    if (!userId || !moduleId) {
      return buildProgress([], true);
    }

    let currentUser;

    try {
      currentUser = await account.get();
    } catch (error) {
      console.warn('Appwrite session unavailable; reading local lab progress.', error);

      const localAttempts = readOfflineAttempts().filter(
        (attempt) => attempt.userId === userId && attempt.moduleId === moduleId,
      );

      return buildProgress(localAttempts, true);
    }

    // Prevent one signed-in account from requesting another account's progress.
    if (currentUser.$id !== userId) {
      console.warn('Rejected lab progress request for a different user.');
      return buildProgress([], true);
    }

    let onlineAttempts: LabAttempt[] = [];
    let offline = false;

    try {
      const response = await tablesDB.listRows<LabAttempt>({
        databaseId: DATABASE_ID,
        tableId: LAB_ATTEMPTS_TABLE_ID,
        queries: [
          Query.equal('userId', currentUser.$id),
          Query.equal('moduleId', moduleId),
          Query.orderDesc('completedAt'),
          Query.limit(100),
        ],
        ttl: 0,
      });

      onlineAttempts = response.rows;
    } catch (error) {
      console.warn('Could not load Appwrite lab progress; using local attempts.', error);
      offline = true;
    }

    const localAttempts = readOfflineAttempts().filter(
      (attempt) => attempt.userId === currentUser.$id && attempt.moduleId === moduleId,
    );

    return buildProgress([...onlineAttempts, ...localAttempts], offline);
  },

  async listAllLabAttempts(): Promise<Array<LabAttempt | LabAttemptInput>> {
    let onlineAttempts: LabAttempt[] = [];
    try {
      const response = await tablesDB.listRows<LabAttempt>({
        databaseId: DATABASE_ID,
        tableId: LAB_ATTEMPTS_TABLE_ID,
        queries: [Query.orderDesc('completedAt'), Query.limit(100)],
        ttl: 0,
      });
      onlineAttempts = response.rows;
    } catch {
      // ignore if offline or unindexed
    }
    const localAttempts = readOfflineAttempts();
    const seen = new Set<string>();
    const combined: Array<LabAttempt | LabAttemptInput> = [];
    for (const a of [...onlineAttempts, ...localAttempts]) {
      const key = `${a.userId}-${a.exerciseId}-${a.completedAt}`;
      if (!seen.has(key)) {
        seen.add(key);
        combined.push(a);
      }
    }
    return combined;
  },

  getOfflineAttempts(): LabAttemptInput[] {
    return readOfflineAttempts();
  },
};


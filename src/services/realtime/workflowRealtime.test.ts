import { beforeEach, describe, expect, it } from 'vitest';
import {
  describeCollectionEvent,
  summarizeCollectionPayload,
  workflowRealtime,
  WorkflowEvent,
} from './workflowRealtime';
import { localAccount, runLocalAdminAction } from '../../lib/localStore';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

describe('workflowRealtime scoping & idempotency', () => {
  it('enforces multi-tenant scope matching across all 7 roles', () => {
    const garageEvent: WorkflowEvent = {
      id: 'evt-garage-1',
      type: 'service_requests:update',
      collection: 'service_requests',
      action: 'update',
      title: 'Mechanic Assigned',
      summary: 'Brake inspection assigned',
      garageId: 'garage-alpha',
      timestamp: new Date().toISOString(),
    };

    const schoolEvent: WorkflowEvent = {
      id: 'evt-school-1',
      type: 'assignments:create',
      collection: 'assignments',
      action: 'create',
      title: 'New Assignment',
      summary: 'Circuit lab',
      institutionId: 'school-tvet-1',
      departmentId: 'dept-auto',
      timestamp: new Date().toISOString(),
    };

    expect(workflowRealtime.matchesScope(garageEvent, { role: 'global_admin' })).toBe(true);
    expect(workflowRealtime.matchesScope(garageEvent, { role: 'garage_admin', garageId: 'garage-alpha' })).toBe(true);
    expect(workflowRealtime.matchesScope(garageEvent, { role: 'garage_admin', garageId: 'garage-beta' })).toBe(false);
    expect(workflowRealtime.matchesScope(garageEvent, { role: 'mechanic', garageId: 'garage-alpha' })).toBe(true);
    expect(workflowRealtime.matchesScope(garageEvent, { role: 'student', institutionId: 'school-tvet-1' })).toBe(false);

    expect(workflowRealtime.matchesScope(schoolEvent, { role: 'tvet_admin', institutionId: 'school-tvet-1' })).toBe(true);
    expect(workflowRealtime.matchesScope(schoolEvent, { role: 'department_admin', institutionId: 'school-tvet-1', departmentId: 'dept-auto' })).toBe(true);
    expect(workflowRealtime.matchesScope(schoolEvent, { role: 'instructor', institutionId: 'school-tvet-2' })).toBe(false);
    expect(workflowRealtime.matchesScope(schoolEvent, { role: 'student', institutionId: 'school-tvet-1' })).toBe(true);
  });

  it('deduplicates repeated event IDs idempotently', () => {
    const received: WorkflowEvent[] = [];
    const unsub = workflowRealtime.subscribe((evt) => {
      received.push(evt);
    });

    const fixedId = `test-idempotent-${Date.now()}`;
    workflowRealtime.publishEvent({
      id: fixedId,
      type: 'submissions:update',
      collection: 'submissions',
      action: 'update',
      title: 'Assignment Graded',
      summary: 'Student scored 95%',
      institutionId: 'school-demo-tvet',
    });
    workflowRealtime.publishEvent({
      id: fixedId,
      type: 'submissions:update',
      collection: 'submissions',
      action: 'update',
      title: 'Assignment Graded',
      summary: 'Student scored 95%',
      institutionId: 'school-demo-tvet',
    });

    unsub();
    expect(received.filter((e) => e.id === fixedId)).toHaveLength(1);
  });

  it('produces readable titles and summaries for workflow events', () => {
    expect(describeCollectionEvent('submissions', 'update', { status: 'graded' })).toBe('Assignment Graded');
    expect(summarizeCollectionPayload('payments', { institutionId: 'sch-1', amount: '199.00' })).toContain('$199.00');
  });
});

describe('localStore multi-role workflow actions', () => {
  beforeEach(() => {
    Object.defineProperty(globalThis, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
    });
  });

  it('supports department head assignment, user scope updates, payment activation, and platform settings', async () => {
    await localAccount.createEmailPasswordSession('globaladmin@autofix.ai', 'Password123!');

    const createdInstructor = await runLocalAdminAction<any>('create_managed_profile', {
      fullName: 'Dept Instructor',
      email: 'dept.inst@autofix.ai',
      role: 'instructor',
      departmentId: 'dept-automotive',
    });
    expect(createdInstructor.departmentId).toBe('dept-automotive');

    await runLocalAdminAction('assign_user_scope', {
      userId: createdInstructor.userId,
      role: 'department_admin',
      departmentId: 'dept-automotive',
      institutionId: 'school-demo-tvet',
    });

    const deptResult = await runLocalAdminAction<{ success: boolean }>('assign_department_head', {
      departmentId: 'dept-automotive',
      headId: createdInstructor.userId,
    });
    expect(deptResult.success).toBe(true);

    const payment = await runLocalAdminAction<any>('record_payment', {
      institutionId: 'school-demo-tvet',
      amount: '149.00',
    });
    expect(payment.amount).toBe('149.00');
    expect(payment.status).toBe('paid');

    const updatedSettings = await runLocalAdminAction<any>('update_platform_settings', {
      platformName: 'AutoFix TVET Pro',
      workshopEnabled: true,
      realtimeSyncEnabled: true,
    });
    expect(updatedSettings.platformName).toBe('AutoFix TVET Pro');
  });
});

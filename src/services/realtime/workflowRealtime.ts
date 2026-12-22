import { client, DATABASE_ID, isAppwriteConfigured } from '../../lib/appwrite';

export interface WorkflowEvent {
  id: string;
  type: string;
  collection: string;
  action: 'create' | 'update' | 'delete' | 'status';
  title: string;
  summary: string;
  actorId?: string;
  actorRole?: string;
  actorName?: string;
  institutionId?: string;
  departmentId?: string;
  garageId?: string;
  targetUserId?: string;
  documentId?: string;
  timestamp: string;
}

export interface WorkflowScope {
  userId?: string;
  role?: string;
  name?: string;
  institutionId?: string;
  departmentId?: string;
  garageId?: string;
}

type EventListener = (event: WorkflowEvent) => void;
type StateListener = (state: {
  connected: boolean;
  events: WorkflowEvent[];
  onlineRoles: Record<string, number>;
}) => void;

const MAX_CLIENT_EVENTS = 120;
const CHANNEL_NAME = 'autofix_workflow_sync_v1';

class WorkflowRealtimeManager {
  private ws: WebSocket | null = null;
  private bc: BroadcastChannel | null = null;
  private appwriteUnsub: (() => void) | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private reconnectAttempts = 0;
  private activeScope: WorkflowScope = {};
  private connected = false;
  private events: WorkflowEvent[] = [];
  private seenIds = new Set<string>();
  private onlineRoles: Record<string, number> = {};
  private eventListeners = new Set<EventListener>();
  private stateListeners = new Set<StateListener>();
  private initialized = false;

  private ensureInitialized() {
    if (this.initialized || typeof window === 'undefined') return;
    this.initialized = true;

    if ('BroadcastChannel' in window) {
      try {
        this.bc = new BroadcastChannel(CHANNEL_NAME);
        this.bc.onmessage = (msg) => {
          const data = msg.data as { type?: string; event?: WorkflowEvent };
          if (data?.type === 'workflow:event' && data.event) {
            this.ingestEvent(data.event);
          }
        };
      } catch {
        // Ignore BroadcastChannel restriction
      }
    }

    if (isAppwriteConfigured) {
      try {
        this.appwriteUnsub = client.subscribe(
          `databases.${DATABASE_ID}.documents`,
          (response) => {
            const payload = (response.payload || {}) as Record<string, any>;
            const collection = String(payload.$collectionId || 'documents');
            const eventsArr = Array.isArray(response.events) ? response.events : [];
            const action: WorkflowEvent['action'] = eventsArr.some((e) => e.includes('.create'))
              ? 'create'
              : eventsArr.some((e) => e.includes('.delete'))
                ? 'delete'
                : 'update';
            const docId = String(payload.$id || '');
            const event: WorkflowEvent = {
              id: `appwrite-${collection}-${docId}-${action}-${payload.$updatedAt || Date.now()}`,
              type: `${collection}:${action}`,
              collection,
              action,
              title: describeCollectionEvent(collection, action, payload),
              summary: summarizeCollectionPayload(collection, payload),
              institutionId: typeof payload.institutionId === 'string' ? payload.institutionId : undefined,
              departmentId: typeof payload.departmentId === 'string' ? payload.departmentId : undefined,
              garageId: typeof payload.garageId === 'string' ? payload.garageId : undefined,
              targetUserId:
                typeof payload.studentId === 'string'
                  ? payload.studentId
                  : typeof payload.assignedMechanicId === 'string'
                    ? payload.assignedMechanicId
                    : typeof payload.userId === 'string'
                      ? payload.userId
                      : undefined,
              documentId: docId || undefined,
              timestamp: String(payload.$updatedAt || new Date().toISOString()),
            };
            this.ingestEvent(event);
          }
        );
      } catch (err) {
        console.warn('[workflowRealtime] Appwrite realtime subscription skipped:', err);
      }
    }

    this.connectWebSocket();
  }

  public setScope(scope: WorkflowScope) {
    const changed =
      this.activeScope.userId !== scope.userId ||
      this.activeScope.role !== scope.role ||
      this.activeScope.institutionId !== scope.institutionId ||
      this.activeScope.departmentId !== scope.departmentId ||
      this.activeScope.garageId !== scope.garageId;

    this.activeScope = { ...scope };
    this.ensureInitialized();

    if (changed) {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(JSON.stringify({ type: 'hello', scope: this.activeScope }));
      }
      this.fetchHttpSnapshot();
      this.notifyState();
    }
  }

  private connectWebSocket() {
    if (typeof window === 'undefined' || typeof WebSocket === 'undefined') return;
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}/ws/workflow`;

    try {
      const socket = new WebSocket(url);
      this.ws = socket;

      socket.onopen = () => {
        this.connected = true;
        this.reconnectAttempts = 0;
        socket.send(JSON.stringify({ type: 'hello', scope: this.activeScope }));
        this.notifyState();
      };

      socket.onmessage = (msg) => {
        let parsed: any;
        try {
          parsed = JSON.parse(String(msg.data));
        } catch {
          return;
        }

        if (parsed.type === 'sync:state') {
          if (parsed.onlineRoles && typeof parsed.onlineRoles === 'object') {
            this.onlineRoles = parsed.onlineRoles;
          }
          if (Array.isArray(parsed.events)) {
            for (const evt of [...parsed.events].reverse()) {
              this.ingestEvent(evt, false);
            }
          }
          this.notifyState();
        } else if (parsed.type === 'workflow:event' && parsed.event) {
          this.ingestEvent(parsed.event, true);
        } else if (parsed.type === 'presence:update' && parsed.onlineRoles) {
          this.onlineRoles = parsed.onlineRoles;
          this.notifyState();
        }
      };

      socket.onclose = () => {
        this.connected = false;
        this.ws = null;
        this.notifyState();
        this.scheduleReconnect();
      };

      socket.onerror = () => {
        this.connected = false;
      };
    } catch {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || typeof window === 'undefined') return;
    if (!this.connected && this.reconnectAttempts >= 2) return;
    const delay = Math.min(1000 * Math.pow(2, this.reconnectAttempts), 15000);
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connectWebSocket();
    }, delay);
  }

  public async fetchHttpSnapshot() {
    if (typeof fetch !== 'function' || typeof window === 'undefined') return;
    try {
      const params = new URLSearchParams();
      if (this.activeScope.userId) params.set('userId', this.activeScope.userId);
      if (this.activeScope.role) params.set('role', this.activeScope.role);
      if (this.activeScope.institutionId) params.set('institutionId', this.activeScope.institutionId);
      if (this.activeScope.departmentId) params.set('departmentId', this.activeScope.departmentId);
      if (this.activeScope.garageId) params.set('garageId', this.activeScope.garageId);

      const res = await fetch(`/api/workflow/events?${params.toString()}`);
      if (!res.ok) return;
      const contentType = res.headers?.get?.('content-type') || '';
      if (!contentType.includes('application/json')) return;
      const data = (await res.json()) as {
        events?: WorkflowEvent[];
        onlineRoles?: Record<string, number>;
      };
      if (data.onlineRoles) this.onlineRoles = data.onlineRoles;
      if (Array.isArray(data.events)) {
        for (const evt of [...data.events].reverse()) {
          this.ingestEvent(evt, false);
        }
      }
      this.notifyState();
    } catch {
      // Ignore offline REST snapshot error
    }
  }

  public matchesScope(event: WorkflowEvent, scope: WorkflowScope = this.activeScope): boolean {
    const role = scope.role || '';
    if (!role || role === 'global_admin') return true;
    if (scope.userId && (event.targetUserId === scope.userId || event.actorId === scope.userId)) {
      return true;
    }

    if (role === 'garage_admin' || role === 'mechanic') {
      if (scope.garageId && event.garageId) {
        return event.garageId === scope.garageId;
      }
      return (
        event.collection === 'service_requests' ||
        event.collection === 'garages' ||
        event.collection === 'profiles'
      );
    }

    if (
      role === 'tvet_admin' ||
      role === 'department_admin' ||
      role === 'instructor' ||
      role === 'student'
    ) {
      if (scope.institutionId && event.institutionId) {
        return event.institutionId === scope.institutionId;
      }
      if (role === 'department_admin' && scope.departmentId && event.departmentId) {
        return event.departmentId === scope.departmentId;
      }
      return event.collection !== 'service_requests';
    }

    return !event.targetUserId || event.targetUserId === scope.userId;
  }

  private ingestEvent(event: WorkflowEvent, notifyListeners = true): boolean {
    if (!event?.id || this.seenIds.has(event.id)) {
      return false;
    }
    this.seenIds.add(event.id);
    this.events.unshift(event);
    if (this.events.length > MAX_CLIENT_EVENTS) {
      const removed = this.events.pop();
      if (removed) this.seenIds.delete(removed.id);
    }

    if (notifyListeners) {
      for (const cb of this.eventListeners) {
        try {
          cb(event);
        } catch (err) {
          console.error('[workflowRealtime] listener error:', err);
        }
      }
      this.notifyState();
    }
    return true;
  }

  private notifyState() {
    const scoped = this.getScopedEvents();
    const snapshot = {
      connected: this.connected,
      events: scoped,
      onlineRoles: { ...this.onlineRoles },
    };
    for (const cb of this.stateListeners) {
      try {
        cb(snapshot);
      } catch (err) {
        console.error('[workflowRealtime] state listener error:', err);
      }
    }
  }

  public getScopedEvents(scope: WorkflowScope = this.activeScope): WorkflowEvent[] {
    return this.events.filter((e) => this.matchesScope(e, scope));
  }

  public publishEvent(
    partial: Omit<WorkflowEvent, 'id' | 'timestamp'> & { id?: string; timestamp?: string }
  ): WorkflowEvent {
    this.ensureInitialized();

    const event: WorkflowEvent = {
      id:
        partial.id ||
        `wf-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
      timestamp: partial.timestamp || new Date().toISOString(),
      type: partial.type,
      collection: partial.collection,
      action: partial.action,
      title: partial.title,
      summary: partial.summary,
      actorId: partial.actorId ?? this.activeScope.userId,
      actorRole: partial.actorRole ?? this.activeScope.role,
      actorName: partial.actorName ?? this.activeScope.name,
      institutionId: partial.institutionId ?? this.activeScope.institutionId,
      departmentId: partial.departmentId ?? this.activeScope.departmentId,
      garageId: partial.garageId ?? this.activeScope.garageId,
      targetUserId: partial.targetUserId,
      documentId: partial.documentId,
    };

    const inserted = this.ingestEvent(event, true);
    if (!inserted) return event;

    if (this.bc) {
      try {
        this.bc.postMessage({ type: 'workflow:event', event });
      } catch {
        // Ignore broadcast error
      }
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify({ type: 'workflow:emit', event }));
      } catch {
        this.postHttpEvent(event);
      }
    } else {
      this.postHttpEvent(event);
    }

    return event;
  }

  private async postHttpEvent(event: WorkflowEvent) {
    if (typeof fetch !== 'function' || typeof window === 'undefined') return;
    try {
      await fetch('/api/workflow/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(event),
      });
    } catch {
      // Offline / no-op fallback
    }
  }

  public subscribe(
    onEvent: EventListener,
    onState?: StateListener
  ): () => void {
    this.ensureInitialized();
    this.eventListeners.add(onEvent);
    if (onState) {
      this.stateListeners.add(onState);
      onState({
        connected: this.connected,
        events: this.getScopedEvents(),
        onlineRoles: { ...this.onlineRoles },
      });
    }

    return () => {
      this.eventListeners.delete(onEvent);
      if (onState) this.stateListeners.delete(onState);
    };
  }

  public dispose() {
    if (this.appwriteUnsub) {
      this.appwriteUnsub();
      this.appwriteUnsub = null;
    }
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    if (this.bc) {
      this.bc.close();
      this.bc = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

export function describeCollectionEvent(
  collection: string,
  action: 'create' | 'update' | 'delete' | 'status',
  data: Record<string, any> = {}
): string {
  switch (collection) {
    case 'service_requests':
      if (action === 'create') return 'New Mechanic Service Request';
      if (data.status === 'completed') return 'Work Order Completed';
      if (data.assignedMechanicId) return 'Mechanic Assigned / Job Updated';
      return 'Service Request Updated';
    case 'assignments':
      return action === 'create' ? 'New Course Assignment Posted' : 'Assignment Updated';
    case 'submissions':
      return data.status === 'graded'
        ? 'Assignment Graded'
        : action === 'create'
          ? 'New Student Submission'
          : 'Submission Updated';
    case 'course_materials':
      return action === 'create' ? 'New Course Material Uploaded' : 'Course Material Updated';
    case 'certificates':
      return 'Certificate Issued';
    case 'profiles':
      return action === 'create' ? 'New User Provisioned' : 'User Role / Scope Updated';
    case 'departments':
      return action === 'create' ? 'Department Created' : 'Department Updated';
    case 'programs':
      return action === 'create' ? 'Academic Program Created' : 'Program Updated';
    case 'schools':
    case 'garages':
      return action === 'create' ? 'Institution Created' : 'Institution Status Updated';
    case 'applications':
      return data.status === 'approved'
        ? 'Institution Application Approved'
        : data.status === 'rejected'
          ? 'Institution Application Rejected'
          : 'Application Submitted';
    case 'payments':
      return 'Subscription Payment Recorded';
    case 'lab_attempts':
      return '3D Workshop Lab Completed';
    case 'enrollments':
      return 'Student Enrolled in Course';
    case 'attendance':
      return 'Attendance Recorded';
    case 'service_records':
      return 'Vehicle Service History Updated';
    default:
      return `${collection.replace(/_/g, ' ')} ${action}`;
  }
}

export function summarizeCollectionPayload(
  collection: string,
  data: Record<string, any> = {}
): string {
  if (collection === 'service_requests') {
    const parts = [data.title, data.status ? `Status: ${data.status}` : '', data.finalCost ? `Cost: ${data.finalCost}` : ''].filter(Boolean);
    return parts.join(' • ') || 'Garage workflow updated';
  }
  if (collection === 'assignments') {
    return `${data.title || 'Assignment'}${data.dueDate ? ` (Due ${data.dueDate})` : ''}`;
  }
  if (collection === 'submissions') {
    if (data.status === 'graded') {
      return `${data.studentName || 'Student'} graded: ${data.grade || 'Graded'}`;
    }
    return `${data.studentName || 'Student'} submitted work`;
  }
  if (collection === 'course_materials') {
    return String(data.title || 'Learning material available');
  }
  if (collection === 'profiles') {
    return `${data.fullName || data.email || 'User'} (${data.role || 'member'})`;
  }
  if (collection === 'lab_attempts') {
    return `Exercise ${data.exerciseId || ''} — Score: ${data.score ?? 0}% (${data.passed ? 'Passed' : 'Needs Review'})`;
  }
  if (collection === 'payments') {
    return `Institution ${data.institutionId || ''} • Amount $${data.amount || '99.00'}`;
  }
  return String(data.title || data.name || data.description || data.status || 'Live update synced');
}

export const workflowRealtime = new WorkflowRealtimeManager();

import { Query } from 'appwrite';
import { databases, DATABASE_ID, CHAT_COLLECTION_ID } from '../../lib/appwrite';
import {
  workflowRealtime,
  describeCollectionEvent,
  summarizeCollectionPayload,
} from '../realtime/workflowRealtime';

export { Query, DATABASE_ID };

export const COLLECTIONS = {
  PROFILES: 'profiles',
  LEARNING_MODULES: 'learning_modules',
  LEARNING_PROGRESS: 'learning_progress',
  DIAGNOSTIC_SESSIONS: 'diagnostic_sessions',
  VEHICLES: 'vehicles',
  REPAIR_GUIDES: 'repair_guides',
  SERVICE_RECORDS: 'service_records',
  CHAT_HISTORY: CHAT_COLLECTION_ID,
  SCHOOLS: 'schools',
  GARAGES: 'garages',
  APPLICATIONS: 'applications',
  ASSIGNMENTS: 'assignments',
  ATTENDANCE: 'attendance',
  SUBMISSIONS: 'submissions',
  SERVICE_REQUESTS: 'service_requests',
  AUDIT_LOGS: 'audit_logs',
  DEPARTMENTS: 'departments',
  PROGRAMS: 'programs',
  CERTIFICATES: 'certificates',
  PAYMENTS: 'payments',
  COURSE_MATERIALS: 'course_materials',
  ENROLLMENTS: 'enrollments',
};

const SILENT_COLLECTIONS = new Set([COLLECTIONS.AUDIT_LOGS, CHAT_COLLECTION_ID]);

function emitMutationEvent(
  collectionId: string,
  action: 'create' | 'update' | 'delete',
  doc: Record<string, any> = {},
  documentId?: string
) {
  if (SILENT_COLLECTIONS.has(collectionId)) return;
  try {
    workflowRealtime.publishEvent({
      type: `${collectionId}:${action}`,
      collection: collectionId,
      action,
      title: describeCollectionEvent(collectionId, action, doc),
      summary: summarizeCollectionPayload(collectionId, doc),
      institutionId: typeof doc.institutionId === 'string' && doc.institutionId ? doc.institutionId : undefined,
      departmentId: typeof doc.departmentId === 'string' && doc.departmentId ? doc.departmentId : undefined,
      garageId: typeof doc.garageId === 'string' && doc.garageId ? doc.garageId : undefined,
      targetUserId:
        typeof doc.studentId === 'string' && doc.studentId
          ? doc.studentId
          : typeof doc.assignedMechanicId === 'string' && doc.assignedMechanicId
            ? doc.assignedMechanicId
            : typeof doc.userId === 'string' && doc.userId
              ? doc.userId
              : undefined,
      documentId: documentId || (typeof doc.$id === 'string' ? doc.$id : undefined),
    });
  } catch {
    // Non-blocking telemetry
  }
}

export const databaseService = {
  async getDocument<T>(collectionId: string, documentId: string): Promise<T> {
    return await databases.getDocument(DATABASE_ID, collectionId, documentId) as T;
  },

  async listDocuments<T>(collectionId: string, queries: string[] = []): Promise<T[]> {
    const response = await databases.listDocuments(DATABASE_ID, collectionId, queries);
    return response.documents as T[];
  },

  async createDocument<T>(
    collectionId: string,
    data: Record<string, unknown>,
    permissions?: string[],
    documentId: string = 'unique()'
  ): Promise<T> {
    const created = await databases.createDocument(
      DATABASE_ID, collectionId, documentId, data, permissions
    ) as T;
    emitMutationEvent(collectionId, 'create', { ...data, ...(created as Record<string, any>) });
    return created;
  },

  async updateDocument<T>(
    collectionId: string,
    documentId: string,
    data: Record<string, unknown>,
    permissions?: string[]
  ): Promise<T> {
    const updated = await databases.updateDocument(
      DATABASE_ID, collectionId, documentId, data, permissions
    ) as T;
    emitMutationEvent(collectionId, 'update', { ...data, ...(updated as Record<string, any>) }, documentId);
    return updated;
  },

  async deleteDocument(collectionId: string, documentId: string) {
    const res = await databases.deleteDocument(DATABASE_ID, collectionId, documentId);
    emitMutationEvent(collectionId, 'delete', { $id: documentId }, documentId);
    return res;
  },

  async countDocuments(collectionId: string, queries: string[] = []): Promise<number> {
    const response = await databases.listDocuments(
      DATABASE_ID, collectionId, [...queries, Query.limit(1)]
    );
    return response.total;
  },
};


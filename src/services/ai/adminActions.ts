import {
  client,
  isAppwriteConfigured,
  isLocalFallbackActive,
  activateLocalFallback,
} from '../../lib/appwrite';
import { runLocalAdminAction } from '../../lib/localStore';
import { isNetworkError } from '../../lib/isNetworkError';
import { workflowRealtime } from '../realtime/workflowRealtime';
import { Functions } from 'appwrite';

const functions = new Functions(client);

function getServerFunctionId(): string {
  const functionId = (import.meta.env.VITE_APPWRITE_ADMIN_FUNCTION_ID || import.meta.env.VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID || '').trim();
  return functionId;
}

function emitAdminWorkflowEvent(action: string, payload: Record<string, any>, result: unknown) {
  const res = (result && typeof result === 'object' ? result : {}) as Record<string, any>;
  try {
    switch (action) {
      case 'create_managed_profile':
        workflowRealtime.publishEvent({
          type: 'profiles:create',
          collection: 'profiles',
          action: 'create',
          title: `New ${payload.role || 'user'} registered`,
          summary: `${payload.fullName || payload.email} added to ${res.institutionId || res.garageId || 'organization'}`,
          institutionId: res.institutionId,
          departmentId: res.departmentId,
          garageId: res.garageId,
          targetUserId: res.userId,
          documentId: res.$id,
        });
        break;
      case 'change_role':
      case 'assign_user_scope':
      case 'suspend_user':
      case 'activate_user':
        workflowRealtime.publishEvent({
          type: 'profiles:update',
          collection: 'profiles',
          action: 'update',
          title: 'User Access / Role Updated',
          summary: `User ${payload.userId} updated (${action.replace(/_/g, ' ')})`,
          institutionId: payload.institutionId,
          departmentId: payload.departmentId,
          garageId: payload.garageId,
          targetUserId: payload.userId,
        });
        break;
      case 'create_course_material':
        workflowRealtime.publishEvent({
          type: 'course_materials:create',
          collection: 'course_materials',
          action: 'create',
          title: 'New Course Material Uploaded',
          summary: String(payload.title || 'Learning material available'),
          institutionId: res.institutionId,
          documentId: res.$id,
        });
        break;
      case 'approve_application':
      case 'reject_application':
        workflowRealtime.publishEvent({
          type: 'applications:update',
          collection: 'applications',
          action: 'status',
          title: action === 'approve_application' ? 'Application Approved' : 'Application Rejected',
          summary: `Application ${payload.applicationId} marked ${action === 'approve_application' ? 'approved' : 'rejected'}`,
          documentId: payload.applicationId,
        });
        break;
      case 'set_institution_status':
      case 'create_institution':
        workflowRealtime.publishEvent({
          type: 'schools:update',
          collection: payload.type === 'garage' || payload.collectionId === 'garages' ? 'garages' : 'schools',
          action: action === 'create_institution' ? 'create' : 'status',
          title: action === 'create_institution' ? 'New Institution Created' : 'Institution Status Changed',
          summary: String(payload.name || payload.id || 'Institution updated'),
          institutionId: payload.collectionId !== 'garages' ? payload.id || res.$id : undefined,
          garageId: payload.collectionId === 'garages' ? payload.id || res.$id : undefined,
        });
        break;
      case 'record_payment':
        workflowRealtime.publishEvent({
          type: 'payments:create',
          collection: 'payments',
          action: 'create',
          title: 'Subscription Payment Recorded',
          summary: `${payload.institutionName || payload.institutionId} • $${payload.amount || '99.00'}`,
          institutionId: payload.institutionId,
        });
        break;
      case 'enroll_in_course':
        workflowRealtime.publishEvent({
          type: 'enrollments:create',
          collection: 'enrollments',
          action: 'create',
          title: 'Course Enrollment Confirmed',
          summary: `Enrolled in course ${payload.courseId}`,
        });
        break;
      case 'assign_department_head':
        workflowRealtime.publishEvent({
          type: 'departments:update',
          collection: 'departments',
          action: 'update',
          title: 'Department Head Assigned',
          summary: `Department ${payload.departmentId} updated`,
          departmentId: payload.departmentId,
          targetUserId: payload.headId,
        });
        break;
      default:
        break;
    }
  } catch {
    // Non-blocking
  }
}

function classifyError(error: any, statusCode?: number): { message: string; status: number } {
  const rawMessage = error?.message || (typeof error === 'string' ? error : '');
  const code = error?.code ?? error?.status ?? statusCode ?? 0;
  // Log real details for operators; never surface them to users.
  // eslint-disable-next-line no-console
  console.warn('[adminActions] execution warning', { code, status: statusCode, message: rawMessage });

  const msg = rawMessage.toLowerCase();
  if (code === 401 || /unauthorized|authentication required|not allowed/.test(msg)) {
    return { message: 'You are not allowed to perform this action. Please sign in and try again.', status: 401 };
  }
  if (code === 404 || /not found|function.*not.*found|no matching/.test(msg)) {
    return { message: 'The requested service is not available. Please try again later.', status: 404 };
  }
  if (/network|cors|failed to fetch|load failed|typeerror/.test(msg)) {
    return { message: 'Network error. Please check your connection and try again.', status: 0 };
  }
  if (code >= 500 || code === 0) {
    return { message: 'Something went wrong on our side. Please try again later.', status: 500 };
  }
  return { message: 'Something went wrong. Please try again.', status: code || 500 };
}

export async function runAdminAction<T = unknown>(
  action: string,
  payload: Record<string, any> = {}
): Promise<T> {
  const functionId = getServerFunctionId();
  if (!isAppwriteConfigured || isLocalFallbackActive() || !functionId) {
    const localResult = await runLocalAdminAction<T>(action, payload);
    emitAdminWorkflowEvent(action, payload, localResult);
    return localResult;
  }

  let execution: any;
  try {
    execution = await functions.createExecution(
      functionId,
      JSON.stringify({ action, payload })
    );
  } catch (error: any) {
    if (isNetworkError(error)) {
      activateLocalFallback();
      const localResult = await runLocalAdminAction<T>(action, payload);
      emitAdminWorkflowEvent(action, payload, localResult);
      return localResult;
    }
    const { message } = classifyError(error);
    throw new Error(message);
  }

  const statusCode = execution?.responseStatusCode ?? 0;

  const parseBody = () => {
    if (!execution?.responseBody) return null;
    try {
      return JSON.parse(execution.responseBody);
    } catch {
      return null;
    }
  };

  const parsedBody = parseBody();

  if (execution?.status === 'failed' || statusCode >= 400) {
    const { message } = classifyError(new Error(parsedBody?.error || ''), statusCode);
    throw new Error(message);
  }

  if (!execution?.responseBody) {
    throw new Error('Something went wrong. Please try again.');
  }

  if (parsedBody?.error) {
    const { message } = classifyError(new Error(parsedBody.error), statusCode);
    throw new Error(message);
  }

  const dataResult = (
    parsedBody && typeof parsedBody === 'object' && 'data' in parsedBody
      ? (parsedBody as { data: T }).data
      : (parsedBody as T)
  );
  emitAdminWorkflowEvent(action, payload, dataResult);
  return dataResult;
}


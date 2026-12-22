import {
  client,
  isAppwriteConfigured,
  isLocalFallbackActive,
  activateLocalFallback,
} from "../../lib/appwrite";
import { runLocalDiagnostic } from "../../lib/localStore";
import { isNetworkError } from "../../lib/isNetworkError";
import { Functions } from "appwrite";
import { DiagnosticRequest, DiagnosticResponse } from "../../types";

const functions = new Functions(client);

const friendlyErrorMessage = () =>
  "Diagnostic service unavailable. Please try again.";

export function toStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is string => typeof item === "string");
}

function toPossibleCauses(value: unknown): { title: string; description: string; probability: number }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const cause = item as Record<string, unknown>;
      if (typeof cause.title !== "string" || !cause.title.trim()) return null;
      return {
        title: cause.title.trim(),
        description: typeof cause.description === "string" ? cause.description.trim() : "",
        probability: typeof cause.probability === "number" ? Math.min(1, Math.max(0, cause.probability)) : 0.5,
      };
    })
    .filter((item): item is { title: string; description: string; probability: number } => item != null);
}

function toRecommendedChecks(value: unknown): { title: string; description: string; toolsRequired: string[] }[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const check = item as Record<string, unknown>;
      if (typeof check.title !== "string" || !check.title.trim()) return null;
      return {
        title: check.title.trim(),
        description: typeof check.description === "string" ? check.description.trim() : "",
        toolsRequired: toStringArray(check.toolsRequired),
      };
    })
    .filter((item): item is { title: string; description: string; toolsRequired: string[] } => item != null);
}

function parseStructuredDiagnosis(reply: string): DiagnosticResponse | null {
  const cleaned = reply.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();
  if (!cleaned.startsWith("{")) return null;
  try {
    const data = JSON.parse(cleaned);
    if (!data || typeof data !== "object" || typeof data.summary !== "string") return null;
    const confidence = typeof data.confidence === "number" ? Math.min(1, Math.max(0, data.confidence)) : 0.5;
    return {
      summary: data.summary.trim(),
      possibleCauses: toPossibleCauses(data.possibleCauses),
      recommendedChecks: toRecommendedChecks(data.recommendedChecks),
      nextSteps: toStringArray(data.nextSteps),
      safetyNotes: toStringArray(data.safetyNotes),
      confidence,
      disclaimer: typeof data.disclaimer === "string" && data.disclaimer.trim() ? data.disclaimer.trim() : "Diagnostic disclaimer: AI-generated analysis is for informational purposes only.",
    };
  } catch {
    return null;
  }
}

function toDiagnosticResponse(reply: string): DiagnosticResponse {
  const structured = parseStructuredDiagnosis(reply);
  if (structured) return structured;
  return {
    summary: reply,
    possibleCauses: [],
    recommendedChecks: [],
    nextSteps: [],
    safetyNotes: [],
    confidence: 0.5,
    disclaimer: "Diagnostic disclaimer: AI-generated analysis is for informational purposes only.",
  };
}

const MAX_DIAGNOSTIC_PAYLOAD_SIZE = 10 * 1024; // 10KB

function validateDiagnosticRequest(request: DiagnosticRequest): { valid: boolean; error?: string } {
  const payloadString = JSON.stringify(request);
  if (payloadString.length > MAX_DIAGNOSTIC_PAYLOAD_SIZE) {
    return { valid: false, error: 'Request payload exceeds maximum size (10KB).' };
  }

  if (!request.vehicleId || typeof request.vehicleId !== 'string' || request.vehicleId.trim().length === 0) {
    return { valid: false, error: 'vehicleId is required and must be a non-empty string.' };
  }
  if (!request.description || typeof request.description !== 'string' || request.description.trim().length === 0) {
    return { valid: false, error: 'description is required and must be a non-empty string.' };
  }
  if (!Array.isArray(request.symptoms) || request.symptoms.length > 10) {
    return { valid: false, error: 'symptoms must be an array with at most 10 items.' };
  }
  for (const s of request.symptoms) {
    if (typeof s !== 'string' || s.trim().length === 0) {
      return { valid: false, error: 'Each symptom must be a non-empty string.' };
    }
  }
  if (!request.timing || typeof request.timing !== 'string' || request.timing.trim().length === 0) {
    return { valid: false, error: 'timing is required and must be a non-empty string.' };
  }
  if (!Array.isArray(request.warningLights)) {
    return { valid: false, error: 'warningLights must be an array.' };
  }
  for (const wl of request.warningLights) {
    if (typeof wl !== 'string' || wl.trim().length === 0) {
      return { valid: false, error: 'Each warning light must be a non-empty string.' };
    }
  }
  return { valid: true };
}

function classifyExecutionError(error: any, statusCode?: number): { message: string; status: number } {
  const rawMessage = error?.message || (typeof error === 'string' ? error : '');
  const code = error?.code ?? error?.status ?? statusCode ?? 0;
  console.warn('[diagnostics] remote execution warning:', { code, status: statusCode, message: rawMessage });

  const msg = rawMessage.toLowerCase();
  if (code === 401 || /unauthorized|authentication required|not allowed/.test(msg)) {
    return { message: 'You are not allowed to run diagnostics. Please sign in.', status: 401 };
  }
  if (code === 404 || /not found/.test(msg)) {
    return { message: 'The diagnostic service is not available right now.', status: 404 };
  }
  if (/network|cors|failed to fetch|load failed/.test(msg)) {
    return { message: 'Network error. Please check your connection and try again.', status: 0 };
  }
  if (code >= 500 || code === 0) {
    return { message: 'Something went wrong on our side. Please try again later.', status: 500 };
  }
  return { message: 'Something went wrong. Please try again.', status: code || 500 };
}

async function tryServerOrLocalDiagnostic(request: DiagnosticRequest): Promise<DiagnosticResponse> {
  if (typeof fetch === 'function' && typeof window !== 'undefined') {
    try {
      const res = await fetch('/api/ai/diagnose', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      if (res.ok && (res.headers?.get?.('content-type') || '').includes('application/json')) {
        const data = (await res.json()) as Partial<DiagnosticResponse>;
        if (data && typeof data.summary === 'string' && data.summary.trim()) {
          return {
            summary: data.summary.trim(),
            possibleCauses: toPossibleCauses(data.possibleCauses),
            recommendedChecks: toRecommendedChecks(data.recommendedChecks),
            nextSteps: toStringArray(data.nextSteps),
            safetyNotes: toStringArray(data.safetyNotes),
            confidence: typeof data.confidence === 'number' ? Math.min(1, Math.max(0, data.confidence)) : 0.78,
            disclaimer:
              typeof data.disclaimer === 'string' && data.disclaimer.trim()
                ? data.disclaimer.trim()
                : 'Diagnostic disclaimer: AI-generated analysis is for informational purposes only.',
          };
        }
      }
    } catch {
      // Server diagnostic proxy unavailable — fall back cleanly to built-in local diagnostic engine
    }
  }
  return runLocalDiagnostic(request);
}

export const diagnosticService = {
  async analyzeSymptoms(request: DiagnosticRequest): Promise<DiagnosticResponse> {
    const validation = validateDiagnosticRequest(request);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    const functionId =
      (import.meta.env.VITE_APPWRITE_DIAGNOSTIC_FUNCTION_ID as string | undefined)?.trim();
    if (!isAppwriteConfigured || isLocalFallbackActive() || !functionId) {
      return tryServerOrLocalDiagnostic(request);
    }

    try {
      let execution: any;
      try {
        execution = await functions.createExecution(functionId, JSON.stringify({
          vehicleId: request.vehicleId,
          description: request.description,
          symptoms: request.symptoms,
          timing: request.timing,
          warningLights: request.warningLights,
        }));
      } catch (error: any) {
        if (isNetworkError(error)) {
          activateLocalFallback();
          console.warn('[diagnostics] Remote function unreachable; switched to diagnostic fallback.');
          return tryServerOrLocalDiagnostic(request);
        }
        const { message, status } = classifyExecutionError(error);
        if (status === 401) {
          throw new Error(message);
        }
        return tryServerOrLocalDiagnostic(request);
      }

      const reply = execution.responseBody ? execution.responseBody : "";
      const statusCode = execution.responseStatusCode ?? 0;
      if (execution.status === 'failed' || (statusCode > 0 && statusCode >= 400)) {
        if (statusCode === 401) {
          const { message } = classifyExecutionError(new Error(''), statusCode);
          throw new Error(message);
        }
        console.warn('[diagnostics] Remote execution returned non-OK status; using diagnostic fallback:', statusCode);
        return tryServerOrLocalDiagnostic(request);
      }
      try {
        const parsed = JSON.parse(reply);
        if (parsed && typeof parsed === "object" && typeof parsed.summary === "string") {
          return {
            summary: parsed.summary,
            possibleCauses: toPossibleCauses(parsed.possibleCauses),
            recommendedChecks: toRecommendedChecks(parsed.recommendedChecks),
            nextSteps: toStringArray(parsed.nextSteps),
            safetyNotes: toStringArray(parsed.safetyNotes),
            confidence: typeof parsed.confidence === "number" ? Math.min(1, Math.max(0, parsed.confidence)) : 0.5,
            disclaimer: typeof parsed.disclaimer === "string" && parsed.disclaimer.trim() ? parsed.disclaimer.trim() : friendlyErrorMessage(),
          };
        }
        if (parsed && typeof parsed === "object" && typeof parsed.reply === "string") {
          return toDiagnosticResponse(parsed.reply);
        }
      } catch { /* Not JSON — treat as chat-style reply. */ }
      return toDiagnosticResponse(reply);
    } catch (error) {
      if (error instanceof Error && /not allowed/i.test(error.message)) {
        throw error;
      }
      console.warn("[diagnostics] Remote AI service fallback triggered:", error);
      return tryServerOrLocalDiagnostic(request);
    }
  },
};

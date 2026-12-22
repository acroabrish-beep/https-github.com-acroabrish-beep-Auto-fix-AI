import { client, account, isAppwriteConfigured, isLocalFallbackActive } from '../../lib/appwrite';
import { runLocalChatReply } from '../../lib/localStore';
import { Functions } from 'appwrite';
import i18n from '../../lib/i18n';

const functions = new Functions(client);

const CHAT_FUNCTION_ID = (import.meta.env.VITE_APPWRITE_CHAT_FUNCTION_ID as string | undefined)?.trim() || '';

/**
 * Friendly fallback reply shown when the AI provider is unavailable.
 */
const fallbackReply = (_message: string) =>
  i18n.t('dashboard.chat_fallback');

export function parseChatResponse(responseBody?: string | null): string | null {
  if (!responseBody) return null;

  const trimmed = responseBody.trim();
  if (!trimmed) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    if (trimmed.includes('Chat AI is temporarily unavailable')) {
      return null;
    }
    return trimmed;
  }

  if (typeof parsed === 'string') {
    return parsed.trim() || null;
  }

  if (!parsed || typeof parsed !== 'object') {
    return null;
  }

  const data = parsed as Record<string, unknown>;

  const directFields = ['reply', 'response', 'message', 'text', 'answer', 'content', 'output'];
  for (const field of directFields) {
    const value = data[field];
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }

  if (Array.isArray(data.choices)) {
    const content = (data.choices[0] as { message?: { content?: unknown } } | undefined)
      ?.message?.content;
    if (typeof content === 'string' && content.trim()) {
      return content.trim();
    }
  }

  if (data?.fallback && typeof data?.fallback === 'string') {
    return data.fallback;
  }

  return null;
}

export interface ChatUploadedMaterial {
  id?: string;
  title: string;
  courseId?: string;
  workshopTaskId?: string;
  extractedText: string;
}

export interface ChatReplyOptions {
  language?: 'en' | 'am' | 'om' | 'sid';
  mode?: 'teach' | 'socratic' | 'diagnose' | 'quiz' | 'self_study';
  uploadedMaterial?: ChatUploadedMaterial | null;
  strictDocumentOnly?: boolean;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

async function tryServerOrLocalFallback(
  message: string,
  systemPrompt?: string,
  options?: ChatReplyOptions
): Promise<string> {
  const lang = options?.language || (['en', 'am', 'om', 'sid'].includes(i18n.language) ? (i18n.language as 'en' | 'am' | 'om' | 'sid') : 'en');
  if (typeof fetch === 'function' && typeof window !== 'undefined') {
    try {
      const promptHint = systemPrompt && !options?.uploadedMaterial
        ? `${systemPrompt}\n\nStudent question: ${message}`
        : message;
      const response = await fetch('/api/ai/teach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: promptHint.slice(0, 7500),
          language: lang,
          mode: options?.mode || 'teach',
          uploadedMaterial: options?.uploadedMaterial || undefined,
          strictDocumentOnly: options?.strictDocumentOnly ?? Boolean(options?.uploadedMaterial),
          history: options?.history || [],
        }),
      });
      if (response.ok && (response.headers?.get?.('content-type') || '').includes('application/json')) {
        const data = (await response.json()) as { reply?: string };
        if (data.reply?.trim()) {
          return data.reply.trim();
        }
      }
    } catch {
      // Ignore server fallback fetch errors and fall back to built-in offline tutor
    }
  }
  return runLocalChatReply(message, systemPrompt, {
    language: lang,
    mode: options?.mode,
    uploadedMaterial: options?.uploadedMaterial,
    strictDocumentOnly: options?.strictDocumentOnly ?? Boolean(options?.uploadedMaterial),
  });
}

export async function generateChatReply(
  message: string,
  systemPrompt?: string,
  options?: ChatReplyOptions
): Promise<string> {
  const trimmed = message.trim();
  if (!trimmed) {
    return fallbackReply('');
  }
  if (trimmed.length > 4000) {
    return fallbackReply(trimmed.slice(0, 120));
  }

  // When an uploaded instructor PDF/file is active, always route through our document-grounded
  // server/local tutor pipeline so strictDocumentOnly and Amharic translation work reliably.
  if (options?.uploadedMaterial || !isAppwriteConfigured || isLocalFallbackActive() || !CHAT_FUNCTION_ID) {
    return tryServerOrLocalFallback(trimmed, systemPrompt, options);
  }

  // Mint a fresh JWT so the chat-ai function can authenticate the caller
  // regardless of whether Appwrite auto-forwards the `x-appwrite-user-jwt`
  // header. The auth check in the function is preserved — a missing or
  // invalid JWT yields 401, never a bypass.
  let jwt: string | undefined;
  try {
    const jwtRes = await account.createJWT();
    jwt = jwtRes.jwt;
  } catch {
    // User is not authenticated; proceed without a JWT so the function
    // returns 401 or falls back cleanly when offline.
  }

  let execution: any;
  try {
    execution = await functions.createExecution(
      CHAT_FUNCTION_ID,
      JSON.stringify({
        message: trimmed,
        systemPrompt: systemPrompt?.trim() || undefined,
        ...(jwt ? { jwt } : {}),
      })
    );
  } catch (error: any) {
    const msg = String(error?.message || '').toLowerCase();
    if (error?.code === 401 || /unauthorized|authentication/.test(msg)) {
      throw new Error('You are not allowed to use the chat. Please sign in.');
    }
    console.warn('[chat-ai] Remote function unreachable; using built-in tutor fallback:', {
      code: error?.code ?? error?.status,
      message: error?.message || 'Network unavailable',
    });
    return tryServerOrLocalFallback(trimmed, systemPrompt, options);
  }

  const statusCode = execution.responseStatusCode ?? 0;
  const failed = execution.status === 'failed' || (statusCode > 0 && statusCode >= 400);

  if (failed) {
    let serverMessage = '';
    try {
      const parsed = execution.responseBody ? JSON.parse(execution.responseBody) : null;
      serverMessage = parsed?.error || '';
    } catch { /* ignore */ }
    if (statusCode === 401) {
      throw new Error('You are not allowed to use the chat. Please sign in.');
    }
    if (statusCode === 404 || statusCode >= 500) {
      console.warn('[chat-ai] Remote function unavailable; using built-in tutor fallback:', {
        status: statusCode,
      });
      return tryServerOrLocalFallback(trimmed, systemPrompt, options);
    }
    throw new Error(serverMessage || 'Something went wrong. Please try again.');
  }

  if (execution.responseBody) {
    const parsed = parseChatResponse(execution.responseBody);
    if (parsed) {
      return parsed;
    }
  }

  console.warn('[chat-ai] Unexpected response:', execution.status, execution.responseStatusCode);
  return tryServerOrLocalFallback(trimmed, systemPrompt, options);
}

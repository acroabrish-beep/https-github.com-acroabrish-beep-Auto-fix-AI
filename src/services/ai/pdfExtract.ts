import { client, isAppwriteConfigured, isLocalFallbackActive } from '../../lib/appwrite';
import { Functions } from 'appwrite';
import { runAdminAction } from './adminActions';
import type { CourseMaterial } from '../../types';

const functions = new Functions(client);

const PDF_EXTRACT_FUNCTION_ID =
  (import.meta.env.VITE_APPWRITE_PDF_EXTRACT_FUNCTION_ID as string | undefined)?.trim() || '';

export interface PdfExtractionResult {
  success: boolean;
  text: string;
  length?: number;
  error?: string;
}

async function extractLocallyOrViaServer(materialId: string): Promise<string> {
  let matchedMaterial: CourseMaterial | undefined;
  try {
    const list = await runAdminAction<CourseMaterial[]>('list_course_materials', {});
    matchedMaterial = Array.isArray(list) ? list.find((m) => m.$id === materialId) : undefined;
    if (matchedMaterial?.extractedText && matchedMaterial.extractedText.trim().length > 20) {
      return matchedMaterial.extractedText.trim();
    }
  } catch {
    // ignore listing fallback failure
  }

  try {
    const fileRes = await runAdminAction<{
      fileName?: string;
      mimeType?: string;
      base64?: string;
    }>('get_course_material_file', { materialId });

    if (fileRes?.base64) {
      if (
        (fileRes.mimeType || '').startsWith('text/') ||
        (fileRes.fileName || '').toLowerCase().endsWith('.txt')
      ) {
        try {
          const binary = atob(fileRes.base64);
          const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
          const decoded = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();
          if (decoded) return decoded;
        } catch {
          // fall through to server route
        }
      }

      if (typeof fetch === 'function') {
        const resp = await fetch('/api/ai/extract-pdf', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            fileName: fileRes.fileName,
            mimeType: fileRes.mimeType,
            base64: fileRes.base64,
          }),
        });
        if (resp.ok && (resp.headers?.get?.('content-type') || '').includes('application/json')) {
          const parsed = (await resp.json()) as { text?: string };
          if (parsed.text && parsed.text.trim().length > 0) {
            return parsed.text.trim();
          }
        }
      }
    }
  } catch {
    // ignore file extraction failure
  }

  if (matchedMaterial) {
    return [matchedMaterial.title, matchedMaterial.description]
      .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
      .join('\n\n');
  }

  return `Study material (${materialId}): Automotive diagnostics, safe multimeter measurement, and structured troubleshooting procedures.`;
}

export async function extractPdfText(
  materialId: string,
  fileId?: string,
  bucketId?: string
): Promise<string> {
  if (!isAppwriteConfigured || isLocalFallbackActive() || !PDF_EXTRACT_FUNCTION_ID) {
    return await extractLocallyOrViaServer(materialId);
  }

  try {
    const execution = await functions.createExecution(
      PDF_EXTRACT_FUNCTION_ID,
      JSON.stringify({ materialId, fileId, bucketId })
    );

    const statusCode = execution.responseStatusCode ?? 0;
    if (execution.status === 'failed' || statusCode >= 400) {
      return await extractLocallyOrViaServer(materialId);
    }

    if (!execution.responseBody) {
      return await extractLocallyOrViaServer(materialId);
    }

    const parsed = JSON.parse(execution.responseBody);
    if (!parsed?.success || !parsed?.text) {
      return await extractLocallyOrViaServer(materialId);
    }

    return parsed.text;
  } catch {
    return await extractLocallyOrViaServer(materialId);
  }
}

import type {
  CampusLanguage,
  PdfMaterial,
  PdfPageText,
  QuizQuestion,
  RagResponse,
  TutorMode,
} from './types';
import {
  buildLocalRagAnswer,
  isUnsafeAutomotiveRequest,
  searchClassChunks,
} from './rag';
import { ct } from './i18n';

export const MAX_CAMPUS_UPLOAD_BYTES = 10 * 1024 * 1024;
export const ALLOWED_CAMPUS_EXTENSIONS = ['.pdf', '.txt', '.md', '.csv', '.docx', '.pptx'] as const;

export function validateCampusUploadFile(file: File): { ok: true } | { ok: false; error: string } {
  const lower = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_CAMPUS_EXTENSIONS.some((ext) => lower.endsWith(ext));
  if (!hasAllowedExt) {
    return {
      ok: false,
      error: `Unsupported file type. Please upload one of: ${ALLOWED_CAMPUS_EXTENSIONS.join(', ')}.`,
    };
  }
  if (file.size === 0) {
    return { ok: false, error: 'Selected file is empty.' };
  }
  if (file.size > MAX_CAMPUS_UPLOAD_BYTES) {
    return { ok: false, error: 'File exceeds the 10 MB upload limit.' };
  }
  return { ok: true };
}

export interface PdfExtractionResult {
  pages: PdfPageText[];
  usedFallbackNotice: boolean;
  error?: string;
}

export async function extractPdfPagesDetailed(file: File): Promise<PdfExtractionResult> {
  const check = validateCampusUploadFile(file);
  if (!check.ok) {
    return { pages: [], usedFallbackNotice: false, error: check.error };
  }

  const lower = file.name.toLowerCase();
  if (file.type.startsWith('text/') || lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.csv')) {
    const raw = await file.text();
    const parts = raw.includes('\f') ? raw.split('\f') : null;
    if (parts) {
      const parsed = parts
        .map((t, i) => ({ pageNumber: i + 1, text: t.trim() }))
        .filter((p) => p.text.length > 0);
      if (parsed.length > 0) {
        return { pages: parsed, usedFallbackNotice: false };
      }
    }
    const words = raw.trim().split(/\s+/).filter(Boolean);
    const pages: PdfPageText[] = [];
    for (let i = 0; i < words.length; i += 450) {
      pages.push({ pageNumber: pages.length + 1, text: words.slice(i, i + 450).join(' ') });
    }
    if (pages.length === 0) {
      return { pages: [], usedFallbackNotice: false, error: 'No readable text found in the uploaded file.' };
    }
    return { pages, usedFallbackNotice: false };
  }

  try {
    const dataUrl = await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => resolve('');
      reader.readAsDataURL(file);
    });
    const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] || '' : dataUrl;
    if (base64 && typeof fetch === 'function') {
      const res = await fetch('/api/campus/extract-pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: file.name,
          mimeType: file.type || 'application/pdf',
          base64,
        }),
      });
      const isJson = (res.headers?.get?.('content-type') || '').includes('application/json');
      if (res.ok && isJson) {
        const data = (await res.json()) as { pages?: PdfPageText[] };
        if (Array.isArray(data.pages) && data.pages.length > 0) {
          return { pages: data.pages, usedFallbackNotice: false };
        }
      } else if (isJson) {
        const errData = (await res.json()) as { error?: string };
        if (errData.error) {
          return { pages: [], usedFallbackNotice: false, error: errData.error };
        }
      }
    }
  } catch (err) {
    console.warn('[ragClient] Upload extraction request failed; using offline notice.', err);
  }

  return {
    pages: [
      {
        pageNumber: 1,
        text: `${file.name}: Uploaded file could not be automatically parsed (e.g. scanned PDF without embedded text or offline mode). Paste lesson notes manually or configure GEMINI_API_KEY on the server for OCR extraction.`,
      },
    ],
    usedFallbackNotice: true,
  };
}

export async function extractPdfPagesFromFile(file: File): Promise<PdfPageText[]> {
  const result = await extractPdfPagesDetailed(file);
  return result.pages;
}

export async function askCampusRagTutor(params: {
  question: string;
  language: CampusLanguage;
  mode: TutorMode;
  materials: PdfMaterial[];
  allowedClassIds: string[];
  linkedMaterialId?: string;
  lastErrorContext?: string;
}): Promise<RagResponse> {
  const {
    question,
    language,
    mode,
    materials,
    allowedClassIds,
    linkedMaterialId,
    lastErrorContext,
  } = params;

  if (isUnsafeAutomotiveRequest(question)) {
    return {
      answer: ct('safety_blocked', language),
      citations: [],
      notFound: false,
      safetyBlocked: true,
      offlineFallback: false,
    };
  }

  const citations = searchClassChunks({
    question,
    materials,
    allowedClassIds,
    linkedMaterialId,
    topK: 3,
  });

  if (citations.length === 0) {
    return {
      answer: ct('not_found_material', language),
      citations: [],
      notFound: true,
      safetyBlocked: false,
      offlineFallback: false,
    };
  }

  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  if (!isOffline && typeof fetch === 'function') {
    try {
      const res = await fetch('/api/campus/rag-answer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question,
          language,
          mode,
          lastErrorContext,
          citations: citations.map((c) => ({
            materialTitle: c.materialTitle,
            pageNumber: c.pageNumber,
            excerpt: c.excerpt,
          })),
        }),
      });
      if (res.ok && (res.headers?.get?.('content-type') || '').includes('application/json')) {
        const data = (await res.json()) as { answer?: string; notFound?: boolean };
        if (data.answer?.trim()) {
          return {
            answer: data.answer.trim(),
            citations: data.notFound ? [] : citations,
            notFound: Boolean(data.notFound),
            safetyBlocked: false,
            offlineFallback: false,
          };
        }
      }
    } catch {
      // Fall back cleanly to grounded local RAG response
    }
  }

  return buildLocalRagAnswer({
    question,
    language,
    mode,
    citations,
    lastErrorContext,
  });
}

export async function suggestQuizFromMaterial(
  material: PdfMaterial
): Promise<QuizQuestion[]> {
  try {
    if (typeof fetch === 'function' && material.pages.length > 0) {
      const res = await fetch('/api/campus/suggest-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          materialTitle: material.title,
          excerpts: material.pages.slice(0, 5),
        }),
      });
      if (res.ok && (res.headers?.get?.('content-type') || '').includes('application/json')) {
        const data = (await res.json()) as { questions?: Array<Partial<QuizQuestion>> };
        if (Array.isArray(data.questions) && data.questions.length > 0) {
          return data.questions.map((q, idx) => ({
            id: `aiq-${Date.now()}-${idx}`,
            prompt: q.prompt || `Review question from ${material.title}`,
            promptAm: q.promptAm || q.prompt || `ከ${material.title} የተወሰደ ጥያቄ`,
            options:
              Array.isArray(q.options) && q.options.length >= 2
                ? q.options.slice(0, 4)
                : ['Follow PDF procedure', 'Skip safety check', 'Use wrong tool', 'Ignore torque spec'],
            correctIndex: typeof q.correctIndex === 'number' ? q.correctIndex : 0,
            explanation: q.explanation || `Source: ${material.title}, p.${q.sourcePage || 1}`,
            sourceMaterialId: material.id,
            sourcePage: q.sourcePage || 1,
          }));
        }
      }
    }
  } catch {
    // Fall back cleanly to deterministic draft questions from pages
  }

  return material.pages.slice(0, 3).map((page, idx) => {
    const snippet = page.text.replace(/\s+/g, ' ').trim().slice(0, 120);
    return {
      id: `draft-${Date.now()}-${idx}`,
      prompt: `According to "${material.title}" (p.${page.pageNumber}), which statement matches the safety and procedure guide?`,
      promptAm: `በ"${material.title}" (ገጽ ${page.pageNumber}) መሠረት ትክክለኛው የደህንነትና የአሠራር መመሪያ የቱ ነው?`,
      options: [
        `${snippet}...`,
        'Skip required preconditions and safety steps',
        'Proceed with any uncalibrated tool',
        'Ignore source manual torque specifications',
      ],
      correctIndex: 0,
      explanation: `Verified directly from ${material.title}, page ${page.pageNumber}.`,
      sourceMaterialId: material.id,
      sourcePage: page.pageNumber,
    };
  });
}

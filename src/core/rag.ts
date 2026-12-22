import type {
  CampusLanguage,
  PdfChunk,
  PdfMaterial,
  PdfPageText,
  RagCitation,
  RagResponse,
  TutorMode,
} from './types';
import { ct } from './i18n';

const EMBED_DIM = 96;

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were',
  'what', 'when', 'where', 'which', 'how', 'why', 'who', 'can', 'does', 'into',
  'have', 'has', 'had', 'about', 'your', 'you', 'our', 'not', 'but', 'all', 'use',
  'explain', 'tell', 'please', 'show', 'give', 'more', 'need', 'want', 'using',
]);

export function tokenizeForRag(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s._-]/gu, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function hashToken(str: string, seed: number): number {
  let h = 2166136261 ^ seed;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/**
 * Deterministic normalized embedding vector (96-dim hashed unigrams + bigrams)
 * works instantaneously offline AND in-browser with zero external embedding keys.
 */
export function embedText(text: string): number[] {
  const vec = new Array<number>(EMBED_DIM).fill(0);
  const tokens = tokenizeForRag(text);
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const idx = hashToken(tok, 17) % EMBED_DIM;
    const sign = hashToken(tok, 31) % 2 === 0 ? 1 : -1;
    vec[idx] += sign;
    if (i < tokens.length - 1) {
      const bi = `${tok}_${tokens[i + 1]}`;
      const bIdx = hashToken(bi, 53) % EMBED_DIM;
      vec[bIdx] += 0.6;
    }
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0));
  if (norm > 0) {
    for (let i = 0; i < vec.length; i++) vec[i] /= norm;
  }
  return vec;
}

export function cosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  let dot = 0;
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

/**
 * Splits page-indexed text into ~targetWords word chunks while keeping exact page numbers.
 */
export function splitPagesIntoChunks(params: {
  materialId: string;
  materialTitle: string;
  classId: string;
  pages: PdfPageText[];
  targetWords?: number;
}): PdfChunk[] {
  const { materialId, materialTitle, classId, pages, targetWords = 500 } = params;
  const chunks: PdfChunk[] = [];
  let idx = 0;

  for (const page of pages) {
    const clean = page.text.replace(/\s+/g, ' ').trim();
    if (!clean) continue;
    const words = clean.split(' ');
    for (let start = 0; start < words.length; start += targetWords) {
      const slice = words.slice(start, start + targetWords).join(' ').trim();
      if (!slice) continue;
      chunks.push({
        id: `${materialId}-p${page.pageNumber}-c${idx}`,
        materialId,
        materialTitle,
        classId,
        pageNumber: page.pageNumber,
        chunkIndex: idx,
        text: slice,
        embedding: embedText(slice),
      });
      idx += 1;
    }
  }
  return chunks;
}

/**
 * Strictly blocks unsafe high-voltage, unsupported jack, or open fuel/ignition instructions.
 */
export function isUnsafeAutomotiveRequest(question: string): boolean {
  const q = question.toLowerCase();
  const unsafePatterns = [
    /bypass.*(safety|fuse|interlock|ground|stand)/i,
    /(work|crawl|go).*under.*(car|vehicle).*(without|no).*(jack stand|stand)/i,
    /jack only|only a jack|skip.*jack stand/i,
    /touch.*(high voltage|hv|orange cable|hybrid battery).*(bare|live|without gloves|no gloves)/i,
    /test.*fuel.*(lighter|match|flame|spark|smoke)/i,
    /disable.*airbag.*while|short.*battery.*directly|bridge.*high voltage/i,
  ];
  return unsafePatterns.some((rx) => rx.test(q));
}

/**
 * Hybrid lexical + vector cosine retrieval strictly scoped to allowed classIds.
 */
export function searchClassChunks(params: {
  question: string;
  materials: PdfMaterial[];
  allowedClassIds: string[];
  linkedMaterialId?: string;
  topK?: number;
}): RagCitation[] {
  const { question, materials, allowedClassIds, linkedMaterialId, topK = 3 } = params;
  const qTokens = tokenizeForRag(question);
  if (qTokens.length === 0) return [];
  const qVec = embedText(question);

  const allowedSet = new Set(allowedClassIds);
  const scopedMaterials = materials.filter((m) => allowedSet.has(m.classId));

  const scored: RagCitation[] = [];
  for (const mat of scopedMaterials) {
    for (const chunk of mat.chunks) {
      const cTextLower = chunk.text.toLowerCase();
      let lexicalHits = 0;
      for (const tok of qTokens) {
        if (cTextLower.includes(tok)) lexicalHits += 1;
      }
      const lexicalScore = lexicalHits / qTokens.length;
      const vecScore = Math.max(0, cosineSimilarity(qVec, chunk.embedding));
      const linkedBonus = linkedMaterialId && mat.id === linkedMaterialId ? 0.14 : 0;

      // Require real lexical overlap so unrelated questions honestly return notFound
      if (lexicalHits === 0) continue;

      const combined = lexicalScore * 0.68 + vecScore * 0.32 + linkedBonus;
      if (combined < 0.28) continue;

      scored.push({
        materialId: mat.id,
        materialTitle: mat.title,
        pageNumber: chunk.pageNumber,
        excerpt: chunk.text.slice(0, 320),
        score: Number(combined.toFixed(3)),
      });
    }
  }

  return scored.sort((a, b) => b.score - a.score).slice(0, topK);
}

/**
 * Offline/fallback grounded RAG answer builder strictly citing PDF title and page.
 */
export function buildLocalRagAnswer(params: {
  question: string;
  language: CampusLanguage;
  mode: TutorMode;
  citations: RagCitation[];
  lastErrorContext?: string;
}): RagResponse {
  const { question, language, mode, citations, lastErrorContext } = params;

  if (isUnsafeAutomotiveRequest(question)) {
    return {
      answer: ct('safety_blocked', language),
      citations: [],
      notFound: false,
      safetyBlocked: true,
      offlineFallback: true,
    };
  }

  if (citations.length === 0) {
    return {
      answer: ct('not_found_material', language),
      citations: [],
      notFound: true,
      safetyBlocked: false,
      offlineFallback: true,
    };
  }

  const top = citations[0];
  const citeList = citations
    .map((c) => `[${c.materialTitle}, p.${c.pageNumber}]`)
    .join(', ');

  if (mode === 'quiz') {
    const answer =
      language === 'am'
        ? `የፈተና ጥያቄ (ከ ${citeList})፦\nበ"${top.materialTitle}" ገጽ ${top.pageNumber} መሠረት: "${top.excerpt.slice(0, 170)}..."\n\nጥያቄ፦ ከላይ በተጠቀሰው መመሪያ መሠረት ዋናው የቴክኒክ መስፈርት ወይም የደህንነት እርምጃ (Safety Step) ምንድነው?`
        : `Quiz Question (Source: ${citeList}):\nBased on "${top.materialTitle}" page ${top.pageNumber}: "${top.excerpt.slice(0, 190)}..."\n\nQuestion: What is the key procedure, tool, or safety rule stated in this section?`;
    return { answer, citations, notFound: false, safetyBlocked: false, offlineFallback: true };
  }

  if (mode === 'why_wrong') {
    const errNote = lastErrorContext ? ` (${lastErrorContext})` : '';
    const answer =
      language === 'am'
        ? `የስህተት ማብራሪያ${errNote} (ምንጭ: ${citeList})፦\nበትምህርቱ ሰነድ ገጽ ${top.pageNumber} ላይ እንደተገለጸው፦ ${top.excerpt.slice(0, 260)}። እባክዎ ትክክለኛውን መሳሪያ (Tool) እና የደህንነት ቅደም ተከተል (Precondition) ያረጋግጡ።`
        : `Why that action was wrong${errNote} (Source: ${citeList}):\nAccording to page ${top.pageNumber} of "${top.materialTitle}", ${top.excerpt.slice(0, 280)}. Double-check the required tool and precondition before retrying.`;
    return { answer, citations, notFound: false, safetyBlocked: false, offlineFallback: true };
  }

  if (mode === 'guide') {
    const answer =
      language === 'am'
        ? `ደረጃ በደረጃ መመሪያ (Step-by-Step Guide) — ምንጭ: ${citeList}፦\n1. ከመጀመርዎ በፊት የደህንነት እርምጃ (Safety Precondition) ያጠናቅቁ።\n2. በ"${top.materialTitle}" ገጽ ${top.pageNumber} መሠረት፦ ${top.excerpt.slice(0, 260)}\n3. ትክክለኛውን መሳሪያ መርጠው ክፍሉን ይንኩ።`
        : `Step-by-Step Guide (Source: ${citeList}):\n1. Complete the required safety precondition first.\n2. Per "${top.materialTitle}" (p.${top.pageNumber}): ${top.excerpt.slice(0, 280)}\n3. Select the required tool and click the target part on the 3D car.`;
    return { answer, citations, notFound: false, safetyBlocked: false, offlineFallback: true };
  }

  const answer =
    language === 'am'
      ? `ከክፍልዎ የትምህርት ሰነድ የተወሰደ መልስ (Source: ${citeList})፦\n• ዋና ሃሳብ (Key Excerpt): ${top.excerpt}\n\nማሳሰቢያ: ይህ መልስ የተሰጠው ከተጫነው ፋይል ብቻ ነው (${citeList})። ቴክኒካል ቃላት በእንግሊዝኛ ቅንፍ ውስጥ ተጠብቀዋል።`
      : `Answer strictly from your class PDF (${citeList}):\n• ${top.excerpt}\n\nSource cited: ${citeList}.`;

  return { answer, citations, notFound: false, safetyBlocked: false, offlineFallback: true };
}

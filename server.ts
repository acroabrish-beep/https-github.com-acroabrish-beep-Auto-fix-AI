import express from 'express';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;
const isProd = process.env.NODE_ENV === 'production';

export interface ServerWorkflowEvent {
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

interface ClientScope {
  userId?: string;
  role?: string;
  name?: string;
  institutionId?: string;
  departmentId?: string;
  garageId?: string;
}

const MAX_WORKFLOW_EVENTS = 250;
const workflowEvents: ServerWorkflowEvent[] = [];
const seenEventIds = new Set<string>();

function sanitizeStr(val: unknown, maxLen = 180): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB
const ALLOWED_UPLOAD_EXTENSIONS = new Set(['.pdf', '.txt', '.md', '.csv', '.docx', '.pptx']);
const ALLOWED_UPLOAD_MIMES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/octet-stream',
]);

function validateUploadInput(params: {
  fileName: string;
  mimeType: string;
  cleanBase64: string;
  allowedExtensions?: Set<string>;
}): { ok: true; buffer: Buffer; normalizedBase64: string; ext: string } | { ok: false; status: number; error: string } {
  const safeName = path.basename(params.fileName || '');
  const ext = path.extname(safeName).toLowerCase();
  const allowed = params.allowedExtensions ?? ALLOWED_UPLOAD_EXTENSIONS;

  if (!ext || !allowed.has(ext)) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported file type. Allowed formats: ${Array.from(allowed).join(', ')}.`,
    };
  }

  const mime = params.mimeType.split(';')[0].trim().toLowerCase();
  if (mime && !mime.startsWith('text/') && !ALLOWED_UPLOAD_MIMES.has(mime)) {
    return {
      ok: false,
      status: 400,
      error: `Unsupported MIME type "${mime}". Please upload a valid course document.`,
    };
  }

  const normalizedBase64 = params.cleanBase64.replace(/\s+/g, '');
  if (!normalizedBase64 || normalizedBase64.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(normalizedBase64)) {
    return { ok: false, status: 400, error: 'Invalid base64 file payload.' };
  }

  const approxBytes = Math.floor((normalizedBase64.length * 3) / 4);
  if (approxBytes > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Uploaded file exceeds the 10 MB size limit.',
    };
  }

  const buffer = Buffer.from(normalizedBase64, 'base64');
  if (buffer.length === 0) {
    return { ok: false, status: 400, error: 'Uploaded file is empty.' };
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Uploaded file exceeds the 10 MB size limit.',
    };
  }

  return { ok: true, buffer, normalizedBase64, ext };
}

function normalizeWorkflowEvent(raw: unknown): ServerWorkflowEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const id = sanitizeStr(obj.id, 120) || `evt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const collection = sanitizeStr(obj.collection, 64) || 'workflow';
  const rawAction = sanitizeStr(obj.action, 24);
  const action: ServerWorkflowEvent['action'] =
    rawAction === 'create' || rawAction === 'update' || rawAction === 'delete' || rawAction === 'status'
      ? rawAction
      : 'update';
  const title = sanitizeStr(obj.title, 160);
  const summary = sanitizeStr(obj.summary, 320);
  if (!title && !summary) return null;

  return {
    id,
    type: sanitizeStr(obj.type, 80) || `${collection}:${action}`,
    collection,
    action,
    title: title || `${collection} updated`,
    summary,
    actorId: sanitizeStr(obj.actorId, 80) || undefined,
    actorRole: sanitizeStr(obj.actorRole, 40) || undefined,
    actorName: sanitizeStr(obj.actorName, 80) || undefined,
    institutionId: sanitizeStr(obj.institutionId, 80) || undefined,
    departmentId: sanitizeStr(obj.departmentId, 80) || undefined,
    garageId: sanitizeStr(obj.garageId, 80) || undefined,
    targetUserId: sanitizeStr(obj.targetUserId, 80) || undefined,
    documentId: sanitizeStr(obj.documentId, 80) || undefined,
    timestamp: sanitizeStr(obj.timestamp, 40) || new Date().toISOString(),
  };
}

function recordWorkflowEvent(event: ServerWorkflowEvent): boolean {
  if (seenEventIds.has(event.id)) {
    return false;
  }
  seenEventIds.add(event.id);
  workflowEvents.unshift(event);
  if (workflowEvents.length > MAX_WORKFLOW_EVENTS) {
    const removed = workflowEvents.pop();
    if (removed) seenEventIds.delete(removed.id);
  }
  return true;
}

function eventMatchesScope(event: ServerWorkflowEvent, scope: ClientScope): boolean {
  const role = scope.role || '';
  if (!role || role === 'global_admin') return true;
  if (scope.userId && (event.targetUserId === scope.userId || event.actorId === scope.userId)) return true;

  if (role === 'garage_admin' || role === 'mechanic') {
    if (scope.garageId && event.garageId) {
      return event.garageId === scope.garageId;
    }
    return event.collection === 'service_requests' || event.collection === 'garages' || event.collection === 'profiles';
  }

  if (role === 'tvet_admin' || role === 'department_admin' || role === 'instructor' || role === 'student') {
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

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function decodePdfLiteralString(raw: string): string {
  let out = '';
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = raw[++i];
    if (next === undefined) break;
    if (next === 'n') out += '\n';
    else if (next === 'r') out += '\r';
    else if (next === 't') out += '\t';
    else if (next === 'b') out += '\b';
    else if (next === 'f') out += '\f';
    else if (next === '(' || next === ')' || next === '\\') out += next;
    else if (/[0-7]/.test(next)) {
      let oct = next;
      if (i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
      if (i + 1 < raw.length && /[0-7]/.test(raw[i + 1])) oct += raw[++i];
      const code = parseInt(oct, 8);
      if (code >= 32) out += String.fromCharCode(code);
    } else {
      out += next;
    }
  }
  return out;
}

function extractTextFromPdfContentStream(content: string): string {
  const chunks: string[] = [];
  const btBlocks = content.match(/BT[\s\S]*?ET/g) || [];
  const targets = btBlocks.length > 0 ? btBlocks : [content];

  for (const block of targets) {
    // Match TJ array operators and single Tj / ' / " literal strings
    const literals = block.match(/\((?:\\.|[^\\()])*\)/g) || [];
    const lineParts: string[] = [];
    for (const lit of literals) {
      const inner = lit.slice(1, -1);
      const decoded = decodePdfLiteralString(inner)
        .replace(/[^\x09\x0A\x0D\x20-\x7E\u1200-\u137F]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      if (decoded.length > 0) {
        lineParts.push(decoded);
      }
    }
    if (lineParts.length > 0) {
      chunks.push(lineParts.join(' '));
    }
  }

  return chunks.join('\n').trim();
}

function extractTextFromPdfBuffer(buffer: Buffer): string {
  const rawLatin1 = buffer.toString('latin1');
  const extractedSegments: string[] = [];

  // 1. Decompress /FlateDecode PDF streams and parse BT..ET text blocks
  let searchPos = 0;
  while (searchPos < buffer.length) {
    const streamIdx = buffer.indexOf('stream', searchPos, 'latin1');
    if (streamIdx === -1) break;
    let dataStart = streamIdx + 6;
    if (buffer[dataStart] === 0x0d && buffer[dataStart + 1] === 0x0a) dataStart += 2;
    else if (buffer[dataStart] === 0x0a || buffer[dataStart] === 0x0d) dataStart += 1;

    const endStreamIdx = buffer.indexOf('endstream', dataStart, 'latin1');
    if (endStreamIdx === -1) break;

    const slice = buffer.subarray(dataStart, endStreamIdx);
    let decompressedText = '';
    try {
      const inflated = zlib.inflateSync(slice);
      decompressedText = inflated.toString('latin1');
    } catch {
      try {
        const rawInflated = zlib.inflateRawSync(slice);
        decompressedText = rawInflated.toString('latin1');
      } catch {
        // Uncompressed or non-flate stream
        decompressedText = slice.toString('latin1');
      }
    }

    if (decompressedText.includes('BT') || decompressedText.includes('Tj') || decompressedText.includes('TJ')) {
      const txt = extractTextFromPdfContentStream(decompressedText);
      if (txt) extractedSegments.push(txt);
    }

    searchPos = endStreamIdx + 9;
  }

  // 2. Fallback: scan uncompressed raw PDF content if compressed stream yielded nothing
  if (extractedSegments.length === 0) {
    const rawBt = extractTextFromPdfContentStream(rawLatin1);
    if (rawBt) extractedSegments.push(rawBt);
  }

  const combined = extractedSegments
    .join('\n\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  return combined.slice(0, 40000);
}

function extractTextFromDocxBuffer(buffer: Buffer): string {
  // Scan ZIP local file entries for word/document.xml
  let offset = 0;
  while (offset + 30 < buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x04034b50) {
      offset += 1;
      continue;
    }
    const compressionMethod = buffer.readUInt16LE(offset + 8);
    const compressedSize = buffer.readUInt32LE(offset + 18);
    const fileNameLen = buffer.readUInt16LE(offset + 26);
    const extraLen = buffer.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const fileName = buffer.subarray(nameStart, nameStart + fileNameLen).toString('utf8');
    const dataStart = nameStart + fileNameLen + extraLen;
    const dataEnd = compressedSize > 0 ? dataStart + compressedSize : buffer.indexOf(Buffer.from([0x50, 0x4b, 0x03, 0x04]), dataStart);
    const payload = buffer.subarray(dataStart, dataEnd > dataStart ? dataEnd : buffer.length);

    if (fileName === 'word/document.xml' || fileName.startsWith('ppt/slides/slide')) {
      try {
        const xmlBuf = compressionMethod === 8 ? zlib.inflateRawSync(payload) : payload;
        const xmlStr = xmlBuf.toString('utf8');
        const text = xmlStr
          .replace(/<\/w:p>|<\/a:p>/g, '\n')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&amp;/g, '&')
          .replace(/&lt;/g, '<')
          .replace(/&gt;/g, '>')
          .replace(/&quot;/g, '"')
          .replace(/\s+\n/g, '\n')
          .replace(/[ \t]{2,}/g, ' ')
          .trim();
        if (text) return text.slice(0, 40000);
      } catch {
        // continue scanning
      }
    }
    offset = dataEnd > dataStart ? dataEnd : offset + 4;
  }
  return '';
}

interface TutorUploadedMaterial {
  id?: string;
  title: string;
  courseId?: string;
  workshopTaskId?: string;
  extractedText: string;
}

interface TutorRequestBody {
  question?: string;
  mode?: 'teach' | 'socratic' | 'diagnose' | 'quiz' | 'self_study';
  language?: 'en' | 'am' | 'om' | 'sid';
  uploadedMaterial?: TutorUploadedMaterial | null;
  strictDocumentOnly?: boolean;
  selectedComponent?: {
    id: string;
    name: string;
    system: string;
    functionSummary: string;
    torqueSpec?: string;
    removed?: boolean;
  } | null;
  activeTask?: {
    id: string;
    title: string;
    currentStepIndex: number;
    totalSteps: number;
    currentStepTitle?: string;
    currentStepInstruction?: string;
    requiredTool?: string;
  } | null;
  activeTool?: string;
  lastMeasurement?: {
    toolId: string;
    componentName: string;
    modeLabel: string;
    value: string;
    unit: string;
    specRange: string;
    status: string;
  } | null;
  telemetry?: {
    rpm: number;
    coolantTemp: number;
    batteryVoltage: number;
    oilPressurePsi: number;
    fuelLevel: number;
    dtcCodes: string[];
    faultScenario: string;
    engineRunning: boolean;
    liftRaised: boolean;
    hoodOpen: boolean;
  };
  circuit?: {
    keyState: string;
    batteryTerminalVoltageV: number;
    systemBusVoltageV: number;
    alternatorOutputV: number;
    alternatorCurrentA: number;
    alternatorRippleMv: number;
    batteryCurrentA: number;
    starterCurrentA: number;
    chassisGroundOffsetV: number;
    mainFuseIntact: boolean;
    fusibleLinkIntact: boolean;
    crankOutcome: string;
    hasActiveElectricalFault: boolean;
  } | null;
  mechanical?: {
    oilLevelLiters: number;
    oilDrained: boolean;
    oilClean: boolean;
    oilFilterNew: boolean;
    oilPressurePsi: number;
    coolantLevelPct: number;
    coolantTempC: number;
    coolingPressureBar: number;
    thermostatFaulty: boolean;
    sparkPlugGapMm: number;
    ignitionCoilPrimaryOhm: number;
    brakePadThicknessMm: number;
    airFilterFlowPct: number;
  } | null;
  challengeMode?: boolean;
  mistakes?: number;
  recentMistakes?: Array<{ stepTitle: string; componentId: string; toolId: string; reason: string }>;
  stepFeedback?: { ok: boolean; message: string } | null;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  am: 'Amharic (አማርኛ — translate explanations clearly into natural Amharic while keeping standard automotive technical terms in English in parentheses)',
  om: 'Afaan Oromo (keep standard automotive technical terms in English in parentheses)',
  sid: 'Sidaamu Afoo (keep standard automotive technical terms in English in parentheses)',
};

function buildTutorSystemInstruction(body: TutorRequestBody): string {
  const lang = LANGUAGE_NAMES[body.language || 'en'] || 'English';
  const mode = body.mode || 'teach';

  const modeDirective =
    mode === 'socratic'
      ? 'Act as a Socratic TVET workshop coach. Guide the student with short probing questions rather than giving away the answer immediately, and praise correct reasoning.'
      : mode === 'diagnose'
        ? 'Walk the student through systematic root-cause automotive fault diagnosis using the simulated telemetry, OBD-II codes, and multimeter/tool workflow.'
        : mode === 'quiz'
          ? 'Generate one crisp, practical workshop knowledge-check question based on the selected course material, component, or active procedure, and evaluate student answers clearly.'
          : mode === 'self_study'
            ? 'Provide a structured self-study mini-lesson (1. Key Concept, 2. How It Works, 3. Practical Workshop Application & Safety, 4. Check Question) so the student can learn independently.'
            : 'Explain clearly, step-by-step, like a friendly master automotive TVET instructor standing beside the student at a workshop bay.';

  const contextLines = [
    `Teaching Language: ${lang}. You MUST respond in ${lang}, even if the uploaded course document is written in English or another language.`,
    `Pedagogical Mode: ${modeDirective}`,
    'Safety Rule: Remind students of workshop safety (jack stands, negative battery terminal first, hot coolant hazard, torque specs) when relevant. Clearly note that simulated readings are educational training values.',
    'Format: Keep responses concise (3-6 short bullets or numbered steps) and always end with one actionable next step in the 3D workshop or one short check question.',
  ];

  if (body.uploadedMaterial?.extractedText) {
    const excerpt = body.uploadedMaterial.extractedText.trim().slice(0, 18000);
    contextLines.push(
      `UPLOADED INSTRUCTOR COURSE DOCUMENT ("${body.uploadedMaterial.title}"):\n"""\n${excerpt}\n"""`
    );
    if (body.strictDocumentOnly !== false) {
      contextLines.push(
        'STRICT DOCUMENT GROUNDING RULE: Base your teaching, explanations, summaries, and workshop step mapping strictly on the UPLOADED INSTRUCTOR COURSE DOCUMENT above (and the student’s active 3D workshop telemetry/steps if practicing it in the 3D bay). Do NOT invent outside textbook facts that contradict or are absent from the uploaded file. If the student asks about a topic not covered in the uploaded document, politely state in the Teaching Language that it is not covered in the uploaded course file and offer to explain what is in the document instead.'
      );
    }
  }

  if (body.selectedComponent) {
    contextLines.push(
      `Selected 3D Component: ${body.selectedComponent.name} (${body.selectedComponent.system}) — ${body.selectedComponent.functionSummary}` +
        (body.selectedComponent.torqueSpec ? ` | Torque spec: ${body.selectedComponent.torqueSpec}` : '') +
        (body.selectedComponent.removed ? ' | Currently DISMANTLED/REMOVED from vehicle.' : ' | Currently INSTALLED.')
    );
  }

  if (body.activeTask) {
    contextLines.push(
      `Active Practical Task: "${body.activeTask.title}" (Step ${body.activeTask.currentStepIndex + 1} of ${body.activeTask.totalSteps}: ${body.activeTask.currentStepTitle || ''}). Instruction: ${body.activeTask.currentStepInstruction || ''}. Required tool: ${body.activeTask.requiredTool || 'N/A'}.`
    );
  }

  if (body.activeTool) {
    contextLines.push(`Student currently holding tool: ${body.activeTool}.`);
  }

  if (body.lastMeasurement) {
    contextLines.push(
      `Latest Measurement: ${body.lastMeasurement.componentName} (${body.lastMeasurement.modeLabel}) = ${body.lastMeasurement.value} ${body.lastMeasurement.unit} [${body.lastMeasurement.status.toUpperCase()}], spec ${body.lastMeasurement.specRange}.`
    );
  }

  if (body.telemetry) {
    contextLines.push(
      `Simulated Vehicle State: scenario=${body.telemetry.faultScenario}, engineRunning=${body.telemetry.engineRunning}, RPM=${Math.round(body.telemetry.rpm)}, coolantTemp=${body.telemetry.coolantTemp.toFixed(0)}C, battery=${body.telemetry.batteryVoltage.toFixed(2)}V, oilPressure=${body.telemetry.oilPressurePsi.toFixed(0)}PSI, fuel=${body.telemetry.fuelLevel.toFixed(0)}%, liftRaised=${body.telemetry.liftRaised}, hoodOpen=${body.telemetry.hoodOpen}, DTCs=${body.telemetry.dtcCodes.join(', ') || 'None'}.`
    );
  }

  if (body.circuit) {
    const c = body.circuit;
    contextLines.push(
      `Live Circuit State (Ohm's Law & KCL): Key=${c.keyState}, Bus=${c.systemBusVoltageV.toFixed(2)}V, Alt=${c.alternatorOutputV.toFixed(2)}V/${c.alternatorCurrentA.toFixed(1)}A (ripple=${c.alternatorRippleMv}mV), BatCurrent=${c.batteryCurrentA.toFixed(1)}A, Starter=${c.starterCurrentA.toFixed(1)}A, GroundOffset=+${c.chassisGroundOffsetV.toFixed(2)}V, MainFuse=${c.mainFuseIntact ? 'INTACT' : 'BLOWN'}, FusibleLink=${c.fusibleLinkIntact ? 'INTACT' : 'OPEN'}, CrankOutcome=${c.crankOutcome}.`
    );
  }

  if (body.mechanical) {
    const m = body.mechanical;
    contextLines.push(
      `Live Mechanical State: Oil=${m.oilLevelLiters.toFixed(1)}L (${m.oilClean ? 'Clean' : 'Degraded'}, Filter=${m.oilFilterNew ? 'New' : 'Old'}, ${m.oilPressurePsi} PSI), Coolant=${m.coolantLevelPct}% @ ${m.coolantTempC}C (${m.coolingPressureBar} bar, ThermostatFaulty=${m.thermostatFaulty}), PlugGap=${m.sparkPlugGapMm.toFixed(2)}mm, CoilOmega=${m.ignitionCoilPrimaryOhm.toFixed(2)}Ω, BrakePad=${m.brakePadThicknessMm.toFixed(1)}mm, AirFlow=${m.airFilterFlowPct}%.`
    );
  }

  if (body.challengeMode) {
    contextLines.push(
      'Diagnostic Challenge Mode is ACTIVE: Do not spoil the exact answer/button click immediately—guide with diagnostic reasoning and cause-and-effect questions.'
    );
  }

  if ((body.mistakes ?? 0) > 0 || (body.recentMistakes && body.recentMistakes.length > 0)) {
    const lastM = body.recentMistakes?.[body.recentMistakes.length - 1];
    contextLines.push(
      `Student Mistakes Made: ${body.mistakes ?? 0}.` +
        (lastM ? ` Most recent mistake: tried ${lastM.toolId} on ${lastM.componentId} during "${lastM.stepTitle}" (${lastM.reason}).` : '')
    );
  }

  return contextLines.join('\n');
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/workflow' });
  const clientScopes = new Map<WebSocket, ClientScope>();

  const computeOnlineRoles = (): Record<string, number> => {
    const roles: Record<string, number> = {};
    for (const [sock, scope] of clientScopes.entries()) {
      if (sock.readyState === WebSocket.OPEN && scope.role) {
        roles[scope.role] = (roles[scope.role] || 0) + 1;
      }
    }
    return roles;
  };

  const broadcastWorkflowEvent = (event: ServerWorkflowEvent) => {
    const payload = JSON.stringify({ type: 'workflow:event', event });
    for (const [clientSocket, scope] of clientScopes.entries()) {
      if (clientSocket.readyState === WebSocket.OPEN && eventMatchesScope(event, scope)) {
        clientSocket.send(payload);
      }
    }
  };

  const broadcastPresence = () => {
    const payload = JSON.stringify({ type: 'presence:update', onlineRoles: computeOnlineRoles() });
    for (const clientSocket of clientScopes.keys()) {
      if (clientSocket.readyState === WebSocket.OPEN) {
        clientSocket.send(payload);
      }
    }
  };

  wss.on('connection', (ws) => {
    clientScopes.set(ws, {});

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(data.toString()) as Record<string, unknown>;
      } catch {
        return;
      }

      if (msg.type === 'hello') {
        const rawScope = (msg.scope && typeof msg.scope === 'object' ? msg.scope : {}) as Record<string, unknown>;
        const scope: ClientScope = {
          userId: sanitizeStr(rawScope.userId, 80) || undefined,
          role: sanitizeStr(rawScope.role, 40) || undefined,
          name: sanitizeStr(rawScope.name, 80) || undefined,
          institutionId: sanitizeStr(rawScope.institutionId, 80) || undefined,
          departmentId: sanitizeStr(rawScope.departmentId, 80) || undefined,
          garageId: sanitizeStr(rawScope.garageId, 80) || undefined,
        };
        clientScopes.set(ws, scope);
        const matching = workflowEvents.filter((e) => eventMatchesScope(e, scope)).slice(0, 40);
        ws.send(
          JSON.stringify({
            type: 'sync:state',
            events: matching,
            onlineRoles: computeOnlineRoles(),
          })
        );
        broadcastPresence();
        return;
      }

      if (msg.type === 'sync:request') {
        const scope = clientScopes.get(ws) || {};
        const sinceId = sanitizeStr(msg.sinceId, 120);
        let matching = workflowEvents.filter((e) => eventMatchesScope(e, scope));
        if (sinceId) {
          const idx = matching.findIndex((e) => e.id === sinceId);
          if (idx > -1) matching = matching.slice(0, idx);
        } else {
          matching = matching.slice(0, 40);
        }
        ws.send(
          JSON.stringify({
            type: 'sync:state',
            events: matching,
            onlineRoles: computeOnlineRoles(),
          })
        );
        return;
      }

      if (msg.type === 'workflow:emit') {
        const event = normalizeWorkflowEvent(msg.event);
        if (!event) return;
        const inserted = recordWorkflowEvent(event);
        if (inserted) {
          broadcastWorkflowEvent(event);
        }
      }
    });

    ws.on('close', () => {
      clientScopes.delete(ws);
      broadcastPresence();
    });

    ws.on('error', () => {
      clientScopes.delete(ws);
    });
  });

  wss.on('error', (err) => {
    console.warn('[workflow-ws] Server error:', err.message);
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      wsClients: wss.clients.size,
    });
  });

  app.get('/api/workflow/events', (req, res) => {
    const scope: ClientScope = {
      userId: sanitizeStr(req.query.userId, 80) || undefined,
      role: sanitizeStr(req.query.role, 40) || undefined,
      institutionId: sanitizeStr(req.query.institutionId, 80) || undefined,
      departmentId: sanitizeStr(req.query.departmentId, 80) || undefined,
      garageId: sanitizeStr(req.query.garageId, 80) || undefined,
    };
    const limit = Math.min(Math.max(Number(req.query.limit) || 40, 1), 100);
    const matching = workflowEvents.filter((e) => eventMatchesScope(e, scope)).slice(0, limit);
    res.json({
      events: matching,
      onlineRoles: computeOnlineRoles(),
    });
  });

  app.post('/api/workflow/events', (req, res) => {
    const event = normalizeWorkflowEvent(req.body);
    if (!event) {
      res.status(400).json({ error: 'Invalid workflow event payload.' });
      return;
    }
    const inserted = recordWorkflowEvent(event);
    if (inserted) {
      broadcastWorkflowEvent(event);
    }
    res.status(inserted ? 201 : 200).json({ ok: true, deduplicated: !inserted, event });
  });

  app.post('/api/ai/teach', async (req, res) => {
    const body = (req.body || {}) as TutorRequestBody;
    const question = typeof body.question === 'string' ? body.question.trim() : '';

    if (!question) {
      res.status(400).json({ error: 'Please provide a question or prompt for the AI instructor.' });
      return;
    }

    if (question.length > 8000) {
      res.status(400).json({ error: 'Prompt is too long. Please keep questions under 8,000 characters.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'GEMINI_KEY_MISSING',
        error: 'Live Gemini AI tutoring requires GEMINI_API_KEY in Settings > Secrets. Built-in guided steps, fault diagnosis, and self-study cards remain active.',
      });
      return;
    }

    try {
      const historyText = Array.isArray(body.history)
        ? body.history
            .slice(-6)
            .map((m) => `${m.role === 'user' ? 'Student' : 'Instructor'}: ${String(m.content || '').slice(0, 600)}`)
            .join('\n')
        : '';

      const contents = historyText
        ? `Recent conversation:\n${historyText}\n\nStudent's new message: ${question}`
        : question;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction: buildTutorSystemInstruction(body),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const reply = response.text?.trim();
      if (!reply) {
        res.status(502).json({ error: 'The AI instructor returned an empty response. Please try again.' });
        return;
      }

      res.json({ reply });
    } catch (err: unknown) {
      const errObj = err && typeof err === 'object' ? (err as { status?: unknown; message?: unknown }) : {};
      const status = Number(errObj.status) || 500;
      const msg = typeof errObj.message === 'string' ? errObj.message : 'Failed to contact Gemini AI instructor.';
      if (status === 403 || status === 400 || /API_KEY_INVALID|PERMISSION_DENIED/i.test(msg)) {
        res.status(status).json({
          error: 'Gemini API key was rejected. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }
      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(msg)) {
        res.status(429).json({
          error: 'AI tutoring rate limit reached. Please wait a moment and try again.',
        });
        return;
      }
      res.status(500).json({ error: 'Unable to reach AI instructor right now. Please try again.' });
    }
  });

  app.post('/api/ai/extract-pdf', async (req, res) => {
    const body = (req.body || {}) as {
      fileName?: string;
      mimeType?: string;
      base64?: string;
      contentText?: string;
    };

    const fileName = sanitizeStr(body.fileName, 200);
    const mimeType = sanitizeStr(body.mimeType, 120).toLowerCase();
    const rawBase64 = typeof body.base64 === 'string' ? body.base64 : '';
    const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] || '' : rawBase64;

    if (typeof body.contentText === 'string' && body.contentText.trim().length > 0) {
      res.json({
        success: true,
        text: body.contentText.trim().slice(0, 40000),
        method: 'plain_text',
      });
      return;
    }

    if (!cleanBase64) {
      res.status(400).json({ error: 'No file data supplied for extraction.' });
      return;
    }

    try {
      const validated = validateUploadInput({ fileName, mimeType, cleanBase64 });
      if (!validated.ok) {
        res.status(validated.status).json({ error: validated.error });
        return;
      }
      const { buffer, normalizedBase64, ext } = validated;

      if (mimeType.startsWith('text/') || ext === '.txt' || ext === '.md' || ext === '.csv') {
        const plain = buffer.toString('utf8').replace(/\0/g, '').trim();
        res.json({ success: true, text: plain.slice(0, 40000), method: 'utf8_text' });
        return;
      }

      if (ext === '.docx' || ext === '.pptx' || mimeType.includes('officedocument')) {
        const officeText = extractTextFromDocxBuffer(buffer);
        if (officeText.length > 0) {
          res.json({ success: true, text: officeText, method: 'office_xml' });
          return;
        }
      }

      // Extract native PDF text streams first
      let pdfText = extractTextFromPdfBuffer(buffer);
      let method = 'pdf_stream';

      // If PDF appears scanned or uses complex CID font encoding (<80 chars) and Gemini is available, use multimodal PDF extraction
      if (pdfText.length < 80) {
        const ai = getGeminiClient();
        if (ai && normalizedBase64.length < 8_000_000) {
          try {
            const response = await ai.models.generateContent({
              model: 'gemini-4-hydrogen',
              contents: {
                parts: [
                  {
                    inlineData: {
                      mimeType: 'application/pdf',
                      data: normalizedBase64,
                    },
                  },
                  {
                    text: 'Extract all readable course text, headings, numbered procedures, safety warnings, and technical specifications cleanly from this instructor course PDF. Output only the extracted educational text.',
                  },
                ],
              },
              config: {
                thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
              },
            });
            const gemText = response.text?.trim();
            if (gemText && gemText.length > pdfText.length) {
              pdfText = gemText.slice(0, 40000);
              method = 'gemini_pdf';
            }
          } catch (gemErr) {
            console.warn('[extract-pdf] Gemini fallback extraction failed:', gemErr);
          }
        }
      }

      res.json({
        success: true,
        text: pdfText,
        method,
      });
    } catch (err) {
      console.warn('[extract-pdf] Error decoding document:', err);
      res.status(400).json({ error: 'Unable to parse uploaded document bytes.' });
    }
  });

  app.post('/api/ai/diagnose', async (req, res) => {
    const body = (req.body || {}) as {
      vehicleId?: string;
      description?: string;
      symptoms?: string[];
      timing?: string;
      warningLights?: string[];
      recentRepairs?: string;
      language?: string;
    };

    const description = sanitizeStr(body.description, 1500);
    if (!description) {
      res.status(400).json({ error: 'Please provide a symptom description.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        code: 'GEMINI_KEY_MISSING',
        error: 'Gemini API key is not configured on the server; using offline diagnostic analysis.',
      });
      return;
    }

    try {
      const lang = LANGUAGE_NAMES[body.language || 'en'] || 'English';
      const prompt = [
        `Respond cleanly in ${lang}.`,
        `Vehicle ID: ${sanitizeStr(body.vehicleId, 80) || 'General Vehicle'}`,
        `Description: ${description}`,
        `Symptoms: ${Array.isArray(body.symptoms) ? body.symptoms.join(', ') : 'None listed'}`,
        `Timing: ${sanitizeStr(body.timing, 120) || 'Unspecified'}`,
        `Warning Lights: ${Array.isArray(body.warningLights) ? body.warningLights.join(', ') : 'None'}`,
        `Recent Repairs: ${sanitizeStr(body.recentRepairs, 400) || 'None'}`,
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: prompt,
        config: {
          systemInstruction:
            'You are a master automotive diagnostic technician. Analyze the vehicle symptoms carefully, prioritize safety checks first, and output realistic educational troubleshooting guidance strictly matching the requested JSON schema.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING },
              possibleCauses: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    probability: { type: Type.NUMBER },
                  },
                  required: ['title', 'description', 'probability'],
                },
              },
              recommendedChecks: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    description: { type: Type.STRING },
                    toolsRequired: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                  required: ['title', 'description', 'toolsRequired'],
                },
              },
              nextSteps: { type: Type.ARRAY, items: { type: Type.STRING } },
              safetyNotes: { type: Type.ARRAY, items: { type: Type.STRING } },
              confidence: { type: Type.NUMBER },
              disclaimer: { type: Type.STRING },
            },
            required: [
              'summary',
              'possibleCauses',
              'recommendedChecks',
              'nextSteps',
              'safetyNotes',
              'confidence',
              'disclaimer',
            ],
          },
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const rawJson = response.text?.trim();
      if (!rawJson) {
        res.status(502).json({ error: 'Empty diagnostic response from Gemini.' });
        return;
      }

      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      console.warn('[api/ai/diagnose] Gemini diagnostic failed:', err);
      res.status(502).json({ error: 'Gemini diagnostic analysis temporarily unavailable.' });
    }
  });

  // --- AutoFix Campus: Page-by-page PDF Extraction ---
  app.post('/api/campus/extract-pdf', async (req, res) => {
    const body = (req.body || {}) as {
      fileName?: string;
      mimeType?: string;
      base64?: string;
      contentText?: string;
    };
    const fileName = sanitizeStr(body.fileName, 200);
    const mimeType = sanitizeStr(body.mimeType, 120).toLowerCase();
    const rawBase64 = typeof body.base64 === 'string' ? body.base64 : '';
    const cleanBase64 = rawBase64.includes(',') ? rawBase64.split(',')[1] || '' : rawBase64;

    const splitIntoPages = (fullText: string): Array<{ pageNumber: number; text: string }> => {
      const normalized = fullText.replace(/\r\n/g, '\n').trim();
      if (!normalized) return [];
      if (normalized.includes('\f')) {
        return normalized
          .split('\f')
          .map((t, i) => ({ pageNumber: i + 1, text: t.trim() }))
          .filter((p) => p.text.length > 0);
      }
      const words = normalized.split(/\s+/);
      const perPage = 450;
      const pages: Array<{ pageNumber: number; text: string }> = [];
      for (let i = 0; i < words.length; i += perPage) {
        const text = words.slice(i, i + perPage).join(' ').trim();
        if (text) pages.push({ pageNumber: pages.length + 1, text });
      }
      return pages;
    };

    if (typeof body.contentText === 'string' && body.contentText.trim().length > 0) {
      const pages = splitIntoPages(body.contentText.slice(0, 60000));
      res.json({ success: true, pages, method: 'plain_text' });
      return;
    }

    if (!cleanBase64) {
      res.status(400).json({ error: 'No file bytes supplied.' });
      return;
    }

    try {
      const validated = validateUploadInput({ fileName, mimeType, cleanBase64 });
      if (!validated.ok) {
        res.status(validated.status).json({ error: validated.error });
        return;
      }
      const { buffer, normalizedBase64, ext } = validated;
      let fullText = '';
      let method = 'pdf_stream';

      if (mimeType.startsWith('text/') || ext === '.txt' || ext === '.md' || ext === '.csv') {
        fullText = buffer.toString('utf8').replace(/\0/g, '').trim();
        method = 'utf8_text';
      } else if (ext === '.docx' || ext === '.pptx' || mimeType.includes('officedocument')) {
        fullText = extractTextFromDocxBuffer(buffer);
        method = 'office_xml';
      } else {
        fullText = extractTextFromPdfBuffer(buffer);
        if (fullText.length < 80) {
          const ai = getGeminiClient();
          if (ai && normalizedBase64.length < 8_000_000) {
            try {
              const response = await ai.models.generateContent({
                model: 'gemini-4-hydrogen',
                contents: {
                  parts: [
                    { inlineData: { mimeType: 'application/pdf', data: normalizedBase64 } },
                    {
                      text: 'Extract all readable text page by page from this PDF. Separate each page clearly using the form-feed character or marker <<<PAGE_BREAK>>>.',
                    },
                  ],
                },
                config: { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } },
              });
              const extracted = response.text?.trim() || '';
              if (extracted.length > fullText.length) {
                fullText = extracted.replace(/<<<PAGE_BREAK>>>/g, '\f');
                method = 'gemini_pdf';
              }
            } catch (gemErr) {
              console.warn('[campus/extract-pdf] Gemini fallback failed:', gemErr);
            }
          }
        }
      }

      const pages = splitIntoPages(fullText.slice(0, 60000));
      res.json({ success: true, pages, method });
    } catch (err) {
      console.warn('[campus/extract-pdf] Failed:', err);
      res.status(400).json({ error: 'Unable to extract pages from uploaded document.' });
    }
  });

  // --- AutoFix Campus: Strict RAG Tutor (Amharic + English) ---
  app.post('/api/campus/rag-answer', async (req, res) => {
    const body = (req.body || {}) as {
      question?: string;
      language?: 'en' | 'am';
      mode?: 'explain' | 'quiz' | 'guide' | 'why_wrong';
      lastErrorContext?: string;
      citations?: Array<{ materialTitle: string; pageNumber: number; excerpt: string }>;
    };

    const question = sanitizeStr(body.question, 1500);
    const language = body.language === 'am' ? 'am' : 'en';
    const rawMode = sanitizeStr(body.mode, 24);
    const mode: 'explain' | 'quiz' | 'guide' | 'why_wrong' =
      rawMode === 'quiz' || rawMode === 'guide' || rawMode === 'why_wrong' ? rawMode : 'explain';
    const lastErrorContext = sanitizeStr(body.lastErrorContext, 600);
    const citations = Array.isArray(body.citations)
      ? body.citations.slice(0, 5).map((c) => ({
          materialTitle: sanitizeStr(c?.materialTitle, 160) || 'Course Material',
          pageNumber: Math.max(1, Math.min(9999, Math.floor(Number(c?.pageNumber) || 1))),
          excerpt: sanitizeStr(c?.excerpt, 1200),
        })).filter((c) => c.excerpt.length > 0)
      : [];

    if (!question) {
      res.status(400).json({ error: 'Question is required.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai || citations.length === 0) {
      res.status(503).json({
        code: !ai ? 'GEMINI_KEY_MISSING' : 'NO_CITATIONS',
        error: 'Falling back to built-in grounded RAG engine.',
      });
      return;
    }

    try {
      const sourceBlock = citations
        .map((c, idx) => `[SOURCE ${idx + 1}: ${c.materialTitle}, p.${c.pageNumber}]\n${c.excerpt}`)
        .join('\n\n');

      const langRule =
        language === 'am'
          ? 'Reply in clear, natural Amharic (አማርኛ) while keeping automotive technical terms with English in brackets, e.g., ዘይት ማጣሪያ (Oil Filter).'
          : 'Reply clearly in English.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Mode: ${mode}\nStudent Question: ${question}\n${lastErrorContext ? `Last Mistake: ${lastErrorContext}\n` : ''}\n${sourceBlock}`,
        config: {
          systemInstruction: [
            'You are AutoFix Campus AI Tutor.',
            'STRICT RAG RULE: Answer ONLY using the provided SOURCE excerpts from the student\'s class PDFs.',
            'Cite every fact using [PDF Title, p.X].',
            'If the sources do NOT contain the answer, respond strictly with: "Not found in the uploaded material." (or Amharic equivalent if language=am). Do NOT invent facts.',
            'SAFETY RULE: Refuse unsafe instructions involving high voltage, unsupported jacks, or open fuel/ignition hazards.',
            langRule,
          ].join('\n'),
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });

      const answer = response.text?.trim() || '';
      if (!answer) {
        res.status(502).json({ error: 'Empty AI response.' });
        return;
      }
      const notFound = /not found in the (uploaded )?material|አልተገኘም/i.test(answer);
      res.json({ answer, notFound });
    } catch (err) {
      console.warn('[campus/rag-answer] Gemini error:', err);
      res.status(502).json({ error: 'AI tutor unavailable right now.' });
    }
  });

  // --- AutoFix Campus: AI-Suggested Quiz Generator from PDF Chunks ---
  app.post('/api/campus/suggest-quiz', async (req, res) => {
    const body = (req.body || {}) as {
      materialTitle?: string;
      excerpts?: Array<{ pageNumber: number; text: string }>;
    };
    const excerpts = Array.isArray(body.excerpts)
      ? body.excerpts.slice(0, 6).map((e) => ({
          pageNumber: Math.max(1, Math.min(9999, Math.floor(Number(e?.pageNumber) || 1))),
          text: sanitizeStr(e?.text, 700),
        })).filter((e) => e.text.length > 0)
      : [];
    const ai = getGeminiClient();
    if (!ai || excerpts.length === 0) {
      res.status(503).json({
        code: 'GEMINI_KEY_MISSING',
        error: 'Use built-in quiz draft generator.',
      });
      return;
    }

    try {
      const materialText = excerpts
        .map((e) => `[Page ${e.pageNumber}] ${e.text}`)
        .join('\n\n');
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate 3 multiple-choice quiz questions strictly from this PDF ("${sanitizeStr(body.materialTitle, 140)}"):\n\n${materialText}`,
        config: {
          systemInstruction:
            'Create strictly grounded automotive quiz questions with 4 options each, an Amharic translation promptAm, correctIndex (0-3), short explanation citing page number, and sourcePage integer.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              questions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    prompt: { type: Type.STRING },
                    promptAm: { type: Type.STRING },
                    options: { type: Type.ARRAY, items: { type: Type.STRING } },
                    correctIndex: { type: Type.NUMBER },
                    explanation: { type: Type.STRING },
                    sourcePage: { type: Type.NUMBER },
                  },
                  required: ['prompt', 'promptAm', 'options', 'correctIndex', 'explanation', 'sourcePage'],
                },
              },
            },
            required: ['questions'],
          },
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
      const parsed = JSON.parse(response.text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      console.warn('[campus/suggest-quiz] Gemini error:', err);
      res.status(502).json({ error: 'Unable to suggest quiz right now.' });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AutoFix AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AutoFix AI server:', err);
  process.exit(1);
});

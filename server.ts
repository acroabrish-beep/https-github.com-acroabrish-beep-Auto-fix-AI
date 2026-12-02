import express from 'express';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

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

  // Vehicle owner / standard user sees service request updates or their own events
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

interface TutorRequestBody {
  question?: string;
  mode?: 'teach' | 'socratic' | 'diagnose' | 'quiz' | 'self_study';
  language?: 'en' | 'am' | 'om' | 'sid';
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
  am: 'Amharic (with standard automotive technical terms kept in English in parentheses)',
  om: 'Afaan Oromo (with standard automotive technical terms kept in English in parentheses)',
  sid: 'Sidaamu Afoo (with standard automotive technical terms kept in English in parentheses)',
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
          ? 'Generate one crisp, practical workshop knowledge-check question based on the selected component or active procedure, wait for the student to answer, or evaluate their answer clearly.'
          : mode === 'self_study'
            ? 'Provide a structured self-study mini-lesson (1. Component Purpose, 2. How It Works, 3. Workshop Inspection & Safety, 4. Self-Test Check Question) so the student can learn independently.'
            : 'Explain clearly, step-by-step, like a friendly master automotive TVET instructor standing beside the student at a workshop bay.';

  const contextLines = [
    `Teaching Language: ${lang}.`,
    `Pedagogical Mode: ${modeDirective}`,
    'Safety Rule: Remind students of workshop safety (jack stands, negative battery terminal first, hot coolant hazard, torque specs) when relevant. Clearly note that simulated readings are educational training values.',
    'Format: Keep responses concise (3-6 short bullets or numbered steps) and always end with one actionable next step in the 3D workshop or one short check question.',
  ];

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
  app.use(express.json({ limit: '1mb' }));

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

    if (question.length > 2500) {
      res.status(400).json({ error: 'Prompt is too long. Please keep questions under 2,500 characters.' });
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
    } catch (err: any) {
      const status = Number(err?.status) || 500;
      const msg = String(err?.message || 'Failed to contact Gemini AI instructor.');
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

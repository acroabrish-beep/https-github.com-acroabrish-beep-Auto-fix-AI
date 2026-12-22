import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  Compass,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  Send,
  ShieldAlert,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { generateChatReply, type ChatUploadedMaterial } from '../../services/ai/chat';
import { runLocalChatReply } from '../../lib/localStore';
import { isAppwriteConfigured } from '../../lib/appwrite';
import type {
  CircuitState,
  LiveTelemetry,
  MeasurementReading,
  MechanicalState,
  MistakeRecord,
  PracticalTask,
  ToolId,
  WorkshopComponentMeta,
} from '../trades/types';

type TutorMode = 'teach' | 'self_study' | 'socratic' | 'diagnose' | 'quiz';
type TutorLang = 'am' | 'en' | 'om' | 'sid';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  sourceLabel?: string;
}

interface AITutorDrawerProps {
  selectedComponent: WorkshopComponentMeta | null;
  activeTask: PracticalTask;
  currentStepIndex: number;
  activeTool: ToolId;
  lastMeasurement?: MeasurementReading | null;
  queuedTutorPrompt?: { id: number; text: string; mode?: TutorMode } | null;
  telemetry: LiveTelemetry;
  circuit?: CircuitState;
  mechanical?: MechanicalState;
  mistakes?: number;
  mistakeLog?: MistakeRecord[];
  stepFeedback?: { ok: boolean; message: string } | null;
  challengeMode?: boolean;
  faultScenario: string;
  engineRunning: boolean;
  liftRaised: boolean;
  hoodOpen: boolean;
  removedComponents: Set<string>;
  language: 'en' | 'am' | 'om' | 'sid';
  uploadedMaterial?: ChatUploadedMaterial | null;
}

const TUTOR_LANG_OPTIONS: Array<{ id: TutorLang; label: string }> = [
  { id: 'am', label: 'አማርኛ' },
  { id: 'en', label: 'English' },
  { id: 'om', label: 'Oromoo' },
  { id: 'sid', label: 'Sidaamu' },
];

const APPWRITE_CHAT_FN =
  (import.meta.env.VITE_APPWRITE_CHAT_FUNCTION_ID as string | undefined)?.trim() || '';

function buildWelcomeMessage(lang: TutorLang): string {
  if (lang === 'am') {
    return (
      'እንኳን ወደ AutoFix AI አማርኛ የመኪና ጥገና አሰልጣኝ (TVET Workshop Coach) በደህና መጡ! ' +
      'በ3D መኪናው ላይ ማንኛውንም ክፍል ይንኩ፣ በMultimeter/Gauges ይለኩ፣ ወይም ከታች በአማርኛ በጽሑፍ እና በድምፅ (🎙️) ይጠይቁኝ።'
    );
  }
  if (lang === 'om') {
    return 'Baga gara AutoFix AI Leenjisaa Workshop 3D nagaan dhuftan! Kutaa konkolaataa kamiyyuu tuqaa ykn gaaffii keessan gaafadhaa.';
  }
  if (lang === 'sid') {
    return 'AutoFix AI 3D Workshop Rosiisaanchira keere dagginni! Konkolaatunnita ayi kifle ikkirono xa’me.';
  }
  return (
    'Welcome to your AutoFix AI Workshop Instructor. Click any 3D component, measure with the Multimeter or gauges, or ask a question below in English or Amharic.'
  );
}

export const AITutorDrawer: React.FC<AITutorDrawerProps> = ({
  selectedComponent,
  activeTask,
  currentStepIndex,
  activeTool,
  lastMeasurement = null,
  queuedTutorPrompt = null,
  telemetry,
  circuit,
  mechanical,
  mistakes = 0,
  mistakeLog = [],
  stepFeedback = null,
  challengeMode = false,
  faultScenario,
  engineRunning,
  liftRaised,
  hoodOpen,
  removedComponents,
  language,
  uploadedMaterial = null,
}) => {
  const [tutorLang, setTutorLang] = useState<TutorLang>(language || 'am');
  const [mode, setMode] = useState<TutorMode>('teach');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [showSelfAnswer, setShowSelfAnswer] = useState(false);
  const recognitionRef = useRef<any>(null);
  const lastQueuedIdRef = useRef<number | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>(() => [
    {
      id: 'welcome',
      role: 'assistant',
      content: buildWelcomeMessage(language || 'am'),
      sourceLabel: isAppwriteConfigured && APPWRITE_CHAT_FN ? 'Appwrite Chat AI' : 'AI Coach',
    },
  ]);

  useEffect(() => {
    if (language) {
      setTutorLang(language);
    }
  }, [language]);

  const currentStep = activeTask.steps[currentStepIndex];

  const speakText = useCallback(
    (text: string) => {
      if (!('speechSynthesis' in window)) return;
      window.speechSynthesis.cancel();
      const clean = text.replace(/\*\*/g, '').replace(/[#_`]/g, '');
      const utterance = new SpeechSynthesisUtterance(clean);

      const isAmharicText = tutorLang === 'am' || /[\u1200-\u137F]/.test(clean);
      utterance.lang = isAmharicText ? 'am-ET' : tutorLang === 'om' ? 'om-ET' : 'en-US';
      utterance.rate = isAmharicText ? 0.88 : 0.95;

      const voices = window.speechSynthesis.getVoices();
      if (isAmharicText) {
        const amVoice = voices.find((v) => v.lang.toLowerCase().startsWith('am'));
        if (amVoice) utterance.voice = amVoice;
      }

      utterance.onstart = () => setSpeaking(true);
      utterance.onend = () => setSpeaking(false);
      utterance.onerror = () => setSpeaking(false);
      window.speechSynthesis.speak(utterance);
    },
    [tutorLang]
  );

  const stopSpeaking = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };

  const toggleVoiceInput = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorBanner(
        tutorLang === 'am'
          ? 'ይህ ብራውዘር የድምፅ መቀበያ (Speech Recognition) አይደግፍም። በጽሑፍ ይጠይቁ።'
          : 'Speech recognition is not supported in this browser. Please type your question.'
      );
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = tutorLang === 'am' ? 'am-ET' : tutorLang === 'om' ? 'om-ET' : 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setErrorBanner(null);
      setListening(true);
    };
    recognition.onresult = (event: any) => {
      const transcript = event.results?.[0]?.[0]?.transcript;
      if (transcript) {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
      }
    };
    recognition.onerror = () => {
      setListening(false);
    };
    recognition.onend = () => {
      setListening(false);
    };

    recognitionRef.current = recognition;
    recognition.start();
  };

  const buildSystemContextPrompt = useCallback(
    (chosenMode: TutorMode) => {
      const langLabel =
        tutorLang === 'am'
          ? 'Amharic (አማርኛ — keep standard automotive terms in English parentheses)'
          : tutorLang === 'om'
            ? 'Afaan Oromo'
            : tutorLang === 'sid'
              ? 'Sidaamu Afoo'
              : 'English';

      const lines = [
        'You are the AutoFix AI Master Automotive TVET Instructor inside the 3D Virtual Car Workshop.',
        `Teaching Language: ${langLabel}. Always respond clearly in ${langLabel}.`,
        `Pedagogical Mode: ${chosenMode}.`,
        'Rules: Keep explanations practical, concise (3-6 steps/bullets), mention workshop safety, and end with one check question or next 3D action.',
      ];

      if (selectedComponent) {
        lines.push(
          `Selected 3D Component: ${selectedComponent.name} (${selectedComponent.system}) — ${selectedComponent.functionSummary}` +
            (selectedComponent.torqueSpec ? ` | Torque spec: ${selectedComponent.torqueSpec}` : '') +
            (removedComponents.has(selectedComponent.id) ? ' | Status: REMOVED' : ' | Status: INSTALLED')
        );
      }

      if (activeTask) {
        lines.push(
          `Active Task: ${activeTask.title} (Step ${currentStepIndex + 1} of ${activeTask.steps.length}: ${currentStep?.title || ''}). Required tool: ${currentStep?.requiredToolId || 'N/A'}.`
        );
      }

      lines.push(`Active Workshop Tool: ${activeTool}.`);

      if (lastMeasurement) {
        lines.push(
          `Latest Measurement: ${lastMeasurement.componentName} (${lastMeasurement.modeLabel}) = ${lastMeasurement.value} ${lastMeasurement.unit} [${lastMeasurement.status.toUpperCase()}], Spec: ${lastMeasurement.specRange}.`
        );
      }

      lines.push(
        `Telemetry: Scenario=${faultScenario}, EngineRunning=${engineRunning}, RPM=${Math.round(telemetry.rpm)}, Coolant=${telemetry.coolantTemp.toFixed(0)}C, Battery=${telemetry.batteryVoltage.toFixed(2)}V, Oil=${telemetry.oilPressurePsi.toFixed(0)}PSI, LiftRaised=${liftRaised}, HoodOpen=${hoodOpen}, DTCs=${telemetry.dtcCodes.map((d) => d.code).join(', ') || 'None'}.`
      );

      if (circuit) {
        lines.push(
          `Simulated Electrical Circuit State: Key=${circuit.keyState}, Bus=${circuit.systemBusVoltageV.toFixed(2)}V, Alt=${circuit.alternatorOutputV.toFixed(2)}V (${circuit.alternatorCurrentA.toFixed(1)}A, ripple=${circuit.alternatorRippleMv}mV), BatteryOCV=${circuit.batteryOcv.toFixed(2)}V (SoC=${circuit.batterySocPct}%, I_bat=${circuit.batteryCurrentA.toFixed(1)}A), GroundOffset=+${circuit.chassisGroundOffsetV.toFixed(2)}V, Starter=${circuit.starterCurrentA.toFixed(1)}A, MainFuse=${circuit.mainFuseIntact ? 'OK' : 'BLOWN'}, FusibleLink=${circuit.fusibleLinkIntact ? 'OK' : 'OPEN'}, CrankOutcome=${circuit.crankOutcome}.`
        );
      }

      if (mechanical) {
        lines.push(
          `Mechanical State: Oil=${mechanical.oilLevelLiters.toFixed(1)}L (${mechanical.oilClean ? 'Clean' : 'Degraded'}, Filter=${mechanical.oilFilterNew ? 'New' : 'Old'}, ${mechanical.oilPressurePsi} PSI), Coolant=${mechanical.coolantLevelPct}% @ ${mechanical.coolantTempC}C (${mechanical.coolingPressureBar} bar, ThermostatFaulty=${mechanical.thermostatFaulty}), PlugGap=${mechanical.sparkPlugGapMm.toFixed(2)}mm, CoilOmega=${mechanical.ignitionCoilPrimaryOhm.toFixed(2)}Ω, BrakePad=${mechanical.brakePadThicknessMm.toFixed(1)}mm, AirFlow=${mechanical.airFilterFlowPct}%.`
        );
      }

      if (challengeMode) {
        lines.push('Practice Mode: Unguided Diagnostic Challenge (guide with reasoning without spoiling exact button clicks unless requested).');
      }

      if (mistakes > 0 || mistakeLog.length > 0 || stepFeedback) {
        const latestMistake = mistakeLog[mistakeLog.length - 1];
        lines.push(
          `Student Mistakes Count: ${mistakes}.` +
            (latestMistake ? ` Recent Mistake: Tried ${latestMistake.toolId} on ${latestMistake.componentId} during "${latestMistake.stepTitle}" — ${latestMistake.reason}` : '') +
            (stepFeedback ? ` Latest Feedback: ${stepFeedback.message}` : '')
        );
      }

      return lines.join('\n');
    },
    [
      activeTask,
      activeTool,
      challengeMode,
      circuit,
      currentStep?.requiredToolId,
      currentStep?.title,
      currentStepIndex,
      engineRunning,
      faultScenario,
      hoodOpen,
      lastMeasurement,
      liftRaised,
      mechanical,
      mistakeLog,
      mistakes,
      removedComponents,
      selectedComponent,
      stepFeedback,
      telemetry.batteryVoltage,
      telemetry.coolantTemp,
      telemetry.dtcCodes,
      telemetry.oilPressurePsi,
      telemetry.rpm,
      tutorLang,
    ]
  );

  const askTutor = useCallback(
    async (promptText: string, overrideMode?: TutorMode) => {
      const trimmed = promptText.trim();
      if (!trimmed || loading) return;

      const chosenMode = overrideMode || mode;
      setErrorBanner(null);
      setMessages((prev) => [
        ...prev,
        { id: `u-${Date.now()}`, role: 'user', content: trimmed },
      ]);
      setInput('');
      setLoading(true);

      const systemPrompt = buildSystemContextPrompt(chosenMode);
      const useAppwriteChatApi = isAppwriteConfigured && Boolean(APPWRITE_CHAT_FN) && !uploadedMaterial;

      try {
        // 1. Primary original-app API path when Appwrite Chat Function is configured (and no uploaded PDF lock)
        if (useAppwriteChatApi) {
          try {
            const reply = await generateChatReply(trimmed, systemPrompt, {
              language: tutorLang,
              mode: chosenMode,
            });
            setMessages((prev) => [
              ...prev,
              {
                id: `a-${Date.now()}`,
                role: 'assistant',
                content: reply,
                sourceLabel: 'Appwrite Chat AI',
              },
            ]);
            return;
          } catch {
            // Fall through cleanly to /api/ai/teach or built-in local tutor
          }
        }

        // 2. Try server-side Gemini endpoint (/api/ai/teach)
        const response = await fetch('/api/ai/teach', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            question: trimmed,
            mode: chosenMode,
            language: tutorLang,
            uploadedMaterial: uploadedMaterial || undefined,
            strictDocumentOnly: Boolean(uploadedMaterial),
            selectedComponent: selectedComponent
              ? {
                  id: selectedComponent.id,
                  name: selectedComponent.name,
                  system: selectedComponent.system,
                  functionSummary: selectedComponent.functionSummary,
                  torqueSpec: selectedComponent.torqueSpec,
                  removed: removedComponents.has(selectedComponent.id),
                }
              : null,
            activeTask: {
              id: activeTask.id,
              title: activeTask.title,
              currentStepIndex,
              totalSteps: activeTask.steps.length,
              currentStepTitle: currentStep?.title,
              currentStepInstruction: currentStep?.instruction,
              requiredTool: currentStep?.requiredToolId,
            },
            activeTool,
            lastMeasurement: lastMeasurement
              ? {
                  toolId: lastMeasurement.toolId,
                  componentName: lastMeasurement.componentName,
                  modeLabel: lastMeasurement.modeLabel,
                  value: lastMeasurement.value,
                  unit: lastMeasurement.unit,
                  specRange: lastMeasurement.specRange,
                  status: lastMeasurement.status,
                }
              : null,
            telemetry: {
              rpm: telemetry.rpm,
              coolantTemp: telemetry.coolantTemp,
              batteryVoltage: telemetry.batteryVoltage,
              oilPressurePsi: telemetry.oilPressurePsi,
              fuelLevel: telemetry.fuelLevel,
              dtcCodes: telemetry.dtcCodes.map((d) => d.code),
              faultScenario,
              engineRunning,
              liftRaised,
              hoodOpen,
            },
            circuit: circuit
              ? {
                  keyState: circuit.keyState,
                  batteryTerminalVoltageV: circuit.batteryTerminalVoltageV,
                  systemBusVoltageV: circuit.systemBusVoltageV,
                  alternatorOutputV: circuit.alternatorOutputV,
                  alternatorCurrentA: circuit.alternatorCurrentA,
                  alternatorRippleMv: circuit.alternatorRippleMv,
                  batteryCurrentA: circuit.batteryCurrentA,
                  starterCurrentA: circuit.starterCurrentA,
                  chassisGroundOffsetV: circuit.chassisGroundOffsetV,
                  mainFuseIntact: circuit.mainFuseIntact,
                  fusibleLinkIntact: circuit.fusibleLinkIntact,
                  crankOutcome: circuit.crankOutcome,
                  hasActiveElectricalFault: circuit.hasActiveElectricalFault,
                }
              : null,
            mechanical: mechanical || null,
            challengeMode,
            mistakes,
            recentMistakes: mistakeLog.slice(-3).map((m) => ({
              stepTitle: m.stepTitle,
              componentId: m.componentId,
              toolId: m.toolId,
              reason: m.reason,
            })),
            stepFeedback: stepFeedback || null,
            history: messages.slice(-4).map((m) => ({ role: m.role, content: m.content })),
          }),
        });

        if (response.ok && (response.headers?.get?.('content-type') || '').includes('application/json')) {
          const data = (await response.json()) as { reply?: string };
          if (data.reply) {
            setMessages((prev) => [
              ...prev,
              {
                id: `a-${Date.now()}`,
                role: 'assistant',
                content: data.reply!,
                sourceLabel: 'Gemini AI',
              },
            ]);
            return;
          }
        }

        // 3. Fallback directly to built-in multilingual local workshop tutor
        const fallback = runLocalChatReply(trimmed, systemPrompt, {
          language: tutorLang,
          mode: chosenMode,
          uploadedMaterial,
          strictDocumentOnly: Boolean(uploadedMaterial),
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: fallback,
            sourceLabel: tutorLang === 'am' ? 'አማርኛ AI Coach' : 'AI Coach',
          },
        ]);
      } catch {
        const localReply = runLocalChatReply(trimmed, systemPrompt, {
          language: tutorLang,
          mode: chosenMode,
          uploadedMaterial,
          strictDocumentOnly: Boolean(uploadedMaterial),
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            content: localReply,
            sourceLabel: tutorLang === 'am' ? 'አማርኛ AI Coach' : 'AI Coach',
          },
        ]);
      } finally {
        setLoading(false);
      }
    },
    [
      activeTask.id,
      activeTask.steps.length,
      activeTask.title,
      activeTool,
      buildSystemContextPrompt,
      challengeMode,
      currentStep?.instruction,
      currentStep?.requiredToolId,
      currentStep?.title,
      currentStepIndex,
      engineRunning,
      faultScenario,
      hoodOpen,
      lastMeasurement,
      liftRaised,
      loading,
      mechanical,
      messages,
      mistakeLog,
      mistakes,
      mode,
      removedComponents,
      selectedComponent,
      stepFeedback,
      telemetry.batteryVoltage,
      telemetry.coolantTemp,
      telemetry.dtcCodes,
      telemetry.fuelLevel,
      telemetry.oilPressurePsi,
      telemetry.rpm,
      tutorLang,
      uploadedMaterial,
    ]
  );

  // Allow measurement panel to send readings directly to the Amharic AI Coach
  useEffect(() => {
    if (!queuedTutorPrompt) return;
    if (lastQueuedIdRef.current === queuedTutorPrompt.id) return;
    lastQueuedIdRef.current = queuedTutorPrompt.id;
    void askTutor(queuedTutorPrompt.text, queuedTutorPrompt.mode || 'diagnose');
  }, [askTutor, queuedTutorPrompt]);

  const quickStudyQuiz = activeTask.quiz[0];
  const isAm = tutorLang === 'am';

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Language & Learning Mode Switchers */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-medium text-slate-400">
            {isAm ? 'የማስተማሪያ ቋንቋ' : 'Tutor Language'}
          </p>
          <div className="flex gap-1 rounded-lg bg-[#0b1018] p-0.5">
            {TUTOR_LANG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setTutorLang(opt.id)}
                className={`rounded px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  tutorLang === opt.id
                    ? 'bg-amber-400 text-slate-950 font-bold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1 rounded-lg bg-[#0b1018] p-1">
          {[
            { id: 'teach', label: isAm ? 'አስተምረኝ' : 'Teach Me' },
            { id: 'self_study', label: isAm ? 'ራሴን ላስተምር' : 'Self-Study' },
            { id: 'socratic', label: isAm ? 'ፍንጭ ስጠኝ' : 'Coach Me' },
          ].map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => setMode(m.id as TutorMode)}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                mode === m.id
                  ? 'bg-cyan-500 text-slate-950 font-semibold'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {uploadedMaterial && (
        <div className="rounded-lg border border-brand-teal/40 bg-brand-teal/10 p-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-brand-teal truncate">
              {isAm ? 'የተጫነ ኮርስ ፋይል (Strict Mode):' : 'Guided Course File:'} {uploadedMaterial.title}
            </span>
          </div>
          <button
            type="button"
            onClick={() =>
              void askTutor(
                isAm
                  ? `በተጫነው የኮርስ ፋይል ("${uploadedMaterial.title}") መሠረት "${activeTask.title}" (ደረጃ ${currentStepIndex + 1}: ${currentStep?.title || ''}) በአማርኛ በ3D Workshop ውስጥ እንዴት እንደሚሰራ ምራኝ።`
                  : `Using strictly the uploaded course file "${uploadedMaterial.title}", guide me step-by-step on practicing "${activeTask.title}" (Step ${currentStepIndex + 1}: ${currentStep?.title || ''}) in this 3D Workshop.`,
                'teach'
              )
            }
            className="mt-2 w-full rounded-md bg-brand-teal px-2.5 py-1.5 text-[11px] font-bold text-slate-950 hover:opacity-95"
          >
            {isAm
              ? 'ከተጫነው ፋይል በአማርኛ 3D መመሪያ ስጠኝ'
              : 'Guide This 3D Workshop Step from Course File'}
          </button>
        </div>
      )}

      {/* Self-Learning Micro-Lesson Card */}
      <div className="rounded-lg border border-slate-800 bg-[#0e1520] p-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold text-cyan-300">
            {isAm ? 'የክፍል ትኩረት፦' : 'Self-Study Focus:'}{' '}
            {selectedComponent ? selectedComponent.name : activeTask.title}
          </span>
          <Compass className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
        </div>
        <p className="mt-1.5 leading-relaxed text-slate-300">
          {selectedComponent ? selectedComponent.practicalExplanation : activeTask.summary}
        </p>
        {lastMeasurement && (
          <p className="mt-1.5 rounded bg-slate-900/90 px-2 py-1.5 font-mono text-[11px] text-amber-200">
            {isAm ? 'የተለካው ውጤት፦ ' : 'Last Reading: '}
            {lastMeasurement.componentName}: {lastMeasurement.value} {lastMeasurement.unit}
          </p>
        )}
        {quickStudyQuiz && (
          <div className="mt-2.5 border-t border-slate-800 pt-2">
            <p className="font-medium text-slate-200">Self-Check: {quickStudyQuiz.question}</p>
            <button
              type="button"
              onClick={() => setShowSelfAnswer((s) => !s)}
              className="mt-1.5 text-xs font-semibold text-amber-300 hover:underline"
            >
              {showSelfAnswer ? 'Hide explanation' : 'Reveal answer & why'}
            </button>
            {showSelfAnswer && (
              <p className="mt-1.5 rounded bg-slate-900/90 p-2 text-emerald-300">
                {quickStudyQuiz.options[quickStudyQuiz.correctIndex]} — {quickStudyQuiz.explanation}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Quick AI Action Prompts */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() =>
            void askTutor(
              isAm
                ? selectedComponent
                  ? `ስለ ${selectedComponent.name} አሠራር፣ አፈታትና ምርመራ በአማርኛ አስተምረኝ።`
                  : `ስለ "${activeTask.title}" ደረጃዎችና ደህንነት በአማርኛ አስተምረኝ።`
                : selectedComponent
                  ? `Teach me everything practical about the ${selectedComponent.name}: how it works, how to inspect it, and common failures.`
                  : `Teach me why each step of "${activeTask.title}" matters in a real workshop.`,
              'self_study'
            )
          }
          className="rounded-lg border border-slate-700 bg-[#121a26] px-2.5 py-2 text-left text-xs text-slate-200 hover:border-cyan-500/60 hover:text-white"
        >
          {isAm ? 'ይህን ክፍል አስተምረኝ' : 'Teach Selected Part'}
        </button>
        <button
          type="button"
          onClick={() =>
            void askTutor(
              isAm
                ? `ለደረጃ ${currentStepIndex + 1} (${currentStep?.title || activeTask.title}) ትክክለኛውን መሳሪያ እንዳገኝ በአማርኛ ፍንጭ ስጠኝ።`
                : `Give me a Socratic hint for Step ${currentStepIndex + 1} (${currentStep?.title || activeTask.title}) without giving away the answer right away.`,
              'socratic'
            )
          }
          className="rounded-lg border border-slate-700 bg-[#121a26] px-2.5 py-2 text-left text-xs text-slate-200 hover:border-cyan-500/60 hover:text-white"
        >
          {isAm ? 'ፍንጭ ስጠኝ' : 'Challenge / Hint Me'}
        </button>
        <button
          type="button"
          onClick={() =>
            void askTutor(
              isAm
                ? `የአሁኑን የመኪና መረጃ (RPM ${Math.round(telemetry.rpm)}, ሙቀት ${telemetry.coolantTemp}C, ባትሪ ${telemetry.batteryVoltage}V, ዘይት ${telemetry.oilPressurePsi} PSI${lastMeasurement ? `, መለኪያ ${lastMeasurement.componentName}: ${lastMeasurement.value} ${lastMeasurement.unit}` : ''}) በአማርኛ መርምርልኝ።`
                : `Analyze the current simulated vehicle readings (RPM ${Math.round(telemetry.rpm)}, Temp ${telemetry.coolantTemp}C, Battery ${telemetry.batteryVoltage}V, Oil ${telemetry.oilPressurePsi} PSI, DTCs: ${telemetry.dtcCodes.map((d) => d.code).join(', ') || 'None'}) and walk me through diagnosis.`,
              'diagnose'
            )
          }
          className="rounded-lg border border-slate-700 bg-[#121a26] px-2.5 py-2 text-left text-xs text-slate-200 hover:border-cyan-500/60 hover:text-white"
        >
          {isAm ? 'ችግሩን በአማርኛ መርምር' : 'Diagnose Live Data'}
        </button>
        <button
          type="button"
          onClick={() =>
            void askTutor(
              isAm
                ? `ስለ ${selectedComponent?.name || activeTask.title} አንድ የተግባር ፈተና ጥያቄ በአማርኛ ጠይቀኝ።`
                : `Ask me one practical workshop question about ${selectedComponent?.name || activeTask.title} so I can test myself.`,
              'quiz'
            )
          }
          className="rounded-lg border border-slate-700 bg-[#121a26] px-2.5 py-2 text-left text-xs text-slate-200 hover:border-cyan-500/60 hover:text-white"
        >
          {isAm ? 'በአማርኛ ፈተና ጠይቀኝ' : 'Quiz Me (AI)'}
        </button>
        {(mistakes > 0 || (stepFeedback && !stepFeedback.ok)) && (
          <button
            type="button"
            onClick={() => {
              const latest = mistakeLog[mistakeLog.length - 1];
              const reason = latest?.reason || stepFeedback?.message || '';
              void askTutor(
                isAm
                  ? `ባለፈው ስህተት ላይ ("${reason}") ለምን እንደተፈጠረና ትክክለኛው መፍትሄ ምን እንደሆነ በአማርኛ አስረዳኝ።`
                  : `Explain why my last mistake happened ("${reason}") and the physics/mechanical rule behind the correct action.`,
                'teach'
              );
            }}
            className="col-span-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-2 text-left text-xs font-semibold text-amber-200 hover:bg-amber-500/20"
          >
            {isAm ? 'ያለፈውን ስህተት ምክንያት አስረዳኝ (Why?)' : 'Explain My Last Mistake & Why'}
          </button>
        )}
      </div>

      {/* Live AI Error Notice */}
      {errorBanner && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-xs text-amber-200">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
          <span>{errorBanner}</span>
        </div>
      )}

      {/* Conversation History */}
      <div className="min-h-[160px] flex-1 space-y-2.5 overflow-y-auto rounded-lg border border-slate-800 bg-[#0b1018] p-3">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`rounded-lg p-2.5 text-xs leading-relaxed ${
              msg.role === 'user'
                ? 'ml-4 border border-cyan-500/30 bg-cyan-500/15 text-cyan-100'
                : 'mr-2 border border-slate-800 bg-[#141d2b] text-slate-200'
            }`}
          >
            <div className="mb-1 flex items-center justify-between gap-2 text-[11px] font-semibold text-slate-400">
              <span className="flex items-center gap-1 truncate">
                {msg.role === 'assistant' ? (
                  <Bot className="h-3 w-3 shrink-0 text-cyan-400" />
                ) : (
                  <HelpCircle className="h-3 w-3 shrink-0 text-amber-400" />
                )}
                <span>{msg.role === 'assistant' ? msg.sourceLabel || 'AI Coach' : isAm ? 'ተማሪ' : 'Student'}</span>
              </span>
              {msg.role === 'assistant' && (
                <button
                  type="button"
                  onClick={() => (speaking ? stopSpeaking() : speakText(msg.content))}
                  aria-label={speaking ? 'Stop reading' : 'Read aloud'}
                  className="text-slate-400 hover:text-cyan-300"
                >
                  {speaking ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
              )}
            </div>
            <p className="whitespace-pre-wrap">{msg.content}</p>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-cyan-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            <span>{isAm ? 'አሰልጣኙ መልስ እያዘጋጀ ነው...' : 'Instructor is preparing guidance...'}</span>
          </div>
        )}
      </div>

      {/* Question Input + Amharic Voice Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void askTutor(input);
        }}
        className="flex gap-1.5"
      >
        <button
          type="button"
          onClick={toggleVoiceInput}
          aria-label={listening ? 'Stop voice input' : 'Speak question in Amharic or English'}
          title={isAm ? 'በአማርኛ ድምፅ ይጠይቁ' : 'Voice input'}
          className={`flex items-center justify-center rounded-lg border px-2.5 py-2 transition-colors ${
            listening
              ? 'border-red-500 bg-red-500/20 text-red-300'
              : 'border-slate-700 bg-[#0b1018] text-slate-300 hover:border-cyan-400 hover:text-white'
          }`}
        >
          {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
        </button>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={isAm ? 'በአማርኛ ወይም በእንግሊዝኛ ይጠይቁ...' : 'Ask about any part, tool, or fault...'}
          className="min-w-0 flex-1 rounded-lg border border-slate-700 bg-[#0b1018] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send question to AI instructor"
          className="flex items-center justify-center rounded-lg bg-cyan-500 px-3 py-2 text-slate-950 hover:bg-cyan-400 disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
};

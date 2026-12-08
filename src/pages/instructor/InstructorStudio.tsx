import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  FileText,
  Languages,
  ListChecks,
  PlayCircle,
  Sparkles,
  Trash2,
  Upload,
  Wrench,
} from 'lucide-react';
import { generateExerciseFromDocument } from '../../workshop/training/exerciseGenerator';
import {
  deleteCustomExercise,
  loadCustomExercises,
  saveCustomExercise,
  subscribeToCustomExercises,
} from '../../workshop/training/exerciseStore';
import {
  ExerciseGenerationError,
  type GeneratedExercise,
  type WorkshopExercise,
} from '../../workshop/training/exerciseSchema';
import type { FaultScenarioId } from '../../workshop/trades/types';
import { extractPdfTextFromFile } from '../../services/ai/clientPdfExtract';

const SCENARIO_OPTIONS: Array<{ id: FaultScenarioId | ''; label: string }> = [
  { id: '', label: 'Auto-detect from document' },
  { id: 'healthy', label: 'Healthy vehicle (inspection only)' },
  { id: 'low_oil', label: 'Low oil pressure' },
  { id: 'weak_battery_p0562', label: 'Weak battery (P0562)' },
  { id: 'overheating_p0117', label: 'Engine overheating (P0117)' },
  { id: 'worn_brakes', label: 'Worn brakes' },
  { id: 'misfire_p0301', label: 'Cylinder misfire (P0301)' },
  { id: 'fuel_pump_no_start', label: 'Fuel pump no-start' },
  { id: 'ckp_sensor_no_start', label: 'CKP sensor no-start' },
];

const SAMPLE_DOCUMENT = `# Brake Pad Replacement - Front Disc Brakes

Objective: Replace the front brake pads on a light vehicle and inspect the brake rotor.

Procedure:
1. Raise the vehicle with a hydraulic jack and support it on jack stands.
2. Remove the front wheel with a socket wrench.
3. Remove the brake caliper bolts and lift the caliper aside.
4. Remove the worn brake pads.
5. Inspect the brake rotor thickness with a micrometer.
6. Install the new brake pads with a little brake grease on the backing plate.
7. Refit the caliper and torque the bolts to 85 Nm.
8. Refit the wheel and lower the vehicle.
9. Press the brake pedal several times and check for leaks.

Safety: Never work under a vehicle supported only by a jack. Wear eye protection.`;

const dateFormatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

function Chip({ children }: { children: React.ReactNode }) {
  return (
    <span className="rounded-full border border-slate-700 bg-slate-800/60 px-2 py-0.5 text-[10px] font-medium text-slate-300">
      {children}
    </span>
  );
}

export const InstructorStudio: React.FC = () => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [documentText, setDocumentText] = useState('');
  const [materialTitle, setMaterialTitle] = useState('');
  const [scenario, setScenario] = useState<FaultScenarioId | ''>('');
  const [generated, setGenerated] = useState<GeneratedExercise | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewLang, setPreviewLang] = useState<'en' | 'am'>('en');
  const [published, setPublished] = useState<WorkshopExercise | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [customExercises, setCustomExercises] = useState<WorkshopExercise[]>(() =>
    loadCustomExercises()
  );

  useEffect(() => {
    return subscribeToCustomExercises(() => setCustomExercises(loadCustomExercises()));
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setError(null);
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    const isText =
      file.type.startsWith('text/') || /\.(txt|md|markdown)$/i.test(file.name);
    if (!isPdf && !isText) {
      setError('Please upload a PDF, plain-text or Markdown file (.pdf, .txt, .md).');
      return;
    }

    setExtracting(true);
    try {
      const text = isPdf ? await extractPdfTextFromFile(file) : await file.text();
      if (!text.trim()) {
        setError(
          'No readable text was found in this document. If it is a scanned PDF, run OCR or paste the text manually.'
        );
        return;
      }
      setDocumentText(text);
      setMaterialTitle(file.name.replace(/\.[^.]+$/, ''));
      setGenerated(null);
      setPublished(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not extract text from the document: ${err.message}`
          : 'Could not extract text from the document.'
      );
    } finally {
      setExtracting(false);
    }
  };

  const handleGenerate = () => {
    setError(null);
    setPublished(null);
    try {
      const result = generateExerciseFromDocument({
        documentText,
        materialTitle: materialTitle || undefined,
        linkedFaultScenario: scenario || undefined,
      });
      setGenerated(result);
    } catch (err) {
      setGenerated(null);
      setError(
        err instanceof ExerciseGenerationError || err instanceof Error
          ? err.message
          : 'Could not generate an exercise from this document.'
      );
    }
  };

  const handlePublish = () => {
    if (!generated) return;
    try {
      const saved = saveCustomExercise(generated.exercise);
      setPublished(saved);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not publish this exercise.');
    }
  };

  const handleDelete = (id: string) => {
    deleteCustomExercise(id);
    if (published?.id === id) setPublished(null);
  };

  const previewSteps = generated?.exercise.steps || [];

  return (
    <div className="min-h-screen bg-[#0b0f17] font-['Plus_Jakarta_Sans',sans-serif] text-slate-100">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#0f1520] px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            to="/workshop"
            className="flex items-center gap-1.5 rounded-lg border border-slate-800 bg-[#151d2b] px-2.5 py-1.5 text-xs font-medium text-slate-300 hover:border-slate-700 hover:text-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to 3D Workshop
          </Link>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-white">
              Instructor Exercise Studio
            </h1>
            <p className="text-[11px] text-slate-400">
              Turn a TVET course document into a bilingual 3D practical exercise.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[10px] font-semibold tracking-wide text-cyan-200">
            ENGLISH + አማርኛ
          </span>
          <Link
            to="/workshop"
            className="flex items-center gap-1.5 rounded-lg bg-cyan-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            <PlayCircle className="h-3.5 w-3.5" /> Open Workshop
          </Link>
        </div>
      </header>

      <main className="mx-auto grid max-w-7xl gap-5 p-4 lg:grid-cols-2 lg:p-6">
        {/* Step 1: document input */}
        <section className="rounded-xl border border-slate-800 bg-[#101620] p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-500 text-xs font-bold text-slate-950">
              1
            </span>
            <h2 className="text-sm font-bold text-white">Upload or paste a TVET course document</h2>
          </div>

          <div
            className="mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-700 bg-[#0b1018] px-4 py-6 text-center hover:border-cyan-500/60"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter') fileInputRef.current?.click();
            }}
            role="button"
            tabIndex={0}
          >
            <Upload className="h-6 w-6 text-cyan-400" />
            <p className="mt-2 text-xs font-semibold text-slate-200">
              {extracting ? 'Extracting document text…' : 'Click to upload .pdf, .txt or .md'}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">
              PDFs and text files are parsed locally - no internet connection needed.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.txt,.md,.markdown,application/pdf,text/plain,text/markdown"
              className="hidden"
              onChange={(event) => void handleFile(event.target.files?.[0])}
            />
          </div>

          <label className="mt-4 block text-xs font-semibold text-slate-400" htmlFor="material-title">
            Material title
          </label>
          <input
            id="material-title"
            value={materialTitle}
            onChange={(event) => setMaterialTitle(event.target.value)}
            placeholder="e.g. Level 2 Brake System Service"
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b1018] px-3 py-2 text-xs text-white outline-none focus:border-cyan-400"
          />

          <label className="mt-3 block text-xs font-semibold text-slate-400" htmlFor="course-text">
            Course text
          </label>
          <textarea
            id="course-text"
            value={documentText}
            onChange={(event) => {
              setDocumentText(event.target.value);
              setGenerated(null);
            }}
            rows={10}
            placeholder="Paste the TVET procedure here, including numbered steps and safety notes..."
            className="mt-1 w-full resize-y rounded-lg border border-slate-700 bg-[#0b1018] px-3 py-2 font-mono text-[11px] leading-relaxed text-slate-100 outline-none focus:border-cyan-400"
          />

          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setDocumentText(SAMPLE_DOCUMENT);
                setMaterialTitle('Front Brake Pad Replacement');
                setGenerated(null);
                setError(null);
              }}
              className="flex items-center gap-1.5 rounded-lg border border-slate-700 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 hover:bg-slate-800"
            >
              <FileText className="h-3.5 w-3.5" /> Load sample document
            </button>
            <button
              type="button"
              onClick={() => {
                setDocumentText('');
                setMaterialTitle('');
                setGenerated(null);
                setError(null);
                setPublished(null);
              }}
              className="text-[11px] text-slate-500 hover:text-slate-300"
            >
              Clear
            </button>
          </div>

          <label className="mt-4 block text-xs font-semibold text-slate-400" htmlFor="scenario-select">
            Linked fault scenario
          </label>
          <select
            id="scenario-select"
            value={scenario}
            onChange={(event) => setScenario(event.target.value as FaultScenarioId | '')}
            className="mt-1 w-full rounded-lg border border-slate-700 bg-[#0b1018] px-3 py-2 text-xs text-cyan-100 outline-none focus:border-cyan-400"
          >
            {SCENARIO_OPTIONS.map((option) => (
              <option key={option.id || 'auto'} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={extracting || documentText.trim().length < 60}
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-cyan-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Sparkles className="h-4 w-4" /> Generate practical exercise
          </button>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-200">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>{error}</span>
            </div>
          )}
        </section>

        {/* Step 2: preview */}
        <section className="rounded-xl border border-slate-800 bg-[#101620] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-cyan-500 text-xs font-bold text-slate-950">
                2
              </span>
              <h2 className="text-sm font-bold text-white">Review the generated exercise</h2>
            </div>
            <div className="flex items-center gap-1 rounded-lg border border-slate-800 bg-[#0b1018] p-0.5">
              <button
                type="button"
                onClick={() => setPreviewLang('en')}
                className={`rounded px-2 py-1 text-[10px] font-semibold ${
                  previewLang === 'en' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setPreviewLang('am')}
                className={`rounded px-2 py-1 text-[10px] font-semibold ${
                  previewLang === 'am' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                አማርኛ
              </button>
            </div>
          </div>

          {!generated ? (
            <div className="mt-6 flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-800 px-6 py-16 text-center">
              <BookOpen className="h-8 w-8 text-slate-600" />
              <p className="mt-3 text-xs font-medium text-slate-400">
                Your generated exercise will appear here.
              </p>
              <p className="mt-1 max-w-xs text-[11px] text-slate-600">
                Steps are matched to 3D components, workshop tools and live diagnostic scenarios.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-3">
                <h3 className="text-sm font-bold text-white">{generated.exercise.title}</h3>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-300">
                  {generated.exercise.summary}
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <Chip>{generated.exercise.steps.length} steps</Chip>
                  <Chip>{generated.exercise.quiz.length} quiz questions</Chip>
                  <Chip>{generated.exercise.estimatedMinutes} min</Chip>
                  <Chip>{generated.exercise.category}</Chip>
                  <Chip>scenario: {generated.exercise.linkedFaultScenario}</Chip>
                </div>
              </div>

              {generated.warnings.map((warning) => (
                <div
                  key={warning}
                  className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-[11px] text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {warning}
                </div>
              ))}

              <ol className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                {previewSteps.map((step, index) => (
                  <li
                    key={step.id}
                    className="rounded-lg border border-slate-800 bg-[#0b1018] p-2.5 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-cyan-300">
                        {index + 1}. {previewLang === 'am' ? step.titleAm || step.title : step.title}
                      </span>
                      <div className="flex shrink-0 gap-1">
                        <Chip>{step.requiredToolId}</Chip>
                        <Chip>{step.targetComponentId}</Chip>
                      </div>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-300">
                      {previewLang === 'am'
                        ? step.instructionAm || step.instruction
                        : step.instruction}
                    </p>
                    {previewLang === 'am' && step.safetyNoteAm && (
                      <p className="mt-1 text-[10px] text-amber-300">⚠ {step.safetyNoteAm}</p>
                    )}
                  </li>
                ))}
              </ol>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePublish}
                  className="flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                >
                  <CheckCircle2 className="h-4 w-4" /> Publish to Workshop
                </button>
                <button
                  type="button"
                  onClick={() => setGenerated(null)}
                  className="rounded-lg border border-slate-700 px-3 py-2 text-xs font-medium text-slate-300 hover:bg-slate-800"
                >
                  Discard
                </button>
              </div>

              {published && (
                <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-[11px] text-emerald-200">
                  <p className="font-semibold">Published to the workshop task list.</p>
                  <Link
                    to={`/workshop/${published.id}`}
                    className="mt-1 inline-flex items-center gap-1 font-bold text-emerald-300 underline"
                  >
                    <PlayCircle className="h-3.5 w-3.5" /> Start {published.title} in the 3D Workshop
                  </Link>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Published exercises */}
        <section className="rounded-xl border border-slate-800 bg-[#101620] p-4 lg:col-span-2">
          <div className="flex items-center gap-2">
            <ListChecks className="h-4 w-4 text-cyan-400" />
            <h2 className="text-sm font-bold text-white">Published instructor exercises</h2>
            <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] text-slate-300">
              {customExercises.length}
            </span>
          </div>

          {customExercises.length === 0 ? (
            <p className="mt-3 text-[11px] text-slate-500">
              No custom exercises yet. Generate one above and publish it - it will appear in the
              3D Workshop task selector.
            </p>
          ) : (
            <div className="mt-3 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
              {customExercises.map((exercise) => (
                <div
                  key={exercise.id}
                  className="rounded-lg border border-slate-800 bg-[#0b1018] p-3 text-[11px]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-slate-100">{exercise.title}</p>
                    <button
                      type="button"
                      onClick={() => handleDelete(exercise.id)}
                      aria-label={`Delete ${exercise.title}`}
                      className="rounded p-1 text-slate-500 hover:bg-red-500/15 hover:text-red-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <p className="mt-1 text-slate-500">
                    {exercise.steps.length} steps · {exercise.metadata.materialTitle}
                  </p>
                  <p className="mt-1 text-slate-600">
                    {dateFormatter.format(new Date(exercise.metadata.createdAt))}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <Link
                      to={`/workshop/${exercise.id}`}
                      className="flex items-center gap-1 rounded border border-cyan-500/40 bg-cyan-500/10 px-2 py-1 font-semibold text-cyan-200 hover:bg-cyan-500/20"
                    >
                      <PlayCircle className="h-3 w-3" /> Open
                    </Link>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Wrench className="h-3 w-3" /> {exercise.category}
                    </span>
                    <span className="flex items-center gap-1 text-slate-500">
                      <Languages className="h-3 w-3" /> EN/አማ
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
};

export default InstructorStudio;

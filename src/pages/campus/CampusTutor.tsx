import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, BookOpen, Bot, Send, WifiOff, Wrench } from 'lucide-react';
import { useCampusStore } from '../../core/campusStore';
import { ct } from '../../core/i18n';
import { askCampusRagTutor } from '../../core/ragClient';
import type { RagCitation, TutorMode } from '../../core/types';

interface Msg {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  citations?: RagCitation[];
  notFound?: boolean;
  safetyBlocked?: boolean;
}

export const CampusTutor: React.FC = () => {
  const {
    currentUser,
    language,
    setLanguage,
    classes,
    materials,
    getAllowedClassIds,
    markLessonRead,
  } = useCampusStore();

  const [mode, setMode] = useState<TutorMode>('explain');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [activeDocId, setActiveDocId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Msg[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text:
        language === 'am'
          ? 'ሰላም! የምመልሰው ከክፍልዎ በተጫኑ PDF ፋይሎች ብቻ ነው፤ ገጽና ስም እጠቅሳለሁ።'
          : 'Welcome! I answer strictly from your enrolled class PDFs and cite the exact PDF name and page.',
    },
  ]);

  const allowedClassIds = useMemo(() => getAllowedClassIds(), [classes, currentUser]);
  const visibleMaterials = useMemo(
    () => materials.filter((m) => allowedClassIds.includes(m.classId)),
    [materials, allowedClassIds]
  );
  const activeDoc = visibleMaterials.find((m) => m.id === activeDocId) || visibleMaterials[0] || null;
  const isOffline = typeof navigator !== 'undefined' ? !navigator.onLine : false;

  const handleSend = async (promptOverride?: string) => {
    const q = (promptOverride ?? input).trim();
    if (!q || loading) return;
    if (!promptOverride) setInput('');
    setMessages((p) => [...p, { id: `u-${Date.now()}`, role: 'user', text: q }]);
    setLoading(true);
    const res = await askCampusRagTutor({
      question: q,
      language,
      mode,
      materials,
      allowedClassIds,
      linkedMaterialId: activeDoc?.id,
    });
    setMessages((p) => [
      ...p,
      {
        id: `a-${Date.now()}`,
        role: 'assistant',
        text: res.answer,
        citations: res.citations,
        notFound: res.notFound,
        safetyBlocked: res.safetyBlocked,
      },
    ]);
    setLoading(false);
  };

  return (
    <div className="flex h-screen w-screen flex-col bg-[#0a0f18] text-slate-100">
      <header className="flex items-center justify-between border-b border-slate-800 bg-[#0f1623] px-4 py-3">
        <div className="flex items-center gap-3">
          <Link
            to="/campus"
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{ct('brand', language)}</span>
          </Link>
          <div className="flex items-center gap-2 text-sm font-bold text-sky-400">
            <Bot className="h-4 w-4" />
            <span>{ct('tutor_chat', language)}</span>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link
            to="/campus/workshop"
            className="flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
          >
            <Wrench className="h-3.5 w-3.5" />
            <span>{ct('open_workshop', language)}</span>
          </Link>
          <div className="flex rounded-lg border border-slate-700 bg-slate-900 p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setLanguage('en')}
              className={`rounded px-2.5 py-1 font-semibold ${language === 'en' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}
            >
              English
            </button>
            <button
              type="button"
              onClick={() => setLanguage('am')}
              className={`rounded px-2.5 py-1 font-semibold ${language === 'am' ? 'bg-sky-600 text-white' : 'text-slate-400'}`}
            >
              አማርኛ
            </button>
          </div>
        </div>
      </header>

      {isOffline && (
        <div className="flex items-center gap-2 border-b border-amber-500/40 bg-amber-950/70 px-4 py-2 text-xs text-amber-200">
          <WifiOff className="h-4 w-4" />
          <span>{ct('offline_notice', language)}</span>
        </div>
      )}

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-12">
        <aside className="overflow-y-auto border-r border-slate-800 bg-[#0d1421] p-4 md:col-span-4">
          <h2 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            Your Class PDFs ({visibleMaterials.length})
          </h2>
          <div className="space-y-2">
            {visibleMaterials.map((mat) => (
              <button
                key={mat.id}
                type="button"
                onClick={() => {
                  setActiveDocId(mat.id);
                  markLessonRead(mat.id);
                }}
                className={`w-full rounded-xl border p-3 text-left transition-colors ${
                  activeDoc?.id === mat.id
                    ? 'border-sky-400 bg-sky-600/15'
                    : 'border-slate-800 bg-slate-900/70 hover:border-slate-600'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <BookOpen className="h-3.5 w-3.5 text-sky-400" />
                  <span className="truncate">{mat.title}</span>
                </div>
                <div className="mt-1 text-[11px] text-slate-400">
                  {mat.unit} • {mat.pageCount} pages • {mat.chunks.length} RAG chunks
                </div>
              </button>
            ))}
          </div>
          {activeDoc && (
            <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950 p-3">
              <div className="mb-2 text-[11px] font-bold uppercase text-sky-400">
                Cached Lesson Reader (Offline Ready)
              </div>
              <div className="max-h-60 space-y-2 overflow-y-auto text-xs text-slate-300">
                {activeDoc.pages.map((p) => (
                  <div key={p.pageNumber} className="rounded bg-slate-900 p-2">
                    <div className="mb-1 text-[10px] font-bold text-emerald-400">
                      Page {p.pageNumber}
                    </div>
                    <p>{p.text}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        <main className="flex min-h-0 flex-col p-4 md:col-span-8">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {(['explain', 'quiz', 'guide', 'why_wrong'] as TutorMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                  mode === m ? 'bg-sky-600 text-white' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                }`}
              >
                {ct(`mode_${m}`, language)}
              </button>
            ))}
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto rounded-2xl border border-slate-800 bg-[#0d1421] p-4 text-sm">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`max-w-2xl rounded-xl px-3.5 py-2.5 ${
                  m.role === 'user'
                    ? 'ml-auto bg-sky-600/25 text-sky-100'
                    : m.safetyBlocked
                    ? 'border border-amber-500/40 bg-amber-950/70 text-amber-200'
                    : 'bg-slate-800/90 text-slate-100'
                }`}
              >
                <p className="whitespace-pre-wrap">{m.text}</p>
                {m.citations && m.citations.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {m.citations.map((c, idx) => (
                      <span
                        key={idx}
                        className="rounded border border-sky-500/30 bg-slate-900 px-2 py-0.5 text-[11px] text-sky-300"
                      >
                        Source: {c.materialTitle}, p.{c.pageNumber}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="mt-3 flex gap-2"
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                language === 'am'
                  ? 'ስለ ዘይት መቀየር፣ ባትሪ፣ P0301 ወይም P0171 በአማርኛ ይጠይቁ...'
                  : 'Ask about oil change torque, negative battery terminal, P0301, P0171...'
              }
              className="flex-1 rounded-xl border border-slate-700 bg-slate-900 px-4 py-2.5 text-sm text-white placeholder:text-slate-500 outline-none focus:border-sky-400"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="flex items-center gap-1.5 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-sky-500 disabled:opacity-50"
            >
              <Send className="h-4 w-4" />
              <span>Send</span>
            </button>
          </form>
        </main>
      </div>
    </div>
  );
};

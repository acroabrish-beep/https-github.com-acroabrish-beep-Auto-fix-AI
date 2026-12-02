import React from 'react';
import { Award, CheckCircle2, Printer, X } from 'lucide-react';
import { PRACTICAL_TASKS } from '../trades/automotiveData';
import type { WorkshopProgressRecord } from '../trades/types';

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  studentName: string;
  progress: WorkshopProgressRecord;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  open,
  onClose,
  studentName,
  progress,
}) => {
  if (!open) return null;

  const completedTasks = PRACTICAL_TASKS.filter((t) =>
    progress.completedTaskIds.includes(t.id)
  );
  const averageScore = completedTasks.length
    ? Math.round(
        completedTasks.reduce(
          (sum, t) => sum + (progress.bestScores[t.id] ?? 100),
          0
        ) / completedTasks.length
      )
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cert-title"
    >
      <div className="w-full max-w-2xl rounded-xl border border-amber-500/40 bg-[#0f1623] p-6 text-slate-100 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-2 text-amber-300">
            <Award className="h-5 w-5" />
            <span className="text-sm font-semibold">AutoFix AI TVET Virtual Workshop Credential</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close certificate"
            className="rounded-lg border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 rounded-xl border border-amber-500/30 bg-[#0b111b] p-6 text-center">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyan-400">
            Certificate of Practical Competence
          </p>
          <h2 id="cert-title" className="mt-3 text-2xl font-bold text-white">
            {studentName || 'Automotive TVET Trainee'}
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Has successfully completed hands-on 3D workshop procedures in{' '}
            <strong className="text-white">Automotive Mechanics &amp; Diagnostics</strong>.
          </p>

          <div className="mt-5 grid grid-cols-3 gap-3 rounded-lg border border-slate-800 bg-[#111927] p-3 text-xs">
            <div>
              <p className="text-slate-400">Practicals Passed</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-300">
                {completedTasks.length} / {PRACTICAL_TASKS.length}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Practical Avg</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-cyan-300">
                {averageScore}%
              </p>
            </div>
            <div>
              <p className="text-slate-400">Issued Date</p>
              <p className="mt-1 font-mono text-sm font-semibold tabular-nums text-white">
                {new Date().toLocaleDateString()}
              </p>
            </div>
          </div>

          {completedTasks.length > 0 && (
            <div className="mt-4 text-left">
              <p className="mb-2 text-xs font-semibold text-slate-400">Verified Competencies</p>
              <ul className="grid gap-1.5 text-xs text-slate-200 sm:grid-cols-2">
                {completedTasks.map((task) => (
                  <li key={task.id} className="flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate">{task.title}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="mt-5 flex justify-end gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-lg border border-slate-700 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Printer className="h-4 w-4" /> Print Certificate
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

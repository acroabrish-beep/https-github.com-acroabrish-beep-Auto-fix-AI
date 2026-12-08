import React from 'react';
import { Award, CheckCircle2, Download, Printer, X } from 'lucide-react';
import { PRACTICAL_TASKS } from '../trades/automotiveData';
import type { PracticalTask, WorkshopProgressRecord } from '../trades/types';

interface CertificateModalProps {
  open: boolean;
  onClose: () => void;
  studentName: string;
  progress: WorkshopProgressRecord;
  /** Built-in plus instructor-generated tasks. */
  tasks?: PracticalTask[];
}

const CERT_WIDTH = 1600;
const CERT_HEIGHT = 1130;

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(/\s+/);
  let line = '';
  let cursorY = y;
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width > maxWidth && line) {
      ctx.fillText(line, x, cursorY);
      line = word;
      cursorY += lineHeight;
    } else {
      line = candidate;
    }
  }
  if (line) ctx.fillText(line, x, cursorY);
  return cursorY;
}

export const CertificateModal: React.FC<CertificateModalProps> = ({
  open,
  onClose,
  studentName,
  progress,
  tasks,
}) => {
  if (!open) return null;

  const allTasks = tasks && tasks.length > 0 ? tasks : PRACTICAL_TASKS;
  const completedTasks = allTasks.filter((task) =>
    progress.completedTaskIds.includes(task.id)
  );
  const averageScore = completedTasks.length
    ? Math.round(
        completedTasks.reduce(
          (sum, task) => sum + (progress.bestScores[task.id] ?? 100),
          0
        ) / completedTasks.length
      )
    : 0;

  const displayName = studentName || 'Automotive TVET Trainee';
  const issuedDate = new Date().toLocaleDateString();

  const handleDownload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = CERT_WIDTH;
    canvas.height = CERT_HEIGHT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background + double border
    ctx.fillStyle = '#0b111b';
    ctx.fillRect(0, 0, CERT_WIDTH, CERT_HEIGHT);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 6;
    ctx.strokeRect(44, 44, CERT_WIDTH - 88, CERT_HEIGHT - 88);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.lineWidth = 2;
    ctx.strokeRect(66, 66, CERT_WIDTH - 132, CERT_HEIGHT - 132);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#22d3ee';
    ctx.font = 'bold 26px Inter, Arial, sans-serif';
    ctx.fillText('AUTOFIX AI • TVET VIRTUAL WORKSHOP', CERT_WIDTH / 2, 160);

    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 56px Inter, Arial, sans-serif';
    ctx.fillText('Certificate of Practical Competence', CERT_WIDTH / 2, 258);

    ctx.fillStyle = '#94a3b8';
    ctx.font = '22px Inter, Arial, sans-serif';
    ctx.fillText('This certifies that', CERT_WIDTH / 2, 330);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 70px Inter, Arial, sans-serif';
    ctx.fillText(displayName, CERT_WIDTH / 2, 430);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '24px Inter, Arial, sans-serif';
    wrapCanvasText(
      ctx,
      'has successfully completed hands-on 3D workshop procedures in Automotive Mechanics & Diagnostics, including tool selection, component inspection, measurement and fault diagnosis.',
      CERT_WIDTH / 2,
      505,
      CERT_WIDTH - 300,
      36
    );

    // Stats row
    const stats: Array<[string, string]> = [
      ['PRACTICALS PASSED', `${completedTasks.length} / ${allTasks.length}`],
      ['PRACTICAL AVERAGE', `${averageScore}%`],
      ['ISSUED DATE', issuedDate],
    ];
    const boxWidth = 360;
    const gap = 40;
    const startX = (CERT_WIDTH - (stats.length * boxWidth + (stats.length - 1) * gap)) / 2;
    stats.forEach(([label, value], index) => {
      const x = startX + index * (boxWidth + gap);
      ctx.fillStyle = '#111927';
      ctx.fillRect(x, 590, boxWidth, 110);
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 2;
      ctx.strokeRect(x, 590, boxWidth, 110);
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 16px Inter, Arial, sans-serif';
      ctx.fillText(label, x + boxWidth / 2, 628);
      ctx.fillStyle = index === 1 ? '#22d3ee' : index === 0 ? '#34d399' : '#ffffff';
      ctx.font = 'bold 32px Inter, Arial, sans-serif';
      ctx.fillText(value, x + boxWidth / 2, 672);
    });

    // Verified competencies (two columns)
    if (completedTasks.length > 0) {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 20px Inter, Arial, sans-serif';
      ctx.fillText('VERIFIED COMPETENCIES', 130, 770);
      ctx.font = '20px Inter, Arial, sans-serif';
      const half = Math.ceil(completedTasks.length / 2);
      completedTasks.slice(0, 12).forEach((task, index) => {
        const column = index < half ? 0 : 1;
        const row = index < half ? index : index - half;
        const x = 150 + column * 700;
        const y = 810 + row * 36;
        ctx.fillStyle = '#34d399';
        ctx.fillText('✓', x, y);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillText(task.title.slice(0, 52), x + 28, y);
      });
    }

    // Footer
    ctx.textAlign = 'center';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(250, 1010);
    ctx.lineTo(650, 1010);
    ctx.moveTo(950, 1010);
    ctx.lineTo(1350, 1010);
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px Inter, Arial, sans-serif';
    ctx.fillText('Workshop Instructor', 450, 1042);
    ctx.fillText('TVET Assessment Office', 1150, 1042);
    ctx.fillStyle = '#64748b';
    ctx.font = '16px Inter, Arial, sans-serif';
    ctx.fillText(
      'Simulated training credential • AutoFix AI Virtual TVET Workshop',
      CERT_WIDTH / 2,
      1080
    );

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `AutoFix-AI-TVET-Certificate-${new Date().toISOString().slice(0, 10)}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    }, 'image/png');
  };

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
            {displayName}
          </h2>
          <p className="mt-2 text-sm text-slate-300">
            Has successfully completed hands-on 3D workshop procedures in{' '}
            <strong className="text-white">Automotive Mechanics &amp; Diagnostics</strong>.
          </p>

          <div className="mt-5 grid grid-cols-3 gap-3 rounded-lg border border-slate-800 bg-[#111927] p-3 text-xs">
            <div>
              <p className="text-slate-400">Practicals Passed</p>
              <p className="mt-1 font-mono text-lg font-bold tabular-nums text-emerald-300">
                {completedTasks.length} / {allTasks.length}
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
                {issuedDate}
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
            onClick={handleDownload}
            className="flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-4 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
          >
            <Download className="h-4 w-4" /> Download PNG
          </button>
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

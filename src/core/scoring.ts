import type { PracticalAttempt, QuizAttempt } from './types';

export interface StudentProgressSummary {
  studentId: string;
  studentName: string;
  lessonsRead: number;
  quizAvgPct: number;
  tasksCompleted: number;
  mistakes: number;
  safetyViolations: number;
  timeSpentMin: number;
}

export function computeScorePct(score: number, maxScore: number): number {
  if (maxScore <= 0) return 0;
  return Math.round((Math.max(0, score) / maxScore) * 100);
}

export function gradeLabel(pct: number): string {
  if (pct >= 90) return 'A (Distinction)';
  if (pct >= 80) return 'B (Proficient)';
  if (pct >= 70) return 'C (Competent)';
  if (pct >= 60) return 'D (Needs Practice)';
  return 'F (Retry Required)';
}

export function aggregateStudentProgress(params: {
  students: Array<{ id: string; name: string }>;
  lessonsReadByStudent: Record<string, string[]>;
  quizAttempts: QuizAttempt[];
  practicalAttempts: PracticalAttempt[];
}): StudentProgressSummary[] {
  const { students, lessonsReadByStudent, quizAttempts, practicalAttempts } = params;
  return students.map((s) => {
    const qList = quizAttempts.filter((q) => q.studentId === s.id);
    const pList = practicalAttempts.filter((p) => p.studentId === s.id);
    const quizAvgPct =
      qList.length > 0
        ? Math.round(qList.reduce((acc, q) => acc + q.scorePct, 0) / qList.length)
        : 0;
    const completedTaskIds = new Set(
      pList.filter((p) => p.status !== 'in_progress').map((p) => p.taskId)
    );
    const mistakes = pList.reduce((acc, p) => acc + p.mistakes, 0);
    const safetyViolations = pList.reduce((acc, p) => acc + p.safetyViolations, 0);
    const timeSpentSec = pList.reduce((acc, p) => acc + p.durationSec, 0);

    return {
      studentId: s.id,
      studentName: s.name,
      lessonsRead: (lessonsReadByStudent[s.id] || []).length,
      quizAvgPct,
      tasksCompleted: completedTaskIds.size,
      mistakes,
      safetyViolations,
      timeSpentMin: Number((timeSpentSec / 60).toFixed(1)),
    };
  });
}

function csvEscape(value: string | number): string {
  const s = String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function buildProgressCsv(rows: StudentProgressSummary[]): string {
  const headers = [
    'Student Name',
    'Lessons Read',
    'Quiz Avg (%)',
    'Workshop Tasks Done',
    'Mistakes',
    'Safety Violations',
    'Time Spent (min)',
  ];
  const lines = [headers.join(',')];
  for (const r of rows) {
    lines.push(
      [
        csvEscape(r.studentName),
        r.lessonsRead,
        r.quizAvgPct,
        r.tasksCompleted,
        r.mistakes,
        r.safetyViolations,
        r.timeSpentMin,
      ].join(',')
    );
  }
  return lines.join('\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

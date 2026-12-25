import React from 'react';
import { ClipboardCheck, Eye } from 'lucide-react';
import type { Batch, Exam, ExamSubmission } from '../types/lms';
import {
  formatDurationCompact,
  getSubmissionReasonLabel,
  isTerminatedReason,
  rankSubmissions,
} from '../utils/scoring';

interface StudentResultsViewProps {
  studentId: string;
  exams: Exam[];
  batches: Batch[];
  submissions: ExamSubmission[];
  onInspectSubmission: (exam: Exam, submission: ExamSubmission, rank: number) => void;
}

export const StudentResultsView: React.FC<StudentResultsViewProps> = ({
  studentId,
  exams,
  batches,
  submissions,
  onInspectSubmission,
}) => {
  const mySubmissions = submissions.filter((s) => s.studentId === studentId);
  const examMap = new Map(exams.map((e) => [e.id, e]));
  const batchMap = new Map(batches.map((b) => [b.id, b.title]));

  if (mySubmissions.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center">
        <ClipboardCheck className="mx-auto h-9 w-9 text-slate-300" aria-hidden="true" />
        <h2 className="mt-4 font-display text-base font-bold text-slate-900">
          No completed exams yet
        </h2>
        <p className="mt-1.5 text-sm text-slate-500">
          Open one of your permitted batches and select Test Portal to take an available MCQ test.
        </p>
      </div>
    );
  }

  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="border-b border-slate-200 px-5 py-4">
        <h2 className="font-display text-base font-bold text-slate-900">Completed exams</h2>
        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
          {mySubmissions.length} {mySubmissions.length === 1 ? 'attempt' : 'attempts'} recorded
        </p>
      </div>

      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
          <thead className="bg-emerald-50/60 text-xs font-semibold text-[#072019]">
            <tr>
              <th className="px-5 py-3">Exam</th>
              <th className="px-4 py-3 text-right">Score</th>
              <th className="px-4 py-3 text-right">Rank</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-5 py-3 text-right">Review</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {mySubmissions.map((sub) => {
              const exam = examMap.get(sub.examId);
              if (!exam) return null;
              const ranked = rankSubmissions(
                submissions.filter((s) => s.examId === exam.id),
              );
              const myRank = ranked.find((r) => r.id === sub.id)?.rank ?? 1;
              const terminated = isTerminatedReason(sub.reason);

              return (
                <tr key={sub.id} className="hover:bg-emerald-50/40">
                  <td className="px-5 py-3.5">
                    <p className="font-semibold text-[#072019]">{exam.title}</p>
                    <p className="text-xs text-slate-500">
                      {batchMap.get(exam.batchId) ?? 'Batch'} · {formatDurationCompact(sub.timeTakenSeconds)}
                    </p>
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-sm font-bold tabular-nums text-[#072019] whitespace-nowrap">
                    {sub.score} / {sub.maxScore}
                  </td>
                  <td className="px-4 py-3.5 text-right font-mono text-sm font-semibold tabular-nums text-emerald-700 whitespace-nowrap">
                    #{myRank}
                  </td>
                  <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                    <span className={terminated ? 'font-semibold text-red-700' : 'text-emerald-700 font-medium'}>
                      {getSubmissionReasonLabel(sub.reason)}
                    </span>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() => onInspectSubmission(exam, sub, myRank)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-800 hover:text-emerald-700 hover:underline whitespace-nowrap"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      Answer sheet
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
};

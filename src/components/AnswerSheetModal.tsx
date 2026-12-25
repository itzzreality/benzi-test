import React from 'react';
import { CheckCircle2, MinusCircle, X, XCircle } from 'lucide-react';
import type { Exam, ExamSubmission, OptionKey } from '../types/lms';
import {
  evaluateExamSubmission,
  formatDurationCompact,
  formatMarksDelta,
  getSubmissionReasonLabel,
  isTerminatedReason,
} from '../utils/scoring';

interface AnswerSheetModalProps {
  exam: Exam;
  submission: ExamSubmission;
  rank?: number;
  onClose: () => void;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const AnswerSheetModal: React.FC<AnswerSheetModalProps> = ({
  exam,
  submission,
  rank,
  onClose,
}) => {
  const summary = evaluateExamSubmission(exam, submission.answers);
  const terminated = isTerminatedReason(submission.reason);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="answer-sheet-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              Answer Sheet · {exam.title}
            </p>
            <h2 id="answer-sheet-title" className="mt-0.5 font-display text-lg font-bold text-slate-900">
              {submission.studentName}
            </h2>
            <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
              {submission.studentPhone} · {submission.studentEmail}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close answer sheet"
            className="rounded-md p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-2 gap-4 border-b border-slate-200 bg-slate-50 px-5 py-4 sm:grid-cols-5 sm:px-6">
          <div>
            <p className="text-xs text-slate-500">Final Score</p>
            <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-slate-900">
              {summary.score} / {summary.maxScore}
            </p>
          </div>
          {rank !== undefined && (
            <div>
              <p className="text-xs text-slate-500">Class Rank</p>
              <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-emerald-700">
                #{rank}
              </p>
            </div>
          )}
          <div>
            <p className="text-xs text-slate-500">Correct</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-emerald-700">
              {summary.correctCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Wrong</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-red-700">
              {summary.wrongCount}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Unattempted</p>
            <p className="mt-0.5 font-mono text-base font-semibold tabular-nums text-slate-700">
              {summary.unattemptedCount}
            </p>
          </div>
        </div>

        {/* Submission Metadata */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-2.5 text-xs text-slate-600 sm:px-6">
          <span className={terminated ? 'font-semibold text-red-700' : 'font-medium text-slate-700'}>
            Status: {getSubmissionReasonLabel(submission.reason)}
          </span>
          <span className="font-mono tabular-nums text-slate-500">
            Time taken: {formatDurationCompact(submission.timeTakenSeconds)} · +{exam.marksPerCorrect} / -{exam.negativeMarks}
          </span>
        </div>

        {/* Questions Review */}
        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
          {exam.questions.map((question, idx) => {
            const evaluation = summary.evaluations[idx];
            const isCorrect = evaluation.status === 'correct';
            const isWrong = evaluation.status === 'wrong';

            return (
              <article
                key={question.id}
                className="rounded-lg border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-semibold leading-snug text-slate-900">
                    <span className="mr-1.5 font-mono text-xs text-slate-500">Q{idx + 1}.</span>
                    {question.prompt}
                  </p>
                  <div className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
                    {isCorrect ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                    ) : isWrong ? (
                      <XCircle className="h-4 w-4 text-red-700" aria-hidden="true" />
                    ) : (
                      <MinusCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    )}
                    <span
                      className={`font-mono text-xs font-semibold tabular-nums ${
                        isCorrect
                          ? 'text-emerald-700'
                          : isWrong
                            ? 'text-red-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {isCorrect ? 'Right' : isWrong ? 'Wrong' : 'Unattempted'} ({formatMarksDelta(evaluation.marksDelta)})
                    </span>
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {OPTION_KEYS.map((opt) => {
                    const isSelected = evaluation.selectedOption === opt;
                    const isRightAnswer = evaluation.correctOption === opt;

                    let style = 'border-slate-200 bg-slate-50/50 text-slate-700';
                    let marker = '';
                    if (isRightAnswer) {
                      style = 'border-emerald-300 bg-emerald-50 text-emerald-950 font-medium';
                      marker = isSelected ? 'Your answer · Correct' : 'Correct answer';
                    } else if (isSelected && !isRightAnswer) {
                      style = 'border-red-300 bg-red-50 text-red-950 font-medium';
                      marker = 'Your answer · Wrong';
                    }

                    return (
                      <div
                        key={opt}
                        className={`flex items-start justify-between gap-2 rounded-md border px-3 py-2 text-xs ${style}`}
                      >
                        <span>
                          <span className="mr-1.5 font-mono font-semibold">{opt}.</span>
                          {question.options[opt]}
                        </span>
                        {marker && (
                          <span className="shrink-0 text-[11px] font-semibold whitespace-nowrap">
                            {marker}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {question.explanation && (
                  <div className="mt-3 rounded-lg border border-emerald-200/80 bg-[#F4F8F5] px-3.5 py-2.5 text-xs text-slate-700">
                    <span className="font-semibold text-[#072019]">Solution: </span>
                    <span className="whitespace-pre-wrap">{question.explanation}</span>
                  </div>
                )}
              </article>
            );
          })}
        </div>

        <div className="flex justify-end border-t border-slate-200 bg-[#F4F8F5] px-5 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#063529] px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
          >
            Close Answer Sheet
          </button>
        </div>
      </div>
    </div>
  );
};

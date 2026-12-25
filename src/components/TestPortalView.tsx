import React, { useMemo, useState } from 'react';
import { ClipboardCheck, Eye, Plus, Trash2 } from 'lucide-react';
import type {
  Batch,
  BatchFolder,
  Exam,
  ExamQuestion,
  ExamSubmission,
  OptionKey,
} from '../types/lms';
import {
  formatDurationCompact,
  getSubmissionReasonLabel,
  isTerminatedReason,
  rankSubmissions,
} from '../utils/scoring';
import { generateId } from '../utils/validation';
import { ConfirmModal } from './UIPrimitives';

interface TestPortalViewProps {
  batches: Batch[];
  folders: BatchFolder[];
  exams: Exam[];
  submissions: ExamSubmission[];
  initialTab?: 'results' | 'create';
  initialExamId?: string | null;
  initialBatchId?: string | null;
  initialFolderId?: string | null;
  onCreateExam: (exam: Omit<Exam, 'id' | 'createdAt'>) => void;
  onDeleteExam: (examId: string) => void;
  onInspectSubmission: (exam: Exam, submission: ExamSubmission, rank: number) => void;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

function emptyQuestionDraft(): ExamQuestion {
  return {
    id: generateId('q'),
    prompt: '',
    options: { A: '', B: '', C: '', D: '' },
    correctOption: 'A',
    explanation: '',
  };
}

export const TestPortalView: React.FC<TestPortalViewProps> = ({
  batches,
  folders,
  exams,
  submissions,
  initialTab = 'results',
  initialExamId = null,
  initialBatchId = null,
  initialFolderId = null,
  onCreateExam,
  onDeleteExam,
  onInspectSubmission,
}) => {
  const [activeTab, setActiveTab] = useState<'results' | 'create'>(initialTab);
  const [selectedExamId, setSelectedExamId] = useState<string>(
    initialExamId || exams[0]?.id || '',
  );
  const [examToDelete, setExamToDelete] = useState<Exam | null>(null);

  // Create Exam Builder State
  const [title, setTitle] = useState('');
  const [batchId, setBatchId] = useState(initialBatchId || batches[0]?.id || '');
  const [folderId, setFolderId] = useState<string>(initialFolderId || '');
  const [durationMinutes, setDurationMinutes] = useState('15');
  const [marksPerCorrect, setMarksPerCorrect] = useState('4');
  const [negativeMarks, setNegativeMarks] = useState('1');
  const [questions, setQuestions] = useState<ExamQuestion[]>([emptyQuestionDraft()]);
  const [builderError, setBuilderError] = useState<string | null>(null);

  const activeExam = exams.find((e) => e.id === selectedExamId) ?? exams[0] ?? null;

  const rankedSubs = useMemo(() => {
    if (!activeExam) return [];
    const examSubs = submissions.filter((s) => s.examId === activeExam.id);
    return rankSubmissions(examSubs);
  }, [activeExam, submissions]);

  const batchMap = useMemo(() => new Map(batches.map((b) => [b.id, b.title])), [batches]);
  const folderMap = useMemo(() => new Map(folders.map((f) => [f.id, f.name])), [folders]);
  const foldersForBatch = useMemo(
    () => folders.filter((f) => f.batchId === batchId),
    [batchId, folders],
  );

  const updateQuestion = (idx: number, patch: Partial<ExamQuestion>) => {
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)),
    );
  };

  const updateOption = (idx: number, key: OptionKey, value: string) => {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === idx ? { ...q, options: { ...q.options, [key]: value } } : q,
      ),
    );
  };

  const handleSaveExam = (e: React.FormEvent) => {
    e.preventDefault();
    setBuilderError(null);

    if (!title.trim()) {
      setBuilderError('Enter an exam title.');
      return;
    }
    if (!batchId) {
      setBuilderError('Create a batch first and select a target batch.');
      return;
    }
    const dur = Number(durationMinutes);
    const pos = Number(marksPerCorrect);
    const neg = Number(negativeMarks);
    if (!Number.isFinite(dur) || dur <= 0) {
      setBuilderError('Duration must be a positive number of minutes.');
      return;
    }
    if (!Number.isFinite(pos) || pos <= 0) {
      setBuilderError('Marks per correct answer must be greater than zero.');
      return;
    }
    if (!Number.isFinite(neg) || neg < 0) {
      setBuilderError('Negative marking must be 0 or greater.');
      return;
    }
    if (questions.length === 0) {
      setBuilderError('Add at least one multiple-choice question.');
      return;
    }
    for (let i = 0; i < questions.length; i += 1) {
      const q = questions[i];
      if (!q.prompt.trim()) {
        setBuilderError(`Enter the question prompt for Question ${i + 1}.`);
        return;
      }
      for (const opt of OPTION_KEYS) {
        if (!q.options[opt].trim()) {
          setBuilderError(`Fill in Option ${opt} for Question ${i + 1}.`);
          return;
        }
      }
    }

    onCreateExam({
      title: title.trim(),
      batchId,
      folderId: folderId || null,
      durationMinutes: Math.round(dur),
      marksPerCorrect: pos,
      negativeMarks: neg,
      questions: questions.map((q) => ({
        ...q,
        prompt: q.prompt.trim(),
        options: {
          A: q.options.A.trim(),
          B: q.options.B.trim(),
          C: q.options.C.trim(),
          D: q.options.D.trim(),
        },
        explanation: q.explanation?.trim() || undefined,
      })),
    });

    setTitle('');
    setDurationMinutes('15');
    setMarksPerCorrect('4');
    setNegativeMarks('1');
    setQuestions([emptyQuestionDraft()]);
    setActiveTab('results');
  };

  return (
    <div className="space-y-6">
      {/* Mode Switch Tabs */}
      <div
        role="tablist"
        aria-label="Test portal sections"
        className="flex w-full gap-1 rounded-lg bg-emerald-950/10 p-1 sm:w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'results'}
          onClick={() => setActiveTab('results')}
          className={`flex-1 rounded-md px-4 py-2 text-xs font-semibold transition whitespace-nowrap sm:flex-initial sm:text-sm ${
            activeTab === 'results'
              ? 'bg-white text-[#072019] shadow-sm'
              : 'text-emerald-950/70 hover:text-[#072019]'
          }`}
        >
          Results & Rankings
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'create'}
          onClick={() => setActiveTab('create')}
          className={`flex-1 rounded-md px-4 py-2 text-xs font-semibold transition whitespace-nowrap sm:flex-initial sm:text-sm ${
            activeTab === 'create'
              ? 'bg-white text-[#072019] shadow-sm'
              : 'text-emerald-950/70 hover:text-[#072019]'
          }`}
        >
          Add Exam
        </button>
      </div>

      {/* TAB 1: RESULTS, RANKINGS & ANSWER SHEET VIEWER */}
      {activeTab === 'results' && (
        <div className="space-y-6">
          {exams.length === 0 ? (
            <div className="rounded-xl border border-emerald-950/10 bg-white px-6 py-14 text-center">
              <ClipboardCheck className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">No exams created yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Switch to Add Exam to build a full batch exam or a subject-wise folder test.
              </p>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
              >
                <Plus className="h-4 w-4" />
                Add Exam
              </button>
            </div>
          ) : (
            <>
              <div className="flex flex-col gap-4 rounded-xl border border-emerald-950/10 bg-white p-5 sm:flex-row sm:items-end sm:justify-between">
                <div className="w-full sm:max-w-md">
                  <label htmlFor="select-exam" className="block text-xs font-semibold text-slate-600">
                    Select exam to inspect
                  </label>
                  <select
                    id="select-exam"
                    value={activeExam?.id ?? ''}
                    onChange={(e) => setSelectedExamId(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-[#072019] focus:border-emerald-700 focus:outline-none"
                  >
                    {exams.map((ex) => {
                      const scope = ex.folderId
                        ? folderMap.get(ex.folderId) ?? 'Folder'
                        : 'Full exam';
                      return (
                        <option key={ex.id} value={ex.id}>
                          {ex.title} ({batchMap.get(ex.batchId) ?? 'Batch'} · {scope})
                        </option>
                      );
                    })}
                  </select>
                </div>

                {activeExam && (
                  <div className="flex flex-wrap items-center gap-3">
                    <p className="text-xs text-slate-600 tabular-nums">
                      {activeExam.folderId ? folderMap.get(activeExam.folderId) ?? 'Folder test' : 'Full exam'} · {activeExam.questions.length} Qs · {activeExam.durationMinutes} min · +{activeExam.marksPerCorrect} / -{activeExam.negativeMarks}
                    </p>
                    <button
                      type="button"
                      onClick={() => setExamToDelete(activeExam)}
                      className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete exam
                    </button>
                  </div>
                )}
              </div>

              <section className="overflow-hidden rounded-xl border border-emerald-950/10 bg-white">
                <div className="border-b border-slate-200 px-5 py-4">
                  <h2 className="font-display text-base font-bold text-[#072019]">
                    Class Rankings & Scores
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Sorted highest score to lowest. Click any student row to inspect their complete Answer Sheet and solutions.
                  </p>
                </div>

                {rankedSubs.length === 0 ? (
                  <div className="px-6 py-12 text-center">
                    <p className="text-sm font-semibold text-[#072019]">No submissions yet</p>
                    <p className="mt-1 text-xs text-slate-500">
                      Student scores and class ranks will appear here once attempts are submitted.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                      <thead className="bg-emerald-50/60 text-xs font-semibold text-[#072019]">
                        <tr>
                          <th className="px-5 py-3">Rank</th>
                          <th className="px-4 py-3">Student</th>
                          <th className="px-4 py-3 text-right">Correct / Wrong</th>
                          <th className="px-4 py-3 text-right">Final Score</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-5 py-3 text-right">Sheet</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {rankedSubs.map((sub) => {
                          const terminated = isTerminatedReason(sub.reason);
                          return (
                            <tr
                              key={sub.id}
                              onClick={() => activeExam && onInspectSubmission(activeExam, sub, sub.rank)}
                              className="cursor-pointer transition hover:bg-emerald-50/50"
                            >
                              <td className="px-5 py-3.5 font-mono text-sm font-bold tabular-nums text-[#072019]">
                                #{sub.rank}
                              </td>
                              <td className="px-4 py-3.5">
                                <p className="font-semibold text-[#072019]">{sub.studentName}</p>
                                <p className="font-mono text-xs text-slate-500 tabular-nums">
                                  {sub.studentPhone} · {formatDurationCompact(sub.timeTakenSeconds)}
                                </p>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                                <span className="text-emerald-700">{sub.correctCount} right</span>
                                {' · '}
                                <span className="text-red-700">{sub.wrongCount} wrong</span>
                              </td>
                              <td className="px-4 py-3.5 text-right font-mono text-sm font-bold tabular-nums text-[#072019] whitespace-nowrap">
                                {sub.score} / {sub.maxScore}
                              </td>
                              <td className="px-4 py-3.5 text-xs whitespace-nowrap">
                                <span className={terminated ? 'font-semibold text-red-700' : 'text-slate-600'}>
                                  {getSubmissionReasonLabel(sub.reason)}
                                </span>
                              </td>
                              <td className="px-5 py-3.5 text-right">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (activeExam) onInspectSubmission(activeExam, sub, sub.rank);
                                  }}
                                  aria-label={`View answer sheet for ${sub.studentName}`}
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
                )}
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: CREATE / ADD EXAM BUILDER */}
      {activeTab === 'create' && (
        <form onSubmit={handleSaveExam} className="space-y-6">
          <section className="rounded-xl border border-emerald-950/10 bg-white p-5 sm:p-6">
            <h2 className="font-display text-lg font-bold text-[#072019]">Exam settings</h2>
            <p className="mt-1 text-xs text-slate-500">
              Assign to a full batch for Full Exams, or choose a subject folder for Subject-wise Tests.
            </p>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="sm:col-span-2 lg:col-span-1">
                <label htmlFor="exam-title" className="block text-xs font-semibold text-slate-700">
                  Exam title
                </label>
                <input
                  id="exam-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter exam title"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exam-batch" className="block text-xs font-semibold text-slate-700">
                  Target batch
                </label>
                <select
                  id="exam-batch"
                  value={batchId}
                  onChange={(e) => {
                    setBatchId(e.target.value);
                    setFolderId('');
                  }}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                >
                  {batches.length === 0 ? (
                    <option value="">No batches created</option>
                  ) : (
                    batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.title}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label htmlFor="exam-folder" className="block text-xs font-semibold text-slate-700">
                  Subject folder (optional)
                </label>
                <select
                  id="exam-folder"
                  value={folderId}
                  onChange={(e) => setFolderId(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                >
                  <option value="">Main Batch — Full Exam</option>
                  {foldersForBatch.map((f) => (
                    <option key={f.id} value={f.id}>
                      Folder: {f.name} (Subject test)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="exam-duration" className="block text-xs font-semibold text-slate-700">
                  Duration (minutes)
                </label>
                <input
                  id="exam-duration"
                  type="number"
                  min={1}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exam-pos" className="block text-xs font-semibold text-slate-700">
                  Marks per correct
                </label>
                <input
                  id="exam-pos"
                  type="number"
                  step="0.25"
                  min={0.25}
                  value={marksPerCorrect}
                  onChange={(e) => setMarksPerCorrect(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exam-neg" className="block text-xs font-semibold text-slate-700">
                  Negative marking (wrong)
                </label>
                <input
                  id="exam-neg"
                  type="number"
                  step="0.25"
                  min={0}
                  value={negativeMarks}
                  onChange={(e) => setNegativeMarks(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
              </div>
            </div>
            <p className="mt-4 text-xs text-slate-500 tabular-nums">
              Total marks: {questions.length * (Number(marksPerCorrect) || 0)}
            </p>
          </section>

          <section className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#072019]">
                Questions ({questions.length})
              </h2>
              <button
                type="button"
                onClick={() => setQuestions((prev) => [...prev, emptyQuestionDraft()])}
                className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-900/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#072019] hover:bg-emerald-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add Question
              </button>
            </div>

            {questions.map((question, idx) => (
              <article
                key={question.id}
                className="rounded-xl border border-emerald-950/10 bg-white p-5 space-y-4"
              >
                <div className="flex items-center justify-between gap-4">
                  <span className="font-mono text-xs font-bold text-emerald-900">
                    Question {idx + 1}
                  </span>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label={`Remove question ${idx + 1}`}
                      className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Remove
                    </button>
                  )}
                </div>

                <div>
                  <label htmlFor={`q-prompt-${idx}`} className="block text-xs font-semibold text-slate-700">
                    Question text
                  </label>
                  <textarea
                    id={`q-prompt-${idx}`}
                    rows={2}
                    value={question.prompt}
                    onChange={(e) => updateQuestion(idx, { prompt: e.target.value })}
                    placeholder="Enter the MCQ question statement..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {OPTION_KEYS.map((opt) => (
                    <div key={opt}>
                      <label htmlFor={`q-${idx}-opt-${opt}`} className="block text-xs font-semibold text-slate-700">
                        Option {opt}
                      </label>
                      <input
                        id={`q-${idx}-opt-${opt}`}
                        type="text"
                        value={question.options[opt]}
                        onChange={(e) => updateOption(idx, opt, e.target.value)}
                        placeholder={`Option ${opt}`}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  ))}
                </div>

                <div>
                  <label htmlFor={`q-${idx}-correct`} className="block text-xs font-semibold text-slate-700">
                    Correct answer
                  </label>
                  <select
                    id={`q-${idx}-correct`}
                    value={question.correctOption}
                    onChange={(e) =>
                      updateQuestion(idx, { correctOption: e.target.value as OptionKey })
                    }
                    className="mt-1 w-full max-w-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium focus:border-emerald-700 focus:outline-none"
                  >
                    {OPTION_KEYS.map((opt) => (
                      <option key={opt} value={opt}>
                        Option {opt}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Dedicated Solution block directly below options */}
                <div className="rounded-lg border border-emerald-200/80 bg-[#F4F8F5] p-3.5">
                  <label
                    htmlFor={`q-${idx}-expl`}
                    className="block text-xs font-semibold text-[#072019]"
                  >
                    Solution (shown below options in student Answer Sheet)
                  </label>
                  <textarea
                    id={`q-${idx}-expl`}
                    rows={2}
                    value={question.explanation ?? ''}
                    onChange={(e) => updateQuestion(idx, { explanation: e.target.value })}
                    placeholder="Write the step-by-step solution students will see after submitting."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </article>
            ))}
          </section>

          {builderError && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-800">
              {builderError}
            </p>
          )}

          <div className="flex justify-end gap-3 pb-6">
            <button
              type="button"
              onClick={() => setActiveTab('results')}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-6 py-2.5 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
            >
              Publish Exam
            </button>
          </div>
        </form>
      )}

      <ConfirmModal
        open={Boolean(examToDelete)}
        title="Delete exam?"
        description={
          examToDelete
            ? `Delete "${examToDelete.title}" and all associated student submissions?`
            : ''
        }
        confirmLabel="Delete exam"
        destructive
        onCancel={() => setExamToDelete(null)}
        onConfirm={() => {
          if (examToDelete) {
            onDeleteExam(examToDelete.id);
            setExamToDelete(null);
          }
        }}
      />
    </div>
  );
};

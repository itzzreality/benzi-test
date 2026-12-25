import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Eraser,
  Maximize2,
  ShieldAlert,
} from 'lucide-react';
import type {
  Exam,
  ExamSubmission,
  OptionKey,
  SubmissionReason,
  UserAccount,
} from '../types/lms';
import {
  evaluateExamSubmission,
  formatCountdown,
  getSubmissionReasonLabel,
  isTerminatedReason,
} from '../utils/scoring';
import { generateId } from '../utils/validation';

interface LiveExamModalProps {
  exam: Exam;
  student: UserAccount;
  onComplete: (submission: ExamSubmission) => void;
  onExit: () => void;
  onViewAnswerSheet: (submission: ExamSubmission) => void;
}

const OPTION_KEYS: OptionKey[] = ['A', 'B', 'C', 'D'];

export const LiveExamModal: React.FC<LiveExamModalProps> = ({
  exam,
  student,
  onComplete,
  onExit,
  onViewAnswerSheet,
}) => {
  const [phase, setPhase] = useState<'ready' | 'live' | 'finished'>('ready');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, OptionKey>>({});
  const [secondsLeft, setSecondsLeft] = useState(exam.durationMinutes * 60);
  const [finishedSubmission, setFinishedSubmission] = useState<ExamSubmission | null>(null);
  const [fullscreenActive, setFullscreenActive] = useState(false);

  const answersRef = useRef(answers);
  const hasSubmittedRef = useRef(false);
  const startedAtRef = useRef<number>(0);
  const enteredFullscreenRef = useRef(false);
  const examRootRef = useRef<HTMLDivElement | null>(null);
  const ignoreBlurUntilRef = useRef<number>(0);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  const exitFullscreenSafely = useCallback(() => {
    try {
      if (document.fullscreenElement && document.exitFullscreen) {
        void document.exitFullscreen().catch(() => {});
      }
    } catch {
      // Ignore fullscreen exit errors
    }
  }, []);

  const finalizeExam = useCallback(
    (reason: SubmissionReason) => {
      if (hasSubmittedRef.current) return;
      hasSubmittedRef.current = true;

      const summary = evaluateExamSubmission(exam, answersRef.current);
      const elapsedSeconds = Math.max(
        1,
        Math.min(
          exam.durationMinutes * 60,
          Math.round((Date.now() - startedAtRef.current) / 1000),
        ),
      );

      const submission: ExamSubmission = {
        id: generateId('sub'),
        examId: exam.id,
        studentId: student.id,
        studentName: student.fullName,
        studentEmail: student.email,
        studentPhone: student.phone,
        answers: { ...answersRef.current },
        score: summary.score,
        maxScore: summary.maxScore,
        correctCount: summary.correctCount,
        wrongCount: summary.wrongCount,
        unattemptedCount: summary.unattemptedCount,
        reason,
        submittedAt: new Date().toISOString(),
        timeTakenSeconds: elapsedSeconds,
      };

      exitFullscreenSafely();
      setFinishedSubmission(submission);
      setPhase('finished');
      onComplete(submission);
    },
    [exam, exitFullscreenSafely, onComplete, student],
  );

  // Countdown timer during live exam
  useEffect(() => {
    if (phase !== 'live') return;
    const interval = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(interval);
          finalizeExam('timeout');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [finalizeExam, phase]);

  // Strict Anti-Cheat Lockdown Listeners: visibilitychange, blur, fullscreenchange
  useEffect(() => {
    if (phase !== 'live') return;

    const handleVisibilityChange = () => {
      if (document.hidden && !hasSubmittedRef.current) {
        finalizeExam('tab_switch');
      }
    };

    const handleWindowBlur = () => {
      if (Date.now() < ignoreBlurUntilRef.current) return;
      if (!hasSubmittedRef.current) {
        finalizeExam('window_blur');
      }
    };

    const handleFullscreenChange = () => {
      const isFs = Boolean(document.fullscreenElement);
      setFullscreenActive(isFs);
      if (isFs) {
        enteredFullscreenRef.current = true;
      } else if (enteredFullscreenRef.current && !hasSubmittedRef.current) {
        finalizeExam('fullscreen_exit');
      }
    };

    const handleContextMenu = (e: MouseEvent) => e.preventDefault();

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('contextmenu', handleContextMenu);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('contextmenu', handleContextMenu);
    };
  }, [finalizeExam, phase]);

  const handleStartExam = async () => {
    hasSubmittedRef.current = false;
    enteredFullscreenRef.current = false;
    startedAtRef.current = Date.now();
    // Ignore transient blur during browser fullscreen transition animation
    ignoreBlurUntilRef.current = Date.now() + 1200;

    try {
      const target = examRootRef.current ?? document.documentElement;
      if (target.requestFullscreen) {
        await target.requestFullscreen();
        enteredFullscreenRef.current = true;
        setFullscreenActive(true);
      }
    } catch {
      // Browser may block programmatic fullscreen inside restricted preview frames;
      // anti-cheat tab_switch & window_blur monitoring remain fully enforced.
      setFullscreenActive(false);
    }

    setSecondsLeft(exam.durationMinutes * 60);
    setCurrentIndex(0);
    setAnswers({});
    setPhase('live');
  };

  const currentQuestion = exam.questions[currentIndex];
  const answeredCount = Object.keys(answers).length;
  const notAnsweredCount = exam.questions.length - answeredCount;
  const isUrgentTime = secondsLeft <= 60;

  return (
    <div
      ref={examRootRef}
      data-testid="lockdown-exam-modal"
      data-phase={phase}
      className="fixed inset-0 z-50 flex flex-col bg-[#F4F8F5] text-[#072019] overflow-y-auto"
    >
      {/* READY / INSTRUCTIONS SCREEN */}
      {phase === 'ready' && (
        <div className="flex min-h-screen items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700">
              <Maximize2 className="h-4 w-4" aria-hidden="true" />
              <span>Fullscreen lockdown exam</span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-[#072019]">
              {exam.title}
            </h1>

            <div className="mt-5 grid grid-cols-3 gap-4 border-y border-slate-200 py-4 text-center">
              <div>
                <p className="text-xs text-slate-500">Questions</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#072019]">
                  {exam.questions.length}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Duration</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#072019]">
                  {exam.durationMinutes} min
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Marking</p>
                <p className="mt-0.5 font-mono text-lg font-bold tabular-nums text-[#072019]">
                  +{exam.marksPerCorrect} / -{exam.negativeMarks}
                </p>
              </div>
            </div>

            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
              <div className="flex items-start gap-2.5">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="space-y-1.5 text-xs leading-relaxed">
                  <p className="font-semibold">Strict proctoring rules</p>
                  <p>
                    1. Starting this test enters fullscreen lockdown mode automatically.
                  </p>
                  <p>
                    2. Switching browser tabs, leaving the window, or exiting fullscreen immediately ends and auto-submits your exam.
                  </p>
                  <p>
                    3. The exam auto-submits when the countdown timer reaches 00:00.
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={onExit}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleStartExam()}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800"
              >
                <Maximize2 className="h-4 w-4" aria-hidden="true" />
                Begin Exam in Fullscreen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* LIVE CBT EXAM INTERFACE */}
      {phase === 'live' && currentQuestion && (
        <>
          <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-emerald-950/60 bg-[#062B22] px-4 py-3 text-white sm:px-6">
            <div className="min-w-0">
              <h1 className="truncate font-display text-sm font-bold sm:text-base">
                {exam.title}
              </h1>
              <p className="text-[11px] text-emerald-200/80 tabular-nums">
                +{exam.marksPerCorrect} correct · -{exam.negativeMarks} wrong
                {fullscreenActive ? ' · Fullscreen active' : ' · Proctoring active'}
              </p>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              <div
                aria-label="Time remaining"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 font-mono text-sm font-semibold tabular-nums ${
                  isUrgentTime
                    ? 'border-red-400 bg-red-600/20 text-red-100'
                    : 'border-emerald-700/60 bg-[#093A2E] text-white'
                }`}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                <span>{formatCountdown(secondsLeft)}</span>
              </div>
              <button
                type="button"
                onClick={() => finalizeExam('manual')}
                className="rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500 whitespace-nowrap sm:text-sm"
              >
                Submit Exam
              </button>
            </div>
          </header>

          <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 gap-6 p-4 sm:p-6 lg:grid-cols-12">
            {/* Active Question Panel */}
            <section className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 sm:p-7 lg:col-span-8">
              <div>
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <span className="font-mono text-xs font-semibold text-slate-500 tabular-nums">
                    Question {currentIndex + 1} of {exam.questions.length}
                  </span>
                  <span className="text-xs font-medium text-slate-500">
                    Single choice MCQ
                  </span>
                </div>

                <h2 className="mt-5 font-display text-lg font-semibold leading-snug text-[#072019] sm:text-xl">
                  {currentQuestion.prompt}
                </h2>

                <div className="mt-6 space-y-3" role="radiogroup" aria-label={`Options for question ${currentIndex + 1}`}>
                  {OPTION_KEYS.map((key) => {
                    const selected = answers[currentQuestion.id] === key;
                    return (
                      <button
                        key={key}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() =>
                          setAnswers((prev) => ({
                            ...prev,
                            [currentQuestion.id]: key,
                          }))
                        }
                        className={`flex w-full items-start gap-3.5 rounded-lg border px-4 py-3.5 text-left text-sm transition ${
                          selected
                            ? 'border-emerald-700 bg-emerald-50 text-[#072019] ring-1 ring-emerald-700'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-emerald-200 hover:bg-emerald-50/40'
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md font-mono text-xs font-bold ${
                            selected ? 'bg-emerald-700 text-white' : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {key}
                        </span>
                        <span className="leading-relaxed">{currentQuestion.options[key]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-5">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    disabled={currentIndex === 0}
                    onClick={() => setCurrentIndex((idx) => Math.max(0, idx - 1))}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={!answers[currentQuestion.id]}
                    onClick={() =>
                      setAnswers((prev) => {
                        const next = { ...prev };
                        delete next[currentQuestion.id];
                        return next;
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Eraser className="h-4 w-4" aria-hidden="true" />
                    Clear Response
                  </button>
                </div>

                {currentIndex < exam.questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() =>
                      setCurrentIndex((idx) => Math.min(exam.questions.length - 1, idx + 1))
                    }
                    className="rounded-lg bg-[#062B22] px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-700"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => finalizeExam('manual')}
                    className="rounded-lg bg-emerald-700 px-5 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800"
                  >
                    Submit Exam
                  </button>
                )}
              </div>
            </section>

            {/* Question Palette */}
            <aside className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-4 lg:self-start">
              <h2 className="font-display text-sm font-bold text-[#072019]">Question Palette</h2>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {answeredCount} answered · {notAnsweredCount} not answered
              </p>

              <div className="mt-4 grid grid-cols-5 gap-2">
                {exam.questions.map((q, idx) => {
                  const isCurrent = idx === currentIndex;
                  const isAnswered = Boolean(answers[q.id]);

                  let classes = 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50';
                  if (isCurrent) {
                    classes = 'border-emerald-700 bg-emerald-700 text-white ring-2 ring-emerald-700/25';
                  } else if (isAnswered) {
                    classes = 'border-emerald-600 bg-emerald-50 text-emerald-900';
                  }

                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentIndex(idx)}
                      aria-label={`Question ${idx + 1}, ${
                        isCurrent ? 'Current' : isAnswered ? 'Answered' : 'Not answered'
                      }`}
                      className={`flex h-10 items-center justify-center rounded-lg border font-mono text-sm font-semibold tabular-nums ${classes}`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>

              <div className="mt-5 space-y-2 border-t border-slate-200 pt-4 text-xs text-slate-600">
                <div className="flex items-center gap-2.5">
                  <span className="h-3.5 w-3.5 rounded bg-emerald-700" aria-hidden="true" />
                  <span>Current</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="h-3.5 w-3.5 rounded border border-emerald-600 bg-emerald-50" aria-hidden="true" />
                  <span>Answered ({answeredCount})</span>
                </div>
                <div className="flex items-center gap-2.5">
                  <span className="h-3.5 w-3.5 rounded border border-slate-300 bg-white" aria-hidden="true" />
                  <span>Not Answered ({notAnsweredCount})</span>
                </div>
              </div>
            </aside>
          </div>
        </>
      )}

      {/* RESULT / TERMINATED SUMMARY SCREEN */}
      {phase === 'finished' && finishedSubmission && (
        <div className="flex min-h-screen items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
            {isTerminatedReason(finishedSubmission.reason) ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-red-900">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-700" aria-hidden="true" />
                  <div>
                    <h1 className="font-display text-base font-bold">
                      Exam Terminated — You exited the exam screen
                    </h1>
                    <p className="mt-1 text-xs leading-relaxed text-red-800">
                      Trigger: {getSubmissionReasonLabel(finishedSubmission.reason)}. Your responses up to that moment were submitted automatically.
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-700" aria-hidden="true" />
                <div>
                  <h1 className="font-display text-xl font-bold text-[#072019]">
                    Exam submitted
                  </h1>
                  <p className="mt-1 text-xs text-slate-600">
                    {exam.title} · {getSubmissionReasonLabel(finishedSubmission.reason)}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-4 rounded-lg border border-emerald-100 bg-emerald-50/40 p-5 sm:grid-cols-4">
              <div>
                <p className="text-xs text-slate-500">Score</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-[#072019]">
                  {finishedSubmission.score}/{finishedSubmission.maxScore}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Correct</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-700">
                  {finishedSubmission.correctCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Wrong</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-red-700">
                  {finishedSubmission.wrongCount}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Unattempted</p>
                <p className="mt-0.5 font-mono text-xl font-bold tabular-nums text-slate-700">
                  {finishedSubmission.unattemptedCount}
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => onViewAnswerSheet(finishedSubmission)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-emerald-50/40"
              >
                View Answer Sheet
              </button>
              <button
                type="button"
                onClick={onExit}
                className="rounded-lg bg-[#062B22] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                Return to Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

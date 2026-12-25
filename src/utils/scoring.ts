import type {
  Exam,
  ExamScoreSummary,
  ExamSubmission,
  OptionKey,
  QuestionEvaluation,
  RankedSubmission,
  SubmissionReason,
} from '../types/lms';

/**
 * Round to 2 decimals to prevent floating-point drift on negative marking (e.g. -0.25, -0.33).
 */
export function roundScore(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function evaluateExamSubmission(
  exam: Pick<Exam, 'questions' | 'marksPerCorrect' | 'negativeMarks'>,
  answers: Record<string, OptionKey | undefined>,
): ExamScoreSummary {
  let correctCount = 0;
  let wrongCount = 0;
  let unattemptedCount = 0;
  let score = 0;

  const evaluations: QuestionEvaluation[] = exam.questions.map((question) => {
    const selected = answers[question.id] ?? null;

    if (!selected) {
      unattemptedCount += 1;
      return {
        questionId: question.id,
        selectedOption: null,
        correctOption: question.correctOption,
        status: 'unattempted',
        marksDelta: 0,
      };
    }

    if (selected === question.correctOption) {
      correctCount += 1;
      score += exam.marksPerCorrect;
      return {
        questionId: question.id,
        selectedOption: selected,
        correctOption: question.correctOption,
        status: 'correct',
        marksDelta: roundScore(exam.marksPerCorrect),
      };
    }

    wrongCount += 1;
    const penalty = Math.abs(exam.negativeMarks);
    score -= penalty;
    return {
      questionId: question.id,
      selectedOption: selected,
      correctOption: question.correctOption,
      status: 'wrong',
      marksDelta: roundScore(-penalty),
    };
  });

  const attempted = correctCount + wrongCount;
  const maxScore = roundScore(exam.questions.length * exam.marksPerCorrect);
  const accuracyPercent = attempted > 0 ? Math.round((correctCount / attempted) * 100) : 0;

  return {
    score: roundScore(score),
    maxScore,
    correctCount,
    wrongCount,
    unattemptedCount,
    accuracyPercent,
    evaluations,
  };
}

/**
 * Sorts submissions highest score first, breaking ties by faster completion time
 * then earlier submission timestamp. Standard competition ranking (1, 1, 3) is used
 * when final scores are identical.
 */
export function rankSubmissions(submissions: ExamSubmission[]): RankedSubmission[] {
  const sorted = [...submissions].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.timeTakenSeconds !== b.timeTakenSeconds) return a.timeTakenSeconds - b.timeTakenSeconds;
    return a.submittedAt.localeCompare(b.submittedAt);
  });

  let currentRank = 0;
  let previousScore: number | null = null;

  return sorted.map((submission, idx) => {
    if (previousScore === null || submission.score < previousScore) {
      currentRank = idx + 1;
      previousScore = submission.score;
    }
    return {
      ...submission,
      rank: currentRank,
    };
  });
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(clamped / 3600);
  const minutes = Math.floor((clamped % 3600) / 60);
  const seconds = clamped % 60;

  const mm = String(minutes).padStart(2, '0');
  const ss = String(seconds).padStart(2, '0');

  if (hours > 0) {
    return `${String(hours).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}

export function formatDurationCompact(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  if (mins === 0) return `${secs}s`;
  if (secs === 0) return `${mins}m`;
  return `${mins}m ${secs}s`;
}

export function getSubmissionReasonLabel(reason: SubmissionReason): string {
  switch (reason) {
    case 'manual':
      return 'Submitted';
    case 'timeout':
      return 'Time expired';
    case 'fullscreen_exit':
      return 'Terminated (exited fullscreen)';
    case 'tab_switch':
      return 'Terminated (switched tab)';
    case 'window_blur':
      return 'Terminated (left window)';
  }
}

export function isTerminatedReason(reason: SubmissionReason): boolean {
  return reason === 'fullscreen_exit' || reason === 'tab_switch' || reason === 'window_blur';
}

export function formatMarksDelta(delta: number): string {
  if (delta > 0) return `+${roundScore(delta)}`;
  if (delta < 0) return `${roundScore(delta)}`;
  return '0';
}

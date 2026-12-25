import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateExamSubmission,
  formatCountdown,
  formatMarksDelta,
  rankSubmissions,
} from './scoring';
import { buildStudentsCsv, escapeCsvCell } from './csv';
import { parseVideoUrl } from './video';
import { validateUserForm } from './validation';
import type { Batch, Exam, ExamSubmission, UserAccount } from '../types/lms';

const sampleExam: Exam = {
  id: 'exam_1',
  batchId: 'batch_1',
  title: 'Unit Test',
  durationMinutes: 10,
  marksPerCorrect: 4,
  negativeMarks: 1,
  createdAt: '2026-01-01T00:00:00.000Z',
  questions: [
    { id: 'q1', prompt: 'Q1', options: { A: '1', B: '2', C: '3', D: '4' }, correctOption: 'A' },
    { id: 'q2', prompt: 'Q2', options: { A: '1', B: '2', C: '3', D: '4' }, correctOption: 'B' },
    { id: 'q3', prompt: 'Q3', options: { A: '1', B: '2', C: '3', D: '4' }, correctOption: 'C' },
    { id: 'q4', prompt: 'Q4', options: { A: '1', B: '2', C: '3', D: '4' }, correctOption: 'D' },
  ],
};

test('evaluateExamSubmission calculates positive, negative, and unattempted accurately', () => {
  const result = evaluateExamSubmission(sampleExam, {
    q1: 'A', // +4
    q2: 'A', // -1
    q3: 'C', // +4
    // q4 unattempted: 0
  });
  assert.equal(result.score, 7);
  assert.equal(result.maxScore, 16);
  assert.equal(result.correctCount, 2);
  assert.equal(result.wrongCount, 1);
  assert.equal(result.unattemptedCount, 1);
  assert.equal(result.accuracyPercent, 67);
  assert.equal(result.evaluations[0].status, 'correct');
  assert.equal(result.evaluations[1].marksDelta, -1);
  assert.equal(result.evaluations[3].status, 'unattempted');
});

test('evaluateExamSubmission avoids floating point drift with decimal negative marking', () => {
  const result = evaluateExamSubmission(
    { ...sampleExam, marksPerCorrect: 1, negativeMarks: 0.25 },
    { q1: 'B', q2: 'A', q3: 'C', q4: 'D' },
  );
  assert.equal(result.score, 1.5);
  assert.equal(formatMarksDelta(result.evaluations[0].marksDelta), '-0.25');
});

test('rankSubmissions sorts highest score first with competition ranks for ties', () => {
  const base = {
    examId: 'exam_1',
    studentEmail: 'a@b.com',
    studentPhone: '1234567890',
    answers: {},
    maxScore: 16,
    correctCount: 0,
    wrongCount: 0,
    unattemptedCount: 0,
    reason: 'manual' as const,
    submittedAt: '2026-01-01T10:00:00.000Z',
  };
  const subs: ExamSubmission[] = [
    { ...base, id: 's1', studentId: 'u1', studentName: 'Low', score: 4, timeTakenSeconds: 100 },
    { ...base, id: 's2', studentId: 'u2', studentName: 'Tie Slow', score: 12, timeTakenSeconds: 300 },
    { ...base, id: 's3', studentId: 'u3', studentName: 'Tie Fast', score: 12, timeTakenSeconds: 200 },
  ];
  const ranked = rankSubmissions(subs);
  assert.equal(ranked[0].studentName, 'Tie Fast');
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].studentName, 'Tie Slow');
  assert.equal(ranked[1].rank, 1);
  assert.equal(ranked[2].studentName, 'Low');
  assert.equal(ranked[2].rank, 3);
});

test('formatCountdown formats minutes and hours correctly', () => {
  assert.equal(formatCountdown(90), '01:30');
  assert.equal(formatCountdown(0), '00:00');
  assert.equal(formatCountdown(3665), '01:01:05');
});

test('buildStudentsCsv escapes commas, quotes, and formula prefixes', () => {
  assert.equal(escapeCsvCell('=cmd()'), "'=cmd()");
  const students: UserAccount[] = [
    {
      id: 'u1',
      role: 'student',
      fullName: 'Doe, "Jane"',
      email: 'jane@example.com',
      phone: '9876543210',
      createdAt: '2026-05-01T12:00:00.000Z',
      permittedBatchIds: ['b1'],
    },
  ];
  const batches: Batch[] = [
    {
      id: 'b1',
      title: 'Physics Batch',
      subject: 'Physics',
      code: 'P1',
      description: '',
      instructor: 'Prof',
      schedule: 'Mon',
      coverImage: '',
      createdAt: '2026-05-01T00:00:00.000Z',
    },
  ];
  const csv = buildStudentsCsv(students, batches);
  assert.ok(csv.includes('"Doe, ""Jane"""'));
  assert.ok(csv.includes('9876543210'));
  assert.ok(csv.includes('Physics Batch'));
});

test('parseVideoUrl converts YouTube links and detects direct MP4', () => {
  const yt = parseVideoUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
  assert.equal(yt.kind, 'youtube');
  assert.equal(yt.embedUrl, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0');

  const shortYt = parseVideoUrl('https://youtu.be/kJQP7kiw5Fk');
  assert.equal(shortYt.kind, 'youtube');

  const mp4 = parseVideoUrl('https://cdn.example.com/lecture.mp4');
  assert.equal(mp4.kind, 'direct');

  const bad = parseVideoUrl('javascript:alert(1)');
  assert.equal(bad.kind, 'invalid');
});

test('validateUserForm rejects missing/invalid fields', () => {
  const errs = validateUserForm({ fullName: 'A', email: 'not-an-email', phone: '123' });
  assert.ok(errs.fullName);
  assert.ok(errs.email);
  assert.ok(errs.phone);

  const ok = validateUserForm({ fullName: 'Aarav Menon', email: 'aarav@benzil.edu', phone: '9845003003' });
  assert.equal(Object.keys(ok).length, 0);
});

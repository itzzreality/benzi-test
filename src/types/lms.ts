export type UserRole = 'owner' | 'admin' | 'student';

export type ThemeMode = 'light' | 'dark';

export type OptionKey = 'A' | 'B' | 'C' | 'D';

export interface CoverThemeOption {
  id: string;
  label: string;
  url: string;
  isCustom?: boolean;
}

export interface UserAccount {
  id: string;
  role: UserRole;
  fullName: string;
  email: string;
  phone: string;
  createdAt: string;
  permittedBatchIds: string[]; // Used for students; owner/admin have full access
}

export interface Batch {
  id: string;
  title: string;
  subject: string;
  code: string;
  description: string;
  instructor: string;
  schedule: string;
  coverImage: string;
  createdAt: string;
}

export interface BatchFolder {
  id: string;
  batchId: string;
  name: string;
  description?: string;
  createdAt: string;
}

export interface Recording {
  id: string;
  batchId: string;
  folderId?: string | null;
  title: string;
  sourceType?: 'link' | 'file';
  videoUrl: string;
  fileId?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSize?: number;
  date: string;
  durationLabel?: string;
  description?: string;
}

export type NoteType = 'pdf' | 'text' | 'link';

export interface StudyNote {
  id: string;
  batchId: string;
  folderId?: string | null;
  title: string;
  description: string;
  type: NoteType;
  sourceType?: 'link' | 'file' | 'text';
  fileUrl?: string;
  fileId?: string;
  fileName?: string;
  fileMimeType?: string;
  fileSize?: number;
  content?: string;
  date: string;
}

export interface ExamQuestion {
  id: string;
  prompt: string;
  options: Record<OptionKey, string>;
  correctOption: OptionKey;
  explanation?: string;
}

export interface Exam {
  id: string;
  batchId: string;
  folderId?: string | null; // null/undefined = full batch exam; string = subject-wise folder test
  title: string;
  durationMinutes: number;
  marksPerCorrect: number;
  negativeMarks: number;
  questions: ExamQuestion[];
  createdAt: string;
}

export type SubmissionReason = 'manual' | 'timeout' | 'fullscreen_exit' | 'tab_switch' | 'window_blur';

export interface ExamSubmission {
  id: string;
  examId: string;
  studentId: string;
  studentName: string;
  studentEmail: string;
  studentPhone: string;
  answers: Record<string, OptionKey>;
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  reason: SubmissionReason;
  submittedAt: string;
  timeTakenSeconds: number;
}

export interface BenzilDB {
  version: number;
  users: UserAccount[];
  batches: Batch[];
  folders: BatchFolder[];
  recordings: Recording[];
  notes: StudyNote[];
  exams: Exam[];
  submissions: ExamSubmission[];
  coverThemes: CoverThemeOption[];
}

export interface QuestionEvaluation {
  questionId: string;
  selectedOption: OptionKey | null;
  correctOption: OptionKey;
  status: 'correct' | 'wrong' | 'unattempted';
  marksDelta: number;
}

export interface ExamScoreSummary {
  score: number;
  maxScore: number;
  correctCount: number;
  wrongCount: number;
  unattemptedCount: number;
  accuracyPercent: number;
  evaluations: QuestionEvaluation[];
}

export interface RankedSubmission extends ExamSubmission {
  rank: number;
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { AboutCreditsModal } from './components/AboutCreditsModal';
import { AnswerSheetModal } from './components/AnswerSheetModal';
import { AuthPage } from './components/AuthPage';
import { BatchDetailView } from './components/BatchDetailView';
import { BatchesView } from './components/BatchesView';
import { DashboardShell, type NavSection } from './components/DashboardShell';
import { LiveExamModal } from './components/LiveExamModal';
import { OwnerAdminsView } from './components/OwnerAdminsView';
import { OfflineIndicator } from './components/PWAControls';
import { SettingsView } from './components/SettingsView';
import { StudentResultsView } from './components/StudentResultsView';
import { StudentsView } from './components/StudentsView';
import { TestPortalView } from './components/TestPortalView';
import { ToastContainer, type ToastMessage } from './components/UIPrimitives';
import type {
  Batch,
  BatchFolder,
  BenzilDB,
  CoverThemeOption,
  Exam,
  ExamSubmission,
  Recording,
  StudyNote,
  ThemeMode,
  UserAccount,
  UserRole,
} from './types/lms';
import { clearAllMediaFiles, deleteMediaFile } from './utils/mediaStore';
import { rankSubmissions } from './utils/scoring';
import {
  getAccessibleBatches,
  loadDatabase,
  loadSessionUserId,
  loadTheme,
  resetDatabase,
  saveDatabase,
  saveSessionUserId,
  saveTheme,
} from './utils/storage';
import { generateId } from './utils/validation';

export default function App() {
  const [db, setDb] = useState<BenzilDB>(() => loadDatabase());
  const [sessionUserId, setSessionUserId] = useState<string | null>(() => loadSessionUserId());
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [showCredits, setShowCredits] = useState(false);
  const [activeSection, setActiveSection] = useState<NavSection>('batches');
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);

  // Test portal routing context
  const [testPortalInit, setTestPortalInit] = useState<{
    tab: 'results' | 'create';
    examId: string | null;
    batchId: string | null;
    folderId: string | null;
    key: number;
  }>({ tab: 'results', examId: null, batchId: null, folderId: null, key: 0 });

  // Active modals
  const [activeLiveExam, setActiveLiveExam] = useState<Exam | null>(null);
  const [sheetPreview, setSheetPreview] = useState<{
    exam: Exam;
    submission: ExamSubmission;
    rank?: number;
  } | null>(null);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  // Persist DB on every update
  useEffect(() => {
    saveDatabase(db);
  }, [db]);

  // Apply and persist theme class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    saveTheme(theme);
  }, [theme]);

  const currentUser = useMemo(
    () => db.users.find((u) => u.id === sessionUserId) ?? null,
    [db.users, sessionUserId],
  );

  // Clear invalid session if user was removed
  useEffect(() => {
    if (sessionUserId && !currentUser) {
      setSessionUserId(null);
      saveSessionUserId(null);
    }
  }, [currentUser, sessionUserId]);

  const pushToast = useCallback((kind: ToastMessage['kind'], message: string) => {
    const id = generateId('toast');
    setToasts((prev) => [...prev.slice(-1), { id, kind, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Auth Handler
  const handleSignIn = useCallback(
    (
      role: UserRole,
      input: { fullName: string; phone: string; email: string; verificationToken?: string },
    ) => {
      if (role === 'owner') {
        const owner = db.users.find(
          (u) =>
            u.role === 'owner' &&
            u.email.toLowerCase() === input.email.toLowerCase() &&
            u.phone.replace(/[^\d]/g, '') === input.phone.replace(/[^\d]/g, ''),
        );
        if (!owner) {
          return {
            ok: false,
            error: 'Owner credentials do not match any configured Owner account.',
          };
        }
        setSessionUserId(owner.id);
        saveSessionUserId(owner.id);
        setActiveSection('batches');
        setSelectedBatchId(null);
        pushToast('success', `Signed in as ${owner.fullName}.`);
        return { ok: true };
      }

      if (role === 'admin') {
        const admin = db.users.find(
          (u) =>
            (u.role === 'admin' || u.role === 'owner') &&
            u.email.toLowerCase() === input.email.toLowerCase() &&
            u.phone.replace(/[^\d]/g, '') === input.phone.replace(/[^\d]/g, ''),
        );
        if (!admin) {
          return {
            ok: false,
            error: 'No authorized Admin matches that email and mobile number.',
          };
        }
        setSessionUserId(admin.id);
        saveSessionUserId(admin.id);
        setActiveSection('batches');
        setSelectedBatchId(null);
        pushToast('success', `Signed in as ${admin.fullName}.`);
        return { ok: true };
      }

      // Students must complete email OTP verification before signing in
      if (!input.verificationToken) {
        return {
          ok: false,
          error: 'Please verify your email address with the one-time password first.',
        };
      }

      // Student sign in / auto-registration
      const existingStudent = db.users.find(
        (u) => u.role === 'student' && u.email.toLowerCase() === input.email.toLowerCase(),
      );

      if (existingStudent) {
        const updatedUser: UserAccount = {
          ...existingStudent,
          fullName: input.fullName,
          phone: input.phone,
        };
        setDb((prev) => ({
          ...prev,
          users: prev.users.map((u) => (u.id === existingStudent.id ? updatedUser : u)),
        }));
        setSessionUserId(existingStudent.id);
        saveSessionUserId(existingStudent.id);
        setActiveSection('batches');
        setSelectedBatchId(null);
        pushToast('success', `Email verified. Welcome back, ${input.fullName}.`);
        return { ok: true };
      }

      const newStudent: UserAccount = {
        id: generateId('stu'),
        role: 'student',
        fullName: input.fullName,
        email: input.email,
        phone: input.phone,
        createdAt: new Date().toISOString(),
        permittedBatchIds: [],
      };
      setDb((prev) => ({ ...prev, users: [...prev.users, newStudent] }));
      setSessionUserId(newStudent.id);
      saveSessionUserId(newStudent.id);
      setActiveSection('batches');
      setSelectedBatchId(null);
      pushToast(
        'info',
        'Email verified. Account created — ask an Admin to grant batch access.',
      );
      return { ok: true };
    },
    [db.users, pushToast],
  );

  const handleSignOut = () => {
    setSessionUserId(null);
    saveSessionUserId(null);
    setSelectedBatchId(null);
    setActiveLiveExam(null);
    setSheetPreview(null);
  };

  const handleResetDemoData = () => {
    const fresh = resetDatabase();
    void clearAllMediaFiles();
    setDb(fresh);
    setSelectedBatchId(null);
    pushToast('info', 'Workspace reset to initial clean state.');
  };

  // Owner Admin CRUD
  const handleAddAdmin = (input: { fullName: string; email: string; phone: string }) => {
    const exists = db.users.some(
      (u) => u.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (exists) {
      return { ok: false, error: 'An account with this email already exists.' };
    }
    const admin: UserAccount = {
      id: generateId('adm'),
      role: 'admin',
      fullName: input.fullName,
      email: input.email,
      phone: input.phone,
      createdAt: new Date().toISOString(),
      permittedBatchIds: [],
    };
    setDb((prev) => ({ ...prev, users: [...prev.users, admin] }));
    pushToast('success', `Added admin ${admin.fullName}.`);
    return { ok: true };
  };

  const handleRemoveAdmin = (adminId: string) => {
    setDb((prev) => ({
      ...prev,
      users: prev.users.filter((u) => u.id !== adminId),
    }));
    pushToast('info', 'Administrator access removed.');
  };

  // Batch CRUD
  const handleCreateBatch = (input: Omit<Batch, 'id' | 'createdAt'>) => {
    const batch: Batch = {
      ...input,
      id: generateId('batch'),
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, batches: [batch, ...prev.batches] }));
    pushToast('success', `Created batch "${batch.title}".`);
  };

  const handleDeleteBatch = (batchId: string) => {
    db.recordings
      .filter((r) => r.batchId === batchId && r.fileId)
      .forEach((r) => void deleteMediaFile(r.fileId!));
    db.notes
      .filter((n) => n.batchId === batchId && n.fileId)
      .forEach((n) => void deleteMediaFile(n.fileId!));
    setDb((prev) => {
      const removedExamIds = new Set(
        prev.exams.filter((e) => e.batchId === batchId).map((e) => e.id),
      );
      return {
        ...prev,
        batches: prev.batches.filter((b) => b.id !== batchId),
        folders: prev.folders.filter((f) => f.batchId !== batchId),
        recordings: prev.recordings.filter((r) => r.batchId !== batchId),
        notes: prev.notes.filter((n) => n.batchId !== batchId),
        exams: prev.exams.filter((e) => e.batchId !== batchId),
        submissions: prev.submissions.filter((s) => !removedExamIds.has(s.examId)),
        users: prev.users.map((u) => ({
          ...u,
          permittedBatchIds: u.permittedBatchIds.filter((id) => id !== batchId),
        })),
      };
    });
    if (selectedBatchId === batchId) setSelectedBatchId(null);
    pushToast('info', 'Batch and its contents deleted.');
  };

  // Folder CRUD
  const handleCreateFolder = (input: Omit<BatchFolder, 'id' | 'createdAt'>) => {
    const folder: BatchFolder = {
      ...input,
      id: generateId('fld'),
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, folders: [...prev.folders, folder] }));
    pushToast('success', `Created folder "${folder.name}".`);
  };

  const handleDeleteFolder = (folderId: string) => {
    db.recordings
      .filter((r) => r.folderId === folderId && r.fileId)
      .forEach((r) => void deleteMediaFile(r.fileId!));
    db.notes
      .filter((n) => n.folderId === folderId && n.fileId)
      .forEach((n) => void deleteMediaFile(n.fileId!));
    setDb((prev) => {
      const removedExamIds = new Set(
        prev.exams.filter((e) => e.folderId === folderId).map((e) => e.id),
      );
      return {
        ...prev,
        folders: prev.folders.filter((f) => f.id !== folderId),
        recordings: prev.recordings.filter((r) => r.folderId !== folderId),
        notes: prev.notes.filter((n) => n.folderId !== folderId),
        exams: prev.exams.filter((e) => e.folderId !== folderId),
        submissions: prev.submissions.filter((s) => !removedExamIds.has(s.examId)),
      };
    });
    pushToast('info', 'Folder and its contents deleted.');
  };

  // Recordings CRUD
  const handleAddRecording = (input: Omit<Recording, 'id'>) => {
    const recording: Recording = { ...input, id: generateId('rec') };
    setDb((prev) => ({ ...prev, recordings: [recording, ...prev.recordings] }));
    pushToast('success', `Uploaded recording "${recording.title}".`);
  };

  const handleDeleteRecording = (recordingId: string) => {
    const target = db.recordings.find((r) => r.id === recordingId);
    if (target?.fileId) void deleteMediaFile(target.fileId);
    setDb((prev) => ({
      ...prev,
      recordings: prev.recordings.filter((r) => r.id !== recordingId),
    }));
    pushToast('info', 'Recording removed.');
  };

  // Notes CRUD
  const handleAddNote = (input: Omit<StudyNote, 'id'>) => {
    const note: StudyNote = { ...input, id: generateId('note') };
    setDb((prev) => ({ ...prev, notes: [note, ...prev.notes] }));
    pushToast('success', `Added study note "${note.title}".`);
  };

  const handleDeleteNote = (noteId: string) => {
    const target = db.notes.find((n) => n.id === noteId);
    if (target?.fileId) void deleteMediaFile(target.fileId);
    setDb((prev) => ({
      ...prev,
      notes: prev.notes.filter((n) => n.id !== noteId),
    }));
    pushToast('info', 'Study note removed.');
  };

  // Students CRUD & Permissions
  const handleAddStudent = (input: {
    fullName: string;
    phone: string;
    email: string;
    permittedBatchIds: string[];
  }) => {
    const exists = db.users.some(
      (u) => u.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (exists) {
      return { ok: false, error: 'A user with this email already exists.' };
    }
    const student: UserAccount = {
      id: generateId('stu'),
      role: 'student',
      fullName: input.fullName,
      phone: input.phone,
      email: input.email,
      createdAt: new Date().toISOString(),
      permittedBatchIds: input.permittedBatchIds,
    };
    setDb((prev) => ({ ...prev, users: [...prev.users, student] }));
    pushToast('success', `Added student ${student.fullName}.`);
    return { ok: true };
  };

  const handleAddStudentToBatch = (input: {
    fullName: string;
    phone: string;
    email: string;
    batchId: string;
  }) => {
    const existing = db.users.find(
      (u) => u.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (existing) {
      if (existing.role !== 'student') {
        return { ok: false, error: 'This email belongs to an Owner or Admin account.' };
      }
      setDb((prev) => ({
        ...prev,
        users: prev.users.map((u) => {
          if (u.id !== existing.id) return u;
          const nextBatches = u.permittedBatchIds.includes(input.batchId)
            ? u.permittedBatchIds
            : [...u.permittedBatchIds, input.batchId];
          return {
            ...u,
            fullName: input.fullName,
            phone: input.phone,
            permittedBatchIds: nextBatches,
          };
        }),
      }));
      pushToast('success', `Granted batch access to ${input.fullName}.`);
      return { ok: true };
    }

    const student: UserAccount = {
      id: generateId('stu'),
      role: 'student',
      fullName: input.fullName,
      phone: input.phone,
      email: input.email,
      createdAt: new Date().toISOString(),
      permittedBatchIds: [input.batchId],
    };
    setDb((prev) => ({ ...prev, users: [...prev.users, student] }));
    pushToast('success', `Added ${student.fullName} to this batch.`);
    return { ok: true };
  };

  const handleUpdateStudent = (
    studentId: string,
    input: { fullName: string; phone: string; email: string },
  ) => {
    const duplicate = db.users.some(
      (u) => u.id !== studentId && u.email.toLowerCase() === input.email.toLowerCase(),
    );
    if (duplicate) {
      return { ok: false, error: 'Another user already uses this email address.' };
    }
    setDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => (u.id === studentId ? { ...u, ...input } : u)),
    }));
    pushToast('success', 'Student details updated.');
    return { ok: true };
  };

  const handleToggleBatchPermission = (studentId: string, batchId: string) => {
    setDb((prev) => ({
      ...prev,
      users: prev.users.map((u) => {
        if (u.id !== studentId) return u;
        const hasAccess = u.permittedBatchIds.includes(batchId);
        return {
          ...u,
          permittedBatchIds: hasAccess
            ? u.permittedBatchIds.filter((id) => id !== batchId)
            : [...u.permittedBatchIds, batchId],
        };
      }),
    }));
  };

  // Exam CRUD & Submission
  const handleCreateExam = (input: Omit<Exam, 'id' | 'createdAt'>) => {
    const exam: Exam = {
      ...input,
      id: generateId('exam'),
      createdAt: new Date().toISOString(),
    };
    setDb((prev) => ({ ...prev, exams: [exam, ...prev.exams] }));
    setTestPortalInit({
      tab: 'results',
      examId: exam.id,
      batchId: exam.batchId,
      folderId: exam.folderId ?? null,
      key: Date.now(),
    });
    pushToast('success', `Published exam "${exam.title}".`);
  };

  const handleDeleteExam = (examId: string) => {
    setDb((prev) => ({
      ...prev,
      exams: prev.exams.filter((e) => e.id !== examId),
      submissions: prev.submissions.filter((s) => s.examId !== examId),
    }));
    pushToast('info', 'Exam deleted.');
  };

  const handleExamComplete = useCallback((submission: ExamSubmission) => {
    setDb((prev) => ({
      ...prev,
      submissions: [
        ...prev.submissions.filter(
          (s) => !(s.examId === submission.examId && s.studentId === submission.studentId),
        ),
        submission,
      ],
    }));
  }, []);

  // Permanent batch cover themes CRUD
  const handleAddCoverTheme = (input: { label: string; url: string }) => {
    if (!input.label.trim()) {
      return { ok: false, error: 'Enter a name for the cover theme.' };
    }
    if (!input.url.trim() || (!input.url.startsWith('http://') && !input.url.startsWith('https://') && !input.url.startsWith('data:image/') && !input.url.startsWith('/'))) {
      return { ok: false, error: 'Enter a valid image URL or upload an image file.' };
    }
    const newTheme: CoverThemeOption = {
      id: generateId('theme'),
      label: input.label.trim(),
      url: input.url.trim(),
      isCustom: true,
    };
    setDb((prev) => ({
      ...prev,
      coverThemes: [...prev.coverThemes, newTheme],
    }));
    pushToast('success', `Saved permanent cover theme "${newTheme.label}".`);
    return { ok: true, theme: newTheme };
  };

  const handleDeleteCoverTheme = (themeId: string) => {
    setDb((prev) => ({
      ...prev,
      coverThemes: prev.coverThemes.filter((t) => !(t.id === themeId && t.isCustom)),
    }));
    pushToast('info', 'Custom cover theme removed.');
  };

  // Derived lists
  const admins = useMemo(() => db.users.filter((u) => u.role === 'admin'), [db.users]);
  const students = useMemo(() => db.users.filter((u) => u.role === 'student'), [db.users]);

  const accessibleBatches = useMemo(
    () => (currentUser ? getAccessibleBatches(currentUser, db) : []),
    [currentUser, db],
  );

  const selectedBatch = useMemo(
    () => accessibleBatches.find((b) => b.id === selectedBatchId) ?? null,
    [accessibleBatches, selectedBatchId],
  );

  if (!currentUser) {
    return (
      <>
        <AuthPage
          users={db.users}
          theme={theme}
          onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
          onOpenCredits={() => setShowCredits(true)}
          onSignIn={handleSignIn}
        />
        <AboutCreditsModal
          open={showCredits}
          theme={theme}
          onClose={() => setShowCredits(false)}
        />
        <ToastContainer toasts={toasts} onDismiss={dismissToast} />
        <OfflineIndicator />
      </>
    );
  }

  const pageMeta: { title: string; breadcrumb: string } = (() => {
    if (activeSection === 'batches' && selectedBatch) {
      return { title: selectedBatch.title, breadcrumb: `Batches / ${selectedBatch.code}` };
    }
    switch (activeSection) {
      case 'batches':
        return {
          title: currentUser.role === 'student' ? 'My Batches' : 'Batches',
          breadcrumb: currentUser.role === 'student' ? 'Student workspace' : 'Curriculum management',
        };
      case 'students':
        return { title: 'Students', breadcrumb: 'Enrolled students & downloads export' };
      case 'tests':
        return { title: 'Test Portal', breadcrumb: 'Exam builder & class rankings' };
      case 'admins':
        return { title: 'Manage Admins', breadcrumb: 'Owner controls' };
      case 'my-results':
        return { title: 'My Results', breadcrumb: 'Completed assessments' };
      case 'settings':
        return { title: 'Settings', breadcrumb: 'Theme, cover templates & credits' };
    }
  })();

  const handleSelectSection = (section: NavSection) => {
    setActiveSection(section);
    if (section !== 'batches') {
      setSelectedBatchId(null);
    }
  };

  return (
    <>
      <DashboardShell
        user={currentUser}
        activeSection={activeSection}
        onSelectSection={handleSelectSection}
        onOpenCredits={() => setShowCredits(true)}
        onSignOut={handleSignOut}
        onResetDemoData={handleResetDemoData}
        pageTitle={pageMeta.title}
        pageBreadcrumb={pageMeta.breadcrumb}
      >
        {activeSection === 'batches' && !selectedBatch && (
          <BatchesView
            user={currentUser}
            batches={accessibleBatches}
            folders={db.folders}
            recordings={db.recordings}
            notes={db.notes}
            exams={db.exams}
            students={students}
            coverThemes={db.coverThemes}
            onAddCoverTheme={handleAddCoverTheme}
            onDeleteCoverTheme={handleDeleteCoverTheme}
            onOpenBatch={(batchId) => setSelectedBatchId(batchId)}
            onCreateBatch={handleCreateBatch}
            onDeleteBatch={handleDeleteBatch}
          />
        )}

        {activeSection === 'batches' && selectedBatch && (
          <BatchDetailView
            user={currentUser}
            batch={selectedBatch}
            folders={db.folders.filter((f) => f.batchId === selectedBatch.id)}
            recordings={db.recordings.filter((r) => r.batchId === selectedBatch.id)}
            notes={db.notes.filter((n) => n.batchId === selectedBatch.id)}
            exams={db.exams.filter((e) => e.batchId === selectedBatch.id)}
            submissions={db.submissions}
            allStudents={students}
            onBack={() => setSelectedBatchId(null)}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onAddRecording={handleAddRecording}
            onDeleteRecording={handleDeleteRecording}
            onAddNote={handleAddNote}
            onDeleteNote={handleDeleteNote}
            onAddStudentToBatch={handleAddStudentToBatch}
            onToggleBatchPermission={handleToggleBatchPermission}
            onStartExam={(exam) => setActiveLiveExam(exam)}
            onInspectSubmission={(exam, submission) => {
              const ranked = rankSubmissions(db.submissions.filter((s) => s.examId === exam.id));
              const rank = ranked.find((r) => r.id === submission.id)?.rank;
              setSheetPreview({ exam, submission, rank });
            }}
            onManageExamResults={(examId) => {
              setTestPortalInit({
                tab: 'results',
                examId,
                batchId: selectedBatch.id,
                folderId: null,
                key: Date.now(),
              });
              setSelectedBatchId(null);
              setActiveSection('tests');
            }}
            onCreateExam={(batchId, folderId) => {
              setTestPortalInit({
                tab: 'create',
                examId: null,
                batchId,
                folderId,
                key: Date.now(),
              });
              setSelectedBatchId(null);
              setActiveSection('tests');
            }}
          />
        )}

        {activeSection === 'students' && currentUser.role !== 'student' && (
          <StudentsView
            students={students}
            batches={db.batches}
            onAddStudent={handleAddStudent}
            onUpdateStudent={handleUpdateStudent}
            onToggleBatchPermission={handleToggleBatchPermission}
            onNotify={pushToast}
          />
        )}

        {activeSection === 'tests' && currentUser.role !== 'student' && (
          <TestPortalView
            key={testPortalInit.key}
            batches={db.batches}
            folders={db.folders}
            exams={db.exams}
            submissions={db.submissions}
            initialTab={testPortalInit.tab}
            initialExamId={testPortalInit.examId}
            initialBatchId={testPortalInit.batchId}
            initialFolderId={testPortalInit.folderId}
            onCreateExam={handleCreateExam}
            onDeleteExam={handleDeleteExam}
            onInspectSubmission={(exam, submission, rank) =>
              setSheetPreview({ exam, submission, rank })
            }
          />
        )}

        {activeSection === 'admins' && currentUser.role === 'owner' && (
          <OwnerAdminsView
            admins={admins}
            onAddAdmin={handleAddAdmin}
            onRemoveAdmin={handleRemoveAdmin}
          />
        )}

        {activeSection === 'my-results' && currentUser.role === 'student' && (
          <StudentResultsView
            studentId={currentUser.id}
            exams={db.exams}
            batches={db.batches}
            submissions={db.submissions}
            onInspectSubmission={(exam, submission, rank) =>
              setSheetPreview({ exam, submission, rank })
            }
          />
        )}

        {activeSection === 'settings' && (
          <SettingsView
            user={currentUser}
            theme={theme}
            onChangeTheme={setTheme}
            coverThemes={db.coverThemes}
            onAddCoverTheme={handleAddCoverTheme}
            onDeleteCoverTheme={handleDeleteCoverTheme}
            onOpenCredits={() => setShowCredits(true)}
          />
        )}
      </DashboardShell>

      {/* Live Fullscreen Lockdown MCQ Exam Engine */}
      {activeLiveExam && (
        <LiveExamModal
          exam={activeLiveExam}
          student={currentUser}
          onComplete={handleExamComplete}
          onExit={() => setActiveLiveExam(null)}
          onViewAnswerSheet={(submission) => {
            const exam = activeLiveExam;
            setActiveLiveExam(null);
            setSheetPreview({ exam, submission });
          }}
        />
      )}

      {/* Interactive Answer Sheet Viewer Modal */}
      {sheetPreview && (
        <AnswerSheetModal
          exam={sheetPreview.exam}
          submission={sheetPreview.submission}
          rank={sheetPreview.rank}
          onClose={() => setSheetPreview(null)}
        />
      )}

      {/* About & Credits Page (triggered by clicking the Benzil logo) */}
      <AboutCreditsModal
        open={showCredits}
        theme={theme}
        onClose={() => setShowCredits(false)}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
      <OfflineIndicator />
    </>
  );
}

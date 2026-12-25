import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ClipboardCheck,
  Download,
  ExternalLink,
  FileText,
  Folder,
  FolderPlus,
  Link2,
  Play,
  Plus,
  Trash2,
  Upload,
  UserPlus,
  Users,
  Video,
  X,
} from 'lucide-react';
import type {
  Batch,
  BatchFolder,
  Exam,
  ExamSubmission,
  NoteType,
  Recording,
  StudyNote,
  UserAccount,
} from '../types/lms';
import { formatFileSize, getMediaFile, saveMediaFile } from '../utils/mediaStore';
import { getSubmissionReasonLabel, isTerminatedReason } from '../utils/scoring';
import { generateId, normalizeEmail, normalizePhone, validateUserForm } from '../utils/validation';
import { isSafeHttpUrl, parseVideoUrl } from '../utils/video';
import { ConfirmModal } from './UIPrimitives';

export type BatchTab = 'folders' | 'tests' | 'students';
export type FolderTab = 'recordings' | 'notes' | 'tests';

interface BatchDetailViewProps {
  user: UserAccount;
  batch: Batch;
  folders: BatchFolder[];
  recordings: Recording[];
  notes: StudyNote[];
  exams: Exam[];
  submissions: ExamSubmission[];
  allStudents: UserAccount[];
  onBack: () => void;
  onCreateFolder: (input: Omit<BatchFolder, 'id' | 'createdAt'>) => void;
  onDeleteFolder: (folderId: string) => void;
  onAddRecording: (input: Omit<Recording, 'id'>) => void;
  onDeleteRecording: (recordingId: string) => void;
  onAddNote: (input: Omit<StudyNote, 'id'>) => void;
  onDeleteNote: (noteId: string) => void;
  onAddStudentToBatch: (input: {
    fullName: string;
    phone: string;
    email: string;
    batchId: string;
  }) => { ok: boolean; error?: string };
  onToggleBatchPermission: (studentId: string, batchId: string) => void;
  onStartExam: (exam: Exam) => void;
  onInspectSubmission: (exam: Exam, submission: ExamSubmission) => void;
  onManageExamResults: (examId: string) => void;
  onCreateExam: (batchId: string, folderId: string | null) => void;
}

export const BatchDetailView: React.FC<BatchDetailViewProps> = ({
  user,
  batch,
  folders,
  recordings,
  notes,
  exams,
  submissions,
  allStudents,
  onBack,
  onCreateFolder,
  onDeleteFolder,
  onAddRecording,
  onDeleteRecording,
  onAddNote,
  onDeleteNote,
  onAddStudentToBatch,
  onToggleBatchPermission,
  onStartExam,
  onInspectSubmission,
  onManageExamResults,
  onCreateExam,
}) => {
  const isStaff = user.role === 'admin' || user.role === 'owner';

  const [activeTab, setActiveTab] = useState<BatchTab>('folders');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeFolderTab, setActiveFolderTab] = useState<FolderTab>('recordings');

  const activeFolder = activeFolderId
    ? folders.find((f) => f.id === activeFolderId) ?? null
    : null;

  // Recordings and Notes live exclusively inside subject folders; exams live at both levels
  const scopedRecordings = activeFolder
    ? recordings.filter((r) => r.folderId === activeFolder.id)
    : [];
  const scopedNotes = activeFolder
    ? notes.filter((n) => n.folderId === activeFolder.id)
    : [];
  const scopedExams = activeFolder
    ? exams.filter((e) => e.folderId === activeFolder.id)
    : exams.filter((e) => !e.folderId);

  const currentContentTab: 'recordings' | 'notes' | 'tests' | null = activeFolder
    ? activeFolderTab
    : activeTab === 'tests'
      ? 'tests'
      : null;

  // Folder modal
  const [showAddFolder, setShowAddFolder] = useState(false);
  const [folderName, setFolderName] = useState('');
  const [folderDesc, setFolderDesc] = useState('');
  const [folderError, setFolderError] = useState<string | null>(null);
  const [folderToDelete, setFolderToDelete] = useState<BatchFolder | null>(null);

  // Recording modal & player (link or raw uploaded video file)
  const [playingRecording, setPlayingRecording] = useState<Recording | null>(null);
  const [activeVideoObjectUrl, setActiveVideoObjectUrl] = useState<string | null>(null);
  const [videoLoading, setVideoLoading] = useState(false);
  const [videoLoadError, setVideoLoadError] = useState<string | null>(null);
  const [showAddRecording, setShowAddRecording] = useState(false);
  const [recSourceMode, setRecSourceMode] = useState<'link' | 'file'>('link');
  const [recTitle, setRecTitle] = useState('');
  const [recUrl, setRecUrl] = useState('');
  const [recFile, setRecFile] = useState<File | null>(null);
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recDuration, setRecDuration] = useState('');
  const [recDescription, setRecDescription] = useState('');
  const [recError, setRecError] = useState<string | null>(null);
  const [recSaving, setRecSaving] = useState(false);
  const [recToDelete, setRecToDelete] = useState<Recording | null>(null);

  // Note modal & reader (text, link/PDF URL, or raw uploaded file)
  const [readingNote, setReadingNote] = useState<StudyNote | null>(null);
  const [activeNoteObjectUrl, setActiveNoteObjectUrl] = useState<string | null>(null);
  const [activeNoteTextPreview, setActiveNoteTextPreview] = useState<string | null>(null);
  const [noteLoading, setNoteLoading] = useState(false);
  const [noteLoadError, setNoteLoadError] = useState<string | null>(null);
  const [showAddNote, setShowAddNote] = useState(false);
  const [noteSourceMode, setNoteSourceMode] = useState<'file' | 'link' | 'text'>('link');
  const [noteTitle, setNoteTitle] = useState('');
  const [noteDesc, setNoteDesc] = useState('');
  const [noteType, setNoteType] = useState<NoteType>('pdf');
  const [noteUrl, setNoteUrl] = useState('');
  const [noteFile, setNoteFile] = useState<File | null>(null);
  const [noteContent, setNoteContent] = useState('');
  const [noteDate, setNoteDate] = useState(new Date().toISOString().slice(0, 10));
  const [noteError, setNoteError] = useState<string | null>(null);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteToDelete, setNoteToDelete] = useState<StudyNote | null>(null);

  // Load raw uploaded video blob from IndexedDB when opening the video player modal
  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setActiveVideoObjectUrl(null);
    setVideoLoadError(null);

    if (playingRecording?.sourceType === 'file' && playingRecording.fileId) {
      setVideoLoading(true);
      void getMediaFile(playingRecording.fileId)
        .then((record) => {
          if (cancelled) return;
          if (!record) {
            setVideoLoadError('Uploaded video file could not be found in local browser storage.');
            return;
          }
          const url = URL.createObjectURL(record.blob);
          objectUrlToRevoke = url;
          setActiveVideoObjectUrl(url);
        })
        .catch(() => {
          if (!cancelled) setVideoLoadError('Unable to load uploaded video file.');
        })
        .finally(() => {
          if (!cancelled) setVideoLoading(false);
        });
    } else {
      setVideoLoading(false);
    }

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [playingRecording]);

  // Load raw uploaded note blob from IndexedDB when opening the note viewer modal
  useEffect(() => {
    let cancelled = false;
    let objectUrlToRevoke: string | null = null;
    setActiveNoteObjectUrl(null);
    setActiveNoteTextPreview(null);
    setNoteLoadError(null);

    if (readingNote?.sourceType === 'file' && readingNote.fileId) {
      setNoteLoading(true);
      void getMediaFile(readingNote.fileId)
        .then(async (record) => {
          if (cancelled) return;
          if (!record) {
            setNoteLoadError('Uploaded file could not be found in local browser storage.');
            return;
          }
          const url = URL.createObjectURL(record.blob);
          objectUrlToRevoke = url;
          setActiveNoteObjectUrl(url);
          const mime = readingNote.fileMimeType || record.type || '';
          const name = (readingNote.fileName || record.name || '').toLowerCase();
          if (mime.startsWith('text/') || name.endsWith('.txt') || name.endsWith('.md') || name.endsWith('.csv')) {
            const text = await record.blob.text();
            if (!cancelled) setActiveNoteTextPreview(text);
          }
        })
        .catch(() => {
          if (!cancelled) setNoteLoadError('Unable to load uploaded note file.');
        })
        .finally(() => {
          if (!cancelled) setNoteLoading(false);
        });
    } else {
      setNoteLoading(false);
    }

    return () => {
      cancelled = true;
      if (objectUrlToRevoke) URL.revokeObjectURL(objectUrlToRevoke);
    };
  }, [readingNote]);

  const handleDownloadUploadedNote = async (note: StudyNote) => {
    if (!note.fileId) return;
    const record = await getMediaFile(note.fileId);
    if (!record) return;
    const url = URL.createObjectURL(record.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = note.fileName || record.name || `${note.title}.file`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Batch Students inline add form
  const [stuName, setStuName] = useState('');
  const [stuPhone, setStuPhone] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuErrors, setStuErrors] = useState<Record<string, string>>({});
  const [stuFormError, setStuFormError] = useState<string | null>(null);

  const handleFolderSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!folderName.trim()) {
      setFolderError('Enter a folder or subject name.');
      return;
    }
    onCreateFolder({
      batchId: batch.id,
      name: folderName.trim(),
      description: folderDesc.trim() || undefined,
    });
    setFolderName('');
    setFolderDesc('');
    setFolderError(null);
    setShowAddFolder(false);
  };

  const handleRecordingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!recTitle.trim()) {
      setRecError('Enter a lecture title.');
      return;
    }

    if (recSourceMode === 'file') {
      if (!recFile) {
        setRecError('Choose a video file to upload.');
        return;
      }
      setRecSaving(true);
      setRecError(null);
      try {
        const fileId = generateId('vid');
        await saveMediaFile(fileId, recFile, {
          name: recFile.name,
          type: recFile.type || 'video/mp4',
          size: recFile.size,
        });
        onAddRecording({
          batchId: batch.id,
          folderId: activeFolder?.id ?? null,
          title: recTitle.trim(),
          sourceType: 'file',
          videoUrl: '',
          fileId,
          fileName: recFile.name,
          fileMimeType: recFile.type || 'video/mp4',
          fileSize: recFile.size,
          date: recDate || new Date().toISOString().slice(0, 10),
          durationLabel: recDuration.trim() || undefined,
          description: recDescription.trim() || undefined,
        });
        setRecTitle('');
        setRecUrl('');
        setRecFile(null);
        setRecDuration('');
        setRecDescription('');
        setShowAddRecording(false);
      } catch {
        setRecError('Could not save this video file in browser storage.');
      } finally {
        setRecSaving(false);
      }
      return;
    }

    const parsed = parseVideoUrl(recUrl);
    if (parsed.kind === 'invalid') {
      setRecError('Enter a valid http(s) YouTube or direct video URL.');
      return;
    }
    onAddRecording({
      batchId: batch.id,
      folderId: activeFolder?.id ?? null,
      title: recTitle.trim(),
      sourceType: 'link',
      videoUrl: recUrl.trim(),
      date: recDate || new Date().toISOString().slice(0, 10),
      durationLabel: recDuration.trim() || undefined,
      description: recDescription.trim() || undefined,
    });
    setRecTitle('');
    setRecUrl('');
    setRecFile(null);
    setRecDuration('');
    setRecDescription('');
    setRecError(null);
    setShowAddRecording(false);
  };

  const handleNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) {
      setNoteError('Enter a note title.');
      return;
    }

    if (noteSourceMode === 'file') {
      if (!noteFile) {
        setNoteError('Choose a file to upload.');
        return;
      }
      setNoteSaving(true);
      setNoteError(null);
      try {
        const fileId = generateId('doc');
        const mime = noteFile.type || 'application/octet-stream';
        await saveMediaFile(fileId, noteFile, {
          name: noteFile.name,
          type: mime,
          size: noteFile.size,
        });
        const isPdf = mime === 'application/pdf' || noteFile.name.toLowerCase().endsWith('.pdf');
        onAddNote({
          batchId: batch.id,
          folderId: activeFolder?.id ?? null,
          title: noteTitle.trim(),
          description: noteDesc.trim() || `Uploaded file: ${noteFile.name}`,
          type: isPdf ? 'pdf' : 'link',
          sourceType: 'file',
          fileId,
          fileName: noteFile.name,
          fileMimeType: mime,
          fileSize: noteFile.size,
          date: noteDate || new Date().toISOString().slice(0, 10),
        });
        setNoteTitle('');
        setNoteDesc('');
        setNoteUrl('');
        setNoteFile(null);
        setNoteContent('');
        setShowAddNote(false);
      } catch {
        setNoteError('Could not save this file in browser storage.');
      } finally {
        setNoteSaving(false);
      }
      return;
    }

    if (noteSourceMode === 'text') {
      if (!noteContent.trim()) {
        setNoteError('Enter study note text content.');
        return;
      }
      onAddNote({
        batchId: batch.id,
        folderId: activeFolder?.id ?? null,
        title: noteTitle.trim(),
        description: noteDesc.trim() || 'Written study notes',
        type: 'text',
        sourceType: 'text',
        content: noteContent.trim(),
        date: noteDate || new Date().toISOString().slice(0, 10),
      });
    } else {
      if (!isSafeHttpUrl(noteUrl)) {
        setNoteError('Enter a valid http(s) PDF or resource URL.');
        return;
      }
      onAddNote({
        batchId: batch.id,
        folderId: activeFolder?.id ?? null,
        title: noteTitle.trim(),
        description: noteDesc.trim() || 'External study material',
        type: noteType === 'text' ? 'link' : noteType,
        sourceType: 'link',
        fileUrl: noteUrl.trim(),
        date: noteDate || new Date().toISOString().slice(0, 10),
      });
    }

    setNoteTitle('');
    setNoteDesc('');
    setNoteUrl('');
    setNoteFile(null);
    setNoteContent('');
    setNoteError(null);
    setShowAddNote(false);
  };

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setStuFormError(null);
    const errors = validateUserForm({ fullName: stuName, phone: stuPhone, email: stuEmail });
    setStuErrors(errors);
    if (Object.keys(errors).length > 0) return;

    const result = onAddStudentToBatch({
      fullName: stuName.trim(),
      phone: normalizePhone(stuPhone),
      email: normalizeEmail(stuEmail),
      batchId: batch.id,
    });
    if (!result.ok) {
      setStuFormError(result.error ?? 'Could not add student to this batch.');
      return;
    }
    setStuName('');
    setStuPhone('');
    setStuEmail('');
    setStuErrors({});
  };

  const parsedActiveVideo =
    playingRecording && playingRecording.sourceType !== 'file'
      ? parseVideoUrl(playingRecording.videoUrl)
      : null;
  const enrolledCount = allStudents.filter((s) => s.permittedBatchIds.includes(batch.id)).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-emerald-950/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          {activeFolder ? (
            <button
              type="button"
              onClick={() => setActiveFolderId(null)}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 transition hover:text-emerald-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to {batch.title}
            </button>
          ) : (
            <button
              type="button"
              onClick={onBack}
              className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 transition hover:text-emerald-700"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              All batches
            </button>
          )}
          <p className="font-mono text-xs font-medium text-slate-500">
            {activeFolder
              ? `${batch.code} · Subject Folder`
              : `${batch.code} · ${batch.subject} · ${batch.instructor}`}
          </p>
          <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#072019]">
            {activeFolder ? activeFolder.name : batch.title}
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
            {activeFolder
              ? activeFolder.description || 'Subject recordings, notes, and subject-wise tests.'
              : batch.description}
          </p>
        </div>

        <div className="shrink-0">
          {!activeFolder && activeTab === 'folders' && isStaff && (
            <button
              type="button"
              onClick={() => setShowAddFolder(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
            >
              <FolderPlus className="h-4 w-4" aria-hidden="true" />
              Add Folder
            </button>
          )}
          {currentContentTab === 'recordings' && isStaff && (
            <button
              type="button"
              onClick={() => setShowAddRecording(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Recording
            </button>
          )}
          {currentContentTab === 'notes' && isStaff && (
            <button
              type="button"
              onClick={() => setShowAddNote(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Note
            </button>
          )}
          {currentContentTab === 'tests' && isStaff && (
            <button
              type="button"
              onClick={() => onCreateExam(batch.id, activeFolder?.id ?? null)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              {activeFolder ? 'Add Subject Test' : 'Add Full Exam'}
            </button>
          )}
        </div>
      </div>

      {/* Navigation Tabs */}
      {!activeFolder ? (
        <div
          role="tablist"
          aria-label="Batch sections"
          className="flex flex-wrap gap-1 rounded-lg bg-emerald-950/10 p-1 w-full sm:w-fit"
        >
          {(
            [
              { id: 'folders' as const, label: `Folders (${folders.length})` },
              {
                id: 'tests' as const,
                label: `Full Exams (${exams.filter((e) => !e.folderId).length})`,
              },
              ...(isStaff ? [{ id: 'students' as const, label: `Students (${enrolledCount})` }] : []),
            ]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.id)}
                className={`rounded-md px-3.5 py-2 text-xs font-semibold transition whitespace-nowrap sm:text-sm ${
                  active ? 'border border-emerald-950/10 bg-white text-[#072019] shadow-sm' : 'border border-transparent text-emerald-950/70 hover:text-[#072019]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      ) : (
        <div
          role="tablist"
          aria-label="Folder sections"
          className="flex w-full gap-1 rounded-lg bg-emerald-950/10 p-1 sm:w-fit"
        >
          {(
            [
              { id: 'recordings' as const, label: `Recordings (${scopedRecordings.length})` },
              { id: 'notes' as const, label: `Notes (${scopedNotes.length})` },
              { id: 'tests' as const, label: `Test Portal (${scopedExams.length})` },
            ]
          ).map((tab) => {
            const active = activeFolderTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveFolderTab(tab.id)}
                className={`flex-1 rounded-md px-4 py-2 text-xs font-semibold transition whitespace-nowrap sm:flex-initial sm:text-sm ${
                  active ? 'border border-emerald-950/10 bg-white text-[#072019] shadow-sm' : 'border border-transparent text-emerald-950/70 hover:text-[#072019]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      )}

      {/* MAIN BATCH -> FOLDERS TAB */}
      {!activeFolder && activeTab === 'folders' && (
        <section className="space-y-4">
          {folders.length === 0 ? (
            <div className="rounded-xl border border-emerald-950/10 bg-white px-6 py-14 text-center">
              <Folder className="mx-auto h-9 w-9 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">No subject folders yet</p>
              <p className="mt-1 text-xs text-slate-500">
                {isStaff
                  ? 'Create subject folders (for example Physics, Chemistry, Biology). Each folder contains its own recordings, notes, and subject-wise tests.'
                  : 'Subject folders published for this batch will appear here.'}
              </p>
              {isStaff && (
                <button
                  type="button"
                  onClick={() => setShowAddFolder(true)}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
                >
                  <FolderPlus className="h-4 w-4" aria-hidden="true" />
                  Create first folder
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {folders.map((folder) => {
                const fRecs = recordings.filter((r) => r.folderId === folder.id).length;
                const fNotes = notes.filter((n) => n.folderId === folder.id).length;
                const fExams = exams.filter((e) => e.folderId === folder.id).length;

                return (
                  <article
                    key={folder.id}
                    className="flex flex-col justify-between rounded-xl border border-emerald-950/10 bg-white p-5 transition hover:border-emerald-700/40"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-800">
                          <Folder className="h-5 w-5" aria-hidden="true" />
                        </div>
                        {isStaff && (
                          <button
                            type="button"
                            onClick={() => setFolderToDelete(folder)}
                            aria-label={`Delete folder ${folder.name}`}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                      <h3 className="mt-3.5 font-display text-base font-bold text-[#072019]">
                        <button
                          type="button"
                          onClick={() => {
                            setActiveFolderId(folder.id);
                            setActiveFolderTab('recordings');
                          }}
                          className="text-left hover:text-emerald-700 focus-visible:outline-none focus-visible:underline"
                        >
                          {folder.name}
                        </button>
                      </h3>
                      {folder.description && (
                        <p className="mt-1 line-clamp-2 text-xs text-slate-600">{folder.description}</p>
                      )}
                      <p className="mt-3 text-xs text-slate-500 tabular-nums">
                        {fRecs} {fRecs === 1 ? 'recording' : 'recordings'} · {fNotes} {fNotes === 1 ? 'note' : 'notes'} · {fExams} {fExams === 1 ? 'test' : 'tests'}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveFolderId(folder.id);
                        setActiveFolderTab('recordings');
                      }}
                      className="mt-4 inline-flex w-full items-center justify-center rounded-lg bg-[#063529] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700"
                    >
                      Open folder
                    </button>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* RECORDINGS TAB (BATCH OR FOLDER) */}
      {currentContentTab === 'recordings' && (
        <section className="space-y-4">
          {scopedRecordings.length === 0 ? (
            <div className="rounded-xl border border-emerald-950/10 bg-white px-6 py-14 text-center">
              <Video className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">
                No recordings in {activeFolder?.name ?? 'this folder'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isStaff
                  ? 'Upload raw video files or add YouTube and direct video links.'
                  : 'Lecture recordings will appear here once published.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-emerald-950/10 bg-white">
              {scopedRecordings.map((rec) => {
                const isRawFile = rec.sourceType === 'file' && Boolean(rec.fileId);
                const parsed = isRawFile ? null : parseVideoUrl(rec.videoUrl);
                return (
                  <div
                    key={rec.id}
                    className="flex flex-col gap-3 px-5 py-4 transition hover:bg-emerald-50/40 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <h3 className="text-sm font-semibold text-[#072019]">{rec.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                        {rec.date}
                        {rec.durationLabel ? ` · ${rec.durationLabel}` : ''}
                        {' · '}
                        {isRawFile
                          ? `Uploaded video${rec.fileSize ? ` · ${formatFileSize(rec.fileSize)}` : ''}`
                          : parsed?.kind === 'youtube'
                            ? 'YouTube lecture'
                            : parsed?.kind === 'direct'
                              ? 'Direct video link'
                              : 'External video link'}
                      </p>
                      {rec.description && (
                        <p className="mt-1 text-xs text-slate-600">{rec.description}</p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPlayingRecording(rec)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#063529] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 whitespace-nowrap"
                      >
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        Watch
                      </button>
                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => setRecToDelete(rec)}
                          aria-label={`Delete recording ${rec.title}`}
                          className="rounded-md p-2 text-slate-400 transition hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* NOTES TAB (BATCH OR FOLDER) */}
      {currentContentTab === 'notes' && (
        <section className="space-y-4">
          {scopedNotes.length === 0 ? (
            <div className="rounded-xl border border-emerald-950/10 bg-white px-6 py-14 text-center">
              <FileText className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">
                No study notes in {activeFolder?.name ?? 'this folder'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isStaff
                  ? 'Upload raw files (PDFs, images, docs), add resource links, or write text notes.'
                  : 'Study materials uploaded by your instructor will show up here.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {scopedNotes.map((note) => {
                const isRawFile = note.sourceType === 'file' && Boolean(note.fileId);
                return (
                  <article
                    key={note.id}
                    className="flex flex-col justify-between rounded-xl border border-emerald-950/10 bg-white p-5"
                  >
                    <div>
                      <p className="text-xs font-medium text-slate-500 tabular-nums">
                        {isRawFile
                          ? `Uploaded file${note.fileSize ? ` · ${formatFileSize(note.fileSize)}` : ''}`
                          : note.type === 'pdf'
                            ? 'PDF link'
                            : note.type === 'link'
                              ? 'External link'
                              : 'Text notes'}{' '}
                        · {note.date}
                      </p>
                      <h3 className="mt-1.5 text-sm font-semibold text-[#072019]">{note.title}</h3>
                      <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                        {note.description}
                      </p>
                      {isRawFile && note.fileName && (
                        <p className="mt-2 truncate font-mono text-[11px] text-emerald-700">
                          {note.fileName}
                        </p>
                      )}
                    </div>

                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-3.5">
                      <div className="flex flex-wrap items-center gap-3">
                        {isRawFile ? (
                          <>
                            <button
                              type="button"
                              onClick={() => setReadingNote(note)}
                              className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-700 hover:underline whitespace-nowrap"
                            >
                              <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                              Open file
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDownloadUploadedNote(note)}
                              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-[#072019] hover:underline whitespace-nowrap"
                            >
                              <Download className="h-3.5 w-3.5" aria-hidden="true" />
                              Download
                            </button>
                          </>
                        ) : note.type === 'text' ? (
                          <button
                            type="button"
                            onClick={() => setReadingNote(note)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-700 hover:underline whitespace-nowrap"
                          >
                            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                            Read notes
                          </button>
                        ) : (
                          <a
                            href={note.fileUrl && isSafeHttpUrl(note.fileUrl) ? note.fileUrl : '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800 hover:text-emerald-700 hover:underline whitespace-nowrap"
                          >
                            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                            Open {note.type === 'pdf' ? 'PDF' : 'link'}
                          </a>
                        )}
                      </div>

                      {isStaff && (
                        <button
                          type="button"
                          onClick={() => setNoteToDelete(note)}
                          aria-label={`Delete note ${note.title}`}
                          className="rounded-md p-1.5 text-slate-400 transition hover:bg-red-50 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* TEST PORTAL TAB (FULL EXAMS ON BATCH, SUBJECT TESTS IN FOLDER) */}
      {currentContentTab === 'tests' && (
        <section className="space-y-4">
          {scopedExams.length === 0 ? (
            <div className="rounded-xl border border-emerald-950/10 bg-white px-6 py-14 text-center">
              <ClipboardCheck className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">
                {activeFolder ? `No subject tests in ${activeFolder.name}` : 'No full exams scheduled'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {isStaff
                  ? activeFolder
                    ? 'Create a subject-wise MCQ test inside this folder.'
                    : 'Create a full-syllabus exam for the entire batch.'
                  : 'Scheduled tests will appear here when published.'}
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-200 overflow-hidden rounded-xl border border-emerald-950/10 bg-white">
              {scopedExams.map((exam) => {
                const examSubs = submissions.filter((s) => s.examId === exam.id);
                const mySub = examSubs.find((s) => s.studentId === user.id);

                return (
                  <div
                    key={exam.id}
                    className="flex flex-col gap-4 px-5 py-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-[#072019]">{exam.title}</h3>
                      <p className="mt-1 text-xs text-slate-500 tabular-nums">
                        {activeFolder ? `${activeFolder.name} test` : 'Full batch exam'} · {exam.questions.length} questions · {exam.durationMinutes} min · +{exam.marksPerCorrect} correct · -{exam.negativeMarks} wrong
                      </p>
                      {!isStaff && mySub && (
                        <p
                          className={`mt-2 text-xs font-semibold tabular-nums ${
                            isTerminatedReason(mySub.reason) ? 'text-red-700' : 'text-emerald-700'
                          }`}
                        >
                          Score: {mySub.score} / {mySub.maxScore} · {getSubmissionReasonLabel(mySub.reason)}
                        </p>
                      )}
                      {isStaff && (
                        <p className="mt-1.5 text-xs font-medium text-slate-600 tabular-nums">
                          {examSubs.length} student {examSubs.length === 1 ? 'submission' : 'submissions'}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      {isStaff ? (
                        <button
                          type="button"
                          onClick={() => onManageExamResults(exam.id)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#063529] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 whitespace-nowrap"
                        >
                          View results & ranks
                        </button>
                      ) : mySub ? (
                        <button
                          type="button"
                          onClick={() => onInspectSubmission(exam, mySub)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                        >
                          View answer sheet
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onStartExam(exam)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
                        >
                          Start exam
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* BATCH STUDENTS PORTAL TAB (ADMIN / OWNER ONLY, MAIN BATCH ONLY) */}
      {!activeFolder && activeTab === 'students' && isStaff && (
        <div className="space-y-6">
          {/* Quick add student directly into THIS batch */}
          <section className="rounded-xl border border-emerald-950/10 bg-white p-5 sm:p-6">
            <div className="mb-4">
              <h3 className="font-display text-base font-bold text-[#072019]">
                Add student to {batch.title}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500">
                New students added here are immediately granted access to this batch. If the email already exists, access to this batch is enabled.
              </p>
            </div>

            <form
              onSubmit={handleAddStudentSubmit}
              noValidate
              className="grid grid-cols-1 gap-4 md:grid-cols-4 md:items-end"
            >
              <div>
                <label htmlFor="bs-name" className="block text-xs font-semibold text-slate-700">
                  Full name
                </label>
                <input
                  id="bs-name"
                  type="text"
                  value={stuName}
                  onChange={(e) => setStuName(e.target.value)}
                  placeholder="Student full name"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
                {stuErrors.fullName && <p className="mt-1 text-xs text-red-700">{stuErrors.fullName}</p>}
              </div>

              <div>
                <label htmlFor="bs-phone" className="block text-xs font-semibold text-slate-700">
                  Mobile number
                </label>
                <input
                  id="bs-phone"
                  type="tel"
                  value={stuPhone}
                  onChange={(e) => setStuPhone(e.target.value)}
                  placeholder="Mobile number"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
                {stuErrors.phone && <p className="mt-1 text-xs text-red-700">{stuErrors.phone}</p>}
              </div>

              <div>
                <label htmlFor="bs-email" className="block text-xs font-semibold text-slate-700">
                  Email address
                </label>
                <input
                  id="bs-email"
                  type="email"
                  value={stuEmail}
                  onChange={(e) => setStuEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
                {stuErrors.email && <p className="mt-1 text-xs text-red-700">{stuErrors.email}</p>}
              </div>

              <div>
                <button
                  type="submit"
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
                >
                  <UserPlus className="h-4 w-4" aria-hidden="true" />
                  Add to Batch
                </button>
              </div>
            </form>
            {stuFormError && <p className="mt-3 text-xs font-medium text-red-700">{stuFormError}</p>}
          </section>

          {/* Toggle access for any registered/downloaded student */}
          <section className="overflow-hidden rounded-xl border border-emerald-950/10 bg-white">
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="font-display text-base font-bold text-[#072019]">
                Batch access list
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                {enrolledCount} of {allStudents.length} registered {allStudents.length === 1 ? 'student has' : 'students have'} access to this batch
              </p>
            </div>

            {allStudents.length === 0 ? (
              <div className="px-6 py-12 text-center">
                <Users className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
                <p className="mt-3 text-sm font-semibold text-[#072019]">No students registered yet</p>
                <p className="mt-1 text-xs text-slate-500">
                  Add students using the form above, or wait for students to register on the sign-in screen.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                  <thead className="bg-emerald-50/60 text-xs font-semibold text-[#072019]">
                    <tr>
                      <th className="px-5 py-3">Access</th>
                      <th className="px-4 py-3">Full Name</th>
                      <th className="px-4 py-3">Mobile Number</th>
                      <th className="px-5 py-3">Email</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white">
                    {allStudents.map((student) => {
                      const hasAccess = student.permittedBatchIds.includes(batch.id);
                      return (
                        <tr key={student.id} className="hover:bg-emerald-50/40">
                          <td className="px-5 py-3.5">
                            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium">
                              <input
                                type="checkbox"
                                checked={hasAccess}
                                onChange={() => onToggleBatchPermission(student.id, batch.id)}
                                aria-label={`Grant ${student.fullName} access to ${batch.title}`}
                                className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                              />
                              <span className={hasAccess ? 'text-emerald-800' : 'text-slate-500'}>
                                {hasAccess ? 'Allowed' : 'No access'}
                              </span>
                            </label>
                          </td>
                          <td className="px-4 py-3.5 font-medium text-[#072019]">
                            {student.fullName}
                          </td>
                          <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700">
                            {student.phone}
                          </td>
                          <td className="px-5 py-3.5 text-xs text-slate-600">
                            {student.email}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* ADD FOLDER MODAL */}
      {showAddFolder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-folder-title"
        >
          <div className="w-full max-w-md rounded-xl border border-emerald-950/15 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="add-folder-title" className="font-display text-lg font-bold text-[#072019]">
                Add subject folder
              </h3>
              <button
                type="button"
                onClick={() => setShowAddFolder(false)}
                aria-label="Close add folder modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleFolderSubmit} className="mt-4 space-y-4">
              <div>
                <label htmlFor="folder-name" className="block text-xs font-semibold text-slate-700">
                  Folder / Subject name
                </label>
                <input
                  id="folder-name"
                  type="text"
                  value={folderName}
                  onChange={(e) => setFolderName(e.target.value)}
                  placeholder="e.g. Physics, Chemistry, Biology"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>
              <div>
                <label htmlFor="folder-desc" className="block text-xs font-semibold text-slate-700">
                  Description (optional)
                </label>
                <textarea
                  id="folder-desc"
                  rows={2}
                  value={folderDesc}
                  onChange={(e) => setFolderDesc(e.target.value)}
                  placeholder="Chapters and subject-wise tests inside this folder."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>
              {folderError && <p className="text-xs font-medium text-red-700">{folderError}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddFolder(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
                >
                  Create Folder
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Video Player Modal (supports raw uploaded video files & links) */}
      {playingRecording && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/80 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="video-player-title"
        >
          <div className="w-full max-w-3xl overflow-hidden rounded-xl border border-emerald-900/40 bg-[#062B22] text-white">
            <div className="flex items-center justify-between gap-4 border-b border-white/10 px-5 py-3.5">
              <div className="min-w-0">
                <h3 id="video-player-title" className="truncate text-sm font-semibold text-white">
                  {playingRecording.title}
                </h3>
                <p className="text-xs text-emerald-200/80">
                  {playingRecording.date}
                  {playingRecording.sourceType === 'file' && playingRecording.fileName
                    ? ` · ${playingRecording.fileName}`
                    : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPlayingRecording(null)}
                aria-label="Close video player"
                className="rounded-md p-1.5 text-emerald-200 hover:bg-white/10 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              {playingRecording.sourceType === 'file' ? (
                videoLoading ? (
                  <div className="flex h-full items-center justify-center text-sm text-emerald-100">
                    Loading uploaded video...
                  </div>
                ) : videoLoadError || !activeVideoObjectUrl ? (
                  <div className="flex h-full items-center justify-center p-6 text-center text-sm text-red-200">
                    {videoLoadError ?? 'Uploaded video file unavailable.'}
                  </div>
                ) : (
                  <video
                    src={activeVideoObjectUrl}
                    controls
                    playsInline
                    className="h-full w-full"
                  />
                )
              ) : parsedActiveVideo?.kind === 'youtube' && parsedActiveVideo.embedUrl ? (
                <iframe
                  src={parsedActiveVideo.embedUrl}
                  title={playingRecording.title}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : parsedActiveVideo?.kind === 'direct' && parsedActiveVideo.embedUrl ? (
                <video src={parsedActiveVideo.embedUrl} controls className="h-full w-full" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
                  <p className="text-sm text-emerald-100">
                    This external lecture link cannot be embedded directly inside the frame.
                  </p>
                  {parsedActiveVideo?.originalUrl && (
                    <a
                      href={parsedActiveVideo.originalUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-500"
                    >
                      Open lecture link
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Note Reader / Uploaded File Viewer Modal */}
      {readingNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="note-reader-title"
        >
          <div className="max-h-[88vh] w-full max-w-3xl overflow-y-auto rounded-xl border border-emerald-950/15 bg-white p-6">
            <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="min-w-0">
                <p className="text-xs text-slate-500">
                  {activeFolder ? `${batch.title} / ${activeFolder.name}` : batch.title} · {readingNote.date}
                  {readingNote.fileSize ? ` · ${formatFileSize(readingNote.fileSize)}` : ''}
                </p>
                <h3 id="note-reader-title" className="mt-1 font-display text-lg font-bold text-[#072019]">
                  {readingNote.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {readingNote.sourceType === 'file' && readingNote.fileId && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadUploadedNote(readingNote)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#063529] px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setReadingNote(null)}
                  aria-label="Close note reader"
                  className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            {readingNote.description && (
              <p className="mt-4 text-sm text-slate-600">{readingNote.description}</p>
            )}

            {readingNote.sourceType === 'file' ? (
              <div className="mt-4">
                {noteLoading ? (
                  <div className="rounded-lg border border-emerald-950/10 bg-[#F4F8F5] p-8 text-center text-sm text-slate-600">
                    Loading uploaded file...
                  </div>
                ) : noteLoadError || !activeNoteObjectUrl ? (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-6 text-center text-sm text-red-700">
                    {noteLoadError ?? 'Uploaded file is unavailable.'}
                  </div>
                ) : (readingNote.fileMimeType === 'application/pdf' ||
                    readingNote.fileName?.toLowerCase().endsWith('.pdf')) ? (
                  <iframe
                    src={activeNoteObjectUrl}
                    title={readingNote.title}
                    className="h-[60vh] w-full rounded-lg border border-slate-200 bg-white"
                  />
                ) : readingNote.fileMimeType?.startsWith('image/') ? (
                  <div className="overflow-hidden rounded-lg border border-slate-200 bg-[#F4F8F5] p-2">
                    <img
                      src={activeNoteObjectUrl}
                      alt={readingNote.title}
                      className="mx-auto max-h-[60vh] w-auto rounded object-contain"
                    />
                  </div>
                ) : activeNoteTextPreview !== null ? (
                  <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap rounded-lg border border-emerald-950/10 bg-[#F4F8F5] p-4 font-sans text-sm leading-relaxed text-slate-800">
                    {activeNoteTextPreview}
                  </pre>
                ) : (
                  <div className="rounded-lg border border-emerald-950/10 bg-[#F4F8F5] p-8 text-center space-y-3">
                    <FileText className="mx-auto h-9 w-9 text-emerald-700/60" aria-hidden="true" />
                    <p className="text-sm font-semibold text-[#072019]">
                      {readingNote.fileName || readingNote.title}
                    </p>
                    <p className="text-xs text-slate-500">
                      Preview is not available for this file format. Download to open it on your device.
                    </p>
                    <button
                      type="button"
                      onClick={() => void handleDownloadUploadedNote(readingNote)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Download file
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 whitespace-pre-wrap rounded-lg border border-emerald-950/10 bg-[#F4F8F5] p-4 text-sm leading-relaxed text-slate-800">
                {readingNote.content}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Recording Modal (Video Link OR Raw File Upload) */}
      {showAddRecording && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-recording-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-emerald-950/15 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="add-recording-title" className="font-display text-lg font-bold text-[#072019]">
                Add recording {activeFolder ? `to ${activeFolder.name}` : ''}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddRecording(false)}
                aria-label="Close add recording modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRecordingSubmit(e)} className="mt-4 space-y-4">
              <div
                role="tablist"
                aria-label="Recording source"
                className="grid grid-cols-2 gap-1 rounded-lg bg-emerald-950/10 p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={recSourceMode === 'link'}
                  onClick={() => {
                    setRecSourceMode('link');
                    setRecError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                    recSourceMode === 'link'
                      ? 'border border-emerald-950/10 bg-white text-[#072019] shadow-sm'
                      : 'text-emerald-950/70 hover:text-[#072019]'
                  }`}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Video link
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={recSourceMode === 'file'}
                  onClick={() => {
                    setRecSourceMode('file');
                    setRecError(null);
                  }}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                    recSourceMode === 'file'
                      ? 'border border-emerald-950/10 bg-white text-[#072019] shadow-sm'
                      : 'text-emerald-950/70 hover:text-[#072019]'
                  }`}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  Upload file
                </button>
              </div>

              <div>
                <label htmlFor="rec-title" className="block text-xs font-semibold text-slate-700">
                  Title
                </label>
                <input
                  id="rec-title"
                  type="text"
                  value={recTitle}
                  onChange={(e) => setRecTitle(e.target.value)}
                  placeholder="Lecture title"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>

              {recSourceMode === 'link' ? (
                <div>
                  <label htmlFor="rec-url" className="block text-xs font-semibold text-slate-700">
                    Video URL (YouTube or direct MP4)
                  </label>
                  <input
                    id="rec-url"
                    type="url"
                    value={recUrl}
                    onChange={(e) => setRecUrl(e.target.value)}
                    placeholder="https://www.youtube.com/watch?v=..."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                </div>
              ) : (
                <div>
                  <label htmlFor="rec-file" className="block text-xs font-semibold text-slate-700">
                    Raw video file
                  </label>
                  <label
                    htmlFor="rec-file"
                    className="mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-700/40 bg-emerald-50/40 px-4 py-5 text-center transition hover:bg-emerald-50"
                  >
                    <Upload className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#072019]">
                      {recFile ? recFile.name : 'Click to select video file (MP4, WebM, MOV...)'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {recFile
                        ? `${formatFileSize(recFile.size)} · Click to replace`
                        : 'Stored persistently in this browser for playback'}
                    </span>
                    <input
                      id="rec-file"
                      type="file"
                      accept="video/*"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setRecFile(file);
                        if (file && !recTitle.trim()) {
                          setRecTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
                        }
                        setRecError(null);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="rec-date" className="block text-xs font-semibold text-slate-700">
                    Date
                  </label>
                  <input
                    id="rec-date"
                    type="date"
                    value={recDate}
                    onChange={(e) => setRecDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="rec-duration" className="block text-xs font-semibold text-slate-700">
                    Duration (optional)
                  </label>
                  <input
                    id="rec-duration"
                    type="text"
                    value={recDuration}
                    onChange={(e) => setRecDuration(e.target.value)}
                    placeholder="45 min"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="rec-desc" className="block text-xs font-semibold text-slate-700">
                  Summary (optional)
                </label>
                <textarea
                  id="rec-desc"
                  rows={2}
                  value={recDescription}
                  onChange={(e) => setRecDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>
              {recError && <p className="text-xs font-medium text-red-700">{recError}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddRecording(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={recSaving}
                  className="rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 disabled:opacity-60"
                >
                  {recSaving ? 'Uploading...' : 'Save Recording'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Note Modal (Link / PDF URL OR Raw File Upload OR Text Note) */}
      {showAddNote && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-note-title"
        >
          <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-emerald-950/15 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="add-note-title" className="font-display text-lg font-bold text-[#072019]">
                Add note {activeFolder ? `to ${activeFolder.name}` : ''}
              </h3>
              <button
                type="button"
                onClick={() => setShowAddNote(false)}
                aria-label="Close add note modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleNoteSubmit(e)} className="mt-4 space-y-4">
              <div
                role="tablist"
                aria-label="Note source"
                className="grid grid-cols-3 gap-1 rounded-lg bg-emerald-950/10 p-1"
              >
                {(
                  [
                    { id: 'link' as const, label: 'Link' },
                    { id: 'file' as const, label: 'Upload file' },
                    { id: 'text' as const, label: 'Text note' },
                  ]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    role="tab"
                    aria-selected={noteSourceMode === mode.id}
                    onClick={() => {
                      setNoteSourceMode(mode.id);
                      setNoteError(null);
                    }}
                    className={`rounded-md px-2.5 py-2 text-xs font-semibold whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600/50 ${
                      noteSourceMode === mode.id
                        ? 'border border-emerald-950/10 bg-white text-[#072019] shadow-sm'
                        : 'text-emerald-950/70 hover:text-[#072019]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>

              <div>
                <label htmlFor="note-title" className="block text-xs font-semibold text-slate-700">
                  Title
                </label>
                <input
                  id="note-title"
                  type="text"
                  value={noteTitle}
                  onChange={(e) => setNoteTitle(e.target.value)}
                  placeholder="Note title"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="note-desc" className="block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <input
                  id="note-desc"
                  type="text"
                  value={noteDesc}
                  onChange={(e) => setNoteDesc(e.target.value)}
                  placeholder="Brief description of this study material."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
              </div>

              {noteSourceMode === 'file' && (
                <div>
                  <label htmlFor="note-file" className="block text-xs font-semibold text-slate-700">
                    Raw study file (PDF, image, DOC, PPT, TXT, etc.)
                  </label>
                  <label
                    htmlFor="note-file"
                    className="mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-emerald-700/40 bg-emerald-50/40 px-4 py-5 text-center transition hover:bg-emerald-50"
                  >
                    <Upload className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                    <span className="text-xs font-semibold text-[#072019]">
                      {noteFile ? noteFile.name : 'Click to choose any raw file from your device'}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {noteFile
                        ? `${formatFileSize(noteFile.size)} · Click to replace`
                        : 'Saved persistently in this browser for viewing & download'}
                    </span>
                    <input
                      id="note-file"
                      type="file"
                      onChange={(e) => {
                        const file = e.target.files?.[0] ?? null;
                        setNoteFile(file);
                        if (file && !noteTitle.trim()) {
                          setNoteTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
                        }
                        setNoteError(null);
                      }}
                      className="sr-only"
                    />
                  </label>
                </div>
              )}

              {noteSourceMode === 'link' && (
                <div className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="note-type" className="block text-xs font-semibold text-slate-700">
                        Link type
                      </label>
                      <select
                        id="note-type"
                        value={noteType === 'text' ? 'pdf' : noteType}
                        onChange={(e) => setNoteType(e.target.value as NoteType)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      >
                        <option value="pdf">PDF link</option>
                        <option value="link">Web link</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="note-date" className="block text-xs font-semibold text-slate-700">
                        Date
                      </label>
                      <input
                        id="note-date"
                        type="date"
                        value={noteDate}
                        onChange={(e) => setNoteDate(e.target.value)}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="note-url" className="block text-xs font-semibold text-slate-700">
                      {noteType === 'pdf' ? 'PDF file URL' : 'Resource URL'}
                    </label>
                    <input
                      id="note-url"
                      type="url"
                      value={noteUrl}
                      onChange={(e) => setNoteUrl(e.target.value)}
                      placeholder="https://example.com/notes.pdf"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                    />
                  </div>
                </div>
              )}

              {noteSourceMode === 'text' && (
                <div>
                  <label htmlFor="note-content" className="block text-xs font-semibold text-slate-700">
                    Note content
                  </label>
                  <textarea
                    id="note-content"
                    rows={4}
                    value={noteContent}
                    onChange={(e) => setNoteContent(e.target.value)}
                    placeholder="Key formulas, bullet points, and reminders."
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              )}

              {noteSourceMode !== 'link' && (
                <div>
                  <label htmlFor="note-date-alt" className="block text-xs font-semibold text-slate-700">
                    Date
                  </label>
                  <input
                    id="note-date-alt"
                    type="date"
                    value={noteDate}
                    onChange={(e) => setNoteDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                  />
                </div>
              )}

              {noteError && <p className="text-xs font-medium text-red-700">{noteError}</p>}
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddNote(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={noteSaving}
                  className="rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600 disabled:opacity-60"
                >
                  {noteSaving ? 'Uploading...' : 'Save Note'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(folderToDelete)}
        title="Delete subject folder?"
        description={
          folderToDelete
            ? `Deleting "${folderToDelete.name}" also removes its recordings, notes, and subject-wise tests.`
            : ''
        }
        confirmLabel="Delete folder"
        destructive
        onCancel={() => setFolderToDelete(null)}
        onConfirm={() => {
          if (folderToDelete) {
            onDeleteFolder(folderToDelete.id);
            if (activeFolderId === folderToDelete.id) setActiveFolderId(null);
            setFolderToDelete(null);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(recToDelete)}
        title="Delete recording?"
        description={recToDelete ? `Remove "${recToDelete.title}"?` : ''}
        confirmLabel="Delete recording"
        destructive
        onCancel={() => setRecToDelete(null)}
        onConfirm={() => {
          if (recToDelete) {
            onDeleteRecording(recToDelete.id);
            setRecToDelete(null);
          }
        }}
      />

      <ConfirmModal
        open={Boolean(noteToDelete)}
        title="Delete study note?"
        description={noteToDelete ? `Remove "${noteToDelete.title}"?` : ''}
        confirmLabel="Delete note"
        destructive
        onCancel={() => setNoteToDelete(null)}
        onConfirm={() => {
          if (noteToDelete) {
            onDeleteNote(noteToDelete.id);
            setNoteToDelete(null);
          }
        }}
      />
    </div>
  );
};

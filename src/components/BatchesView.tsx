import React, { useState } from 'react';
import { ArrowRight, BookOpen, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import type {
  Batch,
  BatchFolder,
  CoverThemeOption,
  Exam,
  Recording,
  StudyNote,
  UserAccount,
} from '../types/lms';
import { ConfirmModal } from './UIPrimitives';

interface BatchesViewProps {
  user: UserAccount;
  batches: Batch[];
  folders: BatchFolder[];
  recordings: Recording[];
  notes: StudyNote[];
  exams: Exam[];
  students: UserAccount[];
  coverThemes: CoverThemeOption[];
  onAddCoverTheme: (input: { label: string; url: string }) => {
    ok: boolean;
    theme?: CoverThemeOption;
    error?: string;
  };
  onDeleteCoverTheme: (themeId: string) => void;
  onOpenBatch: (batchId: string) => void;
  onCreateBatch: (batch: Omit<Batch, 'id' | 'createdAt'>) => void;
  onDeleteBatch: (batchId: string) => void;
}

export const BatchesView: React.FC<BatchesViewProps> = ({
  user,
  batches,
  folders,
  recordings,
  notes,
  exams,
  students,
  coverThemes,
  onAddCoverTheme,
  onDeleteCoverTheme,
  onOpenBatch,
  onCreateBatch,
  onDeleteBatch,
}) => {
  const isStaff = user.role === 'admin' || user.role === 'owner';
  const [search, setSearch] = useState('');
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [batchToDelete, setBatchToDelete] = useState<Batch | null>(null);

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [code, setCode] = useState('');
  const [instructor, setInstructor] = useState(user.fullName);
  const [schedule, setSchedule] = useState('');
  const [description, setDescription] = useState('');
  const [coverImage, setCoverImage] = useState(coverThemes[0]?.url ?? '');
  const [formError, setFormError] = useState<string | null>(null);

  // Permanent custom cover theme builder inside Create Batch
  const [showAddThemeForm, setShowAddThemeForm] = useState(false);
  const [newThemeLabel, setNewThemeLabel] = useState('');
  const [newThemeUrl, setNewThemeUrl] = useState('');
  const [newThemeError, setNewThemeError] = useState<string | null>(null);

  const handleThemeImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    setNewThemeError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setNewThemeError('Please select a valid image file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setNewThemeUrl(reader.result);
        if (!newThemeLabel.trim()) {
          setNewThemeLabel(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));
        }
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveCustomTheme = () => {
    setNewThemeError(null);
    const result = onAddCoverTheme({
      label: newThemeLabel.trim(),
      url: newThemeUrl.trim(),
    });
    if (!result.ok || !result.theme) {
      setNewThemeError(result.error ?? 'Enter a theme name and valid image.');
      return;
    }
    setCoverImage(result.theme.url);
    setNewThemeLabel('');
    setNewThemeUrl('');
    setShowAddThemeForm(false);
  };

  const filtered = batches.filter((b) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      b.title.toLowerCase().includes(q) ||
      b.subject.toLowerCase().includes(q) ||
      b.code.toLowerCase().includes(q)
    );
  });

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !subject.trim() || !code.trim()) {
      setFormError('Enter a batch title, subject, and batch code.');
      return;
    }
    onCreateBatch({
      title: title.trim(),
      subject: subject.trim(),
      code: code.trim().toUpperCase(),
      instructor: instructor.trim() || user.fullName,
      schedule: schedule.trim() || 'Flexible schedule',
      description: description.trim() || `${subject.trim()} batch with subject folders, recordings, notes, and exams.`,
      coverImage,
    });
    setTitle('');
    setSubject('');
    setCode('');
    setSchedule('');
    setDescription('');
    setFormError(null);
    setShowCreateModal(false);
  };

  const assignedStudentsCount = students.filter((s) => s.permittedBatchIds.length > 0).length;

  return (
    <div className="space-y-6">
      {/* Compact Overview Summary Row */}
      <div className="grid grid-cols-2 gap-4 border-b border-emerald-950/10 pb-6 sm:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-slate-500">
            {isStaff ? 'Active batches' : 'Permitted batches'}
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#072019]">
            {batches.length}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Subject folders</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#072019]">
            {folders.filter((f) => batches.some((b) => b.id === f.batchId)).length}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">Recordings & notes</p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#072019]">
            {recordings.filter((r) => batches.some((b) => b.id === r.batchId)).length +
              notes.filter((n) => batches.some((b) => b.id === n.batchId)).length}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-500">
            {isStaff ? 'Enrolled students' : 'Available exams'}
          </p>
          <p className="mt-1 font-display text-2xl font-bold tabular-nums text-[#072019]">
            {isStaff
              ? assignedStudentsCount
              : exams.filter((e) => batches.some((b) => b.id === e.batchId)).length}
          </p>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter batches by name or code"
            aria-label="Filter batches"
            className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
          />
        </div>

        {isStaff && (
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            Create Batch
          </button>
        )}
      </div>

      {/* Batch Cards Grid */}
      {filtered.length === 0 ? (
        <div className="rounded-xl border border-emerald-950/10 bg-white px-6 py-16 text-center">
          <BookOpen className="mx-auto h-9 w-9 text-emerald-700/35" aria-hidden="true" />
          <h2 className="mt-4 font-display text-base font-bold text-[#072019]">
            {isStaff
              ? search
                ? 'No batches match your filter'
                : 'No batches created yet'
              : 'No batches assigned yet'}
          </h2>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-slate-500">
            {isStaff
              ? search
                ? 'Try clearing your search query or create a new batch.'
                : 'Create your first batch to organize subject folders, recordings, notes, students, and exams.'
              : 'Ask your Benzil administrator to grant your account access to a batch.'}
          </p>
          {isStaff && !search && (
            <button
              type="button"
              onClick={() => setShowCreateModal(true)}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create first batch
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {filtered.map((batch) => {
            const folderCount = folders.filter((f) => f.batchId === batch.id).length;
            const recCount = recordings.filter((r) => r.batchId === batch.id).length;
            const noteCount = notes.filter((n) => n.batchId === batch.id).length;
            const examCount = exams.filter((e) => e.batchId === batch.id).length;
            const enrolledCount = students.filter((s) => s.permittedBatchIds.includes(batch.id)).length;

            return (
              <article
                key={batch.id}
                className="flex flex-col overflow-hidden rounded-xl border border-emerald-950/10 bg-white transition hover:border-emerald-700/35"
              >
                <div className="relative aspect-[16/9] w-full overflow-hidden bg-[#062B22]">
                  <img
                    src={batch.coverImage}
                    alt={`${batch.title} cover`}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#042119]/80 via-[#042119]/15 to-transparent" />
                  <p className="absolute bottom-3 left-4 font-mono text-xs font-medium text-emerald-50">
                    {batch.code} · {batch.subject}
                  </p>
                </div>

                <div className="flex flex-1 flex-col p-5">
                  <h2 className="font-display text-lg font-bold tracking-tight text-[#072019]">
                    {batch.title}
                  </h2>
                  <p className="mt-1 text-xs font-medium text-slate-500">
                    {batch.instructor} · {batch.schedule}
                  </p>
                  <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-slate-600">
                    {batch.description}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 border-t border-slate-100 pt-3.5 text-xs text-slate-600 tabular-nums">
                    <span>{folderCount} {folderCount === 1 ? 'folder' : 'folders'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{recCount} {recCount === 1 ? 'recording' : 'recordings'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{noteCount} {noteCount === 1 ? 'note' : 'notes'}</span>
                    <span aria-hidden="true">·</span>
                    <span>{examCount} {examCount === 1 ? 'exam' : 'exams'}</span>
                    {isStaff && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{enrolledCount} {enrolledCount === 1 ? 'student' : 'students'}</span>
                      </>
                    )}
                  </div>

                  <div className="mt-5 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onOpenBatch(batch.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#063529] px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 whitespace-nowrap"
                    >
                      Open batch
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>

                    {isStaff && (
                      <button
                        type="button"
                        onClick={() => setBatchToDelete(batch)}
                        aria-label={`Delete batch ${batch.title}`}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create Batch Modal */}
      {showCreateModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-batch-title"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-emerald-950/15 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 id="create-batch-title" className="font-display text-lg font-bold text-[#072019]">
                  Create new batch
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  Add subject folders, recordings, notes, full exams, and students directly inside the batch.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCreateModal(false)}
                aria-label="Close create batch modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="mt-5 space-y-4">
              <div>
                <label htmlFor="batch-title" className="block text-xs font-semibold text-slate-700">
                  Batch title
                </label>
                <input
                  id="batch-title"
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Enter batch title"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="batch-subject" className="block text-xs font-semibold text-slate-700">
                    Stream / Category
                  </label>
                  <input
                    id="batch-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    placeholder="e.g. Science, JEE, NEET"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                </div>
                <div>
                  <label htmlFor="batch-code" className="block text-xs font-semibold text-slate-700">
                    Batch code
                  </label>
                  <input
                    id="batch-code"
                    type="text"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="e.g. BNZ-26"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm uppercase focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="batch-instructor" className="block text-xs font-semibold text-slate-700">
                    Instructor
                  </label>
                  <input
                    id="batch-instructor"
                    type="text"
                    value={instructor}
                    onChange={(e) => setInstructor(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                </div>
                <div>
                  <label htmlFor="batch-schedule" className="block text-xs font-semibold text-slate-700">
                    Schedule
                  </label>
                  <input
                    id="batch-schedule"
                    type="text"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    placeholder="Mon–Fri · 6:00 PM"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="batch-description" className="block text-xs font-semibold text-slate-700">
                  Description
                </label>
                <textarea
                  id="batch-description"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Key syllabus topics and assessment plan."
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                />
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="batch-cover" className="block text-xs font-semibold text-slate-700">
                    Cover theme
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowAddThemeForm((prev) => !prev);
                      setNewThemeError(null);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-600 hover:underline"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    {showAddThemeForm ? 'Close theme form' : 'Add permanent theme'}
                  </button>
                </div>

                <select
                  id="batch-cover"
                  value={coverImage}
                  onChange={(e) => {
                    if (e.target.value === '__ADD_NEW__') {
                      setShowAddThemeForm(true);
                      return;
                    }
                    setCoverImage(e.target.value);
                  }}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                >
                  {coverThemes.map((opt) => (
                    <option key={opt.id} value={opt.url}>
                      {opt.label}{opt.isCustom ? ' (Custom)' : ''}
                    </option>
                  ))}
                  <option value="__ADD_NEW__">+ Add new permanent theme...</option>
                </select>

                {coverImage && (
                  <div className="relative overflow-hidden rounded-lg border border-emerald-950/10 bg-[#062B22]">
                    <img
                      src={coverImage}
                      alt="Selected cover theme preview"
                      className="h-20 w-full object-cover"
                    />
                    {coverThemes.find((t) => t.url === coverImage && t.isCustom) && (
                      <button
                        type="button"
                        onClick={() => {
                          const target = coverThemes.find((t) => t.url === coverImage && t.isCustom);
                          if (!target) return;
                          onDeleteCoverTheme(target.id);
                          const fallback = coverThemes.find((t) => t.id !== target.id);
                          setCoverImage(fallback?.url ?? '');
                        }}
                        aria-label="Delete selected custom theme"
                        className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-black/65 px-2 py-1 text-[11px] font-medium text-white hover:bg-red-700"
                      >
                        <Trash2 className="h-3 w-3" aria-hidden="true" />
                        Remove
                      </button>
                    )}
                  </div>
                )}

                {showAddThemeForm && (
                  <div className="rounded-lg border border-emerald-700/25 bg-emerald-50/50 p-3.5 space-y-3">
                    <p className="text-xs font-semibold text-[#072019]">
                      New permanent cover theme (saved for all batches)
                    </p>
                    <input
                      id="new-theme-label"
                      type="text"
                      value={newThemeLabel}
                      onChange={(e) => setNewThemeLabel(e.target.value)}
                      placeholder="Theme name (e.g. Organic Chemistry)"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                    />
                    <input
                      id="new-theme-url"
                      type="url"
                      value={newThemeUrl}
                      onChange={(e) => setNewThemeUrl(e.target.value)}
                      placeholder="Paste image URL (https://...) or upload below"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
                    />
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-emerald-50">
                        <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                        Upload image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleThemeImageUpload}
                          className="sr-only"
                        />
                      </label>
                      <button
                        type="button"
                        onClick={handleSaveCustomTheme}
                        className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        Save theme
                      </button>
                    </div>
                    {newThemeError && (
                      <p className="text-xs font-medium text-red-700">{newThemeError}</p>
                    )}
                  </div>
                )}
              </div>

              {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
                >
                  Create Batch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(batchToDelete)}
        title="Delete batch?"
        description={
          batchToDelete
            ? `Deleting ${batchToDelete.title} also removes its folders, recordings, notes, and exams from local storage.`
            : ''
        }
        confirmLabel="Delete batch"
        destructive
        onCancel={() => setBatchToDelete(null)}
        onConfirm={() => {
          if (batchToDelete) {
            onDeleteBatch(batchToDelete.id);
            setBatchToDelete(null);
          }
        }}
      />
    </div>
  );
};

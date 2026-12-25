import React, { useState } from 'react';
import { Copy, Download, Pencil, Plus, Search, Users, X } from 'lucide-react';
import type { Batch, UserAccount } from '../types/lms';
import { buildStudentsCsv, downloadCsvFile } from '../utils/csv';
import { normalizeEmail, normalizePhone, validateUserForm } from '../utils/validation';

interface StudentsViewProps {
  students: UserAccount[];
  batches: Batch[];
  onAddStudent: (input: {
    fullName: string;
    phone: string;
    email: string;
    permittedBatchIds: string[];
  }) => { ok: boolean; error?: string };
  onUpdateStudent: (
    studentId: string,
    input: { fullName: string; phone: string; email: string },
  ) => { ok: boolean; error?: string };
  onToggleBatchPermission: (studentId: string, batchId: string) => void;
  onNotify: (kind: 'success' | 'error' | 'info', message: string) => void;
}

export const StudentsView: React.FC<StudentsViewProps> = ({
  students,
  batches,
  onAddStudent,
  onUpdateStudent,
  onToggleBatchPermission,
  onNotify,
}) => {
  const [activeTab, setActiveTab] = useState<'students' | 'downloads'>('students');
  const [search, setSearch] = useState('');

  // Students tab strictly shows students with access to at least 1 batch
  const enrolledStudents = students.filter((s) => s.permittedBatchIds.length > 0);

  // Add / Edit modal
  const [modalMode, setModalMode] = useState<'add' | 'edit' | null>(null);
  const [editingStudentId, setEditingStudentId] = useState<string | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const filteredEnrolled = enrolledStudents.filter((s) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      s.fullName.toLowerCase().includes(q) ||
      s.phone.toLowerCase().includes(q) ||
      s.email.toLowerCase().includes(q)
    );
  });

  const batchMap = new Map(batches.map((b) => [b.id, b.title]));

  const openAddModal = () => {
    setModalMode('add');
    setEditingStudentId(null);
    setFullName('');
    setPhone('');
    setEmail('');
    setSelectedBatchIds([]);
    setErrors({});
    setFormError(null);
  };

  const openEditModal = (student: UserAccount) => {
    setModalMode('edit');
    setEditingStudentId(student.id);
    setFullName(student.fullName);
    setPhone(student.phone);
    setEmail(student.email);
    setSelectedBatchIds(student.permittedBatchIds);
    setErrors({});
    setFormError(null);
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors = validateUserForm({ fullName, email, phone });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    if (modalMode === 'add') {
      const result = onAddStudent({
        fullName: fullName.trim(),
        phone: normalizePhone(phone),
        email: normalizeEmail(email),
        permittedBatchIds: selectedBatchIds,
      });
      if (!result.ok) {
        setFormError(result.error ?? 'Could not add student.');
        return;
      }
      setModalMode(null);
    } else if (modalMode === 'edit' && editingStudentId) {
      const result = onUpdateStudent(editingStudentId, {
        fullName: fullName.trim(),
        phone: normalizePhone(phone),
        email: normalizeEmail(email),
      });
      if (!result.ok) {
        setFormError(result.error ?? 'Could not update student.');
        return;
      }
      setModalMode(null);
    }
  };

  const handleDownloadCsv = () => {
    const csv = buildStudentsCsv(students, batches);
    const stamp = new Date().toISOString().slice(0, 10);
    downloadCsvFile(`benzil-students-${stamp}.csv`, csv);
    onNotify('success', `Downloaded directory for ${students.length} students.`);
  };

  const handleCopyList = async () => {
    const lines = [
      'Full Name\tPhone Number\tEmail\tAssigned Batches',
      ...students.map((s) => {
        const assigned = s.permittedBatchIds
          .map((id) => batchMap.get(id))
          .filter(Boolean)
          .join(', ');
        return `${s.fullName}\t${s.phone}\t${s.email}\t${assigned || 'None assigned'}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      onNotify('success', 'Student directory copied to clipboard.');
    } catch {
      onNotify('info', 'Clipboard unavailable. Use Export CSV instead.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Two-Tab Control: Students (enrolled only) | Downloads (all) */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="tablist"
          aria-label="Students page tabs"
          className="flex w-full gap-1 rounded-lg bg-emerald-950/10 p-1 sm:w-fit"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'students'}
            onClick={() => setActiveTab('students')}
            className={`flex-1 rounded-md px-4 py-2 text-xs font-semibold transition whitespace-nowrap sm:flex-initial sm:text-sm ${
              activeTab === 'students'
                ? 'bg-white text-[#072019] shadow-sm'
                : 'text-emerald-950/70 hover:text-[#072019]'
            }`}
          >
            Students ({enrolledStudents.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'downloads'}
            onClick={() => setActiveTab('downloads')}
            className={`flex-1 rounded-md px-4 py-2 text-xs font-semibold transition whitespace-nowrap sm:flex-initial sm:text-sm ${
              activeTab === 'downloads'
                ? 'bg-white text-[#072019] shadow-sm'
                : 'text-emerald-950/70 hover:text-[#072019]'
            }`}
          >
            Downloads ({students.length})
          </button>
        </div>

        {activeTab === 'students' ? (
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search enrolled students"
                aria-label="Search enrolled students"
                className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm sm:w-64 focus:border-emerald-700 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Student
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCopyList}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-900/15 bg-white px-3.5 py-2 text-xs font-semibold text-[#072019] transition hover:bg-emerald-50 whitespace-nowrap sm:text-sm"
            >
              <Copy className="h-4 w-4" aria-hidden="true" />
              Copy List
            </button>
            <button
              type="button"
              onClick={handleDownloadCsv}
              className="inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-xs font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap sm:text-sm"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              Export CSV
            </button>
          </div>
        )}
      </div>

      {/* Tab 1: Enrolled Students ONLY (students with >= 1 batch access) */}
      {activeTab === 'students' && (
        <section className="overflow-hidden rounded-xl border border-emerald-950/10 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <p className="text-xs text-slate-600">
              Showing only students with access to at least one batch. Registered students with no batch access appear under Downloads.
            </p>
          </div>

          {filteredEnrolled.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <Users className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">
                {search ? 'No enrolled students match your search' : 'No students enrolled in any batch yet'}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {search
                  ? 'Try clearing your search filter.'
                  : 'Open any batch and go to its Students tab to grant access, or check the Downloads tab for unassigned students.'}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-emerald-50/60 text-xs font-semibold text-[#072019]">
                  <tr>
                    <th className="px-5 py-3">Student</th>
                    <th className="px-4 py-3">Mobile Number</th>
                    <th className="px-4 py-3">Batch Access Permissions</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {filteredEnrolled.map((student) => (
                    <tr key={student.id} className="align-top transition hover:bg-emerald-50/40">
                      <td className="px-5 py-4">
                        <p className="font-semibold text-[#072019]">{student.fullName}</p>
                        <p className="text-xs text-slate-500">{student.email}</p>
                      </td>
                      <td className="px-4 py-4 font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {student.phone}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex flex-col gap-1.5 sm:flex-row sm:flex-wrap sm:gap-x-5 sm:gap-y-2">
                          {batches.map((batch) => {
                            const checked = student.permittedBatchIds.includes(batch.id);
                            return (
                              <label
                                key={batch.id}
                                className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700 select-none"
                              >
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => onToggleBatchPermission(student.id, batch.id)}
                                  aria-label={`Allow ${student.fullName} access to ${batch.title}`}
                                  className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                                />
                                <span className={checked ? 'font-medium text-[#072019]' : 'text-slate-600'}>
                                  {batch.title}
                                </span>
                              </label>
                            );
                          })}
                        </div>
                      </td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(student)}
                          aria-label={`Edit details for ${student.fullName}`}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-emerald-800 transition hover:bg-emerald-50 whitespace-nowrap"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          Edit
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Tab 2: Downloads Directory (ALL registered students, including unassigned) */}
      {activeTab === 'downloads' && (
        <section className="overflow-hidden rounded-xl border border-emerald-950/10 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <h2 className="font-display text-base font-bold text-[#072019]">
              All Downloaded / Registered Students
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {students.length} total {students.length === 1 ? 'student' : 'students'} (includes unassigned registrations)
            </p>
          </div>

          {students.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <Users className="mx-auto h-8 w-8 text-emerald-700/35" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-[#072019]">No students registered yet</p>
              <p className="mt-1 text-xs text-slate-500">
                Registered students will appear here for export even before batch access is granted.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-emerald-50/60 text-xs font-semibold text-[#072019]">
                  <tr>
                    <th className="px-5 py-3">Full Name</th>
                    <th className="px-4 py-3">Phone Number</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Assigned Batches</th>
                    <th className="px-5 py-3 text-right">Joined</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {students.map((student) => {
                    const assigned = student.permittedBatchIds
                      .map((id) => batchMap.get(id))
                      .filter((title): title is string => Boolean(title));
                    return (
                      <tr key={student.id} className="hover:bg-emerald-50/40">
                        <td className="px-5 py-3.5 font-medium text-[#072019] whitespace-nowrap">
                          {student.fullName}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-800 whitespace-nowrap">
                          {student.phone}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {student.email}
                        </td>
                        <td className="px-4 py-3.5 text-xs text-slate-700">
                          {assigned.length > 0 ? assigned.join(', ') : 'No batch assigned'}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono text-xs tabular-nums text-slate-500 whitespace-nowrap">
                          {student.createdAt.slice(0, 10)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* Add / Edit Student Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#041E17]/65 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="student-modal-title"
        >
          <div className="w-full max-w-md rounded-xl border border-emerald-950/15 bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <h3 id="student-modal-title" className="font-display text-lg font-bold text-[#072019]">
                {modalMode === 'add' ? 'Add new student' : 'Edit student details'}
              </h3>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close student modal"
                className="rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleModalSubmit} noValidate className="mt-4 space-y-4">
              <div>
                <label htmlFor="stu-name" className="block text-xs font-semibold text-slate-700">
                  Full name
                </label>
                <input
                  id="stu-name"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Student full name"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
                {errors.fullName && <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>}
              </div>

              <div>
                <label htmlFor="stu-phone" className="block text-xs font-semibold text-slate-700">
                  Mobile number
                </label>
                <input
                  id="stu-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Mobile number"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm tabular-nums focus:border-emerald-700 focus:outline-none"
                />
                {errors.phone && <p className="mt-1 text-xs text-red-700">{errors.phone}</p>}
              </div>

              <div>
                <label htmlFor="stu-email" className="block text-xs font-semibold text-slate-700">
                  Email address
                </label>
                <input
                  id="stu-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="student@example.com"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-emerald-700 focus:outline-none"
                />
                {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
              </div>

              {modalMode === 'add' && batches.length > 0 && (
                <div>
                  <p className="mb-2 text-xs font-semibold text-slate-700">Initial batch access</p>
                  <div className="space-y-1.5 rounded-lg border border-emerald-950/10 bg-[#F4F8F5] p-3">
                    {batches.map((b) => (
                      <label key={b.id} className="flex cursor-pointer items-center gap-2 text-xs text-slate-800">
                        <input
                          type="checkbox"
                          checked={selectedBatchIds.includes(b.id)}
                          onChange={() =>
                            setSelectedBatchIds((prev) =>
                              prev.includes(b.id)
                                ? prev.filter((id) => id !== b.id)
                                : [...prev, b.id],
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 accent-emerald-700"
                        />
                        <span>{b.title}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:from-[#04281f] hover:to-emerald-600"
                >
                  {modalMode === 'add' ? 'Add Student' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

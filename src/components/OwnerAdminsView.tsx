import React, { useState } from 'react';
import { Plus, Trash2, UserCheck } from 'lucide-react';
import type { UserAccount } from '../types/lms';
import { normalizeEmail, normalizePhone, validateUserForm } from '../utils/validation';
import { ConfirmModal } from './UIPrimitives';

interface OwnerAdminsViewProps {
  admins: UserAccount[];
  onAddAdmin: (input: { fullName: string; email: string; phone: string }) => {
    ok: boolean;
    error?: string;
  };
  onRemoveAdmin: (adminId: string) => void;
}

export const OwnerAdminsView: React.FC<OwnerAdminsViewProps> = ({
  admins,
  onAddAdmin,
  onRemoveAdmin,
}) => {
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [adminToDelete, setAdminToDelete] = useState<UserAccount | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const nextErrors = validateUserForm({ fullName, email, phone });
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    const result = onAddAdmin({
      fullName: fullName.trim(),
      email: normalizeEmail(email),
      phone: normalizePhone(phone),
    });

    if (!result.ok) {
      setFormError(result.error ?? 'Could not add administrator.');
      return;
    }

    setFullName('');
    setPhone('');
    setEmail('');
    setErrors({});
  };

  return (
    <div className="space-y-8">
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="mb-5">
          <h2 className="font-display text-lg font-bold text-slate-900">Add new administrator</h2>
          <p className="mt-1 text-sm text-slate-600">
            Authorized admins can create batches, upload recordings and notes, grant student access, and manage exams.
          </p>
        </div>

        <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 gap-4 md:grid-cols-4 md:items-end">
          <div>
            <label htmlFor="admin-name" className="block text-xs font-semibold text-slate-700">
              Full name
            </label>
            <input
              id="admin-name"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Admin full name"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
            />
            {errors.fullName && <p className="mt-1 text-xs text-red-700">{errors.fullName}</p>}
          </div>

          <div>
            <label htmlFor="admin-phone" className="block text-xs font-semibold text-slate-700">
              Mobile number
            </label>
            <input
              id="admin-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Mobile number"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 font-mono text-sm tabular-nums text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
            />
            {errors.phone && <p className="mt-1 text-xs text-red-700">{errors.phone}</p>}
          </div>

          <div>
            <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-700">
              Email address
            </label>
            <input
              id="admin-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@example.com"
              className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-700 focus:outline-none focus:ring-2 focus:ring-emerald-700/15"
            />
            {errors.email && <p className="mt-1 text-xs text-red-700">{errors.email}</p>}
          </div>

          <div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-[#063529] to-emerald-700 px-4 py-2 text-sm font-semibold text-white transition hover:from-[#04281f] hover:to-emerald-600 whitespace-nowrap"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Add Admin
            </button>
          </div>
        </form>

        {formError && (
          <p role="alert" className="mt-3 text-xs font-medium text-red-700">
            {formError}
          </p>
        )}
      </section>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">Active administrators</h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {admins.length} {admins.length === 1 ? 'account' : 'accounts'} configured
            </p>
          </div>
        </div>

        {admins.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <UserCheck className="mx-auto h-8 w-8 text-slate-300" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-slate-900">No administrators added</p>
            <p className="mt-1 text-xs text-slate-500">
              Use the form above to authorize faculty or staff members as Benzil admins.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="px-5 py-3 sm:px-6">Name</th>
                  <th className="px-4 py-3">Mobile Number</th>
                  <th className="px-4 py-3">Email</th>
                  <th className="px-4 py-3">Added</th>
                  <th className="px-5 py-3 text-right sm:px-6">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {admins.map((admin) => (
                  <tr key={admin.id} className="transition hover:bg-slate-50/75">
                    <td className="px-5 py-3.5 font-medium text-slate-900 sm:px-6">{admin.fullName}</td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-700">{admin.phone}</td>
                    <td className="px-4 py-3.5 text-slate-600">{admin.email}</td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums text-slate-500">
                      {admin.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-5 py-3.5 text-right sm:px-6">
                      <button
                        type="button"
                        onClick={() => setAdminToDelete(admin)}
                        aria-label={`Remove admin ${admin.fullName}`}
                        className="inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-medium text-red-700 transition hover:bg-red-50 whitespace-nowrap"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(adminToDelete)}
        title="Remove administrator?"
        description={
          adminToDelete
            ? `${adminToDelete.fullName} (${adminToDelete.email}) will immediately lose admin access to Benzil.`
            : ''
        }
        confirmLabel="Remove admin"
        destructive
        onCancel={() => setAdminToDelete(null)}
        onConfirm={() => {
          if (adminToDelete) {
            onRemoveAdmin(adminToDelete.id);
            setAdminToDelete(null);
          }
        }}
      />
    </div>
  );
};

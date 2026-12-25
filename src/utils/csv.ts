import type { Batch, UserAccount } from '../types/lms';

/**
 * Escapes a single CSV field per RFC 4180 and guards against spreadsheet formula injection.
 */
export function escapeCsvCell(value: string): string {
  const normalized = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(normalized) ? `'${normalized}` : normalized;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildStudentsCsv(students: UserAccount[], batches: Batch[]): string {
  const batchMap = new Map(batches.map((b) => [b.id, b.title]));
  const headers = ['Full Name', 'Phone Number', 'Email', 'Assigned Batches', 'Joined Date'];

  const rows = students.map((student) => {
    const assigned = student.permittedBatchIds
      .map((id) => batchMap.get(id))
      .filter((title): title is string => Boolean(title))
      .join('; ');
    const joined = student.createdAt.slice(0, 10);
    return [
      escapeCsvCell(student.fullName),
      escapeCsvCell(student.phone),
      escapeCsvCell(student.email),
      escapeCsvCell(assigned || 'None'),
      escapeCsvCell(joined),
    ].join(',');
  });

  return [headers.map(escapeCsvCell).join(','), ...rows].join('\r\n');
}

export function downloadCsvFile(filename: string, csvContent: string): void {
  const blob = new Blob([`\uFEFF${csvContent}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

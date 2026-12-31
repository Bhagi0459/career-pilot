import { Interview, JobApplication } from '../models';

/** A leading = + - @ would run as a formula when the file is opened in a spreadsheet. */
function csvCell(value: string | null): string {
  const text = value ?? '';
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function applicationsToCsv(applications: JobApplication[]): string {
  const rows = applications.map((a) => [
    a.roleTitle,
    a.companyName,
    a.status,
    a.appliedDate.substring(0, 10),
    a.workMode,
    a.country,
    a.salary,
    a.offerDeadline?.substring(0, 10) ?? null,
    a.recruiterName,
    a.notes
  ]);
  const header = ['Role', 'Company', 'Status', 'Applied', 'Work mode', 'Country', 'Salary', 'Offer deadline', 'Recruiter', 'Notes'];
  // The byte order mark makes Excel read ₹ and accented names correctly.
  return '\uFEFF' + [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
}

/** One interview as an iCalendar event, blocked out for an hour. */
export function interviewToIcs(interview: Interview, now = new Date()): string {
  const stamp = (date: Date) => date.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const escape = (text: string) => text.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n');
  const start = new Date(interview.scheduledAt);

  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//CareerPilot//EN',
    'BEGIN:VEVENT',
    `UID:interview-${interview.id}@careerpilot`,
    `DTSTAMP:${stamp(now)}`,
    `DTSTART:${stamp(start)}`,
    `DTEND:${stamp(new Date(start.getTime() + 3_600_000))}`,
    `SUMMARY:${escape(`${interview.round}: ${interview.roleTitle}, ${interview.companyName}`)}`,
    'END:VEVENT',
    'END:VCALENDAR',
    ''
  ].join('\r\n');
}

export function downloadFile(name: string, type: string, content: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url));
}

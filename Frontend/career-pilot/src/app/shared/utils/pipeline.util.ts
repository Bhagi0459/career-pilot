import { FollowUp, Interview, JobApplication, WorkMode, WORK_MODES } from '../models';

const DAY_MS = 86_400_000;
const QUIET_AFTER_DAYS = 14;
const DEADLINE_WITHIN_DAYS = 7;

/** Calendar days from today to a stored date-only value (saved as UTC midnight); negative is past. */
export function daysFromToday(isoDate: string, now = new Date()): number {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((Date.parse(isoDate.substring(0, 10)) - today) / DAY_MS);
}

export interface AttentionItem {
  title: string;
  detail: string;
  action: string;
  link: string;
  queryParams?: Record<string, number>;
}

function plural(days: number): string {
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** What needs doing now: offers about to lapse, then overdue follow-ups, then applications gone quiet. */
export function attentionItems(
  applications: JobApplication[],
  interviews: Interview[],
  followUps: FollowUp[],
  now = new Date()
): AttentionItem[] {
  const detail = (item: { roleTitle: string; companyName: string }) => `${item.roleTitle}, ${item.companyName}`;

  const offers = applications
    .filter((a) => a.status === 'Offer' && a.offerDeadline)
    .map((a) => ({ a, days: daysFromToday(a.offerDeadline!, now) }))
    .filter(({ days }) => days >= 0 && days <= DEADLINE_WITHIN_DAYS)
    .sort((x, y) => x.days - y.days)
    .map(({ a, days }) => ({
      title: days === 0 ? 'Decide on this offer today' : `Decide on this offer in ${plural(days)}`,
      detail: detail(a),
      action: 'Compare offers',
      link: '/applications/compare'
    }));

  const overdue = followUps
    .filter((f) => !f.isDone)
    .map((f) => ({ f, days: daysFromToday(f.dueDate, now) }))
    .filter(({ days }) => days < 0)
    .sort((x, y) => x.days - y.days)
    .map(({ f, days }) => ({
      title: `Follow-up overdue by ${plural(-days)}: ${f.note}`,
      detail: detail(f),
      action: 'Open follow-ups',
      link: '/follow-ups'
    }));

  // An open follow-up or any interview means the application is already being handled.
  const handled = new Set([
    ...followUps.filter((f) => !f.isDone).map((f) => f.jobApplicationId),
    ...interviews.map((i) => i.jobApplicationId)
  ]);
  const quiet = applications
    .filter((a) => a.status === 'Applied' && !handled.has(a.id))
    .map((a) => ({ a, days: -daysFromToday(a.appliedDate, now) }))
    .filter(({ days }) => days >= QUIET_AFTER_DAYS)
    .sort((x, y) => y.days - x.days)
    .map(({ a, days }) => ({
      title: `No reply for ${plural(days)}`,
      detail: detail(a),
      action: 'Plan a follow-up',
      link: '/follow-ups/new',
      queryParams: { applicationId: a.id }
    }));

  return [...offers, ...overdue, ...quiet];
}

export interface Insights {
  total: number;
  interviewed: number;
  offers: number;
  waiting: number;
  weeks: { label: string; count: number }[];
  workModes: { mode: WorkMode; total: number; interviewed: number }[];
}

/** Summarises the pipeline. "Interviewed" also counts rejections that got as far as an interview. */
export function buildInsights(
  all: JobApplication[],
  interviews: Interview[],
  weekCount = 8,
  now = new Date()
): Insights {
  // A saved job hasn't been sent, so it would drag every rate down.
  const applications = all.filter((a) => a.status !== 'Saved');
  const withInterview = new Set(interviews.filter((i) => i.status !== 'Cancelled').map((i) => i.jobApplicationId));
  const reached = (a: JobApplication) =>
    a.status === 'Interviewing' || a.status === 'Offer' || withInterview.has(a.id);

  // Weeks start on Monday; index 0 is the oldest one shown.
  const sinceMonday = (now.getDay() + 6) % 7;
  const weeks = Array.from({ length: weekCount }, (_, index) => {
    const start = -sinceMonday - (weekCount - 1 - index) * 7;
    const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + start);
    return {
      label: monday.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
      count: applications.filter((a) => {
        const day = daysFromToday(a.appliedDate, now);
        return day >= start && day < start + 7;
      }).length
    };
  });

  return {
    total: applications.length,
    interviewed: applications.filter(reached).length,
    offers: applications.filter((a) => a.status === 'Offer').length,
    waiting: applications.filter((a) => a.status === 'Applied').length,
    weeks,
    workModes: WORK_MODES.map((mode) => {
      const inMode = applications.filter((a) => a.workMode === mode);
      return { mode, total: inMode.length, interviewed: inMode.filter(reached).length };
    }).filter((row) => row.total > 0)
  };
}

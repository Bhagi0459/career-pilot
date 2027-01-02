import { FollowUp, Interview, JobApplication } from '../models';
import { applicationsToCsv, interviewToIcs } from './export.util';
import { attentionItems, buildInsights } from './pipeline.util';

// Wednesday
const NOW = new Date(2027, 0, 13, 9, 0);

const app = (id: number, values: Partial<JobApplication>) =>
  ({ id, roleTitle: `Role ${id}`, companyName: 'Acme', status: 'Applied', appliedDate: '2027-01-12T00:00:00Z', workMode: 'Remote', ...values }) as JobApplication;
const interview = (jobApplicationId: number, values: Partial<Interview> = {}) =>
  ({ id: 1, jobApplicationId, round: 'Tech', status: 'Completed', scheduledAt: '2027-01-14T04:30:00Z', roleTitle: 'Dev', companyName: 'Acme', ...values }) as Interview;
const followUp = (jobApplicationId: number, dueDate: string, isDone = false) =>
  ({ id: 1, jobApplicationId, note: 'Ping', dueDate, isDone, roleTitle: 'Dev', companyName: 'Acme' }) as FollowUp;

describe('attentionItems', () => {
  it('lists offers, then overdue follow-ups, then quiet applications', () => {
    const items = attentionItems(
      [
        app(1, { appliedDate: '2026-12-30T00:00:00Z' }),
        app(2, { status: 'Offer', offerDeadline: '2027-01-14T00:00:00Z' })
      ],
      [],
      [followUp(9, '2027-01-11T00:00:00Z')],
      NOW
    );
    expect(items.map((item) => item.title)).toEqual([
      'Decide on this offer in 1 day',
      'Follow-up overdue by 2 days: Ping',
      'No reply for 14 days'
    ]);
    expect(items[2].queryParams).toEqual({ applicationId: 1 });
  });

  it('leaves out anything recent, due today, far off or already handled', () => {
    const old = { appliedDate: '2026-12-01T00:00:00Z' };
    const items = attentionItems(
      [app(1, { appliedDate: '2026-12-31T00:00:00Z' }), app(2, old), app(3, old), app(4, { status: 'Offer', offerDeadline: '2027-02-20T00:00:00Z' })],
      [interview(2)],
      [followUp(3, '2027-01-13T00:00:00Z'), followUp(5, '2027-01-01T00:00:00Z', true)],
      NOW
    );
    expect(items).toEqual([]);
  });
});

describe('buildInsights', () => {
  it('counts a rejection after an interview as interviewed, but not a cancelled interview', () => {
    const result = buildInsights(
      [app(1, { status: 'Rejected' }), app(2, { status: 'Rejected' }), app(3, { status: 'Offer', workMode: 'Hybrid' }), app(4, {})],
      [interview(1), interview(2, { status: 'Cancelled' })],
      8,
      NOW
    );
    expect(result.interviewed).toBe(2);
    expect(result.workModes).toEqual([
      { mode: 'Remote', total: 3, interviewed: 1 },
      { mode: 'Hybrid', total: 1, interviewed: 1 }
    ]);
  });

  it('leaves out saved jobs, which were never sent', () => {
    const result = buildInsights([app(1, { status: 'Saved' }), app(2, {})], [], 1, NOW);
    expect([result.total, result.weeks[0].count, result.workModes[0].total]).toEqual([1, 1, 1]);
  });

  it('puts Sunday and Monday in different weeks', () => {
    const { weeks } = buildInsights(
      [app(1, { appliedDate: '2027-01-10T00:00:00Z' }), app(2, { appliedDate: '2027-01-11T00:00:00Z' })],
      [],
      2,
      NOW
    );
    expect(weeks).toEqual([{ label: '4 Jan', count: 1 }, { label: '11 Jan', count: 1 }]);
  });
});

describe('exports', () => {
  it('quotes CSV text and stops formulas from running', () => {
    const csv = applicationsToCsv([app(1, { roleTitle: '=HYPERLINK("x")', notes: 'a, "b"' })]);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"a, ""b"""');
  });

  it('writes the interview in UTC and escapes the title', () => {
    const ics = interviewToIcs(interview(1), NOW);
    expect(ics).toContain('DTSTART:20270114T043000Z\r\nDTEND:20270114T053000Z');
    expect(ics).toContain('SUMMARY:Tech: Dev\\, Acme');
  });
});

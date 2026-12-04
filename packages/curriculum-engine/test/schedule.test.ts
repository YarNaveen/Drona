import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planSessions, toICS, toLocalDateString, type ScheduleConfig } from '../src/schedule.ts';

const cfg: ScheduleConfig = {
  startDate: '2026-12-07', // a Monday
  weekdays: [1, 3, 5],
  time: '19:00',
  minutes: 45,
  sessions: 6,
  reminders: true,
};

const dates = (s: ReturnType<typeof planSessions>) => s.map((x) => `${x.day}:${toLocalDateString(x.start)}`);

test('plans classes on the chosen weekdays from the start date', () => {
  const plan = planSessions(cfg, { completedDays: 0, now: new Date(2026, 11, 1, 9, 0) });
  assert.deepEqual(dates(plan), [
    '1:2026-12-07', '2:2026-12-09', '3:2026-12-11', '4:2026-12-14', '5:2026-12-16', '6:2026-12-18',
  ]);
  assert.equal(plan[0]!.start.getHours(), 19);
  assert.equal(plan[0]!.end.getMinutes(), 45);
});

test('a missed class shifts forward instead of being lost', () => {
  // Wednesday night after class 2 ended; only day 1 was completed.
  const plan = planSessions(cfg, { completedDays: 1, now: new Date(2026, 11, 9, 21, 0) });
  assert.deepEqual(dates(plan).slice(0, 2), ['2:2026-12-11', '3:2026-12-14']);
  assert.equal(plan.length, 5);
});

test('a single class can be moved without shifting the rest', () => {
  const moved = { ...cfg, overrides: { '2': '2026-12-12T10:30' } };
  const plan = planSessions(moved, { completedDays: 0, now: new Date(2026, 11, 1) });
  assert.deepEqual(dates(plan), [
    '1:2026-12-07', '3:2026-12-11', '2:2026-12-12', '4:2026-12-14', '5:2026-12-16', '6:2026-12-18',
  ]);
  assert.equal(plan[2]!.start.getHours(), 10);
});

test('exports an iCalendar file with reminders', () => {
  const plan = planSessions(cfg, { completedDays: 0, now: new Date(2026, 11, 1) }).slice(0, 2);
  const ics = toICS('Zero to Web Developer', plan, (s) => `Day ${s.day}; bring snacks, really`);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.equal(ics.match(/BEGIN:VEVENT/g)?.length, 2);
  assert.match(ics, /DTSTART:20261207T190000\r\nDTEND:20261207T194500/);
  assert.match(ics, /DESCRIPTION:Day 1\\; bring snacks\\, really/);
  assert.match(ics, /TRIGGER:-PT10M/);
});

test('a class in progress is still offered; an empty week plans nothing', () => {
  const plan = planSessions(cfg, { completedDays: 0, now: new Date(2026, 11, 7, 19, 30) });
  assert.equal(toLocalDateString(plan[0]!.start), '2026-12-07');
  assert.deepEqual(planSessions({ ...cfg, weekdays: [] }, { completedDays: 0, now: new Date() }), []);
  assert.deepEqual(planSessions(cfg, { completedDays: 6, now: new Date() }), []);
});

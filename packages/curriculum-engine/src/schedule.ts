/**
 * Class scheduler. A plan is always recomputed from "now" and the number of
 * days already completed, so a missed class simply moves to the next free
 * slot: no streak is ever "broken", the finish date just shifts.
 */

export interface ScheduleConfig {
  /** First day classes may happen, local date YYYY-MM-DD. */
  startDate: string;
  /** Days of the week with a class, 0 = Sunday … 6 = Saturday. */
  weekdays: number[];
  /** Local start time HH:MM. */
  time: string;
  minutes: number;
  /** Total number of classes in the course. */
  sessions: number;
  reminders: boolean;
  /** One-off moves of a single class: course day -> local "YYYY-MM-DDTHH:MM". */
  overrides?: Record<string, string>;
}

export interface Session {
  /** Course day this class covers, 1-based. */
  day: number;
  start: Date;
  end: Date;
}

const MAX_SCAN_DAYS = 3 * 366;

export function parseLocalDate(date: string): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(y!, (m ?? 1) - 1, d ?? 1);
}

export function toLocalDateString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Remaining classes for a course. A class that has started but not ended yet
 * is still included, so the student can join late.
 */
export function planSessions(
  cfg: ScheduleConfig,
  progress: { completedDays: number; now: Date },
): Session[] {
  const weekdays = new Set(cfg.weekdays.filter((d) => d >= 0 && d <= 6));
  if (weekdays.size === 0 || cfg.minutes <= 0) return [];
  const [h = 0, m = 0] = cfg.time.split(':').map(Number);

  const startOfToday = new Date(progress.now.getFullYear(), progress.now.getMonth(), progress.now.getDate());
  const first = parseLocalDate(cfg.startDate);
  const cursor = first > startOfToday ? first : startOfToday;

  const out: Session[] = [];
  let day = progress.completedDays + 1;
  for (let i = 0; i < MAX_SCAN_DAYS && day <= cfg.sessions; i++) {
    const date = new Date(cursor.getFullYear(), cursor.getMonth(), cursor.getDate() + i);
    if (!weekdays.has(date.getDay())) continue;
    const start = new Date(date.getFullYear(), date.getMonth(), date.getDate(), h, m);
    const end = new Date(start.getTime() + cfg.minutes * 60_000);
    if (end <= progress.now) continue;
    out.push({ day, start, end });
    day++;
  }

  // Apply one-off moves. A moved class that is already over falls back to its regular slot.
  for (const s of out) {
    const moved = cfg.overrides?.[String(s.day)];
    if (!moved) continue;
    const start = parseLocalDateTime(moved);
    const end = new Date(start.getTime() + cfg.minutes * 60_000);
    if (end > progress.now) {
      s.start = start;
      s.end = end;
    }
  }
  return out.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function parseLocalDateTime(value: string): Date {
  const [date = '', time = '00:00'] = value.split('T');
  const d = parseLocalDate(date);
  const [h = 0, m = 0] = time.split(':').map(Number);
  d.setHours(h, m, 0, 0);
  return d;
}

export function toLocalDateTimeString(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${toLocalDateString(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/**
 * An iCalendar file of the classes, importable into Google Calendar, Outlook
 * and Apple Calendar. Times are "floating" local times, so they stay at
 * 7:00 PM wherever the student is.
 */
export function toICS(courseTitle: string, sessions: Session[], describe: (s: Session) => string): string {
  const fmt = (d: Date) => toLocalDateTimeString(d).replace(/[-:]/g, '') + '00';
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1');
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const slug = courseTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AI Mentor//Class Schedule//EN', 'CALSCALE:GREGORIAN'];
  for (const s of sessions) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${slug}-day-${s.day}@ai-mentor`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${fmt(s.start)}`,
      `DTEND:${fmt(s.end)}`,
      `SUMMARY:${esc(`${courseTitle} · Day ${s.day}`)}`,
      `DESCRIPTION:${esc(describe(s))}`,
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:Class starts in 10 minutes',
      'TRIGGER:-PT10M',
      'END:VALARM',
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}

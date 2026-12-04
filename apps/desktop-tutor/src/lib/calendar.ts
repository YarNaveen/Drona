import type { Course } from '@mentor/curriculum-engine/types';
import { toICS, type Session } from '@mentor/curriculum-engine/schedule';
import { lessonForDay, moduleForDay } from './courses';

function describe(course: Course, s: Session): string {
  const lesson = lessonForDay(course, s.day);
  const topic = lesson?.title ?? moduleForDay(course, s.day)?.title ?? '';
  return `Day ${s.day}: ${topic}\nOpen AI Mentor and join the classroom. Drona will be waiting at the board.`;
}

/**
 * Save the classes as an .ics file. Google Calendar, Outlook and Apple
 * Calendar all import it, each class with a 10-minute reminder.
 */
export function downloadCourseCalendar(course: Course, sessions: Session[]): void {
  if (sessions.length === 0) return;
  const ics = toICS(course.title, sessions, (s) => describe(course, s));
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${course.id}-classes.ics`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** A single class as a Google Calendar "add event" link (opens in the browser). */
export function googleCalendarLink(course: Course, s: Session): string {
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: `${course.title} · Day ${s.day}`,
    dates: `${fmt(s.start)}/${fmt(s.end)}`,
    details: describe(course, s),
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

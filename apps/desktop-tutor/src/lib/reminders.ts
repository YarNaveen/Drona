import { useEffect } from 'react';
import { courseState, courses, lessonForDay, moduleForDay } from './courses';
import { formatTime } from './format';
import { navigate } from './router';

const LEAD_MS = 10 * 60_000;
/** A "class is starting" alert still fires if the app opens up to 5 minutes late. */
const START_GRACE_MS = 5 * 60_000;

/**
 * Desktop notifications for scheduled classes: one 10 minutes before, one at
 * start. Clicking either takes the student straight into the classroom.
 */
export function useReminders(): void {
  useEffect(() => {
    const sent = new Set<string>();
    const tick = () => {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const now = new Date();
      for (const course of courses) {
        const { next, schedule } = courseState(course, now);
        if (!next || !schedule?.reminders) continue;
        const ms = next.start.getTime() - now.getTime();
        const base = `${course.id}:${next.day}:${next.start.toISOString()}`;
        const module = moduleForDay(course, next.day);
        const lesson = lessonForDay(course, next.day);
        const what = `Day ${next.day}${module ? ` · ${module.title}` : ''}`;

        let kind: 'soon' | 'now' | null = null;
        if (ms > 0 && ms <= LEAD_MS) kind = 'soon';
        else if (ms <= 0 && ms > -START_GRACE_MS) kind = 'now';
        if (!kind || sent.has(`${base}:${kind}`)) continue;
        sent.add(`${base}:${kind}`);

        const n = new Notification(
          kind === 'soon' ? `Class at ${formatTime(next.start)}: ${course.title}` : `Class is starting: ${course.title}`,
          { body: `${what}. ${kind === 'soon' ? 'Drona is getting the board ready.' : 'Click to enter the classroom.'}`, tag: `${base}:${kind}` },
        );
        n.onclick = () => {
          window.focus();
          if (lesson) navigate(`/class/${lesson.id}`);
          n.close();
        };
      }
    };
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);
}

import { useState } from 'react';
import { CalendarClock, CalendarPlus, Clock, Play, RotateCcw } from 'lucide-react';
import { toLocalDateString, toLocalDateTimeString, type Session } from '@mentor/curriculum-engine/schedule';
import type { Course } from '@mentor/curriculum-engine/types';
import { SCHEDULES_KEY, courseState, courses, lessonForDay, moduleForDay, type Schedules } from '../lib/courses';
import { downloadCourseCalendar } from '../lib/calendar';
import { dayLabel, formatTime } from '../lib/format';
import { navigate, trackPath } from '../lib/router';
import { useStoreVersion, useStoredState } from '../lib/storage';
import { Breadcrumb } from '../components/Breadcrumb';
import { CourseIcon } from '../components/CourseIcon';

const HORIZON_DAYS = 14;

export function SchedulePage() {
  useStoreVersion();
  const now = new Date();
  const horizon = now.getTime() + HORIZON_DAYS * 86_400_000;
  const items: { course: Course; session: Session }[] = courses
    .flatMap((course) => courseState(course, now).plan.map((session) => ({ course, session })))
    .filter((i) => i.session.start.getTime() < horizon)
    .sort((a, b) => a.session.start.getTime() - b.session.start.getTime());

  const byDay = new Map<string, typeof items>();
  for (const item of items) {
    const key = toLocalDateString(item.session.start);
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  }

  const scheduledCourses = courses.filter((c) => courseState(c, now).schedule);
  const week = Array.from({ length: 7 }, (_, i) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + i));

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Dashboard', path: '/' }, { label: 'Overview', path: '/', menu: true }, { label: 'Class Schedule' }]} count={items.length} />
      <h2 className="section-title">Class schedule</h2>
      <p className="muted lead">Missed a class? No streak to lose: your plan shifts forward automatically. Need a different time for one class? Reschedule just that one.</p>

      {scheduledCourses.length > 0 && (
        <div className="cal-export">
          {scheduledCourses.map((c) => (
            <button key={c.id} className="btn btn-quiet" onClick={() => downloadCourseCalendar(c, courseState(c, now).plan)}>
              <CalendarPlus size={15} /> Add {c.title} to calendar
            </button>
          ))}
        </div>
      )}

      <div className="week-strip">
        {week.map((d) => {
          const n = byDay.get(toLocalDateString(d))?.length ?? 0;
          return (
            <div key={d.toISOString()} className={`week-day ${n ? 'has' : ''}`}>
              <span>{d.toLocaleDateString(undefined, { weekday: 'short' })}</span>
              <strong>{d.getDate()}</strong>
              <small>{n ? `${n} class${n > 1 ? 'es' : ''}` : 'Free'}</small>
            </div>
          );
        })}
      </div>

      {items.length === 0 ? (
        <div className="empty big">
          <CalendarPlus size={28} />
          <p>No classes scheduled yet.</p>
          <button className="btn" onClick={() => navigate(`${trackPath('Web', 'web-fundamentals')}#schedule`)}>
            Schedule your first class
          </button>
        </div>
      ) : (
        [...byDay.entries()].map(([key, list]) => (
          <section key={key} className="day-group">
            <h3>{dayLabel(list[0]!.session.start)}</h3>
            {list.map(({ course, session }) => (
              <SessionRow key={`${course.id}-${session.day}`} course={course} session={session} now={now} />
            ))}
          </section>
        ))
      )}
    </div>
  );
}

function SessionRow({ course, session, now }: { course: Course; session: Session; now: Date }) {
  const [schedules, setSchedules] = useStoredState<Schedules>(SCHEDULES_KEY, {});
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(() => toLocalDateTimeString(session.start));
  const lesson = lessonForDay(course, session.day);
  const live = session.start.getTime() - now.getTime() < 15 * 60_000;
  const moved = Boolean(schedules[course.id]?.overrides?.[String(session.day)]);

  const setOverride = (next: string | undefined) => {
    setSchedules((all) => {
      const cfg = all[course.id];
      if (!cfg) return all;
      const overrides = { ...cfg.overrides };
      if (next) overrides[String(session.day)] = next;
      else delete overrides[String(session.day)];
      return { ...all, [course.id]: { ...cfg, overrides } };
    });
    setEditing(false);
  };

  return (
    <article className={`session ${editing ? 'editing' : ''}`}>
      <div className="session-time">
        <strong>{formatTime(session.start)}</strong>
        <span>{formatTime(session.end)}</span>
      </div>
      <CourseIcon course={course} size={40} />
      <div className="session-body">
        <strong>
          Day {session.day} · {lesson?.title ?? moduleForDay(course, session.day)?.title}
        </strong>
        <span>
          {course.title} · <Clock size={13} /> {Math.round((session.end.getTime() - session.start.getTime()) / 60_000)} min
          {moved && <em className="moved-tag">Moved</em>}
        </span>
        {editing && (
          <div className="reschedule">
            <input
              type="datetime-local"
              value={value}
              min={toLocalDateTimeString(now)}
              onChange={(e) => setValue(e.target.value)}
              aria-label={`New time for Day ${session.day}`}
            />
            <button className="btn" onClick={() => value && setOverride(value)}>
              Save
            </button>
            <button className="btn btn-quiet" onClick={() => setEditing(false)}>
              Cancel
            </button>
            {moved && (
              <button className="btn btn-quiet" onClick={() => setOverride(undefined)}>
                <RotateCcw size={14} /> Back to usual time
              </button>
            )}
          </div>
        )}
      </div>
      {!editing && (
        <button className="btn btn-quiet" onClick={() => setEditing(true)} title="Move just this class">
          <CalendarClock size={15} /> Reschedule
        </button>
      )}
      {lesson ? (
        <button className={`btn ${live ? '' : 'btn-quiet'}`} onClick={() => navigate(`/class/${lesson.id}`)}>
          <Play size={15} /> {live ? 'Join class' : 'Start early'}
        </button>
      ) : (
        <span className="soon">Lesson in production</span>
      )}
    </article>
  );
}

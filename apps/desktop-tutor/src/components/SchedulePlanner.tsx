import { useMemo, useState } from 'react';
import { Bell, CalendarCheck2, Clock, Trash2 } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { planSessions, toLocalDateString, type ScheduleConfig } from '@mentor/curriculum-engine/schedule';
import { SCHEDULES_KEY, courseState, moduleForDay, type Schedules } from '../lib/courses';
import { dayLabel, formatDate, formatTime } from '../lib/format';
import { useStoredState } from '../lib/storage';
import { MiniCalendar } from './MiniCalendar';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const LENGTHS = [20, 30, 45, 60, 90];

export function SchedulePlanner({ course, onSaved, plain }: { course: Course; onSaved?: () => void; plain?: boolean }) {
  const [schedules, setSchedules] = useStoredState<Schedules>(SCHEDULES_KEY, {});
  const saved = schedules[course.id];
  const now = new Date();
  const { completedDays } = courseState(course, now);

  const [draft, setDraft] = useState<ScheduleConfig>(
    () =>
      saved ?? {
        startDate: toLocalDateString(now),
        weekdays: [1, 2, 3, 4, 5],
        time: '19:00',
        minutes: course.minutesPerDay,
        sessions: course.durationDays,
        reminders: true,
      },
  );
  const [justSaved, setJustSaved] = useState(false);

  const plan = useMemo(() => planSessions(draft, { completedDays, now: new Date() }), [draft, completedDays]);
  const marked = useMemo(() => new Set(plan.map((s) => toLocalDateString(s.start))), [plan]);
  const last = plan.at(-1);
  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);

  const update = (patch: Partial<ScheduleConfig>) => {
    setJustSaved(false);
    setDraft((d) => ({ ...d, ...patch }));
  };
  const toggleDay = (d: number) =>
    update({ weekdays: draft.weekdays.includes(d) ? draft.weekdays.filter((x) => x !== d) : [...draft.weekdays, d].sort() });

  const save = async () => {
    if (draft.reminders && typeof Notification !== 'undefined' && Notification.permission === 'default') {
      await Notification.requestPermission();
    }
    setSchedules((s) => ({ ...s, [course.id]: draft }));
    setJustSaved(true);
    onSaved?.();
  };
  const remove = () => {
    setSchedules((s) => {
      const { [course.id]: _, ...rest } = s;
      return rest;
    });
    setJustSaved(false);
  };

  return (
    <section className={plain ? 'planner-plain' : 'card planner'} id="schedule" aria-labelledby={plain ? undefined : 'planner-title'}>
      {!plain && (
        <div className="card-head">
          <div>
            <h2 id="planner-title">Schedule classes</h2>
            <p className="muted">Pick when you'll study. Missed a class? Your plan moves forward on its own.</p>
          </div>
          {saved && <span className="status st-scheduled">Scheduled</span>}
        </div>
      )}

      <fieldset className="field">
        <legend>Class days</legend>
        <div className="day-chips">
          {DAYS.map((d, i) => (
            <button
              key={d}
              className={`chip ${draft.weekdays.includes(i) ? 'on' : ''}`}
              aria-pressed={draft.weekdays.includes(i)}
              onClick={() => toggleDay(i)}
            >
              {d}
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field-row">
        <label className="field">
          <span>Start time</span>
          <span className="input-icon">
            <Clock size={16} />
            <input type="time" value={draft.time} onChange={(e) => update({ time: e.target.value || '19:00' })} />
          </span>
        </label>
        <label className="field">
          <span>Class length</span>
          <select value={draft.minutes} onChange={(e) => update({ minutes: Number(e.target.value) })}>
            {LENGTHS.map((m) => (
              <option key={m} value={m}>
                {m} minutes
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>First class on or after</span>
          <input type="date" value={draft.startDate} onChange={(e) => update({ startDate: e.target.value || toLocalDateString(now) })} />
        </label>
      </div>

      <label className="toggle">
        <input type="checkbox" checked={draft.reminders} onChange={(e) => update({ reminders: e.target.checked })} />
        <span className="toggle-ui" aria-hidden />
        <Bell size={15} /> Remind me 10 minutes before each class
      </label>

      <div className="planner-preview">
        <MiniCalendar marked={marked} initial={plan[0]?.start} />
        <div className="plan-summary">
          {plan.length === 0 ? (
            <p className="muted">Pick at least one day to see your plan.</p>
          ) : (
            <>
              <div className="plan-stat">
                <strong>{plan.length}</strong> classes left
                {last && (
                  <>
                    {' '}
                    · finishes <strong>{formatDate(last.start)}</strong>
                  </>
                )}
              </div>
              <ol className="plan-list">
                {plan.slice(0, 4).map((s) => (
                  <li key={s.day}>
                    <span className="plan-when">
                      {dayLabel(s.start)} · {formatTime(s.start)}
                    </span>
                    <span className="plan-what">
                      Day {s.day} · {moduleForDay(course, s.day)?.title}
                    </span>
                  </li>
                ))}
              </ol>
            </>
          )}
        </div>
      </div>

      <div className="actions">
        {saved && (
          <button className="btn btn-quiet" onClick={remove}>
            <Trash2 size={15} /> Remove
          </button>
        )}
        <span className="spacer" />
        {justSaved && !dirty && (
          <span className="ok">
            <CalendarCheck2 size={16} /> Saved
          </span>
        )}
        <button className="btn" onClick={save} disabled={plan.length === 0 || (!dirty && Boolean(saved) && !onSaved)}>
          {saved ? 'Update schedule' : plain ? 'Enroll & save schedule' : 'Save schedule'}
        </button>
      </div>
    </section>
  );
}

import { useState } from 'react';
import { ArrowRight, CalendarClock, CalendarPlus, Clock, Code2, Flame, ListChecks, Play, Plus, Sparkles } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import type { Session } from '@mentor/curriculum-engine/schedule';
import { dayTopic, latestLesson, lessonForDay, moduleForDay, type CourseState } from '../lib/courses';
import { dayLabel, formatTime, relative } from '../lib/format';
import { navigate, trackPath } from '../lib/router';
import { CourseIcon } from './CourseIcon';

interface Row {
  course: Course;
  state: CourseState;
}

const greeting = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');
const pctOf = (r: Row) => Math.round((r.state.completedDays / r.course.durationDays) * 100);
const dayOf = (r: Row) => Math.min(r.state.currentDay, r.course.durationDays);

/**
 * The dashboard's hero: every course the student takes, today's class for the one
 * they pick, and one agenda that merges the classes of all their courses.
 */
export function ContinueLearning({ rows, name }: { rows: Row[]; name: string }) {
  const now = new Date();
  // Start on the course whose next class is soonest.
  const soonest = rows.reduce((best, r, i) => (r.state.next && (!rows[best]?.state.next || r.state.next.start < rows[best]!.state.next!.start) ? i : best), 0);
  const [picked, setPicked] = useState(soonest);
  const sel = rows[Math.min(picked, rows.length - 1)];
  if (!sel) return null;

  const totalDone = rows.reduce((n, r) => n + r.state.completedDays, 0);
  const nextAll = rows.flatMap((r) => (r.state.next ? [{ r, s: r.state.next }] : [])).sort((a, b) => a.s.start.getTime() - b.s.start.getTime())[0];
  const agenda = rows
    .flatMap((r) => r.state.plan.slice(0, 4).map((s: Session) => ({ r, s })))
    .sort((a, b) => a.s.start.getTime() - b.s.start.getTime())
    .slice(0, 5);
  const weekEnd = now.getTime() + 7 * 86_400_000;
  const thisWeek = rows.reduce((n, r) => n + r.state.plan.filter((s) => s.start.getTime() < weekEnd).length, 0);

  return (
    <>
      <section className="home-hero">
        <div className="hh-top">
          <div>
            <span className="hh-eyebrow">
              <Sparkles size={13} /> {greeting(now.getHours())}
            </span>
            <h1>Hi {name}, ready for class?</h1>
            <p>
              {rows.length > 1 ? `You're learning ${rows.length} courses. ` : ''}
              {nextAll ? `Your next class is ${((l) => (/^(Today|Tomorrow)$/.test(l) ? l.toLowerCase() : `on ${l}`))(dayLabel(nextAll.s.start))} at ${formatTime(nextAll.s.start)}: ${nextAll.r.course.title}, Day ${nextAll.s.day}.` : 'Pick your class days and Drona will be at the board on time.'}
            </p>
          </div>
          <div className="hh-stats">
            <div>
              <Flame size={16} />
              <strong>{totalDone}</strong>
              <span>days done</span>
            </div>
            <div>
              <CalendarClock size={16} />
              <strong>{thisWeek}</strong>
              <span>classes this week</span>
            </div>
            <div>
              <Clock size={16} />
              <strong>{nextAll ? relative(nextAll.s.start, now).replace(/^in /, '') : '–'}</strong>
              <span>to next class</span>
            </div>
          </div>
        </div>

        {rows.length > 1 && (
          <div className="hh-switch" role="tablist" aria-label="Your courses">
            {rows.map((r, i) => (
              <button key={r.course.id} role="tab" aria-selected={r === sel} className={r === sel ? 'on' : ''} onClick={() => setPicked(i)}>
                <CourseIcon course={r.course} size={24} />
                <span>{r.course.title}</span>
                <em>
                  Day {dayOf(r)}/{r.course.durationDays}
                </em>
              </button>
            ))}
          </div>
        )}

        <div className="hh-grid">
          <TodayClass row={sel} />
          <aside className="hh-agenda">
            <div className="hh-agenda-head">
              <h3>Coming up</h3>
              <button className="hh-link" onClick={() => navigate('/schedule')}>
                Full schedule <ArrowRight size={14} />
              </button>
            </div>
            {agenda.length ? (
              <ol>
                {agenda.map(({ r, s }) => (
                  <li key={`${r.course.id}-${s.day}`} style={{ ['--accent' as string]: r.course.accent }}>
                    <span className="hh-when">
                      <small>{dayLabel(s.start, now)}</small>
                      <b>{formatTime(s.start)}</b>
                    </span>
                    <span className="hh-what">
                      <strong>
                        Day {s.day}: {dayTopic(r.course, s.day)}
                      </strong>
                      <small>{r.course.title}</small>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="hh-empty">
                <CalendarPlus size={26} />
                <p>No class days picked yet. Choose when you want class, and Drona reminds you.</p>
                <button className="btn btn-sm" onClick={() => navigate(trackPath(sel.course.category, sel.course.id))}>
                  Pick class days
                </button>
              </div>
            )}
          </aside>
        </div>
      </section>

      <div className="mc-head">
        <h2 className="section-title">Your courses</h2>
        <button className="link-btn" onClick={() => navigate('/courses')}>
          Browse all courses
        </button>
      </div>
      <div className="my-courses">
        {rows.map((r) => {
          const day = dayOf(r);
          const lesson = lessonForDay(r.course, day);
          const pct = pctOf(r);
          return (
            <article key={r.course.id} className="mc-card" style={{ ['--accent' as string]: r.course.accent }}>
              <div className="mc-top">
                <CourseIcon course={r.course} size={42} />
                <div>
                  <strong>{r.course.title}</strong>
                  <small>{r.state.status}</small>
                </div>
                <span className="mc-pct">{pct}%</span>
              </div>
              <div className="mc-bar" aria-label={`${pct}% complete`}>
                <span style={{ width: `${Math.max(pct, 2)}%` }} />
              </div>
              <div className="mc-next">
                <span>
                  Day {day} of {r.course.durationDays}
                </span>
                <strong>{lesson?.title ?? dayTopic(r.course, day)}</strong>
                <small>{r.state.next ? `${dayLabel(r.state.next.start, now)} · ${formatTime(r.state.next.start)}` : lesson ? 'Ready when you are' : 'Class being prepared'}</small>
              </div>
              <div className="mc-actions">
                {lesson && (
                  <button className="btn btn-sm" onClick={() => navigate(`/class/${lesson.id}`)}>
                    <Play size={14} fill="currentColor" /> Enter class
                  </button>
                )}
                <button className={`btn btn-sm ${lesson ? 'btn-quiet' : ''}`} onClick={() => navigate(trackPath(r.course.category, r.course.id))}>
                  {lesson ? 'Plan' : 'See course plan'} <ArrowRight size={14} />
                </button>
              </div>
            </article>
          );
        })}
        <button className="mc-card mc-add" onClick={() => navigate('/courses')}>
          <span className="mc-add-icon">
            <Plus size={22} />
          </span>
          <strong>Add a course</strong>
          <small>React, Python, Java, Flutter and more</small>
        </button>
      </div>
    </>
  );
}

/** Today's class for one course: what it is, and the way in. */
function TodayClass({ row }: { row: Row }) {
  const { course, state } = row;
  const day = dayOf(row);
  const lesson = lessonForDay(course, day);
  const module = moduleForDay(course, day);
  const replay = lesson ? undefined : latestLesson(course, day);
  const pct = pctOf(row);
  const R = 46;
  const C = 2 * Math.PI * R;
  return (
    <article className="hh-class" key={course.id}>
      <div className="hh-ring">
        <svg viewBox="0 0 110 110" aria-hidden="true">
          <circle cx="55" cy="55" r={R} className="track" />
          <circle cx="55" cy="55" r={R} className="fill" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(pct, 2) / 100)} />
        </svg>
        <div>
          <span>Day</span>
          <strong>{day}</strong>
          <span>of {course.durationDays}</span>
        </div>
      </div>
      <div className="hh-class-body">
        <div className="hh-course">
          <CourseIcon course={course} size={22} />
          <span>{course.title}</span>
          {module && <em>{module.title}</em>}
        </div>
        <span className="hh-label">{lesson ? "Today's class" : 'Up next'}</span>
        <h2>{lesson ? lesson.title : `Day ${day}: ${dayTopic(course, day)}`}</h2>
        <p>
          {lesson
            ? lesson.summary
            : replay
              ? `Drona is still preparing this class. Meanwhile, replay Day ${replay.day} or practise it in the Code Lab so it sticks.`
              : course.tagline}
        </p>
        <ul className="hh-meta">
          <li>
            <Clock size={14} /> {lesson?.durationMinutes ?? course.minutesPerDay} min
          </li>
          {lesson && (
            <li>
              <ListChecks size={14} /> {lesson.steps.length} hands-on steps
            </li>
          )}
          {state.next && (
            <li>
              <CalendarClock size={14} /> {dayLabel(state.next.start)}, {formatTime(state.next.start)}
            </li>
          )}
        </ul>
        <div className="hh-actions">
          {lesson || replay ? (
            <>
              <button className="btn" onClick={() => navigate(`/class/${(lesson ?? replay)!.id}`)}>
                <Play size={16} fill="currentColor" /> {lesson ? 'Enter class' : `Replay Day ${replay!.day}`}
              </button>
              <button className="btn btn-quiet" onClick={() => navigate(`/lab/${(lesson ?? replay)!.id}`)}>
                <Code2 size={16} /> Code Lab
              </button>
            </>
          ) : (
            <button className="btn" onClick={() => navigate(trackPath(course.category, course.id))}>
              See course plan <ArrowRight size={16} />
            </button>
          )}
        </div>
      </div>
    </article>
  );
}

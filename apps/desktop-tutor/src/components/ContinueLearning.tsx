import { ArrowRight, CalendarClock, CheckCircle2, Clock, Code2, ListChecks, Play } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { dayTopic, latestLesson, lessonForDay, moduleForDay, type CourseState } from '../lib/courses';
import { dayLabel, formatTime, relative } from '../lib/format';
import { navigate, trackPath } from '../lib/router';
import { CourseIcon } from './CourseIcon';

interface Row {
  course: Course;
  state: CourseState;
}

/** Dashboard "continue learning": today's class up front, progress and what's next beside it. */
export function ContinueLearning({ rows }: { rows: Row[] }) {
  const [main, ...others] = rows;
  if (!main) return null;
  const { course, state } = main;
  const now = new Date();

  const day = Math.min(state.currentDay, course.durationDays);
  const lesson = lessonForDay(course, day);
  const module = moduleForDay(course, day);
  const replay = lesson ? undefined : latestLesson(course, day);
  const pct = Math.round((state.completedDays / course.durationDays) * 100);
  const coursePath = trackPath(course.category, course.id);

  const upcoming = Array.from({ length: 3 }, (_, i) => day + 1 + i)
    .filter((d) => d <= course.durationDays)
    .map((d) => ({
      day: d,
      title: dayTopic(course, d),
      ready: !!lessonForDay(course, d),
      session: state.plan.find((s) => s.day === d),
    }));

  // Progress ring around the day number.
  const R = 52;
  const C = 2 * Math.PI * R;

  return (
    <div className="continue">
      <article className="cl-hero">
        <div className="cl-visual">
          <svg className="cl-ring" viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r={R} className="track" />
            <circle cx="60" cy="60" r={R} className="fill" strokeDasharray={C} strokeDashoffset={C * (1 - Math.max(pct, 2) / 100)} />
          </svg>
          <div className="cl-day">
            <span>Day</span>
            <strong>{day}</strong>
            <span>of {course.durationDays}</span>
          </div>
          <span className="cl-pct">{pct}% complete</span>
        </div>

        <div className="cl-body">
          <div className="cl-course">
            <CourseIcon course={course} size={26} />
            <span>{course.title}</span>
            {module && <span className="cl-module">{module.title}</span>}
          </div>
          <h3>{lesson ? lesson.title : `Day ${day}: ${dayTopic(course, day)}`}</h3>
          <p>
            {lesson
              ? lesson.summary
              : replay
                ? `Drona is still preparing this class. Meanwhile, replay Day ${replay.day} or practise it in the Code Lab so it sticks.`
                : course.tagline}
          </p>

          <ul className="cl-meta">
            <li>
              <Clock size={15} /> {lesson?.durationMinutes ?? course.minutesPerDay} min
            </li>
            {lesson && (
              <li>
                <ListChecks size={15} /> {lesson.steps.length} hands-on steps
              </li>
            )}
            <li>
              <CalendarClock size={15} />
              {state.next ? (
                `${dayLabel(state.next.start)}, ${formatTime(state.next.start)}`
              ) : (
                <button className="link-btn" onClick={() => navigate(coursePath)}>
                  Pick your class days
                </button>
              )}
            </li>
          </ul>

          <div className="cl-actions">
            {lesson ? (
              <>
                <button className="btn" onClick={() => navigate(`/class/${lesson.id}`)}>
                  <Play size={16} fill="currentColor" /> Enter class
                </button>
                <button className="btn btn-quiet" onClick={() => navigate(`/lab/${lesson.id}`)}>
                  <Code2 size={16} /> Practice in Code Lab
                </button>
              </>
            ) : replay ? (
              <>
                <button className="btn" onClick={() => navigate(`/class/${replay.id}`)}>
                  <Play size={16} fill="currentColor" /> Replay Day {replay.day}
                </button>
                <button className="btn btn-quiet" onClick={() => navigate(`/lab/${replay.id}`)}>
                  <Code2 size={16} /> Practice in Code Lab
                </button>
              </>
            ) : (
              <button className="btn" onClick={() => navigate(coursePath)}>
                See course plan <ArrowRight size={16} />
              </button>
            )}
          </div>
        </div>
      </article>

      <aside className="cl-side">
        <div className="cl-stats">
          <div>
            <strong>{state.completedDays}</strong>
            <span>days done</span>
          </div>
          <div>
            <strong>{course.durationDays - state.completedDays}</strong>
            <span>to go</span>
          </div>
          <div>
            <strong>{state.next ? relative(state.next.start, now).replace(/^in /, '') : '—'}</strong>
            <span>next class</span>
          </div>
        </div>

        <div className="cl-side-head">
          <h4>Coming up</h4>
          <button className="link-btn" onClick={() => navigate(coursePath)}>
            Full plan
          </button>
        </div>
        <ol className="cl-next">
          {upcoming.map((u) => (
            <li key={u.day}>
              <span className="cl-next-day">{u.day}</span>
              <div>
                <strong>{u.title}</strong>
                <small>{u.session ? `${dayLabel(u.session.start)} · ${formatTime(u.session.start)}` : u.ready ? 'Ready when you are' : 'Coming soon'}</small>
              </div>
            </li>
          ))}
          {!upcoming.length && (
            <li>
              <CheckCircle2 size={18} className="ok" />
              <div>
                <strong>Last day: you’re about to finish!</strong>
              </div>
            </li>
          )}
        </ol>

        {others.length > 0 && (
          <>
            <div className="cl-side-head">
              <h4>Also enrolled</h4>
            </div>
            <ul className="cl-others">
              {others.map(({ course: c, state: s }) => (
                <li key={c.id}>
                  <button onClick={() => navigate(trackPath(c.category, c.id))}>
                    <CourseIcon course={c} size={30} />
                    <span>
                      <strong>{c.title}</strong>
                      <small>
                        Day {Math.min(s.currentDay, c.durationDays)} of {c.durationDays}
                      </small>
                    </span>
                    <ArrowRight size={16} />
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </aside>
    </div>
  );
}

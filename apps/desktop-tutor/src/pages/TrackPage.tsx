import { useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CalendarCheck2,
  CalendarPlus,
  Check,
  Clock,
  Code2,
  FolderGit2,
  FolderOpen,
  GraduationCap,
  Lock,
  MonitorPlay,
  Presentation,
  Signal,
  Sparkles,
} from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import type { Session } from '@mentor/curriculum-engine/schedule';
import { courseState, courses, dayTopic, lessonForDay, type CourseState } from '../lib/courses';
import { downloadCourseCalendar } from '../lib/calendar';
import { dayLabel, formatDate, formatTime, relative } from '../lib/format';
import { navigate, trackPath } from '../lib/router';
import { readStored, useStoreVersion } from '../lib/storage';
import { CATEGORY_LABEL } from '../components/AppShell';
import { Breadcrumb } from '../components/Breadcrumb';
import { CourseIcon, ToolBadges } from '../components/CourseIcon';
import { EnrollModal } from '../components/EnrollModal';
import { MentorBot } from '../components/MentorBot';

const CATEGORY_BLURB: Record<Course['category'], string> = {
  Web: 'Build real websites and web apps, from your first HTML tag to a deployed full-stack project.',
  Backend: 'Design APIs, talk to databases and ship servers the way professional teams do.',
  Mobile: 'Create apps for Android and iOS from one codebase, and publish them.',
  Data: 'Ask questions of real data with SQL and turn the answers into decisions.',
};

const STATUS_CLASS: Record<CourseState['status'], string> = {
  'Not started': 'st-idle',
  Scheduled: 'st-scheduled',
  'In progress': 'st-progress',
  Completed: 'st-done',
};

export function TrackPage({ category, courseId, section }: { category: Course['category']; courseId?: string; section?: string }) {
  useStoreVersion();
  const list = courses.filter((c) => c.category === category);
  const selected = list.find((c) => c.id === courseId) ?? list[0];
  const now = new Date();
  const totalDays = list.reduce((n, c) => n + c.durationDays, 0);

  return (
    <div className="page track-page">
      <Breadcrumb
        items={[
          { label: 'Dashboard', path: '/' },
          { label: 'Learning Tracks', path: '/courses', menu: true },
          { label: CATEGORY_LABEL[category] },
        ]}
        count={list.length}
      />

      <header className="track-head">
        <span className="track-head-icon" aria-hidden>
          <FolderOpen size={30} />
        </span>
        <div>
          <h1>{CATEGORY_LABEL[category]}</h1>
          <p>{CATEGORY_BLURB[category]}</p>
        </div>
        <div className="track-head-stats">
          <span>
            <strong>{list.length}</strong> courses
          </span>
          <span>
            <strong>{totalDays}</strong> days of classes
          </span>
        </div>
      </header>

      <div className="track-layout">
        <nav className="track-list" aria-label={`${CATEGORY_LABEL[category]} courses`}>
          {list.map((c, i) => {
            const st = courseState(c, now);
            const active = c.id === selected?.id;
            return (
              <button
                key={c.id}
                className={`track-item ${active ? 'active' : ''}`}
                style={{ ['--accent' as string]: c.accent, animationDelay: `${i * 60}ms` }}
                onClick={() => navigate(trackPath(category, c.id))}
                aria-current={active ? 'true' : undefined}
              >
                <CourseIcon course={c} size={44} />
                <span className="ti-body">
                  <strong>{c.title}</strong>
                  <small>
                    {c.level} · {c.durationDays} days
                  </small>
                  <span className="ti-bar" aria-hidden>
                    <span style={{ width: `${(st.completedDays / c.durationDays) * 100}%` }} />
                  </span>
                </span>
                <span className={`status ${STATUS_CLASS[st.status]}`}>{st.status}</span>
              </button>
            );
          })}
        </nav>

        {selected ? <CourseDetail key={selected.id} course={selected} openSchedule={section === 'schedule'} /> : <div className="empty">No courses in this track yet.</div>}
      </div>
    </div>
  );
}

function CourseDetail({ course, openSchedule }: { course: Course; openSchedule: boolean }) {
  const now = new Date();
  const state = courseState(course, now);
  const today = lessonForDay(course, state.currentDay);
  const [enrolling, setEnrolling] = useState(openSchedule);
  useEffect(() => setEnrolling(openSchedule), [openSchedule]);

  const byDay = useMemo(() => new Map(state.plan.map((s) => [s.day, s])), [state.plan]);
  const outcomes = course.modules.flatMap((m) => m.topics);

  return (
    <section className="track-detail" aria-label={course.title}>
      <div className="detail-hero" style={{ ['--accent' as string]: course.accent }}>
        <div className="detail-hero-copy">
          <div className="hero-top">
            <CourseIcon course={course} size={50} />
            <span className={`status ${STATUS_CLASS[state.status]}`}>{state.status}</span>
          </div>
          <h2>{course.title}</h2>
          <p>{course.tagline}</p>
          <div className="hero-chips">
            <span>
              <Signal size={15} /> {course.level}
            </span>
            <span>
              <Clock size={15} /> {course.durationDays} classes · {course.minutesPerDay} min each
            </span>
            <span>
              <FolderGit2 size={15} /> {course.project}
            </span>
          </div>
          <div className="hero-chips">
            <ToolBadges tools={course.tools} max={5} />
          </div>
          <div className="hero-actions">
            {!state.schedule ? (
              <button className="btn btn-lg" onClick={() => setEnrolling(true)}>
                <CalendarPlus size={17} /> Enroll & schedule classes
              </button>
            ) : today ? (
              <button className="btn btn-lg" onClick={() => navigate(`/class/${today.id}`)}>
                <Presentation size={17} /> Enter classroom · Day {state.currentDay}
              </button>
            ) : (
              <button className="btn btn-lg" disabled>
                <Lock size={17} /> Day {state.currentDay} is in production
              </button>
            )}
            {state.schedule ? (
              <>
                <button className="btn btn-lg btn-glass" onClick={() => setEnrolling(true)}>
                  <CalendarCheck2 size={17} /> Change schedule
                </button>
                <button className="btn btn-lg btn-glass" onClick={() => downloadCourseCalendar(course, state.plan)}>
                  <CalendarPlus size={17} /> Add to calendar
                </button>
              </>
            ) : (
              today && (
                <button className="btn btn-lg btn-glass" onClick={() => navigate(`/class/${today.id}`)}>
                  <MonitorPlay size={17} /> Try Day 1 now
                </button>
              )
            )}
          </div>
        </div>
        <MentorBot className="detail-bot" waveKey={course.id} look="left" />
      </div>

      {state.next && (
        <div className="next-strip">
          <BellRing size={18} />
          <span>
            Next class <strong>{relative(state.next.start)}</strong> · {dayLabel(state.next.start)} at {formatTime(state.next.start)} · Day {state.next.day}
          </span>
          {state.schedule?.reminders && <span className="muted">We'll remind you 10 minutes before.</span>}
        </div>
      )}

      <div className="card how-card">
        <h3>How every class runs</h3>
        <ol className="how-flow">
          <li>
            <span className="how-icon">
              <Presentation size={20} />
            </span>
            <strong>Classroom</strong>
            <small>Drona teaches on the board with animated visuals, and answers when you raise your hand.</small>
          </li>
          <li>
            <span className="how-icon">
              <Code2 size={20} />
            </span>
            <strong>Code Lab</strong>
            <small>You build it yourself in a VS Code editor inside the app, every line explained.</small>
          </li>
          <li>
            <span className="how-icon">
              <Check size={20} />
            </span>
            <strong>Live checks</strong>
            <small>Each step is checked the moment you type it, with the reason when it's not right yet.</small>
          </li>
          <li>
            <span className="how-icon">
              <GraduationCap size={20} />
            </span>
            <strong>Pro habits</strong>
            <small>Why professionals do it this way, so you understand, not memorise.</small>
          </li>
        </ol>
      </div>

      <div className="card">
        <h3>You'll be able to</h3>
        <ul className="outcomes">
          {outcomes.map((o) => (
            <li key={o}>
              <Check size={15} /> {o}
            </li>
          ))}
        </ul>
      </div>

      <div className="card">
        <div className="card-head">
          <h3>Course timeline</h3>
          <span className="muted">
            {state.completedDays}/{course.durationDays} classes done
            {state.plan.length > 0 && ` · finishes ${formatDate(state.plan.at(-1)!.start)}`}
          </span>
        </div>
        <Timeline course={course} completed={state.completedDays} byDay={byDay} scheduled={Boolean(state.schedule)} onSchedule={() => setEnrolling(true)} />
      </div>

      {enrolling && <EnrollModal course={course} onClose={() => setEnrolling(false)} />}
    </section>
  );
}

function Timeline({
  course,
  completed,
  byDay,
  scheduled,
  onSchedule,
}: {
  course: Course;
  completed: number;
  byDay: Map<number, Session>;
  scheduled: boolean;
  onSchedule: () => void;
}) {
  const current = completed + 1;
  let from = 1;
  const mods = course.modules.map((m) => {
    const range = { ...m, from, to: from + m.days - 1 };
    from += m.days;
    return range;
  });
  const currentModule = mods.findIndex((m) => current >= m.from && current <= m.to);
  // Every day is visible by default: the whole course at a glance.
  const [open, setOpen] = useState<Set<number>>(() => new Set(mods.map((_, i) => i)));
  const allOpen = open.size === mods.length;
  const toggle = (i: number) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <>
    <div className="tl-tools">
      <span className="muted">
        {mods.length} modules · {course.durationDays} days · {course.lessonIds.length} classes ready
      </span>
      <button className="link-btn" onClick={() => setOpen(allOpen ? new Set() : new Set(mods.map((_, i) => i)))}>
        {allOpen ? 'Collapse all' : 'Expand all days'}
      </button>
    </div>
    <ol className="timeline">
      {mods.map((m, i) => {
        const done = m.to <= completed;
        const here = i === currentModule;
        const first = byDay.get(m.from) ?? [...byDay.values()].find((s) => s.day >= m.from && s.day <= m.to);
        const last = byDay.get(m.to);
        const isOpen = open.has(i);
        return (
          <li key={m.title} className={`tl-node ${done ? 'done' : ''} ${here ? 'here' : ''}`} style={{ animationDelay: `${i * 70}ms` }}>
            <span className="tl-dot" aria-hidden>
              {done ? <Check size={14} /> : i + 1}
            </span>
            <button className="tl-head" onClick={() => toggle(i)} aria-expanded={isOpen}>
              <span className="tl-title">
                <strong>{m.title}</strong>
                {here && <span className="here-pill">You are here</span>}
              </span>
              <span className="tl-when">
                Days {m.from}–{m.to}
                {first && ` · ${formatDate(first.start)}${last && last !== first ? ` → ${formatDate(last.start)}` : ''}`}
              </span>
              <span className="tl-topics">
                {m.topics.map((t) => (
                  <span key={t}>{t}</span>
                ))}
              </span>
            </button>
            {isOpen && (
              <ol className="tl-days">
                {Array.from({ length: m.days }, (_, k) => {
                  const day = m.from + k;
                  const lesson = lessonForDay(course, day);
                  const session = byDay.get(day);
                  const dayDone = day <= completed;
                  const hwDone = lesson ? readStored<boolean>(`mentor.homework.${lesson.id}`, false) : false;
                  return (
                    <li key={day} className={`${dayDone ? 'done' : day === current ? 'current' : ''} ${lesson ? '' : 'later'}`}>
                      <span className="day-num">
                        {dayDone ? <Check size={14} /> : null}
                        Day {day}
                      </span>
                      <span className="day-title">
                        <strong>{dayTopic(course, day)}</strong>
                        {lesson && <small>{lesson.summary}</small>}
                        {lesson && (
                          <span className="day-chips">
                            <span>🎓 Class · {lesson.lecture?.length ?? 0} boards</span>
                            <span>💻 {lesson.steps.length} lab steps</span>
                            {lesson.homework && <span className={hwDone ? 'ok' : ''}>📝 Homework{hwDone ? ' ✓' : ` · ${lesson.homework.tasks.length} tasks`}</span>}
                          </span>
                        )}
                      </span>
                      <span className="day-date">
                        {session ? `${dayLabel(session.start)} · ${formatTime(session.start)}` : dayDone ? 'Done' : ''}
                      </span>
                      {lesson ? (
                        <span className="day-actions">
                          <button className="pill-btn" onClick={() => navigate(`/class/${lesson.id}`)}>
                            {dayDone ? 'Review class' : 'Class'}
                          </button>
                          <button className="pill-btn lab" onClick={() => navigate(`/lab/${lesson.id}`)}>
                            Code Lab
                          </button>
                        </span>
                      ) : (
                        <span className="soon">Coming soon</span>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
          </li>
        );
      })}
      {!scheduled && (
        <li className="tl-cta">
          <button className="btn" onClick={onSchedule}>
            <Sparkles size={16} /> Put these classes in my calendar
          </button>
        </li>
      )}
    </ol>
    </>
  );
}

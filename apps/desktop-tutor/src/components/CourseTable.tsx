import { useState } from 'react';
import { CalendarClock, CalendarPlus, Check, Lock, Users } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { courseState, type CourseStatus } from '../lib/courses';
import { dayLabel, formatTime } from '../lib/format';
import { navigate } from '../lib/router';
import { useStoreVersion } from '../lib/storage';
import { CourseIcon, ToolBadges } from './CourseIcon';

const STATUS_CLASS: Record<CourseStatus, string> = {
  'Not started': 'st-idle',
  Scheduled: 'st-scheduled',
  'In progress': 'st-progress',
  Completed: 'st-done',
};

export function CourseTable({ courses }: { courses: Course[] }) {
  useStoreVersion();
  const now = new Date();
  const [selected, setSelected] = useState<string | null>(null);
  const rows = courses.map((c) => ({ course: c, state: courseState(c, now) }));
  const sel = rows.find((r) => r.course.id === selected);

  if (rows.length === 0) {
    return <div className="empty">No courses match. Try another search.</div>;
  }

  return (
    <>
      <div className="table" role="table" aria-label="Courses">
        <div className="tr th" role="row">
          <span role="columnheader" className="td-check">
            <span className="checkbox" aria-hidden />
          </span>
          <span role="columnheader">Course name</span>
          <span role="columnheader">Tools</span>
          <span role="columnheader">Length</span>
          <span role="columnheader">Next class</span>
          <span role="columnheader">Status</span>
        </div>
        {rows.map(({ course, state }) => {
          const isSel = course.id === selected;
          const available = course.lessonIds.length;
          return (
            <div key={course.id} className={`tr ${isSel ? 'selected' : ''}`} role="row">
              <span className="td-check" role="cell">
                <button
                  className={`checkbox ${isSel ? 'checked' : ''}`}
                  onClick={() => setSelected(isSel ? null : course.id)}
                  aria-label={`Select ${course.title}`}
                  aria-pressed={isSel}
                >
                  {isSel && <Check size={14} strokeWidth={3} />}
                </button>
              </span>
              <span role="cell" className="td-name">
                <CourseIcon course={course} size={42} />
                <button className="link" onClick={() => navigate(`/courses/${course.id}`)}>
                  <strong>{course.title}</strong>
                  <small>
                    {available > 0 ? (
                      <>
                        <Users size={13} /> {course.level} · {available} of {course.durationDays} lessons ready
                      </>
                    ) : (
                      <>
                        <Lock size={13} /> {course.level} · Lessons in production
                      </>
                    )}
                  </small>
                </button>
              </span>
              <span role="cell">
                <ToolBadges tools={course.tools} />
              </span>
              <span role="cell" className="muted">
                {course.durationDays} days · {course.minutesPerDay}m
              </span>
              <span role="cell" className={`muted td-next ${state.next ? '' : 'none'}`}>
                {state.next ? `${dayLabel(state.next.start)}, ${formatTime(state.next.start)}` : '—'}
              </span>
              <span role="cell">
                <span className={`status ${STATUS_CLASS[state.status]}`}>{state.status}</span>
              </span>
            </div>
          );
        })}
      </div>

      {sel && (
        <div className="floating-bar" role="region" aria-label="Selected course">
          <CourseIcon course={sel.course} size={30} />
          <strong>{sel.course.title}</strong>
          <span className="sep">•</span>
          <span>{sel.course.durationDays} days</span>
          <span className="sep">•</span>
          <span>
            {sel.state.next ? (
              <>
                <CalendarClock size={14} /> {dayLabel(sel.state.next.start)} {formatTime(sel.state.next.start)}
              </>
            ) : (
              'Not scheduled'
            )}
          </span>
          <button className="dark-btn" onClick={() => navigate(`/courses/${sel.course.id}#schedule`)}>
            {sel.state.schedule ? 'Edit schedule' : 'Schedule classes'} <CalendarPlus size={15} />
          </button>
        </div>
      )}
    </>
  );
}

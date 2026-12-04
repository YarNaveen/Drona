import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Bell, CalendarPlus, Check, Presentation, X } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { courseState, lessonForDay } from '../lib/courses';
import { downloadCourseCalendar } from '../lib/calendar';
import { dayLabel, formatDate, formatTime, relative } from '../lib/format';
import { navigate } from '../lib/router';
import { useStoreVersion } from '../lib/storage';
import { CourseIcon } from './CourseIcon';
import { SchedulePlanner } from './SchedulePlanner';

/** Enroll in a course: pick class times, then add them to the student's calendar. */
export function EnrollModal({ course, onClose }: { course: Course; onClose: () => void }) {
  useStoreVersion();
  const [step, setStep] = useState<'plan' | 'done'>('plan');
  const [calendarSaved, setCalendarSaved] = useState(false);
  const [notify, setNotify] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted');
  const dialogRef = useRef<HTMLDivElement>(null);
  const state = courseState(course, new Date());
  const first = state.plan[0];
  const lesson = lessonForDay(course, state.currentDay);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    dialogRef.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Portal: an animated ancestor (transform) would otherwise trap position: fixed.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-labelledby="enroll-title" tabIndex={-1} ref={dialogRef}>
        <header className="modal-head">
          <CourseIcon course={course} size={42} />
          <div>
            <h2 id="enroll-title">{step === 'plan' ? 'Schedule your classes' : "You're enrolled!"}</h2>
            <p className="muted">{course.title}</p>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        <ol className="modal-steps" aria-label="Progress">
          <li className="on">1 · Pick class times</li>
          <li className={step === 'done' ? 'on' : ''}>2 · Add to calendar</li>
          <li className={step === 'done' ? 'on' : ''}>3 · Join class</li>
        </ol>

        {step === 'plan' ? (
          <SchedulePlanner course={course} plain onSaved={() => setStep('done')} />
        ) : (
          <div className="enrolled">
            <div className="enrolled-mark" aria-hidden>
              <Check size={30} />
            </div>
            {first ? (
              <p className="enrolled-lead">
                First class <strong>{relative(first.start)}</strong>: {dayLabel(first.start)} at {formatTime(first.start)}.
                <br />
                {state.plan.length} classes, finishing {formatDate(state.plan.at(-1)!.start)}.
              </p>
            ) : (
              <p className="enrolled-lead">Your schedule is saved.</p>
            )}

            <div className="enrolled-actions">
              <button
                className={`enroll-card ${calendarSaved ? 'done' : ''}`}
                onClick={() => {
                  downloadCourseCalendar(course, state.plan);
                  setCalendarSaved(true);
                }}
              >
                <CalendarPlus size={22} />
                <strong>{calendarSaved ? 'Calendar file saved' : 'Add all classes to my calendar'}</strong>
                <small>
                  {calendarSaved
                    ? 'Open the .ics file to import it into Google Calendar, Outlook or Apple Calendar.'
                    : 'One file with every class and a 10-minute alert. Works with Google, Outlook and Apple.'}
                </small>
              </button>
              <button
                className={`enroll-card ${notify ? 'done' : ''}`}
                disabled={notify || typeof Notification === 'undefined'}
                onClick={async () => setNotify((await Notification.requestPermission()) === 'granted')}
              >
                <Bell size={22} />
                <strong>{notify ? 'Reminders are on' : 'Turn on reminders'}</strong>
                <small>AI Mentor pops up 10 minutes before class and again when it starts.</small>
              </button>
            </div>

            <div className="actions">
              <button className="btn btn-quiet" onClick={() => setStep('plan')}>
                Change times
              </button>
              <span className="spacer" />
              <button className="btn btn-quiet" onClick={onClose}>
                Done
              </button>
              {lesson && (
                <button className="btn" onClick={() => navigate(`/class/${lesson.id}`)}>
                  <Presentation size={16} /> Enter the classroom now
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

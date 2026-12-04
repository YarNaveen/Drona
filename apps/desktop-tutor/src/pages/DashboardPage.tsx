import { useState } from 'react';
import { CheckCircle2, MoreHorizontal } from 'lucide-react';
import type { User } from '../lib/auth';
import { courseState, courses } from '../lib/courses';
import { dayLabel, formatTime } from '../lib/format';
import { navigate, trackPath } from '../lib/router';
import { useStoreVersion } from '../lib/storage';
import { Breadcrumb } from '../components/Breadcrumb';
import { CourseIcon } from '../components/CourseIcon';
import { CourseTable } from '../components/CourseTable';
import { TrackFolder } from '../components/TrackFolder';
import { CATEGORIES } from '../components/AppShell';

type Tab = 'all' | 'progress' | 'scheduled';

export function DashboardPage({ user }: { user: User }) {
  useStoreVersion();
  const [tab, setTab] = useState<Tab>('all');
  const now = new Date();
  const rows = courses.map((c) => ({ course: c, state: courseState(c, now) }));

  // "Continue learning": active or scheduled courses first, then the flagship course.
  const active = rows.filter((r) => r.state.status === 'In progress' || r.state.status === 'Scheduled');
  const continueRows = (active.length ? active : rows.filter((r) => r.course.lessonIds.length > 0)).slice(0, 3);

  const tabRows =
    tab === 'progress'
      ? rows.filter((r) => r.state.status === 'In progress')
      : tab === 'scheduled'
        ? rows.filter((r) => r.state.schedule)
        : rows;

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Dashboard', path: '/' }, { label: 'Overview', path: '/', menu: true }, { label: 'All Courses' }]} count={courses.length} />

      <h2 className="section-title">Hi {user.name.split(' ')[0]}, continue learning</h2>
      <div className="recent-grid">
        {continueRows.map(({ course, state }) => {
          const lessonId = course.lessonIds[Math.min(state.completedDays, course.lessonIds.length - 1)];
          return (
            <article key={course.id} className="recent">
              <div className="recent-thumb">
                <div className="thumb-doc">
                  <CourseIcon course={course} size={40} />
                  <span className="skel w70" />
                  <span className="skel w90" />
                  <span className="skel w50" />
                </div>
                <button
                  className="dark-btn see-details"
                  onClick={() => navigate(lessonId ? `/class/${lessonId}` : trackPath(course.category, course.id))}
                >
                  {lessonId ? `Enter class · Day ${state.currentDay}` : 'See details'}
                </button>
              </div>
              <div className="recent-meta">
                <div>
                  <strong>{course.title}</strong>
                  <span>
                    {state.next
                      ? `Next class ${dayLabel(state.next.start)}, ${formatTime(state.next.start)}`
                      : `Day ${state.currentDay} of ${course.durationDays}`}
                  </span>
                </div>
                <button className="icon-btn" onClick={() => navigate(trackPath(course.category, course.id))} aria-label={`More about ${course.title}`}>
                  <MoreHorizontal size={18} />
                </button>
              </div>
            </article>
          );
        })}
      </div>

      <h2 className="section-title">Learning tracks</h2>
      <div className="tracks-row">
        {CATEGORIES.map((cat, i) => (
          <TrackFolder key={cat} category={cat} courses={courses.filter((c) => c.category === cat)} dark={i === 0} />
        ))}
      </div>

      <div className="tabs" role="tablist">
        {(
          [
            ['all', 'All Courses'],
            ['progress', 'In Progress'],
            ['scheduled', 'Scheduled'],
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`tab ${tab === id ? 'on' : ''}`} onClick={() => setTab(id)}>
            {tab === id && <CheckCircle2 size={17} />} {label}
          </button>
        ))}
      </div>

      {tabRows.length ? (
        <CourseTable courses={tabRows.map((r) => r.course)} />
      ) : (
        <div className="empty">
          {tab === 'progress' ? 'No course in progress yet. Start Day 1 of any course.' : 'Nothing scheduled yet. Open a course and pick your class days.'}
        </div>
      )}
    </div>
  );
}

import { ArrowUpRight } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { navigate, trackPath } from '../lib/router';
import { CATEGORY_LABEL } from './AppShell';
import { CourseIcon, ToolBadges } from './CourseIcon';

/**
 * A learning track drawn as a folder. On hover/focus the front flap tilts
 * open and the course "papers" slide out; clicking opens the track.
 */
export function TrackFolder({ category, courses, dark }: { category: Course['category']; courses: Course[]; dark?: boolean }) {
  const days = courses.reduce((n, c) => n + c.durationDays, 0);
  const tools = [...new Set(courses.flatMap((c) => c.tools))];
  const papers = courses.slice(0, 3);
  return (
    <button
      className={`tfolder ${dark ? 'dark' : ''}`}
      onClick={() => navigate(trackPath(category))}
      aria-label={`${CATEGORY_LABEL[category]}: ${courses.length} courses. Open track.`}
    >
      <span className="tf-back" aria-hidden />
      <span className="tf-papers" aria-hidden>
        {papers.map((c, i) => (
          <span key={c.id} className={`tf-paper p${i}`} style={{ ['--accent' as string]: c.accent }}>
            <CourseIcon course={c} size={22} />
            <span className="tf-paper-title">{c.title}</span>
            <span className="tf-paper-meta">
              {c.durationDays} days · {c.level}
            </span>
          </span>
        ))}
      </span>
      <span className="tf-front">
        <span className="tf-top">
          <span className="tf-count">{courses.length} {courses.length === 1 ? 'course' : 'courses'}</span>
          <ArrowUpRight size={18} className="tf-arrow" />
        </span>
        <strong>{CATEGORY_LABEL[category]}</strong>
        <small>{days} days of guided classes</small>
        <span className="tf-foot">
          <ToolBadges tools={tools} max={3} />
        </span>
      </span>
    </button>
  );
}

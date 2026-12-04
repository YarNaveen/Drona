import { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { courses } from '../lib/courses';
import { Breadcrumb } from '../components/Breadcrumb';
import { CourseTable } from '../components/CourseTable';
import { CATEGORIES } from '../components/AppShell';
import { TrackFolder } from '../components/TrackFolder';

const FILTERS: ('All' | Course['category'])[] = ['All', ...CATEGORIES];

export function CoursesPage({ search }: { search: string }) {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>('All');
  const q = search.trim().toLowerCase();
  const list = courses.filter(
    (c) =>
      (filter === 'All' || c.category === filter) &&
      (!q || [c.title, c.tagline, c.category, ...c.tools].join(' ').toLowerCase().includes(q)),
  );

  return (
    <div className="page">
      <Breadcrumb items={[{ label: 'Dashboard', path: '/' }, { label: 'Courses' }]} count={list.length} />
      <h2 className="section-title">Learning tracks</h2>
      <p className="muted lead">Open a folder to see its courses. Every course is a real project, taught one class at a time.</p>

      <div className="tracks-row">
        {CATEGORIES.map((cat, i) => (
          <TrackFolder key={cat} category={cat} courses={courses.filter((c) => c.category === cat)} dark={i === 0} />
        ))}
      </div>

      <div className="tabs" role="tablist">
        {FILTERS.map((f) => (
          <button key={f} role="tab" aria-selected={filter === f} className={`tab ${filter === f ? 'on' : ''}`} onClick={() => setFilter(f)}>
            {filter === f && <CheckCircle2 size={17} />} {f === 'All' ? 'All Courses' : f}
          </button>
        ))}
      </div>
      <CourseTable courses={list} />
    </div>
  );
}

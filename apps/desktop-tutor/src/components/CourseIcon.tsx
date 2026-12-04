import { Code2, Database, Server, Smartphone } from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';

const ICONS = { Web: Code2, Backend: Server, Mobile: Smartphone, Data: Database } as const;

export function CourseIcon({ course, size = 40 }: { course: Course; size?: number }) {
  const Icon = ICONS[course.category];
  return (
    <span
      className="course-icon"
      style={{ width: size, height: size, ['--accent' as string]: course.accent }}
      aria-hidden
    >
      <Icon size={Math.round(size * 0.5)} strokeWidth={2.2} />
    </span>
  );
}

const TOOL_COLORS: Record<string, string> = {
  HTML: '#e34f26', CSS: '#2965f1', JS: '#d4a72c', Git: '#f05032', React: '#149eca', TS: '#3178c6',
  Node: '#539e43', SQL: '#7c3aed', Python: '#3776ab', FastAPI: '#059669', Java: '#e76f00', Spring: '#6db33f',
  Dart: '#0175c2', Flutter: '#02569b', Express: '#444', SQLite: '#0f80cc',
};

export function ToolBadges({ tools, max = 3 }: { tools: string[]; max?: number }) {
  const shown = tools.slice(0, max);
  const more = tools.length - shown.length;
  return (
    <span className="tool-stack" aria-label={tools.join(', ')}>
      {shown.map((t) => (
        <span
          key={t}
          className={`tool-badge ${t.length === 3 ? 'long' : ''}`}
          style={{ background: TOOL_COLORS[t] ?? '#6d5bd0' }}
          title={t}
        >
          {t.length <= 3 ? t : t.slice(0, 2)}
        </span>
      ))}
      {more > 0 && <span className="tool-more">+{more}</span>}
    </span>
  );
}

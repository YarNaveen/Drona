import { useEffect, useState } from 'react';
import type { Course } from '@mentor/curriculum-engine/types';

export type Route =
  | { name: 'dashboard' }
  | { name: 'courses' }
  | { name: 'track'; category: Course['category']; courseId?: string; section?: string }
  | { name: 'course'; id: string; section?: string }
  | { name: 'schedule' }
  | { name: 'chat'; chatId?: string }
  | { name: 'practice'; section?: string }
  | { name: 'quiz'; lessonId: string }
  | { name: 'exam'; examId: string }
  | { name: 'learn'; lessonId: string }
  | { name: 'class'; lessonId: string }
  | { name: 'lab'; lessonId: string };

const CATEGORIES: Course['category'][] = ['Web', 'Backend', 'Mobile', 'Data'];

export function parseRoute(hash: string): Route {
  const [path = '', section] = hash.replace(/^#\/?/, '').split('#');
  const parts = path.split('/').filter(Boolean).map(decodeURIComponent);
  switch (parts[0]) {
    case 'courses':
      return parts[1] ? { name: 'course', id: parts[1], section } : { name: 'courses' };
    case 'tracks': {
      const category = CATEGORIES.find((c) => c.toLowerCase() === parts[1]?.toLowerCase());
      return category ? { name: 'track', category, courseId: parts[2], section } : { name: 'courses' };
    }
    case 'schedule':
      return { name: 'schedule' };
    case 'chat':
      return { name: 'chat', chatId: parts[1] };
    case 'practice':
      return { name: 'practice', section };
    case 'quiz':
      return parts[1] ? { name: 'quiz', lessonId: parts[1] } : { name: 'practice', section: 'quizzes' };
    case 'exam':
      return parts[1] ? { name: 'exam', examId: parts[1] } : { name: 'practice', section: 'exams' };
    case 'learn':
    case 'class':
    case 'lab':
      if (parts[1]) return { name: parts[0], lessonId: parts[1] };
      return { name: 'dashboard' };
    default:
      return { name: 'dashboard' };
  }
}

export function navigate(path: string): void {
  window.location.hash = path;
}

/*
 * In-app history, so every Back button returns to the page the student came
 * from (Tasks → Code Lab → Back lands on Tasks, not the classroom).
 */
const norm = (h: string) => '#' + h.replace(/^#?\/?/, '/');
const trail: string[] = [norm(window.location.hash)];
window.addEventListener('hashchange', () => {
  const now = norm(window.location.hash);
  if (trail.length > 1 && trail[trail.length - 2] === now) trail.pop();
  else if (trail[trail.length - 1] !== now) trail.push(now);
});

/** Go back to the previous page in the app; if there is none (opened from a link), go to `fallback`. */
export function goBack(fallback: string): void {
  if (trail.length > 1) window.history.back();
  else window.location.replace(`#${fallback.startsWith('/') ? fallback : `/${fallback}`}`);
}

export const trackPath = (category: Course['category'], courseId?: string) =>
  `/tracks/${category.toLowerCase()}${courseId ? `/${courseId}` : ''}`;

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      const next = parseRoute(window.location.hash);
      setRoute((prev) => {
        // Selecting another course on the same track page keeps the scroll position.
        const sameTrack = prev.name === 'track' && next.name === 'track' && prev.category === next.category;
        if (!sameTrack) document.querySelector('.main-scroll')?.scrollTo({ top: 0, behavior: 'instant' });
        return next;
      });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return route;
}

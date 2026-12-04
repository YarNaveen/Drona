import { useEffect, useState } from 'react';
import type { Course } from '@mentor/curriculum-engine/types';

export type Route =
  | { name: 'dashboard' }
  | { name: 'courses' }
  | { name: 'track'; category: Course['category']; courseId?: string; section?: string }
  | { name: 'course'; id: string; section?: string }
  | { name: 'schedule' }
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

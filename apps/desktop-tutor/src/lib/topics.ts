import type { Topic, TopicChapter, TopicSubject } from '@mentor/curriculum-engine/topic-types';
import { readStored, writeStored } from './storage';

// Every chapter file of the Topics library (checked by the curriculum-engine tests).
// Only the Topics page imports this, and that page is loaded on demand.
const modules = import.meta.glob<{ default: TopicChapter }>('../../../../packages/curriculum-engine/topics/*/*.json', { eager: true });

export const SUBJECTS: { id: TopicSubject; title: string; short: string; tagline: string; color: string }[] = [
  { id: 'html', title: 'HTML', short: 'HTML', tagline: 'The structure: headings, text, links, images, forms.', color: '#ff7a45' },
  { id: 'css', title: 'CSS', short: 'CSS', tagline: 'The style: colours, layout, animation, responsive design.', color: '#3d8bfd' },
  { id: 'js', title: 'JavaScript', short: 'JS', tagline: 'The behaviour: logic, data, events, talking to servers.', color: '#f5b800' },
];

export const chapters: TopicChapter[] = Object.values(modules)
  .map((m) => m.default)
  .filter((c) => c && Array.isArray(c.topics) && c.topics.length > 0)
  .sort((a, b) => SUBJECTS.findIndex((s) => s.id === a.subject) - SUBJECTS.findIndex((s) => s.id === b.subject) || a.order - b.order);

export interface TopicRef {
  topic: Topic;
  chapter: TopicChapter;
  /** Position in the whole library, for previous/next. */
  index: number;
}

export const allTopics: TopicRef[] = chapters.flatMap((chapter) => chapter.topics.map((topic) => ({ topic, chapter, index: 0 })));
allTopics.forEach((r, i) => (r.index = i));

const byId = new Map(allTopics.map((r) => [r.topic.id, r]));
export const topicRef = (id: string) => byId.get(id);
export const chaptersOf = (subject: TopicSubject) => chapters.filter((c) => c.subject === subject);
export const topicsOf = (subject: TopicSubject) => allTopics.filter((r) => r.chapter.subject === subject);
export const topicsForDay = (day: number) => allTopics.filter((r) => r.topic.day === day);

/** Simple, forgiving search over titles, syllabus names and intros. */
export function searchTopics(query: string): TopicRef[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const scored = allTopics.map((r) => {
    const title = r.topic.title.toLowerCase();
    const covers = r.topic.covers.join(' ').toLowerCase();
    const body = `${r.chapter.title} ${r.topic.intro}`.toLowerCase();
    let score = 0;
    for (const w of words) {
      if (title.includes(w)) score += 5;
      else if (covers.includes(w)) score += 3;
      else if (body.includes(w)) score += 1;
      else return { r, score: 0 };
    }
    return { r, score };
  });
  return scored.filter((s) => s.score > 0).sort((a, b) => b.score - a.score).slice(0, 30).map((s) => s.r);
}

// ---------------------------------------------------------------- progress
const LEARNED = 'mentor.topics.learned';
export const learnedTopics = () => new Set(readStored<string[]>(LEARNED, []));
export function setLearned(id: string, learned: boolean) {
  const set = learnedTopics();
  if (learned) set.add(id);
  else set.delete(id);
  writeStored(LEARNED, [...set]);
}

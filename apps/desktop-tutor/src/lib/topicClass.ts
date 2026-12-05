/**
 * Every library topic is taught as a real class: Drona at the board, speaking
 * like a teacher, one board per idea (picture, live example, mistakes, table…),
 * asking questions as it goes, and recapping the previous class at the start.
 */
import type { LectureSlide, Lesson, PracticeQuestion } from '@mentor/curriculum-engine/types';
import type { Topic, TopicSection } from '@mentor/curriculum-engine/topic-types';
import { SUBJECTS, allTopics, topicRef, type TopicRef } from './topics';

export const topicLessonId = (topicId: string) => `topic-${topicId}`;
export const topicIdOf = (lessonId: string) => (lessonId.startsWith('topic-') ? lessonId.slice(6) : null);

/** What Drona says: no backticks; tags read as words ("the nav tag"). */
const say = (text: string) =>
  text
    .replace(/`<\/?([a-z0-9-]+)[^`>]*>`/gi, 'the $1 tag')
    .replace(/<\/?([a-z0-9-]+)[^>]*>/gi, '$1')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();
/** One sentence (so a board's step lines up with what's being said). */
const oneSentence = (text: string) => say(text).replace(/([.!?])\s+(?=\S)/g, (_m, p: string) => (p === '.' ? ', ' : `${p} `)).replace(/[.!?]?$/, '.');
const plain = (text: string) => text.replace(/`/g, '');

/** Shows console output inside the board's browser frame (the board has no dev tools). */
const BOARD_CONSOLE = `<script>(function(){var box;function out(level,args){try{if(!box){box=document.createElement('pre');box.style.cssText='margin:12px 0 0;padding:10px 12px;border-radius:10px;background:#1e1e1e;color:#d4d4d4;font:13px/1.5 Consolas,monospace;white-space:pre-wrap';(document.body||document.documentElement).appendChild(box)}var t=Array.prototype.map.call(args,function(v){try{return typeof v==='string'?v:JSON.stringify(v)}catch(e){return String(v)}}).join(' ');var line=document.createElement('div');line.textContent='› '+t;if(level==='error')line.style.color='#f48771';if(level==='warn')line.style.color='#e5c07b';box.appendChild(line)}catch(e){}}['log','info','warn','error'].forEach(function(l){var o=console[l];console[l]=function(){out(l,arguments);return o&&o.apply(console,arguments)}});addEventListener('error',function(e){out('error',['Error: '+e.message])})})();</script>`;

function previewOf(s: { html?: string; css?: string; js?: string }): string {
  const head = `<meta charset="utf-8"><style>body{margin:0;padding:14px;font:16px/1.5 system-ui,sans-serif;color:#1c1830;background:#fff}</style>${s.js ? BOARD_CONSOLE : ''}${s.css ? `<style>${s.css}</style>` : ''}`;
  const script = s.js ? `<script>\n${s.js.replace(/<\/script>/gi, '<\\/script>')}\n</script>` : '';
  const html = s.html ?? '';
  if (/<html[\s>]/i.test(html)) {
    const withHead = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : html.replace(/<html[^>]*>/i, (m) => `${m}<head>${head}</head>`);
    return /<\/body>/i.test(withHead) ? withHead.replace(/<\/body>/i, `${script}</body>`) : withHead + script;
  }
  return `<!doctype html><html><head>${head}</head><body>${html}${script}</body></html>`;
}

function slidesForSection(s: TopicSection, i: number, subject: 'html' | 'css' | 'js'): LectureSlide[] {
  const id = `s${i}`;
  switch (s.kind) {
    case 'text': {
      const items = s.body
        .split(/\n\s*\n/)
        .map((p) => plain(p.trim()))
        .filter(Boolean);
      return [{ id, gesture: 'point', say: say(s.body), board: { kind: 'bullets', heading: s.heading, items } }];
    }
    case 'example': {
      const parts = (['html', 'css', 'js'] as const).filter((l) => s[l]);
      // Show the file this subject is about (the CSS in a CSS class), so the board stays readable;
      // the result on the right still uses every file.
      const shown = parts.includes(subject) ? subject : parts[0] ?? 'html';
      const code = s[shown]!.trim();
      // Notes are written against the example's first file.
      const notes = shown === parts[0] ? (s.notes ?? []).map((n) => ({ line: n.line, text: plain(n.text) })) : [];
      const spoken = notes.length
        ? [...notes.map((n, k) => (k === 0 ? `Look at this example, line ${n.line}: ${oneSentence(n.text)}` : `Line ${n.line}: ${oneSentence(n.text)}`)), s.explain ? say(s.explain) : 'And on the right is exactly what the browser shows.']
        : [`Look at this example. The code is on the left, and on the right is exactly what the browser shows.`, s.explain ? say(s.explain) : ''];
      return [{ id, gesture: 'point', say: spoken.filter(Boolean).join(' '), board: { kind: 'live', heading: s.heading, language: shown, code, preview: previewOf(s), notes: notes.length ? notes : undefined } }];
    }
    case 'visual':
      return [{ id, gesture: 'point', say: `Let me show you a picture. ${say(s.caption ?? s.heading)}`, board: { kind: 'visual', heading: s.heading, html: s.html, css: s.css, caption: s.caption && plain(s.caption), height: s.height } }];
    case 'table': {
      const rows = s.rows.slice(0, 7);
      const read = rows.slice(0, 4).map((r) => oneSentence(`${r[0]}: ${r.slice(1).join(', ')}`));
      return [{ id, gesture: 'point', say: [`Here is a quick summary.`, ...read].join(' '), board: { kind: 'table', heading: s.heading, columns: s.columns, rows } }];
    }
    case 'compare':
      return [
        {
          id,
          gesture: 'point',
          say: `${say(s.heading)}. On the left, ${say(s.left.label)}. ${say(s.left.note)} On the right, ${say(s.right.label)}. ${say(s.right.note)}`,
          board: { kind: 'compare', heading: s.heading, left: { label: s.left.label, code: s.left.code, caption: plain(s.left.note) }, right: { label: s.right.label, code: s.right.code, caption: plain(s.right.note) } },
        },
      ];
    case 'steps':
      return [
        {
          id,
          gesture: 'point',
          say: s.items.map((it) => oneSentence(`${it.label}${it.detail ? `: ${it.detail}` : ''}`)).join(' '),
          board: { kind: 'steps', heading: s.heading, items: s.items.map((it) => ({ label: plain(it.label), detail: it.detail && plain(it.detail) })) },
        },
      ];
    case 'note': {
      const head = s.tone === 'tip' ? 'Pro tip' : s.tone === 'warn' ? 'Careful here' : 'Fun fact';
      const icon = s.tone === 'tip' ? '💡' : s.tone === 'warn' ? '⚠️' : '😄';
      return [{ id, say: `${head}. ${say(s.text)}`, board: { kind: 'analogy', heading: head, items: [{ icon, title: head, text: plain(s.text) }] } }];
    }
  }
}

/** The class for one topic, ready for the classroom. */
export function topicLesson(r: TopicRef): Lesson {
  const t: Topic = r.topic;
  const subject = SUBJECTS.find((s) => s.id === r.chapter.subject)!;
  const lecture: LectureSlide[] = [
    { id: 'intro', gesture: 'wave', say: `Hello! In this class we learn ${say(t.title)}. ${say(t.intro)}`, board: { kind: 'title', heading: t.title, sub: `${subject.title} · ${r.chapter.title}` } },
    {
      id: 'analogy',
      say: `Let me give you a picture to keep in your head. ${say(t.analogy.title)}. ${say(t.analogy.text)}`,
      board: { kind: 'analogy', heading: 'Think of it like this', items: [{ icon: t.analogy.icon, title: t.analogy.title, text: plain(t.analogy.text) }] },
    },
    ...t.sections.flatMap((sec, i) => slidesForSection(sec, i, r.chapter.subject)),
    ...t.mistakes.map<LectureSlide>((m, i) => ({
      id: `mistake${i}`,
      gesture: 'point',
      say: `${i === 0 ? 'Now, a mistake almost everyone makes.' : 'And another classic one.'} On the left is the mistake, on the right the fix. ${say(m.why)}`,
      board: { kind: 'compare', heading: i === 0 ? 'The classic mistake' : 'Another one to avoid', left: { label: "✗ Don't", code: m.wrong, caption: 'This trips people up' }, right: { label: '✓ Do', code: m.right, caption: plain(m.why) } },
    })),
    { id: 'remember', gesture: 'celebrate', say: `If you remember one thing from this class, remember this. ${say(t.remember)}`, board: { kind: 'bullets', heading: 'Remember this', items: [plain(t.remember)] } },
    ...t.quiz.slice(1).map<LectureSlide>((q, i) => ({
      id: `quiz${i}`,
      gesture: 'point',
      say: `${i === 0 ? 'Now your turn. Quick question.' : 'One more.'} ${say(q.question)}`,
      board: { kind: 'quiz', heading: i === 0 ? 'Your turn!' : 'One more!', question: plain(q.question), options: q.options, answer: q.answer, explain: plain(q.explain) },
    })),
  ];
  const practice: PracticeQuestion[] = [];
  const asQ = (q: Topic['quiz'][number], n: number, ask: 'recap' | 'during'): PracticeQuestion => ({ id: `q${n}`, question: q.question, code: q.code, options: q.options, answer: q.answer, explain: q.explain, level: 'easy', ask });
  // The first question comes mid-class; the last one opens the next class as a recap.
  if (t.quiz[0]) practice.push(asQ(t.quiz[0], 0, 'during'));
  if (t.quiz.length > 1) practice.push(asQ(t.quiz[t.quiz.length - 1]!, t.quiz.length - 1, 'recap'));
  return {
    id: topicLessonId(t.id),
    track: `topics-${r.chapter.subject}`,
    day: r.index + 1,
    title: t.title,
    summary: t.intro,
    durationMinutes: t.minutes,
    lecture,
    steps: [],
    practice,
  };
}

export function topicClass(topicId: string) {
  const r = topicRef(topicId);
  if (!r) return null;
  const prev = allTopics[r.index - 1];
  const next = allTopics[r.index + 1];
  return {
    ref: r,
    lesson: topicLesson(r),
    // Only recap within the same subject: a JS class shouldn't quiz you on the last CSS topic.
    previous: prev && prev.chapter.subject === r.chapter.subject ? topicLesson(prev) : undefined,
    next,
  };
}

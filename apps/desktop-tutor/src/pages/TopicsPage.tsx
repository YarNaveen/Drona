import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  GraduationCap,
  Lightbulb,
  ListTree,
  Pause,
  Play,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import type { Topic, TopicQuestion, TopicSection, TopicSubject } from '@mentor/curriculum-engine/topic-types';
import { MentorBot, type Mood } from '../components/MentorBot';
import { CodeBlock, type CodeLang } from '../components/topics/CodeBlock';
import { LiveFrame } from '../components/topics/LiveFrame';
import { Playground } from '../components/topics/Playground';
import { lessons } from '../lessons';
import { navigate } from '../lib/router';
import { prefetch, speak, splitSentences, type SpeakHandle } from '../lib/speech';
import { useStoreVersion } from '../lib/storage';
import { playChime } from '../lib/chime';
import {
  SUBJECTS,
  allTopics,
  chaptersOf,
  learnedTopics,
  searchTopics,
  setLearned,
  topicRef,
  topicsForDay,
  topicsOf,
  type TopicRef,
} from '../lib/topics';
import '../styles/topics.css';

const LEVEL_LABEL = { beginner: 'Beginner', intermediate: 'Intermediate', advanced: 'Advanced' } as const;

/** `code` in backticks becomes <code>; blank lines split paragraphs. */
function rich(text: string): ReactNode {
  return text.split(/(`[^`]+`)/g).map((part, i) =>
    part.startsWith('`') && part.endsWith('`') && part.length > 2 ? <code key={i}>{part.slice(1, -1)}</code> : <Fragment key={i}>{part}</Fragment>,
  );
}
const paragraphs = (text: string) => text.split(/\n\s*\n/).map((p, i) => <p key={i}>{rich(p)}</p>);

function guessLang(code: string, subject: TopicSubject): CodeLang {
  const t = code.trim();
  if (t.startsWith('<')) return 'html';
  if (subject === 'js') return 'js';
  if (subject === 'css') return /[{:;]/.test(t) ? 'css' : 'html';
  return /^[.#a-z*][^{]*\{/i.test(t) ? 'css' : 'html';
}

/** Text as Drona should say it: no backticks, tags read as words. */
const spoken = (text: string) =>
  text
    .replace(/`<\/?([a-z0-9-]+)[^`]*>`/gi, '$1')
    .replace(/<\/?([a-z0-9-]+)[^>]*>/gi, '$1')
    .replace(/`/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// ====================================================================== page

export default function TopicsPage({ topicId, section }: { topicId?: string; section?: string }) {
  useStoreVersion();
  const ref = topicId ? topicRef(topicId) : undefined;
  const sectionSubject = SUBJECTS.find((s) => s.id === section)?.id;
  const [subject, setSubject] = useState<TopicSubject>(ref?.chapter.subject ?? sectionSubject ?? 'html');
  const [query, setQuery] = useState('');
  const [drawer, setDrawer] = useState(false);
  const learned = learnedTopics();

  useEffect(() => {
    if (ref) setSubject(ref.chapter.subject);
    else if (sectionSubject) setSubject(sectionSubject);
    setDrawer(false);
  }, [ref?.topic.id, sectionSubject]); // eslint-disable-line react-hooks/exhaustive-deps

  const day = /^day-(\d+)$/.exec(section ?? '')?.[1];

  return (
    <div className="page topics">
      <aside className={`tp-side ${drawer ? 'open' : ''}`} aria-label="All topics">
        <div className="tp-side-head">
          <div className="tp-subjects" role="tablist">
            {SUBJECTS.map((s) => (
              <button key={s.id} role="tab" aria-selected={subject === s.id} className={subject === s.id ? 'on' : ''} onClick={() => setSubject(s.id)} style={{ ['--c' as string]: s.color }}>
                {s.short}
              </button>
            ))}
            <button className="tp-close" onClick={() => setDrawer(false)} aria-label="Close topics">
              <X size={18} />
            </button>
          </div>
          <label className="tp-search">
            <Search size={15} />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search every topic…" aria-label="Search topics" />
            {query && (
              <button onClick={() => setQuery('')} aria-label="Clear search">
                <X size={14} />
              </button>
            )}
          </label>
        </div>
        <SideTree subject={subject} query={query} currentId={ref?.topic.id} learned={learned} />
      </aside>
      {drawer && <div className="tp-backdrop" onClick={() => setDrawer(false)} />}

      <main className="tp-main">
        <button className="tp-drawer-btn" onClick={() => setDrawer(true)}>
          <ListTree size={16} /> All {SUBJECTS.find((s) => s.id === subject)?.title} topics
        </button>
        {ref ? <TopicReader key={ref.topic.id} r={ref} learned={learned.has(ref.topic.id)} focus={section} /> : <TopicsHome subject={subject} onSubject={setSubject} learned={learned} day={day ? Number(day) : undefined} />}
      </main>
    </div>
  );
}

// ====================================================================== sidebar

function SideTree({ subject, query, currentId, learned }: { subject: TopicSubject; query: string; currentId?: string; learned: Set<string> }) {
  const results = useMemo(() => (query.trim() ? searchTopics(query) : null), [query]);
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [currentId, subject]);

  if (results)
    return (
      <nav className="tp-tree">
        <div className="tp-tree-label">{results.length ? `${results.length} matching topics` : 'No topics match'}</div>
        {results.map((r) => (
          <TopicLink key={r.topic.id} r={r} on={r.topic.id === currentId} done={learned.has(r.topic.id)} showSubject />
        ))}
      </nav>
    );

  const chs = chaptersOf(subject);
  return (
    <nav className="tp-tree">
      <button className="tp-tree-home" onClick={() => navigate(`/topics#${subject}`)}>
        <BookOpen size={15} /> {SUBJECTS.find((s) => s.id === subject)?.title} home
      </button>
      {chs.length === 0 && <div className="tp-tree-label">Topics are being written…</div>}
      {chs.map((c) => (
        <Chapter key={c.id} title={c.title} open={c.topics.some((t) => t.id === currentId)} done={c.topics.filter((t) => learned.has(t.id)).length} total={c.topics.length}>
          {c.topics.map((t) => (
            <TopicLink key={t.id} r={topicRef(t.id)!} on={t.id === currentId} done={learned.has(t.id)} btnRef={t.id === currentId ? current : undefined} />
          ))}
        </Chapter>
      ))}
    </nav>
  );
}

function Chapter({ title, open: startOpen, done, total, children }: { title: string; open: boolean; done: number; total: number; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  useEffect(() => {
    if (startOpen) setOpen(true);
  }, [startOpen]);
  return (
    <div className={`tp-chapter ${open ? 'open' : ''}`}>
      <button className="tp-chapter-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        {open ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        <span>{title}</span>
        <small className={done === total ? 'all' : ''}>
          {done}/{total}
        </small>
      </button>
      {open && <div className="tp-chapter-body">{children}</div>}
    </div>
  );
}

function TopicLink({ r, on, done, showSubject, btnRef }: { r: TopicRef; on: boolean; done: boolean; showSubject?: boolean; btnRef?: React.Ref<HTMLButtonElement> }) {
  return (
    <button ref={btnRef} className={`tp-link ${on ? 'on' : ''} ${done ? 'done' : ''}`} onClick={() => navigate(`/class/topic-${r.topic.id}`)}>
      <span className="tp-check">{done ? <Check size={12} /> : null}</span>
      <span className="tp-link-title">
        {showSubject && <em>{SUBJECTS.find((s) => s.id === r.chapter.subject)?.short} · </em>}
        {r.topic.title}
      </span>
    </button>
  );
}

// ====================================================================== home

function TopicsHome({ subject, onSubject, learned, day }: { subject: TopicSubject; onSubject: (s: TopicSubject) => void; learned: Set<string>; day?: number }) {
  const total = allTopics.length;
  const next = allTopics.find((r) => r.chapter.subject === subject && !learned.has(r.topic.id));
  const dayTopics = day ? topicsForDay(day) : [];
  const info = SUBJECTS.find((s) => s.id === subject)!;
  return (
    <div className="tp-home">
      <header className="tp-hero">
        <div>
          <span className="eyebrow">Every topic is a class</span>
          <h1>All of HTML, CSS and JavaScript, taught by Drona in class</h1>
          <p>
            From your first tag to async code, nothing skipped. Pick any topic and Drona teaches it at the board: a picture that makes it click, live examples, the classic
            mistakes, and questions as you go. After class, the notes and a try-it editor are waiting for you.
          </p>
          {next && (
            <button className="btn" onClick={() => navigate(`/class/topic-${next.topic.id}`)}>
              <Play size={16} /> {learned.size ? 'Continue' : 'Start'} class: {next.topic.title}
            </button>
          )}
        </div>
        <div className="tp-hero-stats">
          <div>
            <strong>{total}</strong>
            <span>topics</span>
          </div>
          <div>
            <strong>{learned.size}</strong>
            <span>learned</span>
          </div>
          <div>
            <strong>{total ? Math.round((learned.size / total) * 100) : 0}%</strong>
            <span>complete</span>
          </div>
        </div>
      </header>

      {day && (
        <section className="tp-day">
          <h2>
            <GraduationCap size={19} /> Topics from Day {day}
          </h2>
          {dayTopics.length ? (
            <div className="tp-chips">
              {dayTopics.map((r) => (
                <button key={r.topic.id} className={learned.has(r.topic.id) ? 'done' : ''} onClick={() => navigate(`/class/topic-${r.topic.id}`)}>
                  {learned.has(r.topic.id) && <Check size={13} />} {r.topic.title}
                </button>
              ))}
            </div>
          ) : (
            <p className="muted">No library topics are linked to this day yet.</p>
          )}
        </section>
      )}

      <div className="tp-subject-cards">
        {SUBJECTS.map((s) => {
          const list = topicsOf(s.id);
          const done = list.filter((r) => learned.has(r.topic.id)).length;
          return (
            <button key={s.id} className={`tp-subject ${subject === s.id ? 'on' : ''}`} style={{ ['--c' as string]: s.color }} onClick={() => onSubject(s.id)}>
              <span className="tp-subject-badge">{s.short}</span>
              <strong>{s.title}</strong>
              <span>{s.tagline}</span>
              <span className="tp-subject-meta">
                {chaptersOf(s.id).length} chapters · {list.length} topics · {done} learned
              </span>
              <span className="tp-bar">
                <span style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }} />
              </span>
            </button>
          );
        })}
      </div>

      <h2 className="tp-syllabus-title">The full {info.title} syllabus</h2>
      <div className="tp-syllabus">
        {chaptersOf(subject).map((c) => (
          <section key={c.id} className="tp-syl-chapter">
            <h3>{c.title}</h3>
            <p>{c.blurb}</p>
            <ul>
              {c.topics.map((t) => (
                <li key={t.id}>
                  <button className={learned.has(t.id) ? 'done' : ''} onClick={() => navigate(`/class/topic-${t.id}`)} title="Start this class">
                    <span className="tp-check">{learned.has(t.id) ? <Check size={11} /> : null}</span>
                    {t.title}
                    {t.day && <em className="tp-daytag">Day {t.day}</em>}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {chaptersOf(subject).length === 0 && <p className="muted">These topics are being written right now.</p>}
      </div>
    </div>
  );
}

// ====================================================================== reader

interface Segment {
  id: string;
  text: string;
}

/** What Drona says, in teaching order, tied to the block it's about. */
function lessonScript(t: Topic): Segment[] {
  const seg: Segment[] = [{ id: 'intro', text: t.intro }];
  seg.push({ id: 'analogy', text: `Think of it like this. ${t.analogy.title}. ${t.analogy.text}` });
  t.sections.forEach((s, i) => {
    const id = `s${i}`;
    switch (s.kind) {
      case 'text':
        seg.push({ id, text: `${s.heading}. ${s.body}` });
        break;
      case 'example':
        seg.push({ id, text: `Look at this example: ${s.heading}. ${s.explain ?? 'The code is on the left, and on the right is exactly what the browser shows.'}` });
        break;
      case 'visual':
        seg.push({ id, text: `Here's a picture of it. ${s.heading}. ${s.caption ?? ''}` });
        break;
      case 'table':
        seg.push({ id, text: `This table sums up ${s.heading.replace(/^the /i, 'the ')}. Keep it handy.` });
        break;
      case 'compare':
        seg.push({ id, text: `${s.heading}. On the left, ${s.left.label}: ${s.left.note} On the right, ${s.right.label}: ${s.right.note}` });
        break;
      case 'steps':
        seg.push({ id, text: `${s.heading}. ${s.items.map((it, n) => `Step ${n + 1}: ${it.label}. ${it.detail ?? ''}`).join(' ')}` });
        break;
      case 'note':
        seg.push({ id, text: `${s.tone === 'tip' ? 'Pro tip.' : s.tone === 'warn' ? 'Careful here.' : 'Fun fact.'} ${s.text}` });
        break;
    }
  });
  if (t.mistakes[0]) seg.push({ id: 'mistakes', text: `Now, the mistakes almost everyone makes. ${t.mistakes.map((m) => m.why).join(' ')}` });
  seg.push({ id: 'try', text: `Your turn. ${t.tryIt.task} Change the code and watch the result update.` });
  seg.push({ id: 'remember', text: `If you remember one thing, remember this: ${t.remember}` });
  if (t.quiz[0]) seg.push({ id: 'quiz', text: `Now a quick question for you. ${t.quiz[0].question} Pick your answer below.` });
  return seg.map((s) => ({ ...s, text: spoken(s.text) }));
}

function TopicReader({ r, learned, focus }: { r: TopicRef; learned: boolean; focus?: string }) {
  const t = r.topic;
  const top = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<string | null>(null);
  const [talking, setTalking] = useState(false);
  const [mood, setMood] = useState<Mood | null>(null);
  const [celebrate, setCelebrate] = useState(0);
  const handle = useRef<SpeakHandle | null>(null);
  const stopped = useRef(false);
  const prev = allTopics[r.index - 1];
  const next = allTopics[r.index + 1];
  // Topic days refer to the 30-day Zero to Web Developer course.
  const lesson = t.day ? lessons.find((l) => l.track === 'web-fundamentals' && l.day === t.day) : undefined;

  useEffect(() => {
    if (focus === 'try') setTimeout(() => document.getElementById('tp-try')?.scrollIntoView({ block: 'start' }), 300);
    else top.current?.scrollIntoView({ block: 'start' });
    return () => {
      stopped.current = true;
      handle.current?.cancel();
    };
  }, []);

  const stop = () => {
    stopped.current = true;
    handle.current?.cancel();
    setTalking(false);
    setActive(null);
  };

  const listen = () => {
    if (talking) return stop();
    stopped.current = false;
    setTalking(true);
    const script = lessonScript(t);
    const queue = script.flatMap((s) => splitSentences(s.text).map((sentence) => ({ id: s.id, sentence })));
    let i = 0;
    const step = () => {
      if (stopped.current) return;
      const item = queue[i++];
      if (!item) {
        setTalking(false);
        setActive(null);
        return;
      }
      setActive((cur) => {
        if (cur !== item.id) document.getElementById(`tp-${item.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return item.id;
      });
      // Prepare the next lines while this one plays, so Drona never pauses to think.
      for (const ahead of queue.slice(i, i + 2)) prefetch(ahead.sentence);
      handle.current = speak(item.sentence, { muted: false, onEnd: step });
    };
    step();
  };

  const onAnswer = (right: boolean, allRight: boolean) => {
    setMood({ expression: right ? 'happy' : 'sad', key: Date.now(), seconds: 2.5 });
    if (allRight) {
      setCelebrate((c) => c + 1);
      playChime();
      if (!learned) setLearned(t.id, true);
    }
  };

  const cls = (id: string) => `tp-block ${active === id ? 'speaking' : ''}`;

  return (
    <article className="tp-reader" ref={top}>
      <nav className="tp-crumbs">
        <button onClick={() => navigate(`/topics#${r.chapter.subject}`)}>{SUBJECTS.find((s) => s.id === r.chapter.subject)?.title}</button>
        <ChevronRight size={14} />
        <span>{r.chapter.title}</span>
      </nav>
      <header className="tp-head">
        <h1>
          <small className="tp-notes-tag">Class notes</small>
          {t.title}
        </h1>
        <div className="tp-meta">
          <span className={`chip lvl-${t.level}`}>{LEVEL_LABEL[t.level]}</span>
          <span className="chip">
            <Clock size={13} /> {t.minutes} min
          </span>
          {lesson && (
            <button className="chip link" onClick={() => navigate(`/class/${lesson.id}`)}>
              <GraduationCap size={13} /> Taught in class on Day {t.day}
            </button>
          )}
          {learned && (
            <span className="chip ok">
              <CheckCircle2 size={13} /> Learned
            </span>
          )}
        </div>
      </header>

      <section id="tp-intro" className={`tp-teacher ${active === 'intro' ? 'speaking' : ''}`}>
        <div className="tp-bot">
          <MentorBot talking={talking} mood={mood} celebrateKey={celebrate || undefined} label="Drona, your teacher" />
        </div>
        <div className="tp-bubble">
          <p className="tp-intro">{rich(t.intro)}</p>
          <div className="tp-actions">
            <button className="btn" onClick={() => navigate(`/class/topic-${t.id}`)}>
              <Play size={16} /> {learned ? 'Attend the class again' : 'Attend the class'}
            </button>
            <button className="btn btn-quiet" onClick={listen}>
              {talking ? <Pause size={16} /> : <Volume2 size={16} />} {talking ? 'Stop' : 'Read these notes to me'}
            </button>
            <button className="btn btn-quiet" onClick={() => setLearned(t.id, !learned)}>
              {learned ? <CheckCircle2 size={16} /> : <Check size={16} />} {learned ? 'Learned' : 'Mark as learned'}
            </button>
          </div>
        </div>
      </section>

      <section id="tp-analogy" className={`${cls('analogy')} tp-analogy`}>
        <span className="tp-analogy-icon" aria-hidden>
          {t.analogy.icon}
        </span>
        <div>
          <small>Think of it like…</small>
          <h3>{t.analogy.title}</h3>
          <p>{rich(t.analogy.text)}</p>
        </div>
      </section>

      {t.sections.map((s, i) => (
        <section key={i} id={`tp-s${i}`} className={cls(`s${i}`)}>
          <SectionView s={s} subject={r.chapter.subject} />
        </section>
      ))}

      {t.mistakes.length > 0 && (
        <section id="tp-mistakes" className={cls('mistakes')}>
          <h2 className="tp-h2">
            <span className="tp-h2-icon warn">!</span> Mistakes almost everyone makes
          </h2>
          {t.mistakes.map((m, i) => (
            <div key={i} className="tp-mistake">
              <div className="tp-mistake-pair">
                <CodeBlock code={m.wrong} lang={guessLang(m.wrong, r.chapter.subject)} title="✗ Don't" tone="wrong" />
                <CodeBlock code={m.right} lang={guessLang(m.right, r.chapter.subject)} title="✓ Do" tone="right" />
              </div>
              <p className="tp-why">
                <Lightbulb size={15} /> {rich(m.why)}
              </p>
            </div>
          ))}
        </section>
      )}

      <section id="tp-try" className={cls('try')}>
        <h2 className="tp-h2">
          <span className="tp-h2-icon">✍️</span> Try it yourself
        </h2>
        <Playground id={t.id} starter={{ html: t.tryIt.html, css: t.tryIt.css, js: t.tryIt.js }} task={t.tryIt.task} />
      </section>

      <section id="tp-remember" className={`${cls('remember')} tp-remember`}>
        <Sparkles size={18} />
        <div>
          <small>Remember</small>
          <p>{rich(t.remember)}</p>
        </div>
      </section>

      <section id="tp-quiz" className={cls('quiz')}>
        <h2 className="tp-h2">
          <span className="tp-h2-icon">🎯</span> Quick check
        </h2>
        <Quiz key={t.id} questions={t.quiz} onAnswer={onAnswer} />
      </section>

      {t.related && t.related.length > 0 && (
        <section className="tp-related">
          <h3>Read next</h3>
          <div className="tp-chips">
            {t.related.map((id) => {
              const rr = topicRef(id);
              return rr ? (
                <button key={id} onClick={() => navigate(`/topics/${id}`)}>
                  {rr.topic.title}
                </button>
              ) : null;
            })}
          </div>
        </section>
      )}

      <nav className="tp-pager">
        {prev ? (
          <button onClick={() => navigate(`/topics/${prev.topic.id}`)}>
            <ArrowLeft size={16} />
            <span>
              <small>Previous</small>
              {prev.topic.title}
            </span>
          </button>
        ) : (
          <span />
        )}
        {next && (
          <button className="next" onClick={() => navigate(`/topics/${next.topic.id}`)}>
            <span>
              <small>Next</small>
              {next.topic.title}
            </span>
            <ArrowRight size={16} />
          </button>
        )}
      </nav>
    </article>
  );
}

// ====================================================================== sections

function SectionView({ s, subject }: { s: TopicSection; subject: TopicSubject }) {
  switch (s.kind) {
    case 'text':
      return (
        <>
          <h2 className="tp-h2">{s.heading}</h2>
          <div className="tp-text">{paragraphs(s.body)}</div>
        </>
      );
    case 'example':
      return <ExampleView s={s} />;
    case 'visual':
      return (
        <>
          <h2 className="tp-h2">
            <span className="tp-h2-icon">👀</span> {s.heading}
          </h2>
          <figure className="tp-visual">
            <LiveFrame title={s.heading} html={s.html} css={s.css} height={s.height ?? 220} bare />
            {s.caption && <figcaption>{rich(s.caption)}</figcaption>}
          </figure>
        </>
      );
    case 'table':
      return (
        <>
          <h2 className="tp-h2">{s.heading}</h2>
          <div className="tp-table-wrap">
            <table className="tp-table">
              <thead>
                <tr>
                  {s.columns.map((c) => (
                    <th key={c}>{c}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {s.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((cell, j) => (
                      <td key={j}>{j === 0 ? <code>{cell}</code> : rich(cell)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      );
    case 'compare':
      return (
        <>
          <h2 className="tp-h2">{s.heading}</h2>
          <div className="tp-compare">
            {[s.left, s.right].map((side, i) => (
              <div key={i} className={`tp-compare-side ${i ? 'right' : 'left'}`}>
                <div className="tp-compare-label">{side.label}</div>
                <CodeBlock code={side.code} lang={guessLang(side.code, subject)} />
                <p>{rich(side.note)}</p>
              </div>
            ))}
          </div>
        </>
      );
    case 'steps':
      return (
        <>
          <h2 className="tp-h2">{s.heading}</h2>
          <ol className="tp-steps">
            {s.items.map((it, i) => (
              <li key={i}>
                <span className="tp-step-n">{i + 1}</span>
                <div>
                  <strong>{rich(it.label)}</strong>
                  {it.detail && <p>{rich(it.detail)}</p>}
                </div>
              </li>
            ))}
          </ol>
        </>
      );
    case 'note':
      return (
        <div className={`tp-note ${s.tone}`}>
          <span aria-hidden>{s.tone === 'tip' ? '💡' : s.tone === 'warn' ? '⚠️' : '😄'}</span>
          <p>
            <b>{s.tone === 'tip' ? 'Pro tip' : s.tone === 'warn' ? 'Careful' : 'Fun fact'}:</b> {rich(s.text)}
          </p>
        </div>
      );
  }
}

function ExampleView({ s }: { s: Extract<TopicSection, { kind: 'example' }> }) {
  const parts = (['html', 'css', 'js'] as CodeLang[]).filter((l) => s[l]);
  const [tab, setTab] = useState<CodeLang>(parts[0]!);
  const first = parts[0];
  return (
    <>
      <h2 className="tp-h2">
        <span className="tp-h2-icon">🧪</span> {s.heading}
      </h2>
      <div className="tp-example">
        <div className="tp-example-code">
          {parts.length > 1 && (
            <div className="tp-ex-tabs" role="tablist">
              {parts.map((l) => (
                <button key={l} role="tab" aria-selected={tab === l} className={tab === l ? 'on' : ''} onClick={() => setTab(l)}>
                  {l === 'html' ? 'HTML' : l === 'css' ? 'CSS' : 'JavaScript'}
                </button>
              ))}
            </div>
          )}
          <CodeBlock code={s[tab]!} lang={tab} notes={tab === first ? s.notes : undefined} />
        </div>
        <div className="tp-example-result">
          <div className="tp-result-label">
            <span className="live-dot" /> What the browser shows
          </div>
          <LiveFrame title={`Result: ${s.heading}`} html={s.html} css={s.css} js={s.js} height={s.height} />
        </div>
      </div>
      {s.explain && <p className="tp-explain">{rich(s.explain)}</p>}
    </>
  );
}

// ====================================================================== quiz

function Quiz({ questions, onAnswer }: { questions: TopicQuestion[]; onAnswer: (right: boolean, allRight: boolean) => void }) {
  const [picked, setPicked] = useState<(number | null)[]>(() => questions.map(() => null));
  const latest = useRef(picked);
  const pick = (qi: number, oi: number) => {
    if (latest.current[qi] !== null) return;
    const next = latest.current.map((p, i) => (i === qi ? oi : p));
    latest.current = next;
    setPicked(next);
    onAnswer(oi === questions[qi]!.answer, next.every((p, i) => p === questions[i]!.answer));
  };
  const score = picked.filter((p, i) => p === questions[i]!.answer).length;
  const finished = picked.every((p) => p !== null);
  return (
    <div className="tp-quiz">
      {questions.map((q, qi) => {
        const p = picked[qi];
        return (
          <div key={qi} className="tp-q">
            <p className="tp-q-text">
              <b>{qi + 1}.</b> {rich(q.question)}
            </p>
            {q.code && <CodeBlock code={q.code} lang={guessLang(q.code, 'html')} />}
            <div className="tp-q-options">
              {q.options.map((o, oi) => {
                const state = p === null ? '' : oi === q.answer ? 'right' : oi === p ? 'wrong' : 'dim';
                return (
                  <button key={oi} className={state} onClick={() => pick(qi, oi)} disabled={p !== null}>
                    <span className="tp-q-letter">{state === 'right' ? '✓' : state === 'wrong' ? '✗' : 'ABCD'[oi]}</span>
                    <span>{rich(o)}</span>
                  </button>
                );
              })}
            </div>
            {p !== null && (
              <p className={`tp-q-explain ${p === q.answer ? 'right' : 'wrong'}`}>
                {p === q.answer ? 'Exactly! ' : 'Not quite. '}
                {rich(q.explain)}
              </p>
            )}
          </div>
        );
      })}
      {finished && (
        <div className={`tp-q-score ${score === questions.length ? 'all' : ''}`}>
          {score === questions.length ? '🎉 All correct! Marked as learned.' : `You got ${score} of ${questions.length}. Read the explanations, then try the next topic or come back later.`}
        </div>
      )}
    </div>
  );
}

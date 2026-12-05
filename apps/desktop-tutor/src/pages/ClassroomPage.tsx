import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Captions,
  CaptionsOff,
  ChevronLeft,
  ChevronRight,
  Code2,
  Hand,
  Loader2,
  MonitorCog,
  Pause,
  Play,
  RotateCcw,
  Send,
  Volume2,
  VolumeX,
  X,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import type { Board, LectureSlide, Lesson } from '@mentor/curriculum-engine/types';
import type { Expression } from '@mentor/mentor-bot';
import { courseForLesson, lessonForDay } from '../lib/courses';
import { playChime } from '../lib/chime';
import { askMentor, type Answer } from '../lib/localAi';
import { goBack, navigate, trackPath } from '../lib/router';
import { prefetch, speak, speechSupported, splitSentences } from '../lib/speech';
import { currentLang, useLanguage } from '../lib/voice/language';
import { translate } from '../lib/voice/translate';
import { useTranslatedSentences } from '../lib/voice/useTranslatedSentences';
import { LanguagePicker } from '../components/LanguagePicker';
import { useStoredState } from '../lib/storage';
import { BOARD_H, BOARD_W, BoardView } from '../components/classroom/BoardView';
import { AutoContinue } from '../components/classroom/AutoContinue';
import { createClassroomScene, type ClassroomScene, type ScreenRect } from '../components/classroom/classroomScene';

type Phase = 'arriving' | 'ready' | 'teaching' | 'question' | 'finished';

/** Lessons without a written lecture still get a class: one board per step. */
function slidesFor(lesson: Lesson): LectureSlide[] {
  if (lesson.lecture?.length) return lesson.lecture;
  return [
    { id: 'intro', gesture: 'wave', say: `Welcome to class! Today: ${lesson.title}. ${lesson.summary}`, board: { kind: 'title', heading: lesson.title, sub: lesson.summary } },
    ...lesson.steps.map<LectureSlide>((s) => ({
      id: s.stepId,
      gesture: 'point',
      say: `${s.title}. ${s.whyExplanation}`,
      board: s.expectedCode
        ? { kind: 'code', heading: s.whyTitle, language: s.file?.endsWith('.css') ? 'css' : 'html', code: s.expectedCode }
        : { kind: 'bullets', heading: s.whyTitle, items: [s.instruction] },
    })),
  ];
}

/** A question Drona asks the class: from the lesson's practice bank, or a quiz board. */
interface AskQuestion {
  id: string;
  question: string;
  code?: string;
  options: string[];
  answer: number;
  explain: string;
  ask?: 'recap' | 'during';
}
type ClassSlide = LectureSlide & { ask?: AskQuestion };

const practiceOf = (l?: Lesson): AskQuestion[] => l?.practice ?? [];
const speakable = (t: string) => t.replace(/`([^`]*)`/g, '$1');

function askSlide(q: AskQuestion, intro: string, recapHeading = 'Remember yesterday?'): ClassSlide {
  return {
    id: `ask-${q.id}`,
    gesture: 'point',
    say: `${intro} ${speakable(q.question)}`,
    board: { kind: 'quiz', heading: q.ask === 'recap' ? recapHeading : 'Quick check!', question: q.question, options: q.options, answer: q.answer, explain: q.explain },
    ask: q,
  };
}

/**
 * The lecture, plus the questions a good teacher asks: one about yesterday right after
 * the welcome, and a couple about today while teaching it.
 */
function classSlidesFor(lesson: Lesson, previous?: Lesson, topicMode = false): ClassSlide[] {
  const out: ClassSlide[] = [...slidesFor(lesson)];
  const recap = practiceOf(previous).find((q) => q.ask === 'recap');
  const during = practiceOf(lesson).filter((q) => q.ask === 'during').slice(0, 2);
  // Place "during" questions after the boards they test: around 45% and 75% of the lecture,
  // never right next to a quiz board.
  const spots = [0.45, 0.75].map((f) => Math.max(2, Math.round(out.length * f)));
  during.forEach((q, i) => {
    let at = Math.min(spots[i]! + i, out.length - 1);
    while (at < out.length - 1 && (out[at - 1]?.board.kind === 'quiz' || out[at]?.board.kind === 'quiz')) at++;
    out.splice(at, 0, askSlide(q, i === 0 ? 'Let me check you are with me.' : 'One more question for you.'));
  });
  if (recap && previous)
    out.splice(
      1,
      0,
      topicMode
        ? askSlide(recap, `Before we start, a quick question from our last class, ${previous.title}.`, 'Remember the last class?')
        : askSlide(recap, `Before we start, a quick question from Day ${previous.day}.`),
    );
  return out;
}

/** The question on a slide the student answers by clicking, if any. */
function questionOf(slide: ClassSlide): AskQuestion | null {
  if (slide.ask) return slide.ask;
  const b = slide.board;
  return b.kind === 'quiz' ? { id: slide.id, question: b.question, options: b.options, answer: b.answer, explain: b.explain } : null;
}

const RIGHT = ['Yes! Exactly right.', 'Correct! Well done.', 'You got it!', 'Perfect, that is the one.'];

function boardText(b: Board): string {
  switch (b.kind) {
    case 'title':
      return `${b.heading}. ${b.sub ?? ''}`;
    case 'bullets':
      return `${b.heading}: ${b.items.join('; ')}`;
    case 'code':
      return `${b.heading}:\n${b.code}`;
    case 'diagram':
      return `${b.heading}. ${b.caption ?? ''}`;
    case 'compare':
      return `${b.heading}. ${b.left.label}: ${b.left.code} / ${b.right.label}: ${b.right.code}`;
    case 'live':
      return `${b.heading}:
${b.code}`;
    case 'analogy':
      return `${b.heading}: ${b.items.map((i) => `${i.title}: ${i.text}`).join('; ')}. ${b.punchline ?? ''}`;
    case 'steps':
      return `${b.heading}: ${b.items.map((i) => i.label).join(' → ')}`;
    case 'visual':
      return `${b.heading}. ${b.caption ?? ''}`;
    case 'table':
      return `${b.heading}: ${b.rows.map((r) => r.join(' - ')).join('; ')}`;
    case 'quiz':
      return `${b.heading}: ${b.question} (${b.options.join(' / ')}) Answer: ${b.options[b.answer]}. ${b.explain}`;
  }
}

const SUGGESTED = ['Why do professionals do it this way?', 'Where would I use this on a real website?', 'What happens if I forget this?'];

/** A class for one library topic (instead of a course day). */
export interface TopicClassInfo {
  /** "HTML · HTML Tables" */
  kicker: string;
  /** The topic before it, for the recap question. */
  previous?: Lesson;
  next?: { title: string; go: () => void };
  /** Notes and the hands-on playground for this topic. */
  onTry: () => void;
  /** Called once when the class reaches its end. */
  onFinish?: () => void;
  exit: string;
}

export function ClassroomPage({ lesson, topic }: { lesson: Lesson; topic?: TopicClassInfo }) {
  const course = topic ? undefined : courseForLesson(lesson.id);
  const previous = useMemo(
    () => (topic ? topic.previous : course && lesson.day > 1 ? lessonForDay(course, lesson.day - 1) : undefined),
    [topic, course, lesson.day],
  );
  const slides = useMemo(() => classSlidesFor(lesson, previous, !!topic), [lesson, previous, topic]);
  // Questions: what the student picked, and Drona's spoken reaction.
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [waiting, setWaiting] = useState(false);
  const [reaction, setReaction] = useState<{ text: string; then: 'next' | 'explain' } | null>(null);
  const [reactionShown, setReactionShown] = useState('');
  const says = useMemo(() => slides.map((s) => s.say), [slides]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ClassroomScene | null>(null);
  const [rect, setRect] = useState<ScreenRect | null>(null);

  const [phase, setPhase] = useState<Phase>('arriving');
  const [slideIndex, setSlideIndex] = useState(0);
  const [sentenceIndex, setSentenceIndex] = useState(0);
  // Drona speaks (and captions show) the student's language; boards keep the code as written.
  const [lang] = useLanguage();
  const { sentences, ready: translated } = useTranslatedSentences(says, lang, slideIndex);
  useEffect(() => setSentenceIndex(0), [lang]);
  const [playing, setPlaying] = useState(true);
  const [wordAt, setWordAt] = useState(-1);
  const [muted, setMuted] = useStoredState('mentor.class.muted', false);
  const [captions, setCaptions] = useStoredState('mentor.class.captions', true);
  // Phones: the board can be opened full screen (turned sideways when the phone is upright).
  const [bigBoard, setBigBoard] = useState(false);
  const [viewport, setViewport] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const slide = slides[slideIndex]!;
  const question = questionOf(slide);
  const sentence = sentences[slideIndex]?.[sentenceIndex] ?? '';
  const total = sentences[slideIndex]?.length ?? 0;
  // Boards reveal step by step per English sentence; map the translated position onto that.
  const englishTotal = splitSentences(slide.say).length;
  const boardStep = total ? Math.floor((sentenceIndex * englishTotal) / total) : sentenceIndex;
  useEffect(() => {
    if (phase === 'finished') topic?.onFinish?.();
  }, [phase]); // eslint-disable-line react-hooks/exhaustive-deps
  const exitPath = topic ? topic.exit : course ? trackPath(course.category, course.id) : '/';

  // ---- 3D scene ----
  useEffect(() => {
    let alive = true;
    const scene = createClassroomScene(canvasRef.current!);
    sceneRef.current = scene;
    scene.onResize(() => setRect(scene.boardRect()));
    void scene.enter().then(() => {
      if (!alive) return;
      scene.wave();
      scene.setExpression('happy', 3);
      setPhase((p) => (p === 'arriving' ? 'ready' : p));
    });
    return () => {
      alive = false;
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // While the student is still on the start card, get Drona's first lines ready.
  useEffect(() => {
    if (phase === 'ready' && translated && !muted) sentences[0]?.slice(0, 3).forEach((s) => prefetch(s));
  }, [phase, translated, muted, sentences]);

  // ---- gestures at the start of each board ----
  useEffect(() => {
    if (phase !== 'teaching') return;
    const s = sceneRef.current;
    if (slide.gesture === 'wave') s?.wave();
    if (slide.gesture === 'celebrate') {
      s?.celebrate();
      s?.setExpression('wow', 3);
    } else if (slide.board.kind === 'title') s?.setExpression('happy', 3);
    else if (slide.board.kind === 'quiz') s?.setExpression('thinking', 3);
  }, [slideIndex, phase, slide.gesture]);

  // ---- the lecture: one sentence at a time ----
  useEffect(() => {
    if (phase !== 'teaching' || !playing || !sentence || !translated || waiting || reaction) return;
    const scene = sceneRef.current;
    let timer = 0;
    setWordAt(0);
    scene?.setTalking(true);
    scene?.look(slide.gesture === 'point' ? (sentenceIndex % 2 === 0 ? 'left' : 'center') : 'center');
    const mood = moodFor(sentence, slide.board.kind, sentenceIndex);
    if (mood) scene?.setExpression(mood, 2.6);
    const handle = speak(sentence, {
      muted,
      onWord: setWordAt,
      onEnd: () => {
        scene?.setTalking(false);
        setWordAt(sentence.length);
        // A question: wait for the student's answer (after the asking sentence of a quiz
        // board, after the whole question for Drona's own questions).
        if (question && answers[slide.id] === undefined && (slide.ask ? sentenceIndex + 1 >= total : sentenceIndex === 0)) {
          setWaiting(true);
          scene?.look('center');
          scene?.setExpression('thinking', 0);
          return;
        }
        if (sentenceIndex + 1 < total) {
          timer = window.setTimeout(() => setSentenceIndex((i) => i + 1), 250);
        } else {
          timer = window.setTimeout(() => {
            if (slideIndex + 1 < slides.length) {
              setSlideIndex(slideIndex + 1);
              setSentenceIndex(0);
            } else {
              setPhase('finished');
              scene?.look('center');
              scene?.celebrate();
              scene?.setExpression('wow', 3.5);
            }
          }, 1300);
        }
      },
    });
    // Get the next few lines ready so there's no gap between them.
    [...sentences[slideIndex]!.slice(sentenceIndex + 1), ...(sentences[slideIndex + 1] ?? [])].slice(0, 3).forEach((s) => prefetch(s));
    return () => {
      handle.cancel();
      clearTimeout(timer);
      scene?.setTalking(false);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `sentences` only for the prefetch hint
  }, [phase, playing, slideIndex, sentenceIndex, sentence, total, translated, muted, slide.gesture, slides.length, waiting, reaction]);

  // ---- the student answers a question ----
  const pick = (i: number) => {
    if (!question || answers[slide.id] !== undefined) return;
    setAnswers((a) => ({ ...a, [slide.id]: i }));
    setWaiting(false);
    const right = i === question.answer;
    const scene = sceneRef.current;
    scene?.setExpression(right ? 'happy' : 'sad', 3.2);
    if (right) {
      playChime();
      scene?.celebrate();
    }
    const said = right ? RIGHT[slideIndex % RIGHT.length]! : `Not quite. The right answer is ${speakable(question.options[question.answer]!)}.`;
    // Drona's own questions get the explanation now; quiz boards explain in the next lines.
    setReaction(slide.ask ? { text: `${said} ${speakable(question.explain)}`, then: 'next' } : { text: said, then: 'explain' });
  };

  // Drona says the reaction, then the class goes on.
  useEffect(() => {
    if (!reaction) return;
    const scene = sceneRef.current;
    let cancelled = false;
    let handle = { cancel() {} };
    setWordAt(0);
    scene?.setTalking(true);
    const go = (text: string) => {
      if (cancelled) return;
      setReactionShown(text);
      handle = speak(text, {
        muted,
        onWord: setWordAt,
        onEnd: () => {
          scene?.setTalking(false);
          window.setTimeout(() => {
            if (cancelled) return;
            setReaction(null);
            setReactionShown('');
            if (reaction.then === 'explain' && total > 1) setSentenceIndex(1);
            else if (slideIndex + 1 < slides.length) {
              setSlideIndex(slideIndex + 1);
              setSentenceIndex(0);
            } else setPhase('finished');
          }, 700);
        },
      });
    };
    if (lang === 'en') go(reaction.text);
    else void translate(reaction.text, lang).then(go, () => go(reaction.text));
    return () => {
      cancelled = true;
      handle.cancel();
      scene?.setTalking(false);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reaction]);

  const openLab = useCallback(() => navigate(`/lab/${lesson.id}`), [lesson.id]);

  const goTo = useCallback(
    (i: number) => {
      if (i < 0 || i >= slides.length) return;
      setSlideIndex(i);
      setSentenceIndex(0);
      setWaiting(false);
      setReaction(null);
      setPhase('teaching');
      setPlaying(true);
    },
    [slides.length],
  );

  // ---- keyboard: space = pause, arrows = boards ----
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return;
      if (phase !== 'teaching') return;
      if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => !p);
      } else if (e.key === 'ArrowRight') goTo(slideIndex + 1);
      else if (e.key === 'ArrowLeft') goTo(slideIndex - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, slideIndex, goTo]);

  const scale = rect ? rect.width / BOARD_W : 0;
  // The board reads poorly below ~0.55 scale: offer the full-screen board there.
  const smallBoard = scale > 0 && scale < 0.55;
  const portrait = viewport.h > viewport.w;
  const bigScale = portrait
    ? Math.min((viewport.w - 24) / BOARD_H, (viewport.h - 150) / BOARD_W)
    : Math.min((viewport.w - 24) / BOARD_W, (viewport.h - 130) / BOARD_H);

  const boardContent =
    phase === 'arriving' || phase === 'ready' ? (
      <div className="board-surface b-waiting">
        <span className="b-kicker">{topic ? topic.kicker : (course?.title ?? 'Class')}</span>
        <h2 className="b-title">{topic ? lesson.title : `Day ${lesson.day}`}</h2>
        <p className="b-sub">{topic ? `${lesson.durationMinutes} minute class` : lesson.title}</p>
      </div>
    ) : (
      <BoardView
        key={slide.id}
        board={slide.board}
        sentence={boardStep}
        code={slide.ask?.code}
        picked={question ? answers[slide.id] : undefined}
        onPick={question && phase === 'teaching' ? pick : undefined}
        waiting={waiting}
      />
    );

  return (
    <div className="classroom">
      <canvas ref={canvasRef} className="class-canvas" aria-hidden />

      {rect && (
        <div
          className={`board-overlay ${smallBoard ? 'tappable' : ''}`}
          style={{ left: rect.left, top: rect.top, width: BOARD_W, height: BOARD_H, transform: `scale(${scale})` }}
          aria-live="polite"
          onClick={smallBoard ? () => setBigBoard(true) : undefined}
        >
          {!bigBoard && boardContent}
        </div>
      )}

      {bigBoard && (
        <div className="board-big" role="dialog" aria-label="Board, full screen">
          <div
            className={`board-big-stage ${portrait ? 'turned' : ''}`}
            style={{ width: BOARD_W, height: BOARD_H, transform: `translate(-50%, -50%) ${portrait ? 'rotate(90deg)' : ''} scale(${bigScale})` }}
          >
            {boardContent}
          </div>
          {portrait && <p className="board-big-hint">Turn your phone sideways to read the board</p>}
          <button className="class-btn board-big-close" onClick={() => setBigBoard(false)} aria-label="Close full-screen board">
            <Minimize2 size={18} />
          </button>
        </div>
      )}

      <header className="class-top">
        <button className="class-btn" onClick={() => goBack(exitPath)} aria-label="Go back">
          <ArrowLeft size={18} />
        </button>
        <div className="class-title">
          <span>{topic ? topic.kicker : `${course?.title ?? 'Class'} · Day ${lesson.day}`}</span>
          <strong>{lesson.title}</strong>
        </div>
        <span className="live-pill">
          <span className="dot" /> {phase === 'finished' ? 'Class over' : 'Live class'}
        </span>
        <span className="spacer" />
        <button className="class-btn" onClick={() => setCaptions(!captions)} aria-pressed={captions} title="Captions">
          {captions ? <Captions size={18} /> : <CaptionsOff size={18} />}
        </button>
        <LanguagePicker />
        <button className="class-btn" onClick={() => setMuted(!muted)} aria-pressed={muted} title={muted ? 'Unmute Drona' : 'Mute Drona'}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        {topic ? (
          <button className="class-cta" onClick={topic.onTry}>
            <Code2 size={17} /> Try it yourself
          </button>
        ) : (
          <button className="class-cta" onClick={() => navigate(`/lab/${lesson.id}`)}>
            <Code2 size={17} /> Code Lab
          </button>
        )}
      </header>

      {phase === 'ready' && (
        <div className="class-start">
          <div className="class-start-card">
            <strong>Drona is at the board</strong>
            <p>
              {lesson.summary}
              <br />
              <span className="muted">
                {slides.length} boards · {topic ? 'then you try it yourself' : 'then you build it in the Code Lab'} · {speechSupported ? 'turn your sound on' : 'captions on'}
              </span>
            </p>
            <button
              className="btn btn-lg"
              onClick={() => {
                setPhase('teaching');
                setPlaying(true);
              }}
              autoFocus
            >
              <Play size={18} /> Start class
            </button>
          </div>
        </div>
      )}

      {phase === 'arriving' && <div className="class-arriving">Drona is on the way…</div>}

      {phase === 'teaching' && captions && (reactionShown || sentence) && !waiting && (
        <div className="captions" aria-live="off" dir="auto">
          <span className="said">{(reactionShown || sentence).slice(0, Math.max(0, wordAt))}</span>
          <span>{(reactionShown || sentence).slice(Math.max(0, wordAt))}</span>
        </div>
      )}
      {phase === 'teaching' && waiting && <div className="captions ask-hint">Your turn: pick an answer on the board 👆</div>}

      {(phase === 'teaching' || phase === 'question') && (
        <footer className="class-controls">
          <button className="class-btn" onClick={() => goTo(slideIndex - 1)} disabled={slideIndex === 0} aria-label="Previous board">
            <ChevronLeft size={18} />
          </button>
          <button className="class-btn big" onClick={() => setPlaying(!playing)} aria-label={playing ? 'Pause' : 'Resume'} disabled={phase !== 'teaching'}>
            {playing ? <Pause size={20} /> : <Play size={20} />}
          </button>
          <button className="class-btn" onClick={() => goTo(slideIndex + 1)} disabled={slideIndex === slides.length - 1} aria-label="Next board">
            <ChevronRight size={18} />
          </button>
          <div className="slide-dots" role="tablist" aria-label="Boards">
            {slides.map((s, i) => (
              <button
                key={s.id}
                role="tab"
                aria-selected={i === slideIndex}
                className={`sdot ${i === slideIndex ? 'on' : i < slideIndex ? 'seen' : ''}`}
                onClick={() => goTo(i)}
                title={s.board.heading}
                aria-label={`Board ${i + 1}: ${s.board.heading}`}
              />
            ))}
          </div>
          <button className="class-btn replay-btn" onClick={() => goTo(slideIndex)} title="Explain this board again" aria-label="Explain this board again">
            <RotateCcw size={17} />
          </button>
          {smallBoard && (
            <button className="class-btn" onClick={() => setBigBoard(!bigBoard)} aria-pressed={bigBoard} title="Full-screen board" aria-label="Full-screen board">
              {bigBoard ? <Minimize2 size={17} /> : <Maximize2 size={17} />}
            </button>
          )}
          <button
            className="hand-btn"
            onClick={() => {
              setPlaying(false);
              setPhase('question');
            }}
            disabled={phase === 'question'}
          >
            <Hand size={18} /> Raise hand
          </button>
        </footer>
      )}

      {phase === 'question' && (
        <QuestionPanel
          lesson={lesson}
          board={slide.board}
          muted={muted}
          scene={sceneRef.current}
          onClose={() => {
            setPhase('teaching');
            setPlaying(true);
          }}
          onReplay={() => goTo(slideIndex)}
        />
      )}

      {phase === 'finished' && topic && (
        <div className="class-start">
          <div className="class-start-card done">
            <span className="done-mark" aria-hidden>
              ✓
            </span>
            <strong>Class done: {lesson.title}</strong>
            <p>Try it with your own hands now, or go straight to the next class.</p>
            {topic.next && <AutoContinue label={`Next class: ${topic.next.title}`} onGo={topic.next.go} />}
            <div className="actions center">
              <button className="btn btn-quiet" onClick={() => goTo(0)}>
                <RotateCcw size={16} /> Replay class
              </button>
              <button className="btn btn-quiet" onClick={topic.onTry}>
                <Code2 size={16} /> Try it yourself
              </button>
              {topic.next && (
                <button className="btn btn-lg" onClick={topic.next.go} autoFocus>
                  <Play size={18} /> Next class
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {phase === 'finished' && !topic && (
        <div className="class-start">
          <div className="class-start-card done">
            <span className="done-mark" aria-hidden>
              ✓
            </span>
            <strong>Theory done. Now you build it.</strong>
            <p>You'll write every line yourself. Drona checks each step the moment you type it and explains any line you click.</p>
            <AutoContinue label="Opening the Code Lab" onGo={openLab} />
            <div className="actions center">
              <button className="btn btn-quiet" onClick={() => goTo(0)}>
                <RotateCcw size={16} /> Replay class
              </button>
              <button className="btn btn-quiet" onClick={() => navigate(`/learn/${lesson.id}`)} title="Use the VS Code installed on your computer">
                <MonitorCog size={16} /> Use my own VS Code
              </button>
              <button className="btn btn-lg" onClick={() => navigate(`/lab/${lesson.id}`)} autoFocus>
                <Code2 size={18} /> Open the Code Lab
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function QuestionPanel({
  lesson,
  board,
  muted,
  scene,
  onClose,
  onReplay,
}: {
  lesson: Lesson;
  board: Board;
  muted: boolean;
  scene: ClassroomScene | null;
  onClose: () => void;
  onReplay: () => void;
}) {
  const [q, setQ] = useState('');
  const [asked, setAsked] = useState('');
  const [answer, setAnswer] = useState<Answer | null>(null);
  const [thinking, setThinking] = useState(false);
  const cancelRef = useRef<() => void>(() => {});

  useEffect(() => {
    scene?.look('center');
    scene?.wave();
    return () => cancelRef.current();
  }, [scene]);

  const ask = async (question: string) => {
    if (!question.trim() || thinking) return;
    cancelRef.current();
    setAsked(question);
    setQ('');
    setAnswer(null);
    setThinking(true);
    scene?.look('up');
    scene?.setExpression('thinking', 30);
    const asked = await askMentor(question, { lessonTitle: lesson.title, boardText: boardText(board) });
    const a = { ...asked, text: await translate(asked.text, currentLang()) };
    setThinking(false);
    setAnswer(a);
    scene?.look('center');
    scene?.setExpression('happy', 2.5);
    // Say the answer sentence by sentence.
    const parts = splitSentences(a.text);
    let i = 0;
    let handle = { cancel() {} };
    let cancelled = false;
    const next = () => {
      if (cancelled || i >= parts.length) {
        scene?.setTalking(false);
        return;
      }
      scene?.setTalking(true);
      handle = speak(parts[i++]!, { muted, onEnd: next });
    };
    cancelRef.current = () => {
      cancelled = true;
      handle.cancel();
      scene?.setTalking(false);
    };
    next();
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void ask(q);
  };

  return (
    <aside className="question-panel" aria-label="Ask Drona">
      <div className="qp-head">
        <Hand size={18} />
        <strong>Ask Drona anything</strong>
        <button className="class-btn" onClick={onClose} aria-label="Back to the lesson">
          <X size={16} />
        </button>
      </div>

      {asked && <p className="qp-asked">“{asked}”</p>}
      {thinking && (
        <p className="qp-thinking">
          <Loader2 size={16} className="spin" /> Drona is thinking…
        </p>
      )}
      {answer && (
        <div className={`qp-answer ${answer.source}`}>
          <p>{answer.text}</p>
          <small>
            {answer.source === 'local-ai'
              ? 'Answered by the AI running on your computer'
              : answer.source === 'glossary'
                ? 'From the built-in glossary (local AI is offline)'
                : 'Local AI (Ollama) is not running'}
          </small>
        </div>
      )}

      {!asked && (
        <div className="qp-chips">
          <button onClick={onReplay}>Explain this board again</button>
          {SUGGESTED.map((s) => (
            <button key={s} onClick={() => void ask(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form className="qp-form" onSubmit={submit}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Type your question…" autoFocus aria-label="Your question" />
        <button className="btn" disabled={!q.trim() || thinking} aria-label="Ask">
          <Send size={16} />
        </button>
      </form>
      <button className="btn btn-quiet qp-back" onClick={onClose}>
        <Play size={15} /> Continue the lesson
      </button>
    </aside>
  );
}

/** Drona's face follows what he is saying: a quiz answer gets a "wow", a common mistake a sad face, a joke a wink. */
function moodFor(sentence: string, kind: string, index: number): Expression | null {
  const t = sentence.toLowerCase();
  if (kind === 'quiz' && index >= 1) return 'wow';
  if (/(mistake|wrong|broken|break|bug|oops|forget|forgot|careful|never|don't|do not|won't work|fails?)/.test(t)) return 'sad';
  if (/(wow|amazing|magic|boom|awesome|incredible|that's it|ta-?da|congrat)/.test(t)) return 'wow';
  if (/(joke|funny|haha|secret|trick|pro tip)/.test(t)) return 'wink';
  if (/(great|nice|well done|perfect|good|easy|love)/.test(t)) return 'happy';
  return null;
}

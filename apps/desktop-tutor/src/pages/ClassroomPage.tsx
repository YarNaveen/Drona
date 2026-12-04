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
import { courseForLesson } from '../lib/courses';
import { askMentor, type Answer } from '../lib/localAi';
import { navigate, trackPath } from '../lib/router';
import { speak, speechSupported, splitSentences } from '../lib/speech';
import { useStoredState } from '../lib/storage';
import { BOARD_H, BOARD_W, BoardView } from '../components/classroom/BoardView';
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
    case 'quiz':
      return `${b.heading}: ${b.question} (${b.options.join(' / ')}) Answer: ${b.options[b.answer]}. ${b.explain}`;
  }
}

const SUGGESTED = ['Why do professionals do it this way?', 'Where would I use this on a real website?', 'What happens if I forget this?'];

export function ClassroomPage({ lesson }: { lesson: Lesson }) {
  const course = courseForLesson(lesson.id);
  const slides = useMemo(() => slidesFor(lesson), [lesson]);
  const sentences = useMemo(() => slides.map((s) => splitSentences(s.say)), [slides]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<ClassroomScene | null>(null);
  const [rect, setRect] = useState<ScreenRect | null>(null);

  const [phase, setPhase] = useState<Phase>('arriving');
  const [slideIndex, setSlideIndex] = useState(0);
  const [sentenceIndex, setSentenceIndex] = useState(0);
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
  const sentence = sentences[slideIndex]?.[sentenceIndex] ?? '';
  const exitPath = course ? trackPath(course.category, course.id) : '/';

  // ---- 3D scene ----
  useEffect(() => {
    let alive = true;
    const scene = createClassroomScene(canvasRef.current!);
    sceneRef.current = scene;
    scene.onResize(() => setRect(scene.boardRect()));
    void scene.enter().then(() => {
      if (!alive) return;
      scene.wave();
      setPhase((p) => (p === 'arriving' ? 'ready' : p));
    });
    return () => {
      alive = false;
      scene.dispose();
      sceneRef.current = null;
    };
  }, []);

  // ---- gestures at the start of each board ----
  useEffect(() => {
    if (phase !== 'teaching') return;
    const s = sceneRef.current;
    if (slide.gesture === 'wave') s?.wave();
    if (slide.gesture === 'celebrate') s?.celebrate();
  }, [slideIndex, phase, slide.gesture]);

  // ---- the lecture: one sentence at a time ----
  useEffect(() => {
    if (phase !== 'teaching' || !playing || !sentence) return;
    const scene = sceneRef.current;
    const total = sentences[slideIndex]!.length;
    let timer = 0;
    setWordAt(0);
    scene?.setTalking(true);
    scene?.look(slide.gesture === 'point' ? (sentenceIndex % 2 === 0 ? 'left' : 'center') : 'center');
    const handle = speak(sentence, {
      muted,
      onWord: setWordAt,
      onEnd: () => {
        scene?.setTalking(false);
        setWordAt(sentence.length);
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
            }
          }, 1300);
        }
      },
    });
    return () => {
      handle.cancel();
      clearTimeout(timer);
      scene?.setTalking(false);
    };
  }, [phase, playing, slideIndex, sentenceIndex, sentence, muted, slide.gesture, sentences, slides.length]);

  const goTo = useCallback(
    (i: number) => {
      if (i < 0 || i >= slides.length) return;
      setSlideIndex(i);
      setSentenceIndex(0);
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
        <span className="b-kicker">{course?.title ?? 'Class'}</span>
        <h2 className="b-title">Day {lesson.day}</h2>
        <p className="b-sub">{lesson.title}</p>
      </div>
    ) : (
      <BoardView key={slide.id} board={slide.board} sentence={sentenceIndex} />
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
        <button className="class-btn" onClick={() => navigate(exitPath)} aria-label="Leave class">
          <ArrowLeft size={18} />
        </button>
        <div className="class-title">
          <span>{course?.title ?? 'Class'} · Day {lesson.day}</span>
          <strong>{lesson.title}</strong>
        </div>
        <span className="live-pill">
          <span className="dot" /> {phase === 'finished' ? 'Class over' : 'Live class'}
        </span>
        <span className="spacer" />
        <button className="class-btn" onClick={() => setCaptions(!captions)} aria-pressed={captions} title="Captions">
          {captions ? <Captions size={18} /> : <CaptionsOff size={18} />}
        </button>
        <button className="class-btn" onClick={() => setMuted(!muted)} aria-pressed={muted} title={muted ? 'Unmute Drona' : 'Mute Drona'}>
          {muted ? <VolumeX size={18} /> : <Volume2 size={18} />}
        </button>
        <button className="class-cta" onClick={() => navigate(`/lab/${lesson.id}`)}>
          <Code2 size={17} /> Code Lab
        </button>
      </header>

      {phase === 'ready' && (
        <div className="class-start">
          <div className="class-start-card">
            <strong>Drona is at the board</strong>
            <p>
              {lesson.summary}
              <br />
              <span className="muted">
                {slides.length} boards · then you build it in the Code Lab · {speechSupported ? 'turn your sound on' : 'captions on'}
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

      {phase === 'arriving' && <div className="class-arriving">Drona is walking in…</div>}

      {phase === 'teaching' && captions && sentence && (
        <div className="captions" aria-live="off">
          <span className="said">{sentence.slice(0, Math.max(0, wordAt))}</span>
          <span>{sentence.slice(Math.max(0, wordAt))}</span>
        </div>
      )}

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

      {phase === 'finished' && (
        <div className="class-start">
          <div className="class-start-card done">
            <span className="done-mark" aria-hidden>
              ✓
            </span>
            <strong>Theory done. Now you build it.</strong>
            <p>You'll write every line yourself. Drona checks each step the moment you type it and explains any line you click.</p>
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
    const a = await askMentor(question, { lessonTitle: lesson.title, boardText: boardText(board) });
    setThinking(false);
    setAnswer(a);
    scene?.look('center');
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

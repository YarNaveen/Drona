import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Check, Clock, Flag, RotateCcw, Trophy, X } from 'lucide-react';
import type { Lesson } from '@mentor/curriculum-engine/types';
import { examPaper, questionsFor, saveResult, type Exam, type Question, type Result } from '../lib/assess';
import { playChime } from '../lib/chime';
import { courseForLesson } from '../lib/courses';
import { goBack, navigate } from '../lib/router';
import { speak } from '../lib/speech';
import { readStored } from '../lib/storage';
import { MentorBot, type Mood } from '../components/MentorBot';
import '../styles/practice.css';

type Props = { kind: 'quiz'; lesson: Lesson } | { kind: 'exam'; exam: Exam };

const PRAISE = ['Correct! 🎉', 'Yes, exactly!', 'Spot on!', 'You got it!', 'Perfect!'];
const OOPS = ['Not quite.', 'Close, but no.', 'Oops, not this one.'];

/**
 * The test screen: one question at a time, full screen, nothing else to click.
 * Quiz: instant feedback and Drona explains each answer. Exam: timed, answers are
 * marked only when you submit, then you review every question.
 */
export function TestPage(props: Props) {
  const isExam = props.kind === 'exam';
  const id = isExam ? props.exam.id : props.lesson.id;
  const title = isExam ? props.exam.title : `Day ${props.lesson.day} quiz`;
  const subtitle = isExam ? props.exam.subtitle : props.lesson.title;
  const [attempt, setAttempt] = useState(() => Date.now() % 100000);
  const questions = useMemo<Question[]>(
    () => (props.kind === 'exam' ? examPaper(props.exam, attempt) : questionsFor(props.lesson)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [id, attempt],
  );
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => questions.map(() => null));
  const [checked, setChecked] = useState<boolean[]>(() => questions.map(() => false));
  const [flags, setFlags] = useState<boolean[]>(() => questions.map(() => false));
  const [done, setDone] = useState<Result | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [mood, setMood] = useState<Mood | null>({ expression: 'happy', key: 'hi' });
  const [talking, setTalking] = useState(false);
  const voice = readStored('mentor.lab.voice', true);
  const totalSeconds = isExam ? props.exam.minutes * 60 : 0;
  const [left, setLeft] = useState(totalSeconds);

  const q = questions[index];
  const picked = answers[index] ?? null;
  const isChecked = checked[index] ?? false;
  const exitPath = isExam ? '/practice#exams' : '/practice#quizzes';

  useEffect(() => {
    setAnswers(questions.map(() => null));
    setChecked(questions.map(() => false));
    setFlags(questions.map(() => false));
    setIndex(0);
    setDone(null);
    setLeft(totalSeconds);
  }, [questions, totalSeconds]);

  const say = useCallback(
    (text: string) => {
      if (!voice) return;
      setTalking(true);
      const h = speak(text.replace(/`([^`]*)`/g, '$1'), { muted: false, onEnd: () => setTalking(false) });
      return () => h.cancel();
    },
    [voice],
  );

  const finish = useCallback(() => {
    const score = questions.reduce((n, qq, i) => n + (answers[i] === qq.answer ? 1 : 0), 0);
    const percent = questions.length ? Math.round((score / questions.length) * 100) : 0;
    const passed = isExam ? percent >= props.exam.passPercent : percent >= 70;
    const r = saveResult(props.kind, id, percent, passed);
    setDone(r);
    setConfirmSubmit(false);
    setMood({ expression: passed ? 'wow' : 'sad', key: `done-${Date.now()}`, seconds: 4 });
    if (passed) playChime();
    say(passed ? `You scored ${percent} percent. Brilliant work!` : `You scored ${percent} percent. Let's look at what went wrong, then try again.`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questions, answers, id, isExam, say]);

  // Exam timer: submits by itself when time runs out.
  useEffect(() => {
    if (!isExam || done) return;
    if (left <= 0) {
      finish();
      return;
    }
    const t = setTimeout(() => setLeft((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [isExam, left, done, finish]);

  const choose = (i: number) => {
    if (done || (!isExam && isChecked)) return;
    setAnswers((a) => a.map((v, k) => (k === index ? i : v)));
    if (!isExam) {
      // Quiz: mark it straight away, and Drona explains.
      setChecked((c) => c.map((v, k) => (k === index ? true : v)));
      const right = i === q!.answer;
      setMood({ expression: right ? 'happy' : 'sad', key: `${index}-${i}`, seconds: 3 });
      if (right) playChime();
      say(`${right ? PRAISE[index % PRAISE.length]!.replace(/[^\w\s,!.']/g, '') : OOPS[index % OOPS.length]} ${q!.explain}`);
    } else setMood({ expression: 'thinking', key: `${index}-${i}`, seconds: 1.2 });
  };

  const next = () => {
    if (index + 1 < questions.length) setIndex(index + 1);
    else if (isExam) setConfirmSubmit(true);
    else finish();
  };

  // Keyboard: A–D or 1–4 to answer, Enter / → for next, ← for back.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (done || confirmSubmit || !q) return;
      const k = e.key.toLowerCase();
      const n = '1234'.indexOf(k) >= 0 ? '1234'.indexOf(k) : 'abcd'.indexOf(k);
      if (n >= 0 && n < q.options.length) choose(n);
      else if ((e.key === 'Enter' || e.key === 'ArrowRight') && picked !== null) next();
      else if (e.key === 'ArrowLeft' && index > 0) setIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const answeredCount = answers.filter((a) => a !== null).length;
  const mm = String(Math.floor(left / 60)).padStart(2, '0');
  const ss = String(left % 60).padStart(2, '0');

  if (!questions.length)
    return (
      <div className="test-screen">
        <div className="test-empty">
          <p>No questions for this one yet.</p>
          <button className="btn" onClick={() => goBack(exitPath)}>
            Go back
          </button>
        </div>
      </div>
    );

  // ---------------------------------------------------------------- results
  if (done) {
    const score = questions.reduce((n, qq, i) => n + (answers[i] === qq.answer ? 1 : 0), 0);
    const course = !isExam ? courseForLesson(props.lesson.id) : undefined;
    return (
      <div className="test-screen">
        <header className="test-top">
          <button className="test-icon" onClick={() => goBack(exitPath)} aria-label="Go back">
            <ArrowLeft size={18} />
          </button>
          <div className="test-title">
            <span>{subtitle}</span>
            <strong>{title} · results</strong>
          </div>
        </header>
        <div className="test-results">
          <section className={`result-hero ${done.passed ? 'pass' : 'fail'}`}>
            <MentorBot className="result-bot" mood={mood} talking={talking} celebrateKey={done.passed ? done.at : undefined} label="Drona" />
            <div className="result-ring" style={{ ['--p' as string]: `${done.last}%` }}>
              <span>{done.last}%</span>
              <small>
                {score}/{questions.length}
              </small>
            </div>
            <div className="result-text">
              <h2>{done.passed ? (isExam ? 'Exam passed! 🎓' : 'Great quiz! 🎉') : 'Not yet, and that’s fine'}</h2>
              <p>
                {done.passed
                  ? 'You really understand this. Pros check themselves exactly like this.'
                  : `You need ${isExam ? props.exam.passPercent : 70}% to pass. Read the explanations below, then try again: every mistake now is one you won't make on the job.`}
              </p>
              <p className="muted">
                Best score: {done.best}% · Attempts: {done.attempts}
              </p>
              <div className="actions">
                <button className="btn" onClick={() => setAttempt(Date.now() % 100000)}>
                  <RotateCcw size={16} /> {isExam ? 'Retake exam' : 'Try again'}
                </button>
                {!isExam && (
                  <button className="btn btn-quiet" onClick={() => navigate(`/lab/${props.lesson.id}`)}>
                    Practise in the Code Lab
                  </button>
                )}
                <button className="btn btn-quiet" onClick={() => goBack(exitPath)}>
                  Done
                </button>
              </div>
              {course && <span className="muted small">{course.title}</span>}
            </div>
          </section>
          <h3 className="review-head">Review every question</h3>
          <ol className="review">
            {questions.map((qq, i) => {
              const ok = answers[i] === qq.answer;
              return (
                <li key={qq.id} className={ok ? 'ok' : 'bad'}>
                  <span className="review-mark">{ok ? <Check size={14} /> : <X size={14} />}</span>
                  <div>
                    <p className="review-q">
                      <small>Day {qq.day}</small> {qq.question}
                    </p>
                    {qq.code && <pre className="test-code small">{qq.code}</pre>}
                    <p>
                      {answers[i] === null ? <em>Not answered.</em> : !ok && <span className="review-yours">Your answer: {qq.options[answers[i]!]}</span>}{' '}
                      <span className="review-right">Answer: {qq.options[qq.answer]}</span>
                    </p>
                    <p className="review-why">{qq.explain}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
    );
  }

  // ---------------------------------------------------------------- the question
  return (
    <div className="test-screen">
      <header className="test-top">
        <button className="test-icon" onClick={() => goBack(exitPath)} aria-label="Leave">
          <X size={18} />
        </button>
        <div className="test-title">
          <span>{subtitle}</span>
          <strong>{title}</strong>
        </div>
        <div className="test-progress" aria-label={`Question ${index + 1} of ${questions.length}`}>
          <span style={{ width: `${((isExam ? answeredCount : index + (isChecked ? 1 : 0)) / questions.length) * 100}%` }} />
        </div>
        <span className="test-count">
          {index + 1}/{questions.length}
        </span>
        {isExam && (
          <span className={`test-timer ${left < 60 ? 'low' : ''}`}>
            <Clock size={15} /> {mm}:{ss}
          </span>
        )}
      </header>

      <div className="test-body">
        <aside className="test-drona">
          <MentorBot className="test-bot" mood={mood} talking={talking} label="Drona" />
          <p className="test-drona-say">
            {isExam
              ? picked === null
                ? 'Take your time. No hints in an exam, but you can come back to any question.'
                : 'Got it. Next one when you’re ready.'
              : isChecked
                ? picked === q!.answer
                  ? PRAISE[index % PRAISE.length]
                  : OOPS[index % OOPS.length]
                : 'Read carefully. The wrong answers are the mistakes beginners really make.'}
          </p>
        </aside>

        <main className="test-card" key={q!.id}>
          <span className="test-meta">
            Day {q!.day} · {q!.topic}
            {q!.level && <em className={`lvl lvl-${q!.level}`}>{q!.level}</em>}
          </span>
          <h2 className="test-q">{q!.question}</h2>
          {q!.code && <pre className="test-code">{q!.code}</pre>}
          <ol className="test-options">
            {q!.options.map((o, i) => {
              const state = !isExam && isChecked ? (i === q!.answer ? 'right' : i === picked ? 'wrong' : 'dim') : picked === i ? 'picked' : '';
              return (
                <li key={o}>
                  <button className={state} onClick={() => choose(i)} disabled={!isExam && isChecked}>
                    <span className="opt-key">{String.fromCharCode(65 + i)}</span>
                    <span className="opt-text">{o}</span>
                    {state === 'right' && <Check size={18} />}
                    {state === 'wrong' && <X size={18} />}
                  </button>
                </li>
              );
            })}
          </ol>
          {!isExam && isChecked && (
            <div className={`test-explain ${picked === q!.answer ? 'ok' : 'bad'}`}>
              <strong>{picked === q!.answer ? 'Why it’s right' : `The answer is ${String.fromCharCode(65 + q!.answer)}`}</strong>
              <p>{q!.explain}</p>
            </div>
          )}
          <div className="test-actions">
            <button className="btn btn-quiet" onClick={() => setIndex(index - 1)} disabled={index === 0}>
              <ArrowLeft size={16} /> Back
            </button>
            {isExam && (
              <button className={`btn btn-quiet ${flags[index] ? 'flagged' : ''}`} onClick={() => setFlags((f) => f.map((v, k) => (k === index ? !v : v)))}>
                <Flag size={15} /> {flags[index] ? 'Flagged' : 'Flag for review'}
              </button>
            )}
            <span className="spacer" />
            <button className="btn" onClick={next} disabled={picked === null}>
              {index + 1 < questions.length ? (
                <>
                  Next <ArrowRight size={16} />
                </>
              ) : isExam ? (
                'Submit exam'
              ) : (
                <>
                  <Trophy size={16} /> See my score
                </>
              )}
            </button>
          </div>
          <p className="test-keys">Tip: press A–D to answer, Enter for next.</p>
        </main>

        {isExam && (
          <aside className="test-nav" aria-label="Questions">
            <strong>Questions</strong>
            <div className="test-grid">
              {questions.map((qq, i) => (
                <button key={qq.id} className={`${i === index ? 'on' : ''} ${answers[i] !== null ? 'answered' : ''} ${flags[i] ? 'flag' : ''}`} onClick={() => setIndex(i)}>
                  {i + 1}
                </button>
              ))}
            </div>
            <p className="muted small">
              {answeredCount} of {questions.length} answered
            </p>
            <button className="btn btn-quiet wide" onClick={() => setConfirmSubmit(true)}>
              Submit exam
            </button>
          </aside>
        )}
      </div>

      {confirmSubmit && (
        <div className="test-modal" role="dialog" aria-label="Submit exam">
          <div className="test-modal-card">
            <h3>Submit your exam?</h3>
            <p>
              {answeredCount < questions.length
                ? `${questions.length - answeredCount} question${questions.length - answeredCount === 1 ? ' is' : 's are'} not answered yet. Unanswered questions count as wrong.`
                : 'You answered every question. You can’t change answers after this.'}
            </p>
            <div className="actions">
              <button className="btn btn-quiet" onClick={() => setConfirmSubmit(false)}>
                Keep working
              </button>
              <button className="btn" onClick={finish}>
                Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

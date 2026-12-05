import { useMemo } from 'react';
import { BookCheck, ClipboardList, Code2, GraduationCap, Lock, Play, Trophy } from 'lucide-react';
import { EXAMS, questionsFor, readResult, trackLessons } from '../lib/assess';
import { readLessonProgress } from '../lib/courses';
import { navigate } from '../lib/router';
import { readStored, useStoreVersion } from '../lib/storage';
import '../styles/practice.css';

type Tab = 'tasks' | 'quizzes' | 'exams';
const TABS: { id: Tab; label: string; icon: typeof BookCheck }[] = [
  { id: 'tasks', label: 'Tasks', icon: ClipboardList },
  { id: 'quizzes', label: 'Quizzes', icon: BookCheck },
  { id: 'exams', label: 'Exams', icon: GraduationCap },
];
const TRACK = 'web-fundamentals';

/** Everything to practise in one place: homework tasks, a quiz per day, and the exams. */
export function PracticePage({ section }: { section?: string }) {
  useStoreVersion();
  const tab: Tab = section === 'quizzes' || section === 'exams' ? section : 'tasks';
  const lessons = useMemo(() => trackLessons(TRACK), []);

  const rows = lessons.map((l) => {
    const progress = readLessonProgress(l.id);
    return {
      lesson: l,
      stepsDone: Boolean(progress?.completed),
      homeworkDone: readStored<boolean>(`mentor.homework.${l.id}`, false),
      tasks: l.homework?.tasks.length ?? 0,
      questions: questionsFor(l).length,
      quiz: readResult('quiz', l.id),
    };
  });
  const tasksDone = rows.filter((r) => r.homeworkDone).length;
  const quizzes = rows.filter((r) => r.quiz);
  const quizAvg = quizzes.length ? Math.round(quizzes.reduce((n, r) => n + r.quiz!.best, 0) / quizzes.length) : 0;
  const examsPassed = EXAMS.filter((e) => readResult('exam', e.id)?.passed).length;
  // The next thing worth doing, so the student never has to hunt.
  const nextQuiz = rows.find((r) => r.stepsDone && !r.quiz) ?? rows.find((r) => !r.quiz);
  const nextTask = rows.find((r) => r.tasks && !r.homeworkDone);

  return (
    <div className="page practice">
      <header className="practice-hero">
        <div>
          <span className="eyebrow">Practice</span>
          <h1>Tasks, quizzes and exams</h1>
          <p>Classes teach it, practice makes it stick. Drona checks every answer and explains every mistake.</p>
        </div>
        <div className="practice-stats">
          <div>
            <strong>
              {tasksDone}/{rows.filter((r) => r.tasks).length}
            </strong>
            <span>homework done</span>
          </div>
          <div>
            <strong>{quizzes.length ? `${quizAvg}%` : '–'}</strong>
            <span>quiz average</span>
          </div>
          <div>
            <strong>
              {examsPassed}/{EXAMS.length}
            </strong>
            <span>exams passed</span>
          </div>
        </div>
      </header>

      <nav className="practice-tabs" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'on' : ''} onClick={() => navigate(`/practice#${id}`)}>
            <Icon size={17} /> {label}
          </button>
        ))}
        <span className="spacer" />
        {tab === 'quizzes' && nextQuiz && (
          <button className="btn btn-sm" onClick={() => navigate(`/quiz/${nextQuiz.lesson.id}`)}>
            <Play size={15} /> Next quiz: Day {nextQuiz.lesson.day}
          </button>
        )}
        {tab === 'tasks' && nextTask && (
          <button className="btn btn-sm" onClick={() => navigate(`/lab/${nextTask.lesson.id}`)}>
            <Play size={15} /> Next task: Day {nextTask.lesson.day}
          </button>
        )}
      </nav>

      {tab === 'tasks' && (
        <ul className="practice-list">
          {rows
            .filter((r) => r.tasks)
            .map((r) => (
              <li key={r.lesson.id} className={r.homeworkDone ? 'done' : ''}>
                <span className="pl-day">
                  <small>Day</small>
                  {r.lesson.day}
                </span>
                <div className="pl-main">
                  <strong>{r.lesson.homework!.title}</strong>
                  <span>{r.lesson.homework!.brief}</span>
                  <span className="pl-chips">
                    <em className={r.stepsDone ? 'ok' : ''}>{r.stepsDone ? '✓ Code Lab steps' : 'Code Lab steps first'}</em>
                    <em className={r.homeworkDone ? 'ok' : ''}>{r.homeworkDone ? `✓ ${r.tasks} tasks done` : `${r.tasks} tasks`}</em>
                  </span>
                </div>
                <button className={`btn ${r.homeworkDone ? 'btn-quiet' : ''}`} onClick={() => navigate(`/lab/${r.lesson.id}`)}>
                  <Code2 size={16} /> {r.homeworkDone ? 'Open' : r.stepsDone ? 'Do homework' : 'Start'}
                </button>
              </li>
            ))}
        </ul>
      )}

      {tab === 'quizzes' && (
        <ul className="quiz-grid">
          {rows.map((r) => (
            <li key={r.lesson.id} className={r.quiz ? (r.quiz.best >= 70 ? 'pass' : 'tried') : ''}>
              <button onClick={() => navigate(`/quiz/${r.lesson.id}`)} disabled={!r.questions}>
                <span className="qg-top">
                  <span className="qg-day">Day {r.lesson.day}</span>
                  {r.quiz && <span className="qg-score">{r.quiz.best}%</span>}
                </span>
                <strong>{r.lesson.title}</strong>
                <span className="qg-sub">
                  {r.questions} questions · {r.quiz ? `${r.quiz.attempts} attempt${r.quiz.attempts === 1 ? '' : 's'}` : 'not taken yet'}
                </span>
                <span className="qg-bar">
                  <span style={{ width: `${r.quiz?.best ?? 0}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {tab === 'exams' && (
        <ul className="exam-list">
          {EXAMS.map((e) => {
            const res = readResult('exam', e.id);
            const coveredDone = rows.filter((r) => r.lesson.day >= e.days[0] && r.lesson.day <= e.days[1] && r.stepsDone).length;
            const span = e.days[1] - e.days[0] + 1;
            const ready = coveredDone >= Math.ceil(span * 0.6);
            return (
              <li key={e.id} className={res?.passed ? 'pass' : ''}>
                <span className="exam-icon" aria-hidden>
                  {e.icon}
                </span>
                <div className="exam-main">
                  <strong>{e.title}</strong>
                  <span>{e.subtitle}</span>
                  <span className="pl-chips">
                    <em>
                      Days {e.days[0]}–{e.days[1]}
                    </em>
                    <em>{e.questions} questions</em>
                    <em>{e.minutes} min</em>
                    <em>pass {e.passPercent}%</em>
                    {res && <em className={res.passed ? 'ok' : 'warn'}>{res.passed ? `✓ passed · best ${res.best}%` : `best ${res.best}%`}</em>}
                  </span>
                  {!ready && !res && (
                    <span className="exam-hint">
                      <Lock size={13} /> Recommended after {Math.ceil(span * 0.6)} of these {span} classes ({coveredDone} done). You can still take it now.
                    </span>
                  )}
                </div>
                <button className={`btn ${res?.passed ? 'btn-quiet' : ''}`} onClick={() => navigate(`/exam/${e.id}`)}>
                  {res?.passed ? <Trophy size={16} /> : <GraduationCap size={16} />} {res ? 'Retake' : 'Start exam'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

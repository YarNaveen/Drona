import { useEffect, useReducer, useState } from 'react';
import { isUiCommand, type MessageMap, type StepStartPayload } from '@mentor/shared-protocol';
import type { Lesson, LessonStep } from '@mentor/curriculum-engine/types';
import { useBridge } from '../lib/BridgeProvider';
import { courseForLesson } from '../lib/courses';
import { navigate } from '../lib/router';
import { initLessonState, lessonReducer, saveLessonState } from '../store/lessonMachine';
import { playChime } from '../lib/chime';
import { Breadcrumb } from '../components/Breadcrumb';
import { MentorBot } from '../components/MentorBot';
import { StepList } from '../components/LessonPlayer/StepList';
import { StepCard } from '../components/LessonPlayer/StepCard';
import { TerminalHelp } from '../components/TerminalHelp';

const ADVANCE_DELAY_MS = 1100;

function toStepStart(lesson: Lesson, step: LessonStep): StepStartPayload {
  return {
    lessonId: lesson.id,
    stepId: step.stepId,
    title: step.title,
    instruction: step.instruction,
    file: step.file,
    line: step.line,
    expectedCode: step.expectedCode,
    why: { title: step.whyTitle, body: step.whyExplanation },
    check: step.check,
  };
}

export function LessonPage({ lesson }: { lesson: Lesson }) {
  const course = courseForLesson(lesson.id);
  const { vscode, socket, send, subscribe } = useBridge();
  const [state, dispatch] = useReducer(lessonReducer, lesson, initLessonState);
  const [terminalError, setTerminalError] = useState<MessageMap['terminal.error'] | null>(null);
  const [talking, setTalking] = useState(false);

  useEffect(
    () =>
      subscribe((msg) => {
        if (msg.type === 'step.progress') dispatch({ type: 'progress', ...msg.payload });
        if (msg.type === 'terminal.error') setTerminalError(msg.payload);
      }),
    [subscribe],
  );

  const step = lesson.steps[state.index]!;

  // Send the current step to VS Code whenever it changes or VS Code (re)connects.
  useEffect(() => {
    if (!vscode) return;
    if (state.completed) send('step.clear', {});
    else send('step.start', toStepStart(lesson, step));
  }, [vscode, lesson, step, state.completed, send]);

  // The bot "talks" briefly each time a new step appears.
  useEffect(() => {
    setTalking(true);
    const t = setTimeout(() => setTalking(false), 2600);
    return () => clearTimeout(t);
  }, [step.stepId]);

  useEffect(() => {
    if (!state.justPassed) return;
    playChime();
    const t = setTimeout(() => dispatch({ type: 'advance' }), ADVANCE_DELAY_MS);
    return () => clearTimeout(t);
  }, [state.justPassed]);

  useEffect(() => saveLessonState(state), [state]);

  const uiTarget = step.uiTarget;
  const showMe =
    step.targetApp === 'vscode' && isUiCommand(uiTarget) && vscode
      ? () => send('ui.command', { command: uiTarget })
      : undefined;

  return (
    <div className="page lesson-page">
      <Breadcrumb
        items={[
          { label: 'Courses', path: '/courses' },
          ...(course ? [{ label: course.title, path: `/courses/${course.id}`, menu: true }] : []),
          { label: `Day ${lesson.day}: ${lesson.title}` },
        ]}
        count={lesson.steps.length}
      />

      <div className="banner small-screen-only">
        This mode follows along in VS Code on a computer. On a phone or tablet, build it in the Code Lab instead: same steps, same live checks.{' '}
        <button className="link-btn inline" onClick={() => navigate(`/lab/${lesson.id}`)}>
          Open the Code Lab →
        </button>
      </div>
      {!vscode && (
        <div className={`banner big-screen-only ${socket === 'open' ? '' : 'banner-warn'}`}>
          {socket === 'open'
            ? 'Waiting for VS Code. Open your project folder in VS Code with the AI Mentor extension and it connects automatically.'
            : "Can't reach the local bridge on port 47821. In development run pnpm dev; in the app, restart it."}
        </div>
      )}

      <div className="lesson-grid">
        <StepList
          lesson={lesson}
          index={state.index}
          passed={state.passed}
          completed={state.completed}
          onSelect={(i) => dispatch({ type: 'goto', index: i })}
        />

        <div className="lesson-main">
          {state.completed ? (
            <div className="card done">
              <div className="done-mark" aria-hidden>
                ✓
              </div>
              <h2>Day {lesson.day} complete</h2>
              <p>You built a real navigation bar from an empty folder. Next class, we make it responsive.</p>
              <div className="actions center">
                <button className="btn btn-quiet" onClick={() => dispatch({ type: 'restart' })}>
                  Practice again
                </button>
                {course && (
                  <button className="btn" onClick={() => navigate(`/courses/${course.id}#schedule`)}>
                    Plan the next class
                  </button>
                )}
              </div>
            </div>
          ) : (
            <StepCard
              step={step}
              number={state.index + 1}
              total={lesson.steps.length}
              failures={state.failures}
              justPassed={state.justPassed}
              vscodeConnected={vscode}
              onConfirm={() => dispatch({ type: 'confirmManual' })}
              onSkip={() => dispatch({ type: 'advance' })}
              onBack={state.index > 0 ? () => dispatch({ type: 'goto', index: state.index - 1 }) : undefined}
              onShowMe={showMe}
            />
          )}
          {terminalError && <TerminalHelp error={terminalError} onDismiss={() => setTerminalError(null)} />}
        </div>

        <aside className="bot-card" aria-label="Your mentor">
          <MentorBot
            className="bot-canvas"
            look={state.completed ? 'center' : step.targetApp === 'vscode' ? 'left' : 'down'}
            talking={talking}
            celebrateKey={state.justPassed || state.completed ? `${step.stepId}-${state.completed}` : undefined}
          />
          <div className="bot-say">
            <strong>Drona</strong>
            <p>
              {state.completed
                ? 'Brilliant work today! See you next class.'
                : state.justPassed
                  ? "That's it! Moving on…"
                  : vscode
                    ? "I'm right next to your code in VS Code too. Hover the blue line for the why."
                    : 'Open VS Code and I will appear beside your code.'}
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}

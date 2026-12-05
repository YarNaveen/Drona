import { createMentorBot } from '@mentor/mentor-bot';
import type { FromPanel, ToPanel } from './messages';
import './panel.css';

declare function acquireVsCodeApi(): { postMessage(msg: FromPanel): void };
const vscode = acquireVsCodeApi();

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const canvas = $<HTMLCanvasElement>('bot');
const bot = createMentorBot(canvas);
const ui = {
  mode: $('mode'),
  counter: $('counter'),
  title: $('title'),
  text: $('text'),
  code: $<HTMLPreElement>('code'),
  back: $<HTMLButtonElement>('back'),
  next: $<HTMLButtonElement>('next'),
  tour: $<HTMLButtonElement>('tour'),
  dots: $('dots'),
  voice: $<HTMLInputElement>('voice'),
};

let talkTimer: ReturnType<typeof setTimeout> | undefined;

/** Animate the mouth for roughly as long as the text takes to read (or speak). */
function talk(text: string): void {
  clearTimeout(talkTimer);
  bot.setTalking(true);
  const speech = globalThis.speechSynthesis;
  if (ui.voice.checked && speech) {
    speech.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 1.02;
    u.onend = () => bot.setTalking(false);
    speech.speak(u);
    talkTimer = setTimeout(() => bot.setTalking(false), 30_000);
  } else {
    talkTimer = setTimeout(() => bot.setTalking(false), Math.min(6000, 900 + text.length * 28));
  }
}

function render(msg: Extract<ToPanel, { type: 'say' }>): void {
  ui.mode.textContent = msg.mode === 'tour' ? 'VS Code tour' : msg.mode === 'lesson' ? 'Lesson' : 'Mentor';
  ui.title.textContent = msg.title;
  ui.text.textContent = msg.text;
  ui.code.hidden = !msg.code;
  ui.code.textContent = msg.code ?? '';

  const inTour = msg.mode === 'tour' && msg.step;
  ui.next.hidden = !inTour;
  ui.back.hidden = !inTour || msg.step!.index === 0;
  ui.tour.hidden = Boolean(inTour);
  ui.tour.textContent = 'Tour VS Code';
  if (inTour) {
    const last = msg.step!.index === msg.step!.total - 1;
    ui.next.textContent = last ? 'Finish' : 'Next';
    ui.counter.textContent = `${msg.step!.index + 1} / ${msg.step!.total}`;
    ui.dots.replaceChildren(
      ...Array.from({ length: msg.step!.total }, (_, i) => {
        const d = document.createElement('span');
        if (i <= msg.step!.index) d.className = 'on';
        return d;
      }),
    );
  } else {
    ui.counter.textContent = '';
    ui.dots.replaceChildren();
  }

  bot.look(msg.look);
  if (msg.gesture === 'wave') bot.wave();
  if (msg.gesture === 'celebrate') bot.celebrate();
  talk(`${msg.title}. ${msg.text}`);

  const bubble = $('bubble');
  bubble.classList.remove('pop');
  void bubble.offsetWidth;
  bubble.classList.add('pop');
}

window.addEventListener('message', (e: MessageEvent<ToPanel>) => {
  const msg = e.data;
  if (msg.type === 'say') render(msg);
  if (msg.type === 'celebrate') {
    bot.celebrate();
    ui.mode.textContent = 'Lesson';
    ui.title.textContent = 'Nice work!';
    ui.text.textContent = msg.text;
    ui.code.hidden = true;
    talk(msg.text);
  }
});

ui.next.addEventListener('click', () => {
  if (ui.next.textContent === 'Finish') {
    vscode.postMessage({ type: 'endTour' });
    ui.next.hidden = true;
    ui.back.hidden = true;
    ui.tour.hidden = false;
    ui.tour.textContent = 'Replay the tour';
    ui.dots.replaceChildren();
    ui.counter.textContent = '';
    bot.look('center');
  } else {
    vscode.postMessage({ type: 'next' });
  }
});
ui.back.addEventListener('click', () => vscode.postMessage({ type: 'back' }));
ui.tour.addEventListener('click', () => vscode.postMessage({ type: 'startTour' }));
ui.voice.addEventListener('change', () => {
  if (!ui.voice.checked) globalThis.speechSynthesis?.cancel();
});

bot.wave();
vscode.postMessage({ type: 'ready' });

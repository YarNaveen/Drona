/**
 * Drona's voice. A natural male neural voice running in the browser, in the
 * student's language: Kokoro for English (lib/voice/kokoro.ts), Piper for the
 * other languages and as the English backup (lib/voice/piper.ts). The model downloads once
 * and then works offline; until it's ready, and if anything goes wrong, the
 * best male system voice for that language speaks instead, so Drona is never
 * silent and a class never gets stuck.
 *
 * Text is spoken one sentence at a time so captions can follow along.
 */
import { currentLang } from './voice/language';
import { shapeForTeaching } from './voice/delivery';
import { ensureKokoro, isKokoroReady, KOKORO_KEY, kokoroDevice, kokoroVoice, synthesizeKokoro } from './voice/kokoro';
import { ensureVoice, isReady, synthesize, voiceStatus, type Pcm } from './voice/piper';
import { looksEnglish, speakableEnglish, speakableOther } from './voice/speakable';
import { languageFor, type Language } from './voice/voices';

export function splitSentences(text: string): string[] {
  // Ends at . ! ? (plus the Hindi danda ।, Urdu ۔ and Arabic ؟) followed by a space,
  // so "index.html" or "1.5rem" never cut a sentence in half.
  return (text.match(/\S[\s\S]*?(?:[.!?।۔؟]+["')\]]*(?=\s|$)|$)/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
}

const hasSystemTts = typeof window !== 'undefined' && 'speechSynthesis' in window;
const hasWebAudio = typeof window !== 'undefined' && 'AudioContext' in window;
export const speechSupported = hasSystemTts || hasWebAudio;

export interface SpeakHandle {
  cancel(): void;
}

interface SpeakOptions {
  muted: boolean;
  rate?: number;
  onWord?: (charIndex: number) => void;
  onEnd: () => void;
}

/** Roughly how long a sentence takes to say, for muted mode and as a safety net. */
export const estimateMs = (text: string, rate = 1) => Math.max(1400, (text.split(/\s+/).length / (2.7 * rate)) * 1000 + 400);

// ---------------------------------------------------------------- which voice
/** The language a line should be spoken in: English lines stay English. */
function voiceLanguageFor(text: string): Language {
  const lang = languageFor(currentLang());
  if (lang.code === 'en') return lang;
  const isEnglish = lang.script ? !lang.script.test(text) : looksEnglish(text);
  return isEnglish ? languageFor('en') : lang;
}

const spokenText = (text: string, lang: Language) => (lang.code === 'en' ? speakableEnglish(text) : speakableOther(text));

/**
 * A neural engine that can say one breath group. English: Kokoro (most
 * natural), Piper's English voice if Kokoro can't run. Other languages: Piper.
 */
interface Engine {
  id: string;
  say(text: string, rate: number): Promise<Pcm>;
}
const kokoroEngine: Engine = { id: KOKORO_KEY, say: (t, rate) => synthesizeKokoro(t, 0.97 * rate) };
const piperEngine = (lang: Language): Engine => ({ id: lang.voice.key, say: (t, rate) => synthesize(lang.voice, t, rate) });

/** The engine that can speak right now, or null (and start loading the best one). */
function readyEngine(lang: Language): Engine | null {
  if (lang.code !== 'en') {
    void ensureVoice(lang.voice).catch(() => {});
    return isReady(lang.voice) ? piperEngine(lang) : null;
  }
  if (isKokoroReady()) return kokoroEngine;
  // Piper bridges the gap while Kokoro downloads, and stays if Kokoro can't run here.
  void ensureKokoro().catch(() => {});
  void ensureVoice(lang.voice).catch(() => {});
  return isReady(lang.voice) ? piperEngine(lang) : null;
}

/** Resolves once a neural engine for the language is loaded. */
function loadedEngine(lang: Language): Promise<Engine> {
  if (lang.code !== 'en') return ensureVoice(lang.voice).then(() => piperEngine(lang));
  if (isKokoroReady()) return Promise.resolve(kokoroEngine);
  // Whichever English voice is ready first.
  return Promise.any([ensureKokoro().then(() => kokoroEngine), ensureVoice(lang.voice).then(() => piperEngine(lang))]);
}

/** Synthesize a whole sentence the way a teacher says it: breath groups joined by short pauses. */
async function render(engine: Engine, lang: Language, text: string, rate: number): Promise<Pcm> {
  const { groups, breathMs } = shapeForTeaching(text);
  const parts = await Promise.all(groups.map((g) => engine.say(spokenText(g, lang), rate)));
  if (parts.length === 1) return parts[0]!;
  const sampleRate = parts[0]!.sampleRate;
  const gap = Math.round((breathMs / 1000) * sampleRate);
  const out = new Float32Array(parts.reduce((n, p) => n + p.samples.length, 0) + gap * (parts.length - 1));
  let at = 0;
  parts.forEach((p, i) => {
    out.set(p.samples, at);
    at += p.samples.length + (i < parts.length - 1 ? gap : 0);
  });
  return { samples: out, sampleRate, timing: parts[0]!.timing };
}

// ---------------------------------------------------------------- audio
let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!hasWebAudio) return null;
  ctx ??= new AudioContext();
  return ctx;
}
if (hasWebAudio) {
  // Browsers only start audio after a user gesture: unlock on the first one.
  const unlock = () => {
    void audio()?.resume().catch(() => {});
    if (ctx?.state === 'running') {
      window.removeEventListener('pointerdown', unlock, true);
      window.removeEventListener('keydown', unlock, true);
    }
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('keydown', unlock, true);
}

async function audioRunning(): Promise<AudioContext | null> {
  const c = audio();
  if (!c) return null;
  if (c.state !== 'running') {
    await Promise.race([c.resume().catch(() => {}), new Promise((r) => setTimeout(r, 400))]);
  }
  return (c.state as AudioContextState) === 'running' ? c : null;
}

// ---------------------------------------------------------------- prefetch
const prefetched = new Map<string, Promise<Pcm>>();
const prefetchKey = (engine: Engine, text: string, rate: number) => `${engine.id}|${rate}|${text}`;

/** Synthesize a sentence ahead of time so it starts without a gap. */
export function prefetch(text: string, rate = 1): void {
  if (!text.trim()) return;
  const lang = voiceLanguageFor(text);
  const now = readyEngine(lang);
  // Also starts the voice download if it hasn't started yet.
  void (now ? Promise.resolve(now) : loadedEngine(lang))
    .then((engine) => {
      const key = prefetchKey(engine, text, rate);
      if (prefetched.has(key)) return;
      const p = render(engine, lang, text, rate);
      p.catch(() => prefetched.delete(key));
      prefetched.set(key, p);
      while (prefetched.size > 8) prefetched.delete(prefetched.keys().next().value!);
    })
    .catch(() => {});
}

// ---------------------------------------------------------------- debug (window.__drona_voice)
const debug = {
  engine: 'none' as string,
  last: null as null | { text: string; voice: string; samples: number; sampleRate: number; seconds: number; synthMs: number },
  lang: () => currentLang(),
  status: () => voiceStatus(currentLang() === 'en' ? KOKORO_KEY : languageFor(currentLang()).voice.key),
  kokoro: () => ({ ...voiceStatus(KOKORO_KEY), device: kokoroDevice, voice: kokoroVoice() }),
  audioState: () => ctx?.state ?? 'none',
  /** Synthesize without playing (engine: 'kokoro' | 'piper' to force one). */
  async test(text = 'Hello! I am Drona, your coding teacher.', force?: 'kokoro' | 'piper') {
    const lang = voiceLanguageFor(text);
    const engine =
      force === 'kokoro'
        ? await ensureKokoro().then(() => kokoroEngine)
        : force === 'piper'
          ? await ensureVoice(lang.voice).then(() => piperEngine(lang))
          : await loadedEngine(lang);
    const t0 = performance.now();
    const pcm = await render(engine, lang, text, 1);
    return { voice: engine.id, samples: pcm.samples.length, sampleRate: pcm.sampleRate, seconds: +(pcm.samples.length / pcm.sampleRate).toFixed(2), synthMs: Math.round(performance.now() - t0) };
  },
};
if (typeof window !== 'undefined') (window as unknown as { __drona_voice: typeof debug }).__drona_voice = debug;

// ---------------------------------------------------------------- system voices (fallback)
const FEMALE = /female|aria|jenny|zira|libby|sonia|samantha|susan|hazel|heera|kalpana|swara|ava|emma|michelle|natasha|clara|elvira|denise|katja|salma|francisca|svetlana|neerja|pallavi|shruti|sapna|gul|uzma|zariyah/i;
const cachedVoices = new Map<string, SpeechSynthesisVoice | null>();

function pickSystemVoice(lang: Language): SpeechSynthesisVoice | null {
  if (!hasSystemTts) return null;
  if (cachedVoices.has(lang.code)) return cachedVoices.get(lang.code)!;
  const all = speechSynthesis.getVoices();
  if (all.length === 0) return null; // not loaded yet; try again next sentence
  const prefix = lang.bcp47.split('-')[0]!.toLowerCase();
  const voices = all.filter((v) => v.lang.toLowerCase().replace('_', '-').startsWith(prefix));
  const score = (v: SpeechSynthesisVoice) =>
    (lang.systemMale.test(v.name) ? 10 : 0) +
    (/\bmale\b/i.test(v.name) && !/female/i.test(v.name) ? 6 : 0) +
    (/natural|online|neural/i.test(v.name) ? 4 : 0) +
    (v.lang.toLowerCase() === lang.bcp47.toLowerCase() ? 1 : 0) -
    (FEMALE.test(v.name) ? 8 : 0);
  const best = voices.sort((a, b) => score(b) - score(a))[0] ?? null;
  cachedVoices.set(lang.code, best);
  return best;
}
if (hasSystemTts) speechSynthesis.addEventListener?.('voiceschanged', () => cachedVoices.clear());

function speakSystem(text: string, lang: Language, rate: number, onWord: ((i: number) => void) | undefined, done: () => void): () => void {
  if (!hasSystemTts) {
    debug.engine = 'timer';
    const t = window.setTimeout(done, estimateMs(text, rate));
    return () => clearTimeout(t);
  }
  debug.engine = 'system';
  const u = new SpeechSynthesisUtterance(lang.code === 'en' ? speakableEnglish(text) : text);
  const voice = pickSystemVoice(lang);
  if (voice) u.voice = voice;
  u.lang = voice?.lang ?? lang.bcp47;
  u.rate = rate;
  u.pitch = 0.95;
  // Boundaries point into the rewritten text for English; close enough for captions.
  u.onboundary = (e) => onWord?.(Math.min(e.charIndex, text.length));
  u.onend = done;
  u.onerror = done;
  speechSynthesis.speak(u);
  // Some engines never fire onend; don't let the class get stuck.
  const t = window.setTimeout(done, estimateMs(text, rate) * 2 + 4000);
  return () => {
    clearTimeout(t);
    speechSynthesis.cancel();
  };
}

// ---------------------------------------------------------------- word timing for captions
function wordClock(text: string): (fraction: number) => number {
  const starts: number[] = [];
  const weights: number[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    starts.push(m.index);
    // Longer words take longer; punctuation adds a pause.
    weights.push(m[0].length + 2 + (/[,;:]$/.test(m[0]) ? 3 : /[.!?।]$/.test(m[0]) ? 5 : 0));
  }
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  return (fraction) => {
    let acc = 0;
    for (let i = 0; i < weights.length; i++) {
      acc += weights[i]!;
      if (acc / total > fraction) return starts[i]!;
    }
    return text.length;
  };
}

// ---------------------------------------------------------------- speak
/** Speak one sentence. onEnd fires exactly once, also when muted or unsupported. */
export function speak(text: string, { muted, rate = 1, onWord, onEnd }: SpeakOptions): SpeakHandle {
  let finished = false;
  const timers: number[] = [];
  let stopCurrent: () => void = () => {};
  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach((t) => clearTimeout(t));
    onEnd();
  };
  const handle: SpeakHandle = {
    cancel() {
      finished = true;
      timers.forEach((t) => clearTimeout(t));
      stopCurrent();
    },
  };

  if (muted || !speechSupported) {
    timers.push(window.setTimeout(finish, estimateMs(text, rate)));
    return handle;
  }

  const lang = voiceLanguageFor(text);
  // Starts (or continues) fetching the natural voice in the background.
  const engine = readyEngine(lang);
  const { pauseAfterMs } = shapeForTeaching(text);

  let usedFallback = false;
  const fallback = () => {
    if (finished || usedFallback) return;
    usedFallback = true;
    stopCurrent();
    stopCurrent = speakSystem(text, lang, rate, onWord, finish);
  };

  if (!engine) {
    fallback();
    return handle;
  }

  debug.engine = engine.id;
  const t0 = performance.now();
  const key = prefetchKey(engine, text, rate);
  const pcmPromise = prefetched.get(key) ?? render(engine, lang, text, rate);
  prefetched.delete(key);
  // Synthesis normally takes a second or two; never wait forever.
  timers.push(window.setTimeout(fallback, 12000));

  void pcmPromise
    .then(async (pcm) => {
      if (finished || usedFallback) return;
      if (!pcm.samples.length) return fallback();
      const c = await audioRunning();
      if (finished || usedFallback) return;
      if (!c) return fallback();
      const buffer = c.createBuffer(1, pcm.samples.length, pcm.sampleRate);
      buffer.copyToChannel(pcm.samples as Float32Array<ArrayBuffer>, 0);
      const src = c.createBufferSource();
      src.buffer = buffer;
      src.connect(c.destination);
      const seconds = buffer.duration;
      debug.last = { text, voice: engine.id, samples: pcm.samples.length, sampleRate: pcm.sampleRate, seconds, synthMs: Math.round(performance.now() - t0) };
      const clock = wordClock(text);
      const startAt = c.currentTime;
      let lastWord = -1;
      const tick = window.setInterval(() => {
        const at = clock(Math.min(1, (c.currentTime - startAt) / seconds));
        if (at !== lastWord) {
          lastWord = at;
          onWord?.(at);
        }
      }, 60);
      // A teacher's pause: longer after a question or a short punchy line.
      const ended = () => {
        clearInterval(tick);
        timers.push(window.setTimeout(finish, pauseAfterMs));
      };
      src.onended = ended;
      stopCurrent = () => {
        clearInterval(tick);
        src.onended = null;
        try {
          src.stop();
        } catch {
          // already stopped
        }
      };
      // Replace the synthesis guard with one sized to the clip.
      timers.forEach((t) => clearTimeout(t));
      timers.length = 0;
      timers.push(window.setTimeout(() => (stopCurrent(), finish()), seconds * 1000 + 3000));
      src.start();
    })
    .catch(fallback);

  return handle;
}

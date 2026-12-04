/**
 * Drona's voice: the operating system's built-in text-to-speech (free,
 * offline, no downloads). Text is spoken one sentence at a time so captions
 * can follow along and long passages never get cut off.
 */

export function splitSentences(text: string): string[] {
  return (text.match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [text]).map((s) => s.trim()).filter(Boolean);
}

export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window;

let cachedVoice: SpeechSynthesisVoice | null | undefined;

function pickVoice(): SpeechSynthesisVoice | null {
  if (!speechSupported) return null;
  if (cachedVoice) return cachedVoice;
  const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('en'));
  if (voices.length === 0) return null; // not loaded yet; try again next sentence
  const prefer = [/natural/i, /aria|jenny|guy|libby|sonia/i, /google us english/i, /samantha|alex/i, /zira|david/i];
  cachedVoice = prefer.map((re) => voices.find((v) => re.test(v.name))).find(Boolean) ?? voices[0]!;
  return cachedVoice;
}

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

/** Speak one sentence. onEnd fires exactly once, also when muted or unsupported. */
export function speak(text: string, { muted, rate = 1, onWord, onEnd }: SpeakOptions): SpeakHandle {
  let finished = false;
  let fallback = 0;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(fallback);
    onEnd();
  };

  if (muted || !speechSupported) {
    fallback = window.setTimeout(finish, estimateMs(text, rate));
    return {
      cancel() {
        finished = true;
        clearTimeout(fallback);
      },
    };
  }

  const u = new SpeechSynthesisUtterance(text);
  const voice = pickVoice();
  if (voice) u.voice = voice;
  u.rate = rate;
  u.pitch = 1.08;
  u.onboundary = (e) => onWord?.(e.charIndex);
  u.onend = finish;
  u.onerror = finish;
  speechSynthesis.speak(u);
  // Some engines never fire onend; don't let the class get stuck.
  fallback = window.setTimeout(finish, estimateMs(text, rate) * 2 + 4000);
  return {
    cancel() {
      finished = true;
      clearTimeout(fallback);
      speechSynthesis.cancel();
    },
  };
}

if (speechSupported) speechSynthesis.addEventListener?.('voiceschanged', () => (cachedVoice = undefined));

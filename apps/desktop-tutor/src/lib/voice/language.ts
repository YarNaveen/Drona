/**
 * The student's language for Drona (localStorage `mentor.lang`). Every
 * component using useLanguage() re-renders when it changes.
 */
import { useSyncExternalStore } from 'react';
import { readStored, useStoredState, writeStored } from '../storage';
import { ensureKokoro, KOKORO_KEY } from './kokoro';
import { ensureVoice, subscribeVoiceStatus, voiceStatus, voiceStatusVersion, type VoiceStatus } from './piper';
import { prepareTranslator, subscribeTranslator, translatorStatus, translatorVersion, type TranslatorStatus } from './translate';
import { LANGUAGES, languageFor, type LangCode } from './voices';

const KEY = 'mentor.lang';
const valid = (c: unknown): c is LangCode => LANGUAGES.some((l) => l.code === c);

export function currentLang(): LangCode {
  const c = readStored<unknown>(KEY, 'en');
  return valid(c) ? c : 'en';
}

/**
 * Switch language. Call from a click handler: Chrome's translator may need a
 * user gesture to download its language pack. Also starts fetching the voice.
 */
export function setLanguage(code: LangCode): void {
  writeStored(KEY, code);
  void prepareTranslator(code);
  if (code === 'en') void ensureKokoro().catch(() => {});
  else void ensureVoice(languageFor(code).voice).catch(() => {});
}

export function useLanguage(): [LangCode, (code: LangCode) => void] {
  const [value] = useStoredState<unknown>(KEY, 'en');
  return [valid(value) ? value : 'en', setLanguage];
}

/** Download progress of the language's voice and translator. */
export function useVoiceProgress(code: LangCode): { voice: VoiceStatus; translator: TranslatorStatus } {
  useSyncExternalStore(subscribeVoiceStatus, voiceStatusVersion);
  useSyncExternalStore(subscribeTranslator, translatorVersion);
  return { voice: voiceStatus(code === 'en' ? KOKORO_KEY : languageFor(code).voice.key), translator: translatorStatus(code) };
}

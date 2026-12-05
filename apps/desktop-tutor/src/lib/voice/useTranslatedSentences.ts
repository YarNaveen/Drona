import { useEffect, useMemo, useState } from 'react';
import { splitSentences } from '../speech';
import { cachedTranslation, translate } from './translate';
import type { LangCode } from './voices';

/** How long a board waits for its translation before Drona just says it in English. */
const WAIT_MS = 8000;
const EMPTY = new Map<number, string[]>();

/**
 * The sentences of each text in the student's language. Translates the
 * current text and the next one ahead of time. `ready` says whether the
 * current text's sentences are final (translated, or given up on).
 */
export function useTranslatedSentences(texts: string[], lang: LangCode, index: number): { sentences: string[][]; ready: boolean } {
  const english = useMemo(() => texts.map((t) => splitSentences(t)), [texts]);
  const [done, setDone] = useState<{ lang: LangCode; byIndex: Map<number, string[]> }>({ lang, byIndex: new Map() });
  const byIndex = done.lang === lang ? done.byIndex : EMPTY;

  useEffect(() => {
    if (lang === 'en') return;
    let alive = true;
    const put = (i: number, sentences: string[]) => {
      if (!alive) return;
      setDone((d) => {
        const map = d.lang === lang ? new Map(d.byIndex) : new Map<number, string[]>();
        if (map.has(i)) return d;
        map.set(i, sentences);
        return { lang, byIndex: map };
      });
    };
    for (const i of [index, index + 1]) {
      const text = texts[i];
      if (text === undefined) continue;
      const hit = cachedTranslation(text, lang);
      if (hit !== undefined) put(i, splitSentences(hit));
      else void translate(text, lang).then((t) => put(i, splitSentences(t)));
    }
    const giveUp = window.setTimeout(() => put(index, english[index] ?? []), WAIT_MS);
    return () => {
      alive = false;
      clearTimeout(giveUp);
    };
  }, [lang, index, texts, english]);

  const sentences = useMemo(() => english.map((en, i) => (lang === 'en' ? en : (byIndex.get(i) ?? en))), [english, byIndex, lang]);
  return { sentences, ready: lang === 'en' || byIndex.has(index) };
}

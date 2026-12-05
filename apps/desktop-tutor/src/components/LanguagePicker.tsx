import { useEffect, useRef, useState } from 'react';
import { Check, Globe } from 'lucide-react';
import { useLanguage, useVoiceProgress } from '../lib/voice/language';
import { LANGUAGES, languageFor } from '../lib/voice/voices';
import '../styles/voice.css';

/**
 * Globe button + dropdown to pick Drona's language. Picking one starts the
 * translator and voice downloads and shows their progress in a small pill.
 */
export function LanguagePicker({ variant = 'class' }: { variant?: 'class' | 'topbar' }) {
  const [lang, setLang] = useLanguage();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = languageFor(lang);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', close);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className={`lang-picker ${variant}`} ref={ref}>
      <button
        className={variant === 'class' ? 'class-btn lang-btn' : 'lang-btn topbar-lang'}
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        title={`Drona speaks ${current.english}`}
      >
        <Globe size={variant === 'class' ? 18 : 16} />
        <span className="lang-code">{lang.toUpperCase()}</span>
      </button>
      {open && (
        <div className="lang-menu" role="listbox" aria-label="Drona's language">
          <p className="lang-menu-head">Drona speaks</p>
          {LANGUAGES.map((l) => (
            <button
              key={l.code}
              role="option"
              aria-selected={l.code === lang}
              className={l.code === lang ? 'on' : ''}
              onClick={() => {
                setLang(l.code);
                setOpen(false);
              }}
            >
              <span className="lang-native" dir={l.rtl ? 'rtl' : undefined}>
                {l.native}
              </span>
              <span className="lang-en">{l.code === 'en' ? '' : l.english}</span>
              {l.code === lang && <Check size={15} />}
            </button>
          ))}
        </div>
      )}
      <VoiceProgressPill />
    </div>
  );
}

/** "Downloading Drona's Hindi voice… 42%" while the language gets ready. */
export function VoiceProgressPill() {
  const [lang] = useLanguage();
  const { voice, translator } = useVoiceProgress(lang);
  const name = languageFor(lang).english;
  let text = '';
  if (translator.state === 'downloading') text = `Getting ${name} translation… ${Math.round(translator.progress * 100)}%`;
  else if (voice.state === 'downloading') text = `Downloading Drona's ${name} voice… ${Math.round(voice.progress * 100)}%`;
  else if (voice.state === 'loading') text = `Warming up Drona's ${name} voice…`;
  if (!text) return null;
  return (
    <div className="voice-pill" role="status">
      <span className="voice-pill-bar" style={{ width: `${Math.round((translator.state === 'downloading' ? translator.progress : voice.progress) * 100)}%` }} />
      <span className="voice-pill-text">{text}</span>
    </div>
  );
}

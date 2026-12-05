import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, Lightbulb, Wrench, X } from 'lucide-react';
import type { Expression, LookDirection } from '@mentor/mentor-bot';
import { MentorBot } from '../MentorBot';

export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
  /** Keep Drona to the right of this x, so it never covers nearby code. */
  reach?: number;
}

/** A data-tour id, or a function that measures a rect each frame (e.g. a line of code). */
export type GuideTarget = string | (() => Rect | null);

export type GuideTone = 'step' | 'info' | 'error' | 'warning' | 'success' | 'tour';

export interface GuideMessage {
  /** Changing the key re-announces the message. */
  key: string;
  target: GuideTarget | null;
  title: string;
  body: ReactNode;
  fix?: string;
  tone: GuideTone;
  /** Draw a glowing ring around the target. */
  ring?: boolean;
  /** Dim the rest of the screen (tour). */
  dim?: boolean;
  nav?: { index: number; total: number; onPrev: () => void; onNext: () => void };
  actions?: { label: string; onClick: () => void; primary?: boolean }[];
}

interface Props {
  message: GuideMessage | null;
  /** Where Drona rests when there's nothing to say. */
  homeId: string;
  talking: boolean;
  celebrateKey?: unknown;
  onClose: () => void;
}

/** Drona's face matches what it is saying. */
const TONE_MOOD: Partial<Record<GuideTone, Expression>> = { error: 'sad', warning: 'thinking', success: 'wow', step: 'happy', tour: 'happy' };

const BOT_FULL = 112;
const BOT_COMPACT = 72;
const BUBBLE_W = 330;
/** Below this width Drona switches to its phone layout. */
const COMPACT_W = 700;

function measure(target: GuideTarget | null): Rect | null {
  if (!target) return null;
  if (typeof target === 'function') return target();
  const el = document.querySelector(`[data-tour="${CSS.escape(target)}"]`);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return r.width || r.height ? { left: r.left, top: r.top, width: r.width, height: r.height } : null;
}

const same = (a: Rect | null, b: Rect | null) =>
  a === b || (!!a && !!b && a.reach === b.reach && Math.abs(a.left - b.left) < 0.5 && Math.abs(a.top - b.top) < 0.5 && Math.abs(a.width - b.width) < 0.5 && Math.abs(a.height - b.height) < 0.5);

/** Follow an element (or a measured rect) every frame, re-rendering only when it moves. */
function useTrackedRect(target: GuideTarget | null): Rect | null {
  const [rect, setRect] = useState<Rect | null>(() => measure(target));
  useLayoutEffect(() => {
    let raf = 0;
    const loop = () => {
      const next = measure(target);
      setRect((prev) => (same(prev, next) ? prev : next));
      raf = requestAnimationFrame(loop);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return rect;
}

/**
 * Drona, roaming the Code Lab: flies to whatever it is explaining (a button,
 * a panel, a line of code), points at it, and explains it in a speech bubble.
 */
export function DronaGuide({ message, homeId, talking, celebrateKey, onClose }: Props) {
  const home = useTrackedRect(homeId);
  const toneMood = message ? TONE_MOOD[message.tone] : undefined;
  const mood = toneMood ? { expression: toneMood, key: message!.key, seconds: message!.tone === 'error' ? 4 : 3 } : celebrateKey ? { expression: 'wow' as const, key: String(celebrateKey), seconds: 3.5 } : null;
  const target = useTrackedRect(message?.target ?? null);
  const [flying, setFlying] = useState(false);
  const lastPos = useRef<{ x: number; y: number } | null>(null);
  const bubbleRef = useRef<HTMLDivElement>(null);
  const [bubbleH, setBubbleH] = useState(220);
  const [, setViewport] = useState(0);
  useEffect(() => {
    const onResize = () => setViewport((n) => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  useLayoutEffect(() => {
    const h = bubbleRef.current?.offsetHeight;
    if (h && Math.abs(h - bubbleH) > 2) setBubbleH(h);
  });

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const compact = vw < COMPACT_W;
  const BOT = compact ? BOT_COMPACT : BOT_FULL;
  const clampX = (x: number) => Math.min(Math.max(8, x), vw - BOT - 8);
  const clampY = (y: number) => Math.min(Math.max(44, y), vh - BOT - 28);

  // ---- where Drona goes ----
  let x: number;
  let y: number;
  if (message && target) {
    // Wide areas (editor, panel): stand inside the top-right corner. Anything narrower: stand beside it.
    const big = target.width > 380;
    if (big) {
      x = target.left + target.width - BOT - 18;
      y = target.top + 14;
    } else {
      x = Math.max(target.left + target.width, target.reach ?? 0) + 16;
      if (x + BOT > vw - 8) x = target.left - BOT - 16;
      y = target.top + target.height / 2 - BOT / 2;
    }
  } else if (home) {
    x = home.left + home.width / 2 - BOT / 2;
    y = home.top + home.height / 2 - BOT / 2;
  } else {
    x = vw - BOT - 24;
    y = 60;
  }
  x = clampX(x);
  y = clampY(y);

  // ---- phone layout: a full-width bubble next to the target, Drona perched on its corner ----
  let compactBubbleTop = 0;
  if (compact) {
    const bh = Math.min(bubbleH, vh * 0.55);
    if (message) {
      // The bubble goes on the side of the target with more room; Drona perches on the
      // bubble's far edge, so neither covers the code being explained.
      let below = true;
      if (target) {
        below = target.top + target.height / 2 < vh * 0.5;
        compactBubbleTop = below ? Math.min(target.top + target.height + 14, vh - bh - BOT - 40) : Math.max(52 + BOT - 16, target.top - bh - 14);
      } else {
        compactBubbleTop = vh - bh - 96;
        below = false;
      }
      compactBubbleTop = Math.max(52, compactBubbleTop);
      x = vw - BOT - 10;
      y = below ? compactBubbleTop + bh - 18 : compactBubbleTop - BOT + 16;
    } else {
      x = vw - BOT - 8;
      y = vh - BOT - 92;
    }
  }

  useEffect(() => {
    const prev = lastPos.current;
    lastPos.current = { x, y };
    if (prev && Math.hypot(prev.x - x, prev.y - y) > 40) {
      setFlying(true);
      const t = setTimeout(() => setFlying(false), 750);
      return () => clearTimeout(t);
    }
  }, [x, y]);

  // ---- which way Drona looks ----
  let look: LookDirection = 'left';
  if (message && target) {
    const tx = target.left + Math.min(target.width, 200) / 2;
    const ty = target.top + target.height / 2;
    const dx = tx - (x + BOT / 2);
    const dy = ty - (y + BOT / 2);
    look = Math.abs(dx) > Math.abs(dy) * 0.8 ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    if (target.width > 380) look = 'left';
  } else if (message) {
    look = 'center';
  }

  // ---- where the bubble goes: beside Drona, away from the target ----
  let bx = 0;
  let by = 0;
  if (message && compact) {
    bx = 8;
    by = compactBubbleTop;
  } else if (message) {
    const targetCenter = target ? target.left + target.width / 2 : vw / 2;
    const away = target && target.width <= 380 ? (targetCenter < x ? 'right' : 'left') : 'left';
    bx = away === 'right' ? x + BOT + 6 : x - BUBBLE_W - 6;
    if (bx + BUBBLE_W > vw - 8 || bx < 8) bx = Math.min(Math.max(8, x + BOT / 2 - BUBBLE_W / 2), vw - BUBBLE_W - 8);
    by = y + 8;
    const overlapsBot = bx < x + BOT && bx + BUBBLE_W > x;
    if (overlapsBot) by = y + BOT + 4 + 260 < vh ? y + BOT + 4 : y - 270;
    by = Math.min(Math.max(48, by), vh - 280);
  }

  const pad = 5;
  return (
    <>
      {message?.dim && !target && <div className="pg-dim" />}
      {message && target && (message.ring || message.dim) && (
        <div
          className={`pg-ring ${message.dim ? 'dim' : ''} tone-${message.tone}`}
          style={{ left: target.left - pad, top: target.top - pad, width: target.width + pad * 2, height: target.height + pad * 2 }}
        />
      )}

      <div
        className={`pg-bot ${flying ? 'flying' : ''} ${message ? 'speaking' : ''}`}
        style={{ transform: `translate(${x}px, ${y}px)`, width: BOT, height: BOT }}
        aria-hidden
      >
        <MentorBot className="pg-canvas" look={look} talking={talking} celebrateKey={celebrateKey} mood={mood} label="Drona" />
        <span className="pg-shadow" />
      </div>

      {message && (
        <div
          key={message.key}
          ref={bubbleRef}
          className={`pg-bubble tone-${message.tone} ${compact ? 'compact' : ''}`}
          style={{ left: bx, top: by, width: compact ? vw - 16 : BUBBLE_W }}
          role="status"
          aria-live="polite"
        >
          <div className="pg-head">
            <strong>{message.title}</strong>
            {message.nav && (
              <span className="pg-count">
                {message.nav.index + 1}/{message.nav.total}
              </span>
            )}
            <button className="pg-x" onClick={onClose} aria-label="Close">
              <X size={14} />
            </button>
          </div>
          <div className="pg-body">{message.body}</div>
          {message.fix && (
            <div className="pg-fix">
              <Wrench size={14} />
              <span>
                <b>How to fix it: </b>
                {message.fix}
              </span>
            </div>
          )}
          {message.tone === 'step' && (
            <div className="pg-tipline">
              <Lightbulb size={13} /> I'll check your work live as you go.
            </div>
          )}
          {(message.nav || message.actions?.length) && (
            <div className="pg-actions">
              {message.nav && (
                <>
                  <button className="pg-btn" onClick={message.nav.onPrev} disabled={message.nav.index === 0}>
                    <ChevronLeft size={14} /> Back
                  </button>
                  <button className="pg-btn primary" onClick={message.nav.index + 1 < message.nav.total ? message.nav.onNext : onClose}>
                    {message.nav.index + 1 < message.nav.total ? (
                      <>
                        Next <ChevronRight size={14} />
                      </>
                    ) : (
                      'Start coding'
                    )}
                  </button>
                </>
              )}
              {message.actions?.map((a) => (
                <button key={a.label} className={`pg-btn ${a.primary ? 'primary' : ''}`} onClick={a.onClick}>
                  {a.label}
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </>
  );
}

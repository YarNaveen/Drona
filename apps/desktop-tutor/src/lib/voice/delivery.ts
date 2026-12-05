/**
 * "Teacher delivery": shape a sentence the way a teacher would say it, without
 * changing what it says. Long sentences are split into breath groups at
 * commas/semicolons, and the pause after a line depends on what kind of line
 * it was (a question gets a moment to sink in, a short punchy line a beat).
 */

export interface Delivery {
  /** Pieces to synthesize, joined with a short breath. */
  groups: string[];
  /** Silence between breath groups, ms. */
  breathMs: number;
  /** Silence after the sentence, ms. */
  pauseAfterMs: number;
}

const words = (s: string) => s.split(/\s+/).filter(Boolean).length;

/** Split at , ; : (and dashes) into groups of at least ~5 words, when the sentence is long. */
function breathGroups(text: string, maxWords = 18): string[] {
  if (words(text) <= maxWords) return [text];
  const parts = text.split(/(?<=[,;:])\s+|\s+(?=—|–\s)/);
  const groups: string[] = [];
  for (const part of parts) {
    const last = groups[groups.length - 1];
    if (last !== undefined && (words(last) < 5 || words(part) < 4)) groups[groups.length - 1] = `${last} ${part}`;
    else groups.push(part);
  }
  return groups.filter((g) => g.trim());
}

export function shapeForTeaching(text: string): Delivery {
  const t = text.trim();
  const n = words(t);
  let pauseAfterMs = 90;
  if (/\?["')\]]*$/.test(t)) pauseAfterMs = 380;
  else if (/!["')\]]*$/.test(t) || n <= 5) pauseAfterMs = 280;
  else if (/:["')\]]*$/.test(t)) pauseAfterMs = 220;
  return { groups: breathGroups(t), breathMs: 170, pauseAfterMs };
}

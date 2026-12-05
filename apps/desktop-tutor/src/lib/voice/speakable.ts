/**
 * Make text sound right when read aloud. The captions keep the original text;
 * only what the voice says is rewritten.
 */

const TAG_NAMES: Record<string, string> = {
  a: 'A', p: 'P', li: 'list item', ul: 'U L', ol: 'O L', img: 'image', br: 'B R', hr: 'H R', td: 'T D', tr: 'T R', th: 'T H',
  h1: 'H 1', h2: 'H 2', h3: 'H 3', h4: 'H 4', h5: 'H 5', h6: 'H 6', div: 'div', nav: 'nav', btn: 'button', em: 'E M', dl: 'D L', dt: 'D T', dd: 'D D',
};

const WORDS: [RegExp, string][] = [
  [/\bHTML5\b/g, 'H T M L 5'],
  [/\bHTML\b/gi, 'H T M L'],
  [/\bCSS3\b/g, 'C S S 3'],
  [/\bCSS\b/gi, 'C S S'],
  [/\bJS\b/g, 'J S'],
  [/\bJSON\b/g, 'jason'],
  [/\bJavaScript\b/gi, 'Java Script'],
  [/\bTypeScript\b/gi, 'Type Script'],
  [/\bUI\b/g, 'U I'],
  [/\bUX\b/g, 'U X'],
  [/\bURLs\b/g, 'U R Ls'],
  [/\bURL\b/g, 'U R L'],
  [/\bAPIs?\b/g, 'A P I'],
  [/\bDOM\b/g, 'dom'],
  [/\bnpm\b/g, 'N P M'],
  [/\bpnpm\b/g, 'P N P M'],
  [/\bVS Code\b/g, 'V S Code'],
  [/\bRGBA?\b/gi, 'R G B'],
  [/\bhref\b/g, 'h ref'],
  [/\bsrc\b/g, 'source'],
  [/\balt\b(?=\s*(=|text|attribute))/g, 'alt'],
  [/\bimg\b/g, 'image'],
  [/\bbtn\b/g, 'button'],
  [/\bvh\b/g, 'viewport height'],
  [/\bvw\b/g, 'viewport width'],
  [/\be\.g\./gi, 'for example'],
  [/\bi\.e\./gi, 'that is'],
  [/\betc\./gi, 'etcetera'],
  [/=>/g, ' arrow '],
  [/===/g, ' triple equals '],
  [/!==/g, ' not equals '],
  [/&&/g, ' and '],
  [/\|\|/g, ' or '],
];

const FILE_EXT: Record<string, string> = { css: 'C S S', html: 'H T M L', js: 'J S', json: 'jason', ts: 'T S', md: 'M D', png: 'P N G', jpg: 'J P G', svg: 'S V G' };

export function speakableEnglish(text: string): string {
  let s = text
    .replace(/`/g, '')
    .replace(/\be\.g\./gi, 'for example')
    .replace(/\bi\.e\./gi, 'that is')
    .replace(/\betc\./gi, 'etcetera');
  // <nav> -> "nav tag", </nav> -> "closing nav tag"
  s = s.replace(/<(\/?)([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g, (_m, close: string, name: string) => {
    const n = TAG_NAMES[name.toLowerCase()] ?? name;
    return `${close ? 'closing ' : ''}${n} tag`;
  });
  // styles.css -> "styles dot C S S"
  s = s.replace(/\b([\w-]+)\.(css|html|js|json|ts|md|png|jpg|svg)\b/gi, (_m, name: string, ext: string) => `${name} dot ${FILE_EXT[ext.toLowerCase()]}`);
  // console.log -> console dot log
  s = s.replace(/\b([a-z]+)\.([a-z]+)\(\)?/gi, (m, a: string, b: string) => (/^\d/.test(a) ? m : `${a} dot ${b}`));
  // 16px -> 16 pixels, 1.5rem -> 1.5 rem, 50% stays
  s = s.replace(/(\d)\s?px\b/g, '$1 pixels').replace(/\bpx\b/g, 'pixels');
  s = s.replace(/(\d)\s?rem\b/g, '$1 rem').replace(/(\d)\s?em\b/g, '$1 em').replace(/(\d)\s?ms\b/g, '$1 milliseconds').replace(/(\d)\s?fr\b/g, '$1 fraction');
  for (const [re, to] of WORDS) s = s.replace(re, to);
  // camelCase -> camel Case, so querySelector reads as two words
  s = s.replace(/\b([a-z]+)([A-Z][a-z]+)+\b/g, (m) => m.replace(/([a-z])([A-Z])/g, '$1 $2'));
  // font-size -> font size
  s = s.replace(/\b([a-z]+)-([a-z]+)\b/g, '$1 $2');
  // Symbols espeak reads awkwardly
  s = s.replace(/[{}[\]]/g, ' ').replace(/#(?=[a-z])/gi, 'hash ').replace(/\s+/g, ' ');
  return s.trim();
}

/** For other languages: keep code words, just drop the markup characters. */
export function speakableOther(text: string): string {
  return text
    .replace(/`/g, '')
    .replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)[^>]*>/g, ' $1 ')
    .replace(/[{}[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const EN_STOP = new Set('the is a an and you to of it this that in on for with your we are be can will what how when just like so then'.split(' '));

/** Rough check: does this line read as English? (Used when another language is picked.) */
export function looksEnglish(text: string): boolean {
  const words = text.toLowerCase().match(/[a-z']+/g) ?? [];
  if (words.length < 3) return false;
  return words.filter((w) => EN_STOP.has(w)).length / words.length > 0.18;
}

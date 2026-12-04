/**
 * "What does this line do?" in one plain-English sentence, plus the pieces
 * it is made of. Written for someone who has never coded before.
 */
import { CSS_PROPS, CSS_VALUES, HTML_ATTRS, HTML_TAGS, VOID_TAGS, type Fact } from './knowledge.ts';

export interface Piece {
  term: string;
  kind: 'HTML tag' | 'HTML attribute' | 'CSS property' | 'CSS value' | 'CSS selector' | 'JavaScript';
  what: string;
  why: string;
}

export interface LineExplanation {
  /** One friendly sentence about the whole line. */
  summary: string;
  pieces: Piece[];
}

const q = (s: string) => `“${s}”`;
const short = (s: string, n = 48) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function piece(kind: Piece['kind'], term: string, fact: Fact | undefined): Piece[] {
  return fact ? [{ term, kind, what: fact.what, why: fact.why }] : [];
}

function uniquePieces(list: Piece[]): Piece[] {
  const seen = new Set<string>();
  return list.filter((p) => !seen.has(p.kind + p.term) && seen.add(p.kind + p.term));
}

export function describeLine(lines: readonly string[], index: number, language: string): LineExplanation {
  const line = lines[index] ?? '';
  if (!line.trim()) return { summary: 'An empty line. Blank lines don\'t change the page; they just make code easier to read.', pieces: [] };
  if (language === 'html') return describeHtml(lines, index);
  if (language === 'css') return describeCss(lines, index);
  if (language === 'javascript') return describeJs(line);
  return { summary: 'Plain text.', pieces: [] };
}

// ---------------------------------------------------------------- HTML

/** Find the line where the element closed by </name> on `index` was opened. */
function openingLine(lines: readonly string[], index: number, name: string): number | null {
  let depth = 0;
  for (let i = index; i >= 0; i--) {
    const text = i === index ? lines[i]!.slice(0, lines[i]!.toLowerCase().lastIndexOf(`</${name}`)) : lines[i]!;
    const tags = [...text.matchAll(new RegExp(`<(/?)${name}\\b[^>]*>`, 'gi'))].reverse();
    for (const t of tags) {
      if (t[1]) depth++;
      else if (depth === 0) return i + 1;
      else depth--;
    }
  }
  return null;
}

function hrefPhrase(href: string | undefined): string {
  if (href === undefined || href === '') return 'nowhere yet (its href is empty)';
  if (href === '#') return 'the top of this page (a placeholder for now)';
  if (href.startsWith('#')) return `the part of this page with id=${q(href.slice(1))}`;
  if (/^mailto:/i.test(href)) return `a new email to ${href.slice(7)}`;
  if (/^tel:/i.test(href)) return `a phone call to ${href.slice(4)}`;
  if (/^https?:\/\//i.test(href)) return `the website ${href}`;
  return `the page ${q(href)}`;
}

const HEADING_LEVEL: Record<string, string> = { h2: 'a section heading', h3: 'a sub-heading', h4: 'a small heading', h5: 'a small heading', h6: 'the smallest heading' };

function elementSentence(name: string, text: string, attrs: Record<string, string>): string {
  const t = text.trim();
  const shown = t ? q(short(t)) : '';
  const extra: string[] = [];
  if (attrs.class) extra.push(`It has class=${q(attrs.class)}, so CSS can style it with .${attrs.class.split(/\s+/)[0]}.`);
  if (attrs.id) extra.push(`Its id ${q(attrs.id)} lets links jump to it with #${attrs.id}.`);
  const tail = extra.length ? ` ${extra.join(' ')}` : '';
  switch (name) {
    case 'title':
      return `Sets the text in the browser tab to ${shown || 'nothing yet'}. Google also shows it in search results.`;
    case 'h1':
      return `Shows ${shown || 'a heading'} as the main heading of the page: the biggest, most important title.${tail}`;
    case 'h2':
    case 'h3':
    case 'h4':
    case 'h5':
    case 'h6':
      return `Shows ${shown || 'text'} as ${HEADING_LEVEL[name]} (level ${name[1]}).${tail}`;
    case 'p':
      return `Shows the paragraph ${shown || '(empty for now)'}.${tail}`;
    case 'a':
      return `Creates a link${shown ? ` that says ${shown}` : ''}. Clicking it goes to ${hrefPhrase(attrs.href)}.${tail}`;
    case 'button':
      return `Creates a button${shown ? ` that says ${shown}` : ''}. JavaScript decides what happens when it is clicked.${tail}`;
    case 'li':
      return `Adds the list item ${shown || '(empty)'}.${tail}`;
    case 'strong':
      return `Marks ${shown} as important (shown in bold).`;
    case 'em':
      return `Emphasises ${shown} (shown in italics).`;
    case 'label':
      return `Writes the field name ${shown}${attrs.for ? ` for the input with id=${q(attrs.for)}` : ''}.`;
    case 'option':
      return `Adds the choice ${shown} to the dropdown.`;
    case 'span':
      return `Wraps ${shown} so it can be styled on its own.${tail}`;
    case 'th':
      return `A table heading cell: ${shown}.`;
    case 'td':
      return `A table cell containing ${shown}.`;
    case 'script':
      return attrs.src ? `Loads the JavaScript file ${q(attrs.src)}${'defer' in attrs ? ' after the page has been read' : ''}.` : 'JavaScript code that runs on the page.';
    default: {
      const fact = HTML_TAGS[name];
      return `${fact ? `${fact.what.replace(/\.$/, '')}` : `A <${name}> element`}${shown ? ` containing ${shown}` : ''}.${tail}`;
    }
  }
}

function voidSentence(name: string, attrs: Record<string, string>): string {
  switch (name) {
    case 'meta':
      if (attrs.charset) return `Sets the character encoding to ${attrs.charset.toUpperCase()}, so every letter, accent and emoji shows correctly.`;
      if (attrs.name === 'viewport') return 'Makes the page fit the width of phone screens, instead of showing a tiny zoomed-out desktop page.';
      if (attrs.name === 'description') return `The summary Google shows under your page title: ${q(short(attrs.content ?? ''))}.`;
      return 'Gives the browser extra information about the page.';
    case 'link':
      if (/stylesheet/i.test(attrs.rel ?? '')) return `Loads the CSS file ${q(attrs.href ?? '?')}, so its styles apply to this page.`;
      if (/icon/i.test(attrs.rel ?? '')) return `Sets the little icon in the browser tab to ${q(attrs.href ?? '?')}.`;
      return `Links the file ${q(attrs.href ?? '?')} to this page.`;
    case 'img':
      return `Shows the image ${q(attrs.src || '?')}${attrs.alt ? `, described as ${q(short(attrs.alt))} for people who can't see it` : ' (it still needs alt text describing it)'}.`;
    case 'input': {
      const type = attrs.type || 'text';
      return `Creates a ${type} box for the user to fill in${attrs.placeholder ? `, with the hint ${q(attrs.placeholder)}` : ''}.`;
    }
    case 'br':
      return 'Starts a new line inside the text.';
    case 'hr':
      return 'Draws a horizontal line to separate topics.';
    default:
      return HTML_TAGS[name]?.what ?? `A <${name}> element.`;
  }
}

function parseAttrs(raw: string): Record<string, string> {
  const attrs: Record<string, string> = {};
  for (const m of raw.matchAll(/([^\s=/"'>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
    attrs[m[1]!.toLowerCase()] = (m[2] ?? '').replace(/^["']|["']$/g, '');
  }
  return attrs;
}

function describeHtml(lines: readonly string[], index: number): LineExplanation {
  const line = lines[index]!;
  const trimmed = line.trim();
  const pieces: Piece[] = [];

  for (const m of line.matchAll(/<\/?([a-zA-Z][\w-]*)([^>]*)>?/g)) {
    const name = m[1]!.toLowerCase();
    pieces.push(...piece('HTML tag', `<${name}>`, HTML_TAGS[name]));
    for (const a of m[2]!.matchAll(/\s([a-zA-Z-]+)\s*=/g)) pieces.push(...piece('HTML attribute', a[1]!.toLowerCase(), HTML_ATTRS[a[1]!.toLowerCase()]));
  }

  if (/^<!doctype/i.test(trimmed)) {
    return { summary: 'Tells the browser this is a modern HTML5 page, so it uses today\'s rules to draw it. It always goes on the very first line.', pieces: piece('HTML tag', '<!DOCTYPE html>', HTML_TAGS['!doctype']) };
  }
  if (/^<!--/.test(trimmed)) {
    const text = trimmed.replace(/^<!--\s*|\s*-->$/g, '');
    return { summary: `A comment: a note for humans${text ? `, saying ${q(short(text))}` : ''}. Browsers ignore it completely.`, pieces: [] };
  }

  // Only closing tags, e.g. "</nav>" or "</body></html>"
  const closers = [...trimmed.matchAll(/<\/([a-zA-Z][\w-]*)\s*>/g)];
  if (closers.length && trimmed.replace(/<\/[a-zA-Z][\w-]*\s*>/g, '').trim() === '') {
    const parts = closers.map((c) => {
      const name = c[1]!.toLowerCase();
      const from = openingLine(lines, index, name);
      return `<${name}>${from ? ` (opened on line ${from})` : ''}`;
    });
    return { summary: `Closes ${parts.join(' and ')}. Everything between the opening and closing tag is inside it.`, pieces: uniquePieces(pieces) };
  }

  const open = /^<([a-zA-Z][\w-]*)([^>]*)>(.*)$/.exec(trimmed);
  if (open) {
    const name = open[1]!.toLowerCase();
    const attrs = parseAttrs(open[2]!.replace(/\/\s*$/, ''));
    const rest = open[3]!;
    if (VOID_TAGS.has(name)) return { summary: voidSentence(name, attrs), pieces: uniquePieces(pieces) };
    const closeIdx = rest.toLowerCase().lastIndexOf(`</${name}`);
    if (closeIdx !== -1) {
      const inner = rest.slice(0, closeIdx).replace(/<[^>]+>/g, '');
      return { summary: elementSentence(name, inner, attrs), pieces: uniquePieces(pieces) };
    }
    if (!rest.trim()) {
      const fact = HTML_TAGS[name];
      const what = name === 'html' ? 'the whole page' : name === 'head' ? 'the page\'s settings' : name === 'body' ? 'everything visitors will see' : fact ? lower(fact.what.replace(/\.$/, '')) : `a <${name}> element`;
      const attrNote = attrs.lang ? ` The page language is set to ${q(attrs.lang)}.` : attrs.class ? ` It has class=${q(attrs.class)} for styling.` : '';
      return { summary: `Opens <${name}>: ${what}. Everything until </${name}> goes inside it.${attrNote}`, pieces: uniquePieces(pieces) };
    }
    return { summary: elementSentence(name, rest.replace(/<[^>]+>/g, ''), attrs), pieces: uniquePieces(pieces) };
  }

  if (!trimmed.includes('<')) {
    return { summary: `Text: ${q(short(trimmed, 60))}. It appears on the page exactly as written, inside the element around it.`, pieces: [] };
  }
  return { summary: 'A mix of tags and text. Hover each tag in the editor to see what it does.', pieces: uniquePieces(pieces) };
}

// ---------------------------------------------------------------- CSS

function selectorPhrase(sel: string): string {
  const s = sel.trim();
  if (s === '*') return 'every element on the page';
  if (s === 'html' || s === ':root') return 'the whole page';
  if (s === 'body') return 'the body of the page (everything visible)';
  const hover = /^(.*):hover$/.exec(s);
  if (hover) return `${selectorPhrase(hover[1]!)} while the mouse is over it`;
  const desc = /^(\S+)\s+(\S+)$/.exec(s);
  if (desc) return `${selectorPhrase(desc[2]!)} inside ${selectorPhrase(desc[1]!)}`;
  if (s.startsWith('.')) return `every element with class=${q(s.slice(1))}`;
  if (s.startsWith('#')) return `the element with id=${q(s.slice(1))}`;
  if (/^[a-z][\w-]*$/i.test(s)) return `every <${s.toLowerCase()}> on the page`;
  return q(s);
}

function spacing(value: string, inside: boolean): string {
  const v = value.trim().split(/\s+/);
  const where = inside ? 'inside the element, around its content' : 'outside the element, pushing neighbours away';
  if (v.length === 1) return `Adds ${v[0]} of space on every side, ${where}.`;
  if (v.length === 2) {
    if (!inside && v[1] === 'auto') return `Adds ${v[0]} above and below, and centers the element horizontally (auto splits the leftover space).`;
    return `Adds ${v[0]} of space top and bottom and ${v[1]} left and right, ${where}.`;
  }
  if (v.length === 3) return `Adds ${v[0]} on top, ${v[1]} left and right, ${v[2]} at the bottom, ${where}.`;
  return `Adds ${v[0]} top, ${v[1]} right, ${v[2]} bottom, ${v[3]} left (clockwise from the top), ${where}.`;
}

function declSentence(prop: string, value: string): string {
  const v = value.toLowerCase();
  switch (prop) {
    case 'display':
      if (v === 'flex') return 'Turns this element into a flex container: its children line up side by side in a row.';
      if (v === 'grid') return 'Turns this element into a grid, so its children can be laid out in rows and columns.';
      if (v === 'none') return 'Hides this element completely; it takes up no space.';
      if (v === 'block') return 'Makes the element take the full width and start on its own line.';
      if (v === 'inline-block') return 'Lets the element sit in a line like text while still accepting width, height and padding.';
      break;
    case 'justify-content': {
      const m: Record<string, string> = {
        'space-between': 'Pushes the first item to the left edge, the last to the right edge, and spreads the rest evenly between them: the classic navbar look.',
        center: 'Gathers the items in the middle of the row.',
        'flex-start': 'Packs the items at the start of the row (the left).',
        'flex-end': 'Packs the items at the end of the row (the right).',
        'space-around': 'Puts equal space around every item.',
        'space-evenly': 'Makes every gap exactly equal, including the edges.',
      };
      if (m[v]) return m[v]!;
      break;
    }
    case 'align-items':
      if (v === 'center') return 'Lines the items up through their middles, so items of different heights look neat on one line.';
      break;
    case 'flex-direction':
      if (v === 'column') return 'Stacks the flex items on top of each other instead of in a row.';
      break;
    case 'gap':
      return `Leaves ${value} of space between each item.`;
    case 'padding':
      return spacing(value, true);
    case 'margin':
      return spacing(value, false);
    case 'color':
      return `Makes the text ${value}.`;
    case 'background-color':
    case 'background':
      return /gradient|url\(/.test(v) ? 'Sets a background image or gradient.' : `Paints the background ${value}.`;
    case 'font-size':
      return `Makes the text ${value} tall.`;
    case 'font-family':
      return `Uses the font ${value.split(',')[0]!.replace(/["']/g, '')}${value.includes(',') ? ', with backups if it isn\'t available' : ''}.`;
    case 'font-weight':
      return v === 'bold' || v === '700' ? 'Makes the text bold.' : `Sets how bold the text is to ${value}.`;
    case 'text-decoration':
      if (v === 'none') return 'Removes the underline (links are underlined by default).';
      break;
    case 'text-align':
      return `Aligns the text to the ${v === 'center' ? 'center' : v}.`;
    case 'width':
    case 'height':
    case 'max-width':
    case 'min-height':
      return `Sets the ${prop.replace('-', ' ')} to ${value}.`;
    case 'border':
      return `Draws a border: ${value}.`;
    case 'border-radius':
      return `Rounds the corners by ${value}.`;
    case 'list-style':
    case 'list-style-type':
      if (v === 'none') return 'Removes the bullet points from the list.';
      break;
    case 'cursor':
      if (v === 'pointer') return 'Shows a hand cursor on hover, telling people "you can click this".';
      break;
    case 'position':
      if (v === 'sticky') return 'Makes the element stick in place once you scroll to it (add top: 0 for a sticky navbar).';
      break;
    case 'transition':
      return `Animates changes smoothly (${value}) instead of snapping instantly.`;
  }
  const fact = CSS_PROPS[prop];
  return fact ? `Sets ${prop} to ${value}. ${fact.what}` : `Sets ${prop} to ${value}.`;
}

function openingRuleLine(lines: readonly string[], index: number): number | null {
  let depth = 0;
  for (let i = index; i >= 0; i--) {
    const text = i === index ? lines[i]!.slice(0, lines[i]!.lastIndexOf('}')) : lines[i]!;
    for (let k = text.length - 1; k >= 0; k--) {
      if (text[k] === '}') depth++;
      else if (text[k] === '{') {
        if (depth === 0) return i + 1;
        depth--;
      }
    }
  }
  return null;
}

function describeCss(lines: readonly string[], index: number): LineExplanation {
  const line = lines[index]!;
  const t = line.trim();
  const pieces: Piece[] = [];

  if (/^\/\*/.test(t)) return { summary: `A comment: a note for humans${t.length > 4 ? `, saying ${q(short(t.replace(/^\/\*\s*|\s*\*\/$/g, '')))}` : ''}. The browser ignores it.`, pieces };
  if (/^}\s*$/.test(t)) {
    const from = openingRuleLine(lines, index);
    return { summary: `Closes the rule${from ? ` that started on line ${from}` : ''}. Settings after this belong to the next rule.`, pieces };
  }
  const media = /^@media\s*(.*?)\s*{?$/.exec(t);
  if (media) {
    const max = /max-width:\s*([\d.]+\w+)/.exec(media[1]!);
    const min = /min-width:\s*([\d.]+\w+)/.exec(media[1]!);
    const when = max ? `the screen is ${max[1]} wide or narrower (phones and small tablets)` : min ? `the screen is at least ${min[1]} wide (bigger screens)` : media[1]!;
    return { summary: `A media query: the rules inside only apply when ${when}. This is how sites adapt to phones.`, pieces };
  }
  if (/^@import/.test(t)) return { summary: 'Loads another CSS file (often a web font).', pieces };
  if (/^@keyframes/.test(t)) return { summary: 'Defines the steps of an animation you can use with the animation property.', pieces };

  const sel = /^([^{}:;]+?|[^{};]+:(?:hover|focus|active|visited|first-child|last-child|root)[^{};]*?)\s*{\s*(.*)$/.exec(t);
  if (sel && !/^[\w-]+\s*:\s*[^{]+;/.test(t)) {
    const selectors = sel[1]!.split(',').map((s) => s.trim());
    pieces.push({ term: `${sel[1]} { }`, kind: 'CSS selector', what: `Chooses ${selectors.map(selectorPhrase).join(', and ')}.`, why: 'Every setting between the braces applies to whatever the selector chooses.' });
    return { summary: `Starts a style rule for ${selectors.map(selectorPhrase).join(', and ')}. The settings between { and } apply to it.`, pieces };
  }

  const decl = /^([\w-]+)\s*:\s*([^;{}]*);?/.exec(t);
  if (decl) {
    const prop = decl[1]!.toLowerCase();
    const value = decl[2]!.trim();
    pieces.push(...piece('CSS property', prop, CSS_PROPS[prop]));
    for (const word of value.toLowerCase().split(/\s+/)) pieces.push(...piece('CSS value', word, CSS_VALUES[word]));
    return { summary: value ? declSentence(prop, value) : `Starts the ${prop} setting, but it has no value yet.`, pieces: uniquePieces(pieces) };
  }
  return { summary: 'A line of CSS. Settings are written property: value; inside a rule\'s { }.', pieces };
}

// ---------------------------------------------------------------- JavaScript (basics)

function describeJs(line: string): LineExplanation {
  const t = line.trim();
  const js = (term: string, what: string, why: string): Piece => ({ term, kind: 'JavaScript', what, why });
  let m: RegExpExecArray | null;
  if (/^\/\//.test(t)) return { summary: 'A comment: a note for humans. JavaScript ignores it.', pieces: [] };
  if ((m = /^(const|let|var)\s+(\w+)\s*=\s*(.+?);?$/.exec(t))) {
    const kind = m[1]!;
    return {
      summary: `Creates a ${kind === 'const' ? 'constant' : 'variable'} named ${m[2]} and stores ${q(short(m[3]!))} in it${kind === 'const' ? '. It can\'t be re-assigned later' : ''}.`,
      pieces: [js(kind, kind === 'const' ? 'Declares a value that won\'t be re-assigned.' : 'Declares a variable that can change.', 'Prefer const; use let only when the value must change. Avoid var.')],
    };
  }
  if ((m = /^function\s+(\w+)\s*\(([^)]*)\)/.exec(t))) return { summary: `Defines a function named ${m[1]}${m[2] ? ` that takes ${m[2]}` : ''}. Its code runs each time you call ${m[1]}().`, pieces: [js('function', 'A reusable block of code.', 'Write it once, run it many times.')] };
  if ((m = /console\.log\((.*)\)/.exec(t))) return { summary: `Prints ${q(short(m[1]!))} to the browser console (open it with F12). Developers use it to check values.`, pieces: [] };
  if ((m = /document\.querySelector(All)?\((['"`])(.+?)\2\)/.exec(t))) return { summary: `Finds ${m[1] ? 'every element' : 'the first element'} on the page matching the CSS selector ${q(m[3]!)}, so the code can change it.`, pieces: [] };
  if ((m = /addEventListener\((['"`])(\w+)\1/.exec(t))) return { summary: `Runs the code inside whenever a ${q(m[2]!)} event happens (for example, a click).`, pieces: [js('addEventListener', 'Waits for something to happen, then runs your code.', 'This is how pages react to people.')] };
  if (/^if\s*\(/.test(t)) return { summary: 'Checks a condition; the code inside { } only runs if it is true.', pieces: [] };
  if (/^else/.test(t)) return { summary: 'Runs the code inside when the condition above was false.', pieces: [] };
  if (/^for\s*\(/.test(t)) return { summary: 'A loop: repeats the code inside for each step.', pieces: [] };
  if (/^return\b/.test(t)) return { summary: 'Sends a value back from the function and stops it.', pieces: [] };
  if (/^}\s*\)?;?$/.test(t)) return { summary: 'Closes the block opened above.', pieces: [] };
  if (/\.textContent\s*=/.test(t)) return { summary: 'Changes the text shown inside an element.', pieces: [] };
  if (/\.classList\.(add|remove|toggle)/.test(t)) return { summary: 'Adds, removes or toggles a CSS class on an element, which changes its style.', pieces: [] };
  return { summary: 'A line of JavaScript.', pieces: [] };
}

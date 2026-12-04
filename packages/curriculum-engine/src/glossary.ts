/**
 * Beginner glossary for "Explain this line": what each piece of code is and,
 * more importantly, why it's there. Deterministic and instant; the local LLM
 * handles anything that isn't in here.
 */

export interface GlossaryEntry {
  term: string;
  kind: 'HTML tag' | 'HTML attribute' | 'CSS property' | 'CSS value' | 'CSS selector';
  what: string;
  why: string;
}

const TAGS: Record<string, [string, string]> = {
  '!doctype': ['Declares this file as a modern HTML5 document.', 'Without it, browsers fall back to "quirks mode" and lay pages out using old, inconsistent rules.'],
  html: ['The root element that wraps the whole page.', 'Everything else must live inside it; lang="en" also tells screen readers which language to speak.'],
  head: ['Holds information about the page: title, styles, metadata.', 'Nothing in <head> is shown on the page itself; it configures how the page behaves.'],
  body: ['Holds everything visitors actually see.', 'Text, images, links and your navbar all go inside <body>.'],
  title: ['The text shown in the browser tab.', 'It is also the headline search engines display, so make it describe the page.'],
  meta: ['Extra information about the page for the browser.', 'charset makes accents and emoji display correctly; viewport makes the page fit phone screens.'],
  link: ['Connects another file to this page, usually a stylesheet.', 'It lets one styles.css style every page of your site.'],
  style: ['CSS written directly inside the HTML file.', 'Handy for tiny demos; real sites keep CSS in a separate file.'],
  script: ['Loads or contains JavaScript.', 'JavaScript adds behaviour: reacting to clicks, loading data, animations.'],
  nav: ['A section of navigation links.', 'It tells browsers, search engines and screen readers that these are the main links, so blind users can jump straight to them.'],
  a: ['An anchor: a clickable link.', 'href sets where it goes; the text between the tags is what people click.'],
  div: ['A generic box with no meaning.', 'Use it only for layout when no meaningful tag (nav, header, section…) fits.'],
  span: ['A generic inline wrapper for a bit of text.', 'Useful to style part of a sentence without changing its meaning.'],
  header: ['The introductory area of a page or section.', 'Usually holds the logo and the navbar.'],
  footer: ['The closing area of a page or section.', 'Usually holds contact info, copyright and secondary links.'],
  main: ['The main content of the page.', 'There should be one per page; assistive tech can skip straight to it.'],
  section: ['A themed group of content, usually with a heading.', 'It gives your page an outline that search engines and screen readers understand.'],
  h1: ['The top-level heading.', 'Use one per page: it tells everyone what the page is about.'],
  h2: ['A second-level heading.', 'Headings form the outline of your page, like chapters in a book.'],
  p: ['A paragraph of text.', 'Browsers add space between paragraphs so text is easy to read.'],
  img: ['Displays an image.', 'src says which file to show; alt describes it for people who can\'t see it.'],
  ul: ['An unordered (bulleted) list.', 'Each item goes in an <li>. Many navbars are built from lists.'],
  li: ['One item in a list.', 'It must live inside <ul> or <ol>.'],
  button: ['A clickable button.', 'Use it for actions (submit, open menu); use <a> for going to another page.'],
};

const ATTRS: Record<string, [string, string]> = {
  href: ['The destination of a link or linked file.', '"#about" jumps to the element with id="about"; "styles.css" loads that file.'],
  rel: ['Says how the linked file relates to this page.', 'rel="stylesheet" tells the browser to use the file as CSS.'],
  src: ['The file to load, for images and scripts.', 'The path is relative to this HTML file unless it starts with http.'],
  alt: ['Text that describes an image.', 'Screen readers read it aloud, and it appears if the image fails to load.'],
  class: ['A reusable label for styling.', 'Many elements can share a class; CSS targets it with a dot, like .navbar.'],
  id: ['A unique name for one element.', 'Links can jump to it with #name; use each id only once per page.'],
  lang: ['The language of the page.', 'Screen readers pick the right pronunciation, and browsers can offer translation.'],
  charset: ['The text encoding of the file.', 'UTF-8 supports every language and emoji.'],
  name: ['Names a meta tag or form field.', 'For meta, it says which setting the content attribute holds.'],
  content: ['The value of a meta setting.', 'For viewport it is usually "width=device-width, initial-scale=1.0".'],
};

const PROPS: Record<string, [string, string]> = {
  display: ['Controls how an element lays out itself and its children.', 'display: flex turns an element into a flex container, so its children line up in a row.'],
  'justify-content': ['How flex items share leftover space along the row.', 'space-between pushes the first and last items to the edges, the classic navbar look.'],
  'align-items': ['How flex items line up across the row (vertically).', 'center keeps the logo and links nicely on one line even when their heights differ.'],
  'flex-direction': ['The direction flex items flow: row or column.', 'row is the default; column stacks items again, often used on phones.'],
  gap: ['Space between flex or grid items.', 'Cleaner than adding margins to every item.'],
  padding: ['Space inside an element, between its border and its content.', 'It gives content breathing room. Two values mean top/bottom, then left/right.'],
  margin: ['Space outside an element, pushing neighbours away.', 'margin: 0 auto centers a fixed-width block horizontally.'],
  color: ['The text color.', 'Keep enough contrast with the background so everyone can read it.'],
  background: ['The background color or image.', 'A shorthand that can set color, image and position at once.'],
  'background-color': ['The background color.', 'Use it to make sections or the navbar stand out.'],
  'font-size': ['How big the text is.', 'rem units scale with the user\'s browser settings, which helps accessibility.'],
  'font-family': ['Which typeface to use.', 'List fallbacks, ending with a generic family like sans-serif.'],
  'font-weight': ['How bold the text is.', '400 is normal, 700 is bold.'],
  'text-decoration': ['Lines on text, like underlines.', 'text-decoration: none removes the default underline from links.'],
  border: ['A line around the element.', 'Shorthand for width, style and color, e.g. 1px solid #ddd.'],
  'border-radius': ['Rounds the corners.', 'Large values make pills and circles.'],
  width: ['How wide the element is.', 'Prefer max-width so layouts can shrink on small screens.'],
  height: ['How tall the element is.', 'Usually let content decide the height; fixed heights cause overflow.'],
  'max-width': ['The widest the element may get.', 'Keeps lines of text readable on big screens.'],
  position: ['How the element is positioned: static, relative, absolute, fixed, sticky.', 'position: sticky keeps a navbar visible while you scroll.'],
};

const VALUES: Record<string, [string, string]> = {
  flex: ['Makes the element a flex container.', 'Its children line up in a row and can be spaced and aligned easily.'],
  grid: ['Makes the element a grid container.', 'Great for two-dimensional layouts: rows and columns at once.'],
  'space-between': ['Puts all leftover space between items.', 'First item hugs the left edge, last hugs the right.'],
  center: ['Centers items.', 'Used with justify-content (along the row) or align-items (across it).'],
  none: ['Turns a feature off.', 'display: none hides an element; text-decoration: none removes underlines.'],
};

function entry(kind: GlossaryEntry['kind'], term: string, pair: [string, string] | undefined): GlossaryEntry[] {
  return pair ? [{ term, kind, what: pair[0], why: pair[1] }] : [];
}

function unique(entries: GlossaryEntry[]): GlossaryEntry[] {
  const seen = new Set<string>();
  return entries.filter((e) => {
    const key = `${e.kind}:${e.term}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** Explain the pieces of one line of code. */
export function explainLine(line: string, language: string): GlossaryEntry[] {
  const out: GlossaryEntry[] = [];
  if (language === 'html') {
    if (/<!doctype/i.test(line)) out.push(...entry('HTML tag', '<!DOCTYPE html>', TAGS['!doctype']));
    for (const m of line.matchAll(/<\/?([a-zA-Z][\w-]*)/g)) {
      const tag = m[1]!.toLowerCase();
      out.push(...entry('HTML tag', `<${tag}>`, TAGS[tag]));
    }
    for (const m of line.matchAll(/\s([a-zA-Z-]+)\s*=/g)) {
      const attr = m[1]!.toLowerCase();
      out.push(...entry('HTML attribute', attr, ATTRS[attr]));
    }
  } else if (language === 'css') {
    const selector = /^\s*([^{}:;]+?)\s*\{/.exec(line);
    if (selector) {
      const sel = selector[1]!.trim();
      const what = sel.startsWith('.')
        ? `Selects every element with class="${sel.slice(1)}".`
        : sel.startsWith('#')
          ? `Selects the one element with id="${sel.slice(1)}".`
          : `Selects every <${sel}> element on the page.`;
      out.push({ term: `${sel} { }`, kind: 'CSS selector', what, why: 'The declarations inside the braces apply to everything this selector matches.' });
    }
    for (const m of line.matchAll(/([a-zA-Z-]+)\s*:\s*([^;{}]+)/g)) {
      const prop = m[1]!.toLowerCase();
      out.push(...entry('CSS property', prop, PROPS[prop]));
      for (const v of m[2]!.trim().toLowerCase().split(/\s+/)) out.push(...entry('CSS value', v, VALUES[v]));
    }
  }
  return unique(out);
}

/** Look up a single word, e.g. for editor hovers. */
export function explainTerm(word: string, language: string): GlossaryEntry | undefined {
  const w = word.toLowerCase();
  if (language === 'css') return entry('CSS property', w, PROPS[w])[0] ?? entry('CSS value', w, VALUES[w])[0];
  if (language === 'html') return entry('HTML tag', `<${w}>`, TAGS[w])[0] ?? entry('HTML attribute', w, ATTRS[w])[0];
  return undefined;
}

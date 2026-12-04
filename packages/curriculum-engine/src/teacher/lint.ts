/**
 * Beginner-friendly mistake finder. Each problem says what is wrong, why it
 * matters, and exactly how to fix it, in plain English. Deterministic and
 * instant, so it can run on every keystroke.
 */
import postcss, { type CssSyntaxError, type Declaration, type Rule } from 'postcss';
import {
  COLOR_PROPS,
  CSS_PROPERTY_NAMES,
  HEAD_TAGS,
  HTML_TAG_NAMES,
  KEYWORD_VALUES,
  KNOWN_ATTRS,
  LENGTH_PROPS,
  NAMED_COLORS,
  VOID_TAGS,
  suggest,
} from './knowledge.ts';

export type Severity = 'error' | 'warning' | 'info';

export interface Mistake {
  /** 1-based line and column where the problem starts. */
  line: number;
  column: number;
  endColumn: number;
  severity: Severity;
  /** One short sentence: what is wrong. */
  title: string;
  /** Why it matters, in plain words. */
  explain: string;
  /** Exactly what to do. */
  fix: string;
}

export function lint(text: string, language: string): Mistake[] {
  if (language === 'html') return lintHtml(text);
  if (language === 'css') return lintCss(text);
  return [];
}

// ---------------------------------------------------------------- helpers

function lineIndex(src: string) {
  const starts = [0];
  for (let i = 0; i < src.length; i++) if (src[i] === '\n') starts.push(i + 1);
  return (offset: number) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (starts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, column: offset - starts[lo]! + 1 };
  };
}

const bySeverity: Record<Severity, number> = { error: 0, warning: 1, info: 2 };
const sortMistakes = (list: Mistake[]) => list.sort((a, b) => bySeverity[a.severity] - bySeverity[b.severity] || a.line - b.line || a.column - b.column);

// ---------------------------------------------------------------- HTML

interface OpenTag {
  name: string;
  line: number;
  column: number;
  length: number;
}

export function lintHtml(src: string): Mistake[] {
  const at = lineIndex(src);
  const out: Mistake[] = [];
  const stack: OpenTag[] = [];
  const add = (offset: number, length: number, severity: Severity, title: string, explain: string, fix: string) => {
    const p = at(offset);
    out.push({ line: p.line, column: p.column, endColumn: p.column + Math.max(1, length), severity, title, explain, fix });
  };

  let sawDoctype = false;
  let sawHead = false;
  let sawHtml = false;
  let htmlHasLang = false;
  let sawAnyTag = false;
  const ids = new Map<string, number>();
  const headTagsOutsideHead: { name: string; offset: number; length: number; inBody: boolean }[] = [];

  let i = 0;
  while (i < src.length) {
    const lt = src.indexOf('<', i);
    if (lt === -1) break;

    // Comments
    if (src.startsWith('<!--', lt)) {
      const end = src.indexOf('-->', lt + 4);
      if (end === -1) {
        add(lt, 4, 'error', 'This comment is never closed.', 'Everything after <!-- is hidden until the browser finds -->, so the rest of your page disappears.', 'Add --> where the comment should end.');
        break;
      }
      i = end + 3;
      continue;
    }

    // Doctype
    if (/^<!doctype/i.test(src.slice(lt, lt + 9))) {
      sawDoctype = true;
      const end = src.indexOf('>', lt);
      i = end === -1 ? src.length : end + 1;
      continue;
    }

    const m = /^<(\/?)([a-zA-Z][\w-]*)/.exec(src.slice(lt, lt + 64));
    if (!m) {
      i = lt + 1;
      continue;
    }
    sawAnyTag = true;
    const closing = m[1] === '/';
    const rawName = m[2]!;
    const name = rawName.toLowerCase();

    // Read to the end of the tag, respecting quotes.
    let j = lt + m[0].length;
    let quote: string | null = null;
    let quoteStart = -1;
    let end = -1;
    let brokeAt = -1;
    for (; j < src.length; j++) {
      const ch = src[j]!;
      if (quote) {
        if (ch === quote) quote = null;
        else if (ch === '\n' && /^\s*<[a-zA-Z/!]/.test(src.slice(j + 1, j + 40))) {
          brokeAt = j;
          break;
        }
        continue;
      }
      if (ch === '"' || ch === "'") {
        quote = ch;
        quoteStart = j;
        continue;
      }
      if (ch === '>') {
        end = j;
        break;
      }
      if (ch === '<') {
        brokeAt = j;
        break;
      }
    }

    if (end === -1) {
      if (quote) {
        add(quoteStart, 1, 'error', 'This quote mark is never closed.', `An attribute value starts with ${quote} but has no closing ${quote}, so the browser swallows the code that follows.`, `Add the closing ${quote} at the end of the value.`);
      } else {
        add(lt, m[0].length, 'error', `The <${rawName}> tag is missing its closing >.`, 'A tag must end with >. Without it, the browser reads the next lines as part of this tag.', `Add > at the end of ${closing ? '</' : '<'}${rawName}.`);
      }
      i = brokeAt === -1 ? src.length : brokeAt;
      if (!closing && !VOID_TAGS.has(name)) stack.push({ name, ...at(lt), length: m[0].length });
      continue;
    }

    const tagText = src.slice(lt, end + 1);
    const selfClosing = /\/\s*>$/.test(tagText);
    i = end + 1;

    // Unknown tag names (typos)
    if (!HTML_TAG_NAMES.has(name) && !name.includes('-')) {
      const s = suggest(name, HTML_TAG_NAMES);
      add(lt + (closing ? 2 : 1), rawName.length, 'error', `<${rawName}> isn't an HTML tag.`, `Browsers only understand a fixed set of tags, so they treat <${rawName}> as a meaningless box.`, s ? `Did you mean <${closing ? '/' : ''}${s}>? Fix the spelling.` : 'Check the spelling, or pick a real tag such as <div>, <section> or <p>.');
    }

    if (closing) {
      if (VOID_TAGS.has(name)) {
        add(lt, tagText.length, 'error', `<${name}> never has a closing tag.`, `<${name}> is an "empty" element: it can't contain anything, so there is nothing to close.`, `Delete </${rawName}>.`);
        continue;
      }
      const idx = stack.map((t) => t.name).lastIndexOf(name);
      if (idx === -1) {
        add(lt, tagText.length, 'error', `This </${rawName}> has nothing to close.`, `There's no open <${rawName}> before it, so the browser ignores it. Often the opening tag is missing or misspelled.`, `Add <${rawName}> where it should start, or delete this </${rawName}>.`);
        continue;
      }
      for (const unclosed of stack.splice(idx + 1).reverse()) {
        out.push(unclosedMistake(unclosed, `before </${rawName}> on line ${at(lt).line}`));
      }
      stack.pop();
      continue;
    }

    // Opening tag
    const parents = stack.map((t) => t.name);
    if (name === 'html') {
      sawHtml = true;
      htmlHasLang = /\slang\s*=/i.test(tagText);
    }
    if (name === 'head') sawHead = true;
    if (HEAD_TAGS.has(name) && !parents.includes('head') && !(name === 'link' && !/stylesheet/i.test(tagText))) {
      headTagsOutsideHead.push({ name, offset: lt, length: m[0].length, inBody: parents.includes('body') });
    }
    if (parents.at(-1) === 'head' && /^(h[1-6]|p|div|nav|header|footer|main|section|article|ul|ol|img|a|button|form|table|span)$/.test(name)) {
      add(lt, m[0].length, 'warning', `<${name}> is visible content, so it belongs in <body>.`, '<head> holds settings only; anything visible there is moved or hidden by the browser.', `Close </head> before this line and open <body>, then put <${name}> inside <body>.`);
    }
    if (name === 'li' && !parents.some((p) => p === 'ul' || p === 'ol' || p === 'menu')) {
      add(lt, m[0].length, 'warning', '<li> must be inside a <ul> or <ol>.', 'A list item on its own is invalid HTML, and screen readers won\'t announce it as a list.', 'Wrap your <li> items in <ul> … </ul>.');
    }

    // Attributes
    const attrPart = tagText.slice(m[0].length, tagText.length - (selfClosing ? 2 : 1));
    const attrOffset = lt + m[0].length;
    const attrs = new Map<string, string>();
    for (const am of attrPart.matchAll(/([^\s=/"'>]+)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g)) {
      const an = am[1]!.toLowerCase();
      const value = (am[2] ?? '').replace(/^["']|["']$/g, '');
      attrs.set(an, value);
      if (!KNOWN_ATTRS.has(an) && !an.startsWith('data-') && !an.startsWith('aria-') && !an.startsWith('on') && !an.startsWith(':') && !an.startsWith('@')) {
        const s = suggest(an, KNOWN_ATTRS);
        if (s) add(attrOffset + am.index!, am[1]!.length, 'error', `"${am[1]}" isn't an attribute. Did you mean ${s}?`, `The browser ignores attributes it doesn't know, so ${s === 'href' ? 'this link goes nowhere' : 'this setting has no effect'}.`, `Change ${am[1]} to ${s}.`);
      }
      if (an === 'id' && value) {
        if (ids.has(value)) add(attrOffset + am.index!, am[0].length, 'warning', `The id "${value}" is used twice.`, `An id must be unique, like a passport number. Links to #${value} and JavaScript will only find the first one (line ${ids.get(value)}).`, 'Rename one of them, or use class="…" if you want to share a style.');
        else ids.set(value, at(lt).line);
      }
      if (am[2] && !/^["']/.test(am[2]) && /[^\w#./:-]/.test(am[2])) {
        add(attrOffset + am.index!, am[0].length, 'warning', 'Put attribute values in quotes.', 'Without quotes, a value stops at the first space and some characters break it.', `Write ${am[1]}="${value}".`);
      }
    }

    if (name === 'img' && !attrs.has('alt')) add(lt, m[0].length, 'warning', 'This image has no alt text.', 'Blind visitors hear nothing useful, and Google can\'t tell what the picture shows.', 'Add alt="a short description of the image". Use alt="" only for purely decorative images.');
    if (name === 'img' && !attrs.get('src')) add(lt, m[0].length, 'error', 'This image has no src.', 'src is the image file to show; without it nothing appears.', 'Add src="images/photo.jpg" with the path to your image.');
    if (name === 'a' && !attrs.has('href')) add(lt, m[0].length, 'info', 'This link has no href yet.', 'Without href it isn\'t a real link: it can\'t be clicked or reached with the keyboard.', 'Add href="#section", href="page.html" or a full https:// address.');
    if (name === 'link' && /stylesheet/i.test(attrs.get('rel') ?? '') && !attrs.get('href')) add(lt, m[0].length, 'error', 'This stylesheet link has no href.', 'href tells the browser which CSS file to load.', 'Add href="styles.css".');
    if (selfClosing && !VOID_TAGS.has(name) && HTML_TAG_NAMES.has(name)) {
      add(lt, tagText.length, 'warning', `<${name} /> doesn't close itself in HTML.`, `Only empty elements like <img> can be written with />. The browser treats <${name} /> as an opening tag.`, `Write <${name}></${name}> instead.`);
      stack.push({ name, ...at(lt), length: m[0].length });
      continue;
    }

    if (!VOID_TAGS.has(name)) {
      stack.push({ name, ...at(lt), length: m[0].length });
      if (name === 'script' || name === 'style') {
        const close = src.toLowerCase().indexOf(`</${name}`, i);
        if (close === -1) i = src.length;
        else i = close;
      }
    }
  }

  for (const unclosed of stack.reverse()) out.push(unclosedMistake(unclosed, 'where it should end'));

  // Whole-page checks, once the student is writing a full page.
  const fullPage = sawHtml || sawDoctype || sawHead || /<body/i.test(src);
  if (fullPage) {
    if (!sawDoctype) out.push({ line: 1, column: 1, endColumn: 2, severity: 'warning', title: 'The page has no <!DOCTYPE html>.', explain: 'Without it, browsers use "quirks mode": old rules that make layouts behave strangely.', fix: 'Add <!DOCTYPE html> as the very first line.' });
    if (sawHtml && !htmlHasLang) {
      const off = src.search(/<html/i);
      add(off, 5, 'info', 'Tell browsers the page language.', 'lang helps screen readers pronounce words correctly and lets browsers offer translation.', 'Change <html> to <html lang="en">.');
    }
  }
  for (const t of headTagsOutsideHead) {
    if (!sawHead) add(t.offset, t.length, 'warning', `<${t.name}> belongs inside <head>, and your page has no <head> yet.`, `<head> holds the page's settings: the tab title, the character set, and links to CSS. Browsers expect <${t.name}> there.`, `Add <head> on the line after <html>, move <${t.name}> inside it, then close it with </head> before <body>.`);
    else if (t.inBody) add(t.offset, t.length, 'warning', `Move <${t.name}> up into <head>.`, `<${t.name}> is a page setting, not visible content, so it belongs in <head>.`, `Cut this line and paste it between <head> and </head>.`);
  }

  void sawAnyTag;
  return sortMistakes(out);
}

function unclosedMistake(t: OpenTag, where: string): Mistake {
  const soft = t.name === 'p' || t.name === 'li' || t.name === 'html' || t.name === 'head' || t.name === 'body';
  return {
    line: t.line,
    column: t.column,
    endColumn: t.column + t.length,
    severity: soft ? 'warning' : 'error',
    title: `<${t.name}> is opened here but never closed.`,
    explain: soft
      ? `Browsers will guess where <${t.name}> ends, but guesses can break your layout. Professionals always close it.`
      : `Everything after this line counts as inside <${t.name}> until it's closed, which can break the layout.`,
    fix: `Add </${t.name}> ${where}.`,
  };
}

// ---------------------------------------------------------------- CSS

function cssSyntaxMistake(e: CssSyntaxError, src: string): Mistake {
  const line = e.line ?? 1;
  const column = e.column ?? 1;
  const text = src.split('\n')[line - 1] ?? '';
  const base = { line, column, endColumn: Math.max(column + 1, text.length + 1), severity: 'error' as const };
  switch (e.reason) {
    case 'Missed semicolon':
      return { ...base, title: 'A semicolon ; is missing.', explain: 'Every property: value pair ends with ;. Without it the browser reads two settings as one and ignores both.', fix: 'Add ; at the end of this line.' };
    case 'Unclosed block':
      return { ...base, title: 'This { is never closed.', explain: 'Each rule opens with { and must close with }. Otherwise every rule after it is swallowed.', fix: 'Add } after the last setting of this rule.' };
    case 'Unexpected }':
      return { ...base, title: 'This } has nothing to close.', explain: 'There\'s no matching { before it, so the browser gets confused about where rules start and end.', fix: 'Delete this }, or add the missing selector and { above.' };
    case 'Unclosed string':
      return { ...base, title: 'A quote mark is never closed.', explain: 'Text in quotes must start and end with the same mark.', fix: 'Add the closing " or \'.' };
    case 'Unclosed comment':
      return { ...base, title: 'This comment is never closed.', explain: 'Everything after /* is ignored until */.', fix: 'Add */ where the comment should end.' };
    case 'Unclosed bracket':
      return { ...base, title: 'A bracket ( is never closed.', explain: 'Functions like rgb( … ) and url( … ) need both brackets.', fix: 'Add the closing ).' };
    default:
      if (/=/.test(text) && !/[<>]=/.test(text)) {
        return { ...base, title: 'Use a colon : here, not =.', explain: 'CSS settings are written property: value; (HTML attributes use =, CSS doesn\'t).', fix: 'Replace = with : .' };
      }
      if (/^\s*[\w-]+\s+[^:;{}]+;?\s*$/.test(text) && !/{/.test(text)) {
        return { ...base, title: 'A colon : is missing.', explain: 'Each setting needs a colon between the property and its value, like color: red;', fix: 'Put : right after the property name.' };
      }
      return { ...base, title: 'The browser can\'t read this line.', explain: 'A CSS setting looks like  property: value;  inside { }. Something here doesn\'t match that shape.', fix: 'Check for a missing colon, semicolon or brace near this spot.' };
  }
}

const CSS_GLOBAL = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);

export function lintCss(src: string): Mistake[] {
  let root;
  try {
    root = postcss.parse(src);
  } catch (e) {
    return [cssSyntaxMistake(e as CssSyntaxError, src)];
  }
  const out: Mistake[] = [];
  const pos = (node: { source?: { start?: { line: number; column: number } } }, length: number, severity: Severity, title: string, explain: string, fix: string) => {
    const line = node.source?.start?.line ?? 1;
    const column = node.source?.start?.column ?? 1;
    out.push({ line, column, endColumn: column + Math.max(1, length), severity, title, explain, fix });
  };

  root.walkRules((rule: Rule) => {
    // Element selectors that aren't real tags (typos like "nva").
    for (const sel of rule.selectors) {
      for (const m of sel.matchAll(/(^|[\s>+~,(])([a-zA-Z][\w-]*)(?=[\s.#:[>+~,)]|$)/g)) {
        const word = m[2]!.toLowerCase();
        if (HTML_TAG_NAMES.has(word) || word.includes('-') || /^(from|to|svg|path|circle|rect|g|line|polygon|text|use)$/.test(word)) continue;
        if (rule.parent?.type === 'atrule' && /keyframes/i.test((rule.parent as { name?: string }).name ?? '')) continue;
        const s = suggest(word, HTML_TAG_NAMES);
        pos(rule, sel.length, 'warning', `There's no <${m[2]}> tag, so this rule styles nothing.`, `A plain word in a selector means a tag name. For a class write .${m[2]}, for an id write #${m[2]}.`, s ? `Did you mean ${s}? Or .${m[2]} for a class.` : `Use .${m[2]} if it's a class name.`);
      }
    }
    if (!rule.nodes?.length) pos(rule, rule.selector.length, 'info', 'This rule is empty.', 'It has no settings between { and }, so it does nothing yet.', 'Add settings like color: navy; inside the braces, or delete the rule.');

    const seen = new Map<string, Declaration>();
    rule.each((node) => {
      if (node.type !== 'decl') return;
      const prop = node.prop.toLowerCase();
      if (seen.has(prop)) pos(node, node.prop.length, 'info', `${node.prop} is set twice in this rule.`, 'Only the last one counts, so the earlier line has no effect.', 'Delete the line you don\'t want.');
      seen.set(prop, node);
    });
  });

  root.walkDecls((decl: Declaration) => {
    const prop = decl.prop.toLowerCase();
    const value = decl.value.trim();
    if (prop.startsWith('--') || prop.startsWith('-webkit-') || prop.startsWith('-moz-') || prop.startsWith('-ms-')) return;
    if (!CSS_PROPERTY_NAMES.has(prop)) {
      const s = suggest(prop, CSS_PROPERTY_NAMES);
      pos(decl, decl.prop.length, 'error', `"${decl.prop}" isn't a CSS property.`, 'The browser skips settings it doesn\'t recognise, so this line does nothing.', s ? `Did you mean ${s}? Change it to ${s}: ${value};` : 'Check the spelling of the property name.');
      return;
    }
    if (!value) {
      pos(decl, decl.prop.length, 'error', `${decl.prop} has no value.`, 'A setting needs a value after the colon.', `Write something like ${decl.prop}: … ;`);
      return;
    }
    if (/var\(|calc\(|env\(/.test(value) || CSS_GLOBAL.has(value.toLowerCase())) return;

    if (LENGTH_PROPS.has(prop)) {
      for (const tok of value.split(/\s+/)) {
        if (/^-?\d*\.?\d+$/.test(tok) && Number(tok) !== 0 && !(prop === 'line-height')) {
          pos(decl, decl.toString().length, 'error', `"${tok}" needs a unit.`, `Is it ${tok} pixels? ${tok} percent? The browser can't guess, so it ignores the whole line. Only 0 works without a unit.`, `Write ${tok}px (pixels), ${Number(tok) / 16}rem, or ${tok}%.`);
          return;
        }
      }
    }

    const allowed = KEYWORD_VALUES[prop];
    if (allowed && /^[a-z-]+$/i.test(value) && !allowed.includes(value.toLowerCase())) {
      const s = suggest(value, allowed);
      pos(decl, decl.toString().length, 'error', `"${value}" isn't a valid value for ${decl.prop}.`, `${decl.prop} only accepts certain words, and the browser ignores anything else.`, s ? `Did you mean ${s}? Write ${decl.prop}: ${s};` : `Use one of: ${allowed.slice(0, 6).join(', ')}.`);
      return;
    }

    if (COLOR_PROPS.has(prop)) {
      if (/^#/.test(value) && !/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(value)) {
        pos(decl, decl.toString().length, 'error', `"${value}" isn't a valid hex colour.`, 'Hex colours use 3 or 6 characters from 0–9 and a–f, like #333 or #6d28d9.', 'Fix the hex code, e.g. #6d28d9.');
      } else if (/^[a-z]+$/i.test(value) && !NAMED_COLORS.has(value.toLowerCase())) {
        const s = suggest(value, NAMED_COLORS);
        pos(decl, decl.toString().length, 'error', `"${value}" isn't a colour the browser knows.`, 'Use a colour name like navy, a hex code like #1e3a8a, or rgb(30, 58, 138).', s ? `Did you mean ${s}?` : 'Try a hex code such as #1e3a8a.');
      }
    }
  });

  return sortMistakes(out);
}

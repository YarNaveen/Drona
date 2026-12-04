/**
 * Deterministic step verification: real parsers (postcss for CSS, parse5 for
 * HTML), no AI tokens. Pure functions so the same code runs in the VS Code
 * extension, in tests, and later in the desktop app.
 */
import postcss, { type AtRule, type Declaration, type Root, type Rule } from 'postcss';
import { parse as parseHtml } from 'parse5';
import type { Check } from '@mentor/shared-protocol';

export interface VerifyInput {
  /** Workspace-relative path -> file text, or undefined when the file doesn't exist. */
  files: Readonly<Record<string, string | undefined>>;
  /** Workspace-relative path of the file open in the editor. */
  activeFile?: string | null;
}

export interface VerifyResult {
  passed: boolean;
  /** Student-facing reasons the step isn't done yet. */
  failures: string[];
}

export function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/^\.\//, '');
}

/** The files a check needs to read. */
export function filesForCheck(check: Check): string[] {
  switch (check.kind) {
    case 'manual':
      return [];
    case 'all':
      return [...new Set(check.checks.flatMap(filesForCheck))];
    default:
      return [normalizePath(check.file)];
  }
}

export function verify(check: Check, input: VerifyInput): VerifyResult {
  const failures = collectFailures(check, input);
  return { passed: check.kind !== 'manual' && failures.length === 0, failures };
}

/**
 * The 1-based line the student should look at for this check, or null.
 * Points at the thing to fix if it exists, otherwise at where to add it.
 */
export function locate(check: Check, input: VerifyInput): number | null {
  if (check.kind === 'all') {
    const target = check.checks.find((c) => collectFailures(c, input).length > 0) ?? check.checks[0];
    return target ? locate(target, input) : null;
  }
  if (check.kind === 'manual' || check.kind === 'fileOpen' || check.kind === 'fileExists') return null;

  const src = input.files[normalizePath(check.file)];
  if (src === undefined) return null;

  switch (check.kind) {
    case 'contains': {
      const m = new RegExp(check.pattern, stripGlobal(check.flags)).exec(src);
      return m ? lineAt(src, m.index) : null;
    }
    case 'htmlElement': {
      const all = htmlElements(src);
      const tag = check.tag.toLowerCase();
      const within = check.within?.toLowerCase();
      const container = within ? all.find((n) => n.nodeName === within) : undefined;
      const match = all.filter((n) => n.nodeName === tag && (!within || hasAncestor(n, within))).at(-1);
      // Nothing yet: point at where it should go (<head> for page settings, else <body>).
      const home = ['link', 'meta', 'title', 'base'].includes(tag) ? 'head' : 'body';
      const target = match ?? container ?? all.find((n) => n.nodeName === home) ?? all.find((n) => n.nodeName === 'html');
      return target?.sourceCodeLocation?.startLine ?? null;
    }
    case 'cssDeclaration': {
      const root = tryParseCss(src);
      if (!root) return null;
      const rules = matchingRules(root, check.selector, check.media);
      const decl = lastDeclaration(rules, check.property);
      const line = decl?.source?.start?.line ?? rules.at(-1)?.source?.start?.line;
      // No rule yet: point at the end of the file, where it should be added.
      return line ?? src.split('\n').length;
    }
  }
}

function collectFailures(check: Check, input: VerifyInput): string[] {
  switch (check.kind) {
    case 'manual':
      return [];
    case 'all':
      return check.checks.flatMap((c) => collectFailures(c, input));
    case 'fileOpen':
      return normalizePath(input.activeFile ?? '') === normalizePath(check.file)
        ? []
        : [`Open ${check.file} in the editor.`];
  }

  const file = normalizePath(check.file);
  const src = input.files[file];
  if (src === undefined) return [`${file} doesn't exist yet.`];

  switch (check.kind) {
    case 'fileExists':
      return [];
    case 'contains':
      return new RegExp(check.pattern, stripGlobal(check.flags)).test(src)
        ? []
        : [check.hint ?? `${file} doesn't contain the expected code yet.`];
    case 'htmlElement':
      return checkHtml(check, file, src);
    case 'cssDeclaration':
      return checkCss(check, file, src);
  }
}

// ---------- HTML ----------

interface HtmlNode {
  nodeName: string;
  attrs?: { name: string; value: string }[];
  childNodes?: HtmlNode[];
  content?: HtmlNode;
  parentNode?: HtmlNode | null;
  sourceCodeLocation?: { startLine: number } | null;
}

/** Elements the student actually wrote (parse5 also invents <html>/<head>/<body>; those have no location). */
function htmlElements(src: string): HtmlNode[] {
  const doc = parseHtml(src, { sourceCodeLocationInfo: true }) as unknown as HtmlNode;
  const out: HtmlNode[] = [];
  const walk = (n: HtmlNode) => {
    if (n.attrs && n.sourceCodeLocation) out.push(n);
    n.childNodes?.forEach(walk);
    if (n.content) walk(n.content);
  };
  walk(doc);
  return out;
}

function hasAncestor(node: HtmlNode, tag: string): boolean {
  for (let p = node.parentNode; p; p = p.parentNode) if (p.nodeName === tag) return true;
  return false;
}

function attrsMatch(node: HtmlNode, wanted: Record<string, string> | undefined): boolean {
  if (!wanted) return true;
  return Object.entries(wanted).every(([name, value]) => {
    const actual = node.attrs?.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value.trim();
    if (actual === undefined) return false;
    if (name.toLowerCase() === 'class') return actual.split(/\s+/).includes(value);
    return actual === value;
  });
}

function checkHtml(check: Extract<Check, { kind: 'htmlElement' }>, file: string, src: string): string[] {
  const all = htmlElements(src);
  const tag = check.tag.toLowerCase();
  const within = check.within?.toLowerCase();
  if (within && !all.some((n) => n.nodeName === within)) {
    return [`Add a <${within}> element to ${file} first.`];
  }
  const candidates = all.filter((n) => n.nodeName === tag && (!within || hasAncestor(n, within)));
  const matching = candidates.filter((n) => attrsMatch(n, check.attrs));
  const need = check.minCount ?? 1;
  if (matching.length >= need) return [];

  const where = within ? ` inside <${within}>` : '';
  if (['link', 'meta', 'title', 'base'].includes(tag) && candidates.length === 0 && !all.some((n) => n.nodeName === 'head')) {
    return [`Your page has no <head> yet. Add <head> right after <html>, then put the <${tag}> inside it.`];
  }
  const attrText = check.attrs
    ? ' ' + Object.entries(check.attrs).map(([k, v]) => `${k}="${v}"`).join(' ')
    : '';
  if (check.attrs && candidates.length > matching.length) {
    return [`Found <${tag}>${where}, but it needs${attrText}.`];
  }
  if (need === 1) return [`Couldn't find <${tag}${attrText}>${where} in ${file} yet.`];
  return [`Found ${matching.length} <${tag}>${where} — this step needs at least ${need}.`];
}

// ---------- CSS ----------

function tryParseCss(src: string): Root | null {
  try {
    return postcss.parse(src);
  } catch {
    return null;
  }
}

const normSelector = (s: string) =>
  s.trim().replace(/\s+/g, ' ').replace(/\s*([>+~,])\s*/g, '$1').toLowerCase();
const normValue = (v: string) => v.trim().toLowerCase().replace(/\s+/g, ' ').replace(/\s*,\s*/g, ',');

const normMedia = (m: string) => m.toLowerCase().replace(/\s+/g, '').replace(/[()]/g, '');

/**
 * Top-level rules only: a rule inside @media isn't the base style the lesson asks for.
 * With `media`, only rules inside an @media whose condition contains that text.
 */
function matchingRules(root: Root, selector: string, media?: string): Rule[] {
  const wanted = normSelector(selector);
  const rules: Rule[] = [];
  const scan = (container: Root | AtRule) =>
    container.each((node) => {
      if (node.type === 'rule' && node.selectors.some((s) => normSelector(s) === wanted)) rules.push(node);
    });
  if (!media) scan(root);
  else
    root.walkAtRules('media', (at) => {
      if (normMedia(at.params).includes(normMedia(media))) scan(at);
    });
  return rules;
}

/** The declaration that wins the cascade among the matching rules. */
function lastDeclaration(rules: Rule[], property: string): Declaration | undefined {
  const prop = property.toLowerCase();
  return rules
    .flatMap((r) => r.nodes.filter((n): n is Declaration => n.type === 'decl' && n.prop.toLowerCase() === prop))
    .at(-1);
}

function checkCss(check: Extract<Check, { kind: 'cssDeclaration' }>, file: string, src: string): string[] {
  let root: Root;
  try {
    root = postcss.parse(src);
  } catch (err) {
    const e = err as { line?: number; reason?: string; message?: string };
    const at = e.line ? ` on line ${e.line}` : '';
    return [`${file} has a CSS syntax error${at}: ${e.reason ?? e.message}. Look for a missing } or ;.`];
  }
  const rules = matchingRules(root, check.selector, check.media);
  const where = check.media ? ` inside @media (${check.media})` : '';
  if (rules.length === 0) return [`Couldn't find a "${check.selector} { }" rule${where} in ${file} yet.`];
  const decl = lastDeclaration(rules, check.property);
  if (!decl) return [`The "${check.selector}" rule doesn't set ${check.property} yet.`];
  if (check.value !== undefined && normValue(decl.value) !== normValue(check.value)) {
    return [`${check.property} is "${decl.value}" — this step needs "${check.value}".`];
  }
  return [];
}

// ---------- helpers ----------

function lineAt(src: string, index: number): number {
  return src.slice(0, index).split('\n').length;
}

function stripGlobal(flags: string | undefined): string | undefined {
  return flags?.replace(/[gy]/g, '');
}

/** File icons in the style of VS Code's default (Seti) icon theme. */
const ICONS: Record<string, { glyph: string; color: string; size?: number }> = {
  html: { glyph: '<>', color: '#e37933', size: 10 },
  htm: { glyph: '<>', color: '#e37933', size: 10 },
  css: { glyph: '#', color: '#519aba', size: 14 },
  js: { glyph: 'JS', color: '#cbcb41', size: 9 },
  mjs: { glyph: 'JS', color: '#cbcb41', size: 9 },
  ts: { glyph: 'TS', color: '#519aba', size: 9 },
  json: { glyph: '{}', color: '#cbcb41', size: 10 },
  md: { glyph: 'M↓', color: '#519aba', size: 9 },
  txt: { glyph: '≡', color: '#a9a9a9', size: 13 },
  svg: { glyph: '◈', color: '#a074c4', size: 12 },
  png: { glyph: '▣', color: '#a074c4', size: 12 },
  jpg: { glyph: '▣', color: '#a074c4', size: 12 },
  gitignore: { glyph: '◆', color: '#41535b', size: 11 },
};

export function FileIcon({ name }: { name: string }) {
  const ext = name.startsWith('.') ? name.slice(1).toLowerCase() : (name.split('.').pop() ?? '').toLowerCase();
  const icon = ICONS[ext] ?? { glyph: '≡', color: '#a9a9a9', size: 13 };
  return (
    <span className="vs-ficon" style={{ color: icon.color, fontSize: icon.size }} aria-hidden>
      {icon.glyph}
    </span>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronRight, Menu as MenuIcon } from 'lucide-react';

/** One thing the workbench can do: shown in menus and in the Command Palette. */
export interface Command {
  id: string;
  label: string;
  /** Category shown in the Command Palette, e.g. "View" → "View: Toggle Terminal". */
  category?: string;
  keys?: string;
  checked?: boolean;
  disabled?: boolean;
  run: () => void;
}
export type MenuItem = Command | 'sep';
export interface Menu {
  label: string;
  items: MenuItem[];
}

/**
 * VS Code's title-bar menus (File, Edit, Selection, View, Go, Run, Terminal, Help).
 * Hover-to-switch once one is open, Escape or a click outside closes. On narrow
 * screens they fold into one hamburger menu, like VS Code does.
 */
export function MenuBar({ menus }: { menus: Menu[] }) {
  const [open, setOpen] = useState<number | null>(null);
  const [sub, setSub] = useState<number | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open === null) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(null);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(null);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);
  useEffect(() => setSub(null), [open]);

  const run = (c: Command) => {
    if (c.disabled) return;
    setOpen(null);
    c.run();
  };

  const list = (items: MenuItem[]) => (
    <div className="vs-menu" role="menu">
      {items.map((it, i) =>
        it === 'sep' ? (
          <div key={`s${i}`} className="vs-menu-sep" role="separator" />
        ) : (
          <button key={it.id} role="menuitem" className="vs-menu-item" disabled={it.disabled} onClick={() => run(it)}>
            <span className="vs-menu-check">{it.checked && <Check size={14} />}</span>
            <span className="vs-menu-label">{it.label}</span>
            {it.keys && <span className="vs-menu-keys">{it.keys}</span>}
          </button>
        ),
      )}
    </div>
  );

  return (
    <div className="vs-menubar" ref={ref}>
      {/* narrow screens: everything behind one button */}
      <div className="vs-menubar-compact">
        <button className={`vs-mb-btn ${open === -1 ? 'on' : ''}`} onClick={() => setOpen(open === -1 ? null : -1)} aria-label="Application menu" aria-expanded={open === -1}>
          <MenuIcon size={16} />
        </button>
        {open === -1 && (
          <div className="vs-menu" role="menu">
            {menus.map((m, i) => (
              <div key={m.label} className="vs-menu-subwrap" onMouseEnter={() => setSub(i)}>
                <button className={`vs-menu-item ${sub === i ? 'on' : ''}`} onClick={() => setSub(sub === i ? null : i)}>
                  <span className="vs-menu-check" />
                  <span className="vs-menu-label">{m.label}</span>
                  <ChevronRight size={14} />
                </button>
                {sub === i && <div className="vs-submenu">{list(m.items)}</div>}
              </div>
            ))}
          </div>
        )}
      </div>
      <div className="vs-menubar-full">
        {menus.map((m, i) => (
          <div key={m.label} className="vs-mb-wrap">
            <button
              className={`vs-mb-btn ${open === i ? 'on' : ''}`}
              onClick={() => setOpen(open === i ? null : i)}
              onMouseEnter={() => open !== null && open !== -1 && setOpen(i)}
              aria-expanded={open === i}
            >
              {m.label}
            </button>
            {open === i && list(m.items)}
          </div>
        ))}
      </div>
    </div>
  );
}

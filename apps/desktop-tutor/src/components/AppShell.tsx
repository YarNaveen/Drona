import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  Bell,
  BellOff,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Folder,
  FolderOpen,
  LayoutGrid,
  Library,
  LogOut,
  Menu as MenuIcon,
  PencilLine,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { Course } from '@mentor/curriculum-engine/types';
import { signOut, type User } from '../lib/auth';
import { useBridge } from '../lib/BridgeProvider';
import { courseState, courses } from '../lib/courses';
import { dayLabel, formatTime, initials, relative } from '../lib/format';
import { navigate, trackPath, type Route } from '../lib/router';
import { useStoreVersion } from '../lib/storage';
import { Logo } from './Logo';

interface Props {
  user: User;
  route: Route;
  search: string;
  onSearch: (q: string) => void;
  children: ReactNode;
}

export const CATEGORIES: Course['category'][] = ['Web', 'Backend', 'Mobile', 'Data'];
export const CATEGORY_LABEL: Record<Course['category'], string> = {
  Web: 'Web Development',
  Backend: 'Backend Development',
  Mobile: 'Mobile Development',
  Data: 'Data & SQL',
};

export function AppShell({ user, route, search, onSearch, children }: Props) {
  useStoreVersion();
  const [collapsed, setCollapsed] = useState(false);
  // Phones and small tablets: the sidebar becomes a slide-in drawer.
  const [navOpen, setNavOpen] = useState(false);
  const routeKey = JSON.stringify(route);
  useEffect(() => setNavOpen(false), [routeKey]);
  useEffect(() => {
    if (!navOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setNavOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [navOpen]);
  const now = new Date();
  const states = courses.map((c) => ({ course: c, state: courseState(c, now) }));
  const upcoming = states
    .filter((s) => s.state.next)
    .sort((a, b) => a.state.next!.start.getTime() - b.state.next!.start.getTime());
  const weekEnd = now.getTime() + 7 * 86_400_000;
  const thisWeek = states.reduce((n, s) => n + s.state.plan.filter((p) => p.start.getTime() < weekEnd).length, 0);
  const focus =
    states.find((s) => s.state.status === 'In progress') ?? upcoming[0] ?? { course: courses[0]!, state: states[0]!.state };
  const activeCourseId =
    route.name === 'course' ? route.id : route.name === 'track' ? route.courseId : undefined;

  return (
    <div className={`shell ${collapsed ? 'is-collapsed' : ''} ${navOpen ? 'nav-open' : ''}`}>
      {navOpen && <div className="nav-backdrop" onClick={() => setNavOpen(false)} aria-hidden />}
      <aside className="sidebar" aria-label="Navigation">
        <div className="sb-head">
          <button className="circle-btn sb-collapse" onClick={() => setCollapsed(!collapsed)} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronsRight size={16} /> : <ChevronsLeft size={16} />}
          </button>
          <button className="circle-btn sb-close" onClick={() => setNavOpen(false)} aria-label="Close menu">
            <X size={18} />
          </button>
          {!collapsed && (
            <span className="sb-brand">
              <Logo size={28} /> AI Mentor
            </span>
          )}
        </div>

        {collapsed ? (
          <nav className="sb-mini" aria-label="Main">
            <button className={route.name === 'dashboard' ? 'active' : ''} onClick={() => navigate('/')} aria-label="Dashboard">
              <LayoutGrid size={20} />
            </button>
            <button className={route.name === 'courses' || route.name === 'track' ? 'active' : ''} onClick={() => navigate('/courses')} aria-label="Courses">
              <Library size={20} />
            </button>
            <button className={route.name === 'schedule' ? 'active' : ''} onClick={() => navigate('/schedule')} aria-label="Schedule">
              <CalendarDays size={20} />
            </button>
          </nav>
        ) : (
          <>
            <SearchBox value={search} onChange={onSearch} />

            <div className="sb-section">
              <button
                className={`sb-pill ${route.name === 'dashboard' || route.name === 'schedule' || route.name === 'courses' ? 'active' : ''}`}
                onClick={() => navigate('/')}
              >
                <Sparkles size={17} />
                <span>Overview</span>
                <ChevronDown size={16} className="sb-pill-chev" />
              </button>
              <div className="sb-tree">
                <TreeLink active={route.name === 'dashboard'} onClick={() => navigate('/')}>
                  My Dashboard <ChevronRight size={15} />
                </TreeLink>
                <TreeLink active={route.name === 'courses'} onClick={() => navigate('/courses')}>
                  All Courses <span className="count">{courses.length}</span>
                </TreeLink>
                <TreeLink active={route.name === 'schedule'} onClick={() => navigate('/schedule')}>
                  Class Schedule <span className="count">{thisWeek}</span>
                </TreeLink>
              </div>
            </div>

            <div className="sb-divider" />

            <div className="sb-section grow">
              <div className="sb-label">
                <span>Learning Tracks</span>
                <button className="icon-btn" onClick={() => navigate('/courses')} aria-label="All courses">
                  <PencilLine size={15} />
                </button>
              </div>
              {CATEGORIES.map((cat) => (
                <CategoryFolder
                  key={cat}
                  category={cat}
                  courses={courses.filter((c) => c.category === cat)}
                  activeId={activeCourseId}
                  activeTrack={route.name === 'track' ? route.category : undefined}
                />
              ))}
              <button className="sb-new" onClick={() => navigate('/courses')}>
                <Plus size={15} /> Browse all courses
              </button>
            </div>

            <NextClassCard next={upcoming[0]} />
          </>
        )}
      </aside>

      <section className="main">
        <header className="topbar">
          <button className="menu-btn" onClick={() => setNavOpen(true)} aria-label="Open menu" aria-expanded={navOpen}>
            <MenuIcon size={22} />
          </button>
          <div className="progress-chip">
            <span className="chip-orb" aria-hidden>
              <Sparkles size={18} />
            </span>
            <div className="chip-body">
              <div className="chip-row">
                <strong>{focus.course.title}</strong>
                <span>
                  <b>{focus.state.completedDays}</b> / {focus.course.durationDays} days
                </span>
              </div>
              <div className="bar">
                <div style={{ width: `${Math.max(4, (focus.state.completedDays / focus.course.durationDays) * 100)}%` }} />
              </div>
            </div>
          </div>
          <div className="topbar-right">
            <ConnectionPill />
            <UserMenu user={user} />
          </div>
        </header>
        <div className="main-scroll">{children}</div>
        <nav className="mobile-tabs" aria-label="Main">
          <button className={route.name === 'dashboard' ? 'on' : ''} onClick={() => navigate('/')}>
            <LayoutGrid size={21} />
            <span>Home</span>
          </button>
          <button className={route.name === 'courses' || route.name === 'track' || route.name === 'course' ? 'on' : ''} onClick={() => navigate('/courses')}>
            <Library size={21} />
            <span>Courses</span>
          </button>
          <button className={route.name === 'schedule' ? 'on' : ''} onClick={() => navigate('/schedule')}>
            <CalendarDays size={21} />
            <span>Schedule</span>
          </button>
          <button className={navOpen ? 'on' : ''} onClick={() => setNavOpen(true)}>
            <MenuIcon size={21} />
            <span>Menu</span>
          </button>
        </nav>
      </section>
    </div>
  );
}

function UserMenu({ user }: { user: User }) {
  const [open, setOpen] = useState(false);
  const [notify, setNotify] = useState(() => typeof Notification !== 'undefined' && Notification.permission === 'granted');
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', close);
    return () => window.removeEventListener('mousedown', close);
  }, [open]);
  const askNotify = async () => {
    if (typeof Notification === 'undefined') return;
    setNotify((await Notification.requestPermission()) === 'granted');
  };
  return (
    <div className="user-menu" ref={ref}>
      <button className="user" onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu">
        <span className="avatar">{initials(user.name)}</span>
        <div>
          <strong>{user.name}</strong>
          <span>{user.email}</span>
        </div>
        <ChevronDown size={16} />
      </button>
      {open && (
        <div className="menu" role="menu">
          <button role="menuitem" onClick={askNotify} disabled={notify}>
            {notify ? <Bell size={16} /> : <BellOff size={16} />}
            {notify ? 'Class reminders are on' : 'Turn on class reminders'}
          </button>
          <button role="menuitem" onClick={() => { setOpen(false); navigate('/schedule'); }}>
            <CalendarDays size={16} /> My class schedule
          </button>
          <hr />
          <button role="menuitem" onClick={signOut}>
            <LogOut size={16} /> Sign out
          </button>
        </div>
      )}
    </div>
  );
}

function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        ref.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  const mac = navigator.platform.toLowerCase().includes('mac');
  return (
    <label className="sb-search">
      <Search size={18} />
      <input
        ref={ref}
        placeholder="Search courses"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          if (!location.hash.startsWith('#/courses')) navigate('/courses');
        }}
      />
      <kbd>{mac ? '⌘' : 'Ctrl'} K</kbd>
    </label>
  );
}

function TreeLink({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button className={`tree-link ${active ? 'active' : ''}`} onClick={onClick}>
      {children}
    </button>
  );
}

function CategoryFolder({
  category,
  courses: list,
  activeId,
  activeTrack,
}: {
  category: Course['category'];
  courses: Course[];
  activeId?: string;
  activeTrack?: Course['category'];
}) {
  const [open, setOpen] = useState(category === 'Web' || list.some((c) => c.id === activeId) || activeTrack === category);
  return (
    <div className="folder-node">
      <button className="folder-row" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? <FolderOpen size={18} /> : <Folder size={18} />}
        <span>{CATEGORY_LABEL[category]}</span>
        {open ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
      </button>
      {open && (
        <div className="folder-children">
          {list.map((c) => (
            <button
              key={c.id}
              className={`folder-leaf ${c.id === activeId ? 'active' : ''}`}
              onClick={() => navigate(trackPath(c.category, c.id))}
            >
              {c.title}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function NextClassCard({ next }: { next?: { course: Course; state: ReturnType<typeof courseState> } }) {
  const session = next?.state.next;
  return (
    <div className="promo">
      <div className="promo-rocket" aria-hidden>
        🚀
      </div>
      {session && next ? (
        <>
          <h3>Next class {relative(session.start)}</h3>
          <p>
            {next.course.title} · Day {session.day}
            <br />
            {dayLabel(session.start)} at {formatTime(session.start)}
          </p>
          <button className="promo-btn" onClick={() => navigate('/schedule')}>
            <Sparkles size={16} /> View my schedule
          </button>
        </>
      ) : (
        <>
          <h3>Plan your first class</h3>
          <p>
            Pick a course and your class times.
            <br />
            We'll remind you before each class.
          </p>
          <button className="promo-btn" onClick={() => navigate(trackPath('Web', 'web-fundamentals'))}>
            <Sparkles size={16} /> Choose a course
          </button>
        </>
      )}
    </div>
  );
}

function ConnectionPill() {
  const { socket, vscode } = useBridge();
  const label = vscode
    ? 'Your installed VS Code is connected'
    : socket === 'open'
      ? 'Built-in Code Lab is ready. Install the AI Mentor extension to use your own VS Code too.'
      : 'Built-in Code Lab is ready. The desktop VS Code bridge is offline.';
  return (
    <span className={`conn-pill ${vscode ? 'on' : 'local'}`} title={label}>
      <span className="dot" /> {vscode ? 'VS Code connected' : 'Code Lab ready'}
    </span>
  );
}

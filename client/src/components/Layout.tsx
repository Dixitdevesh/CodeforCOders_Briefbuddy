import type { ReactNode } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useStore } from '../store/ProjectsContext';

export function LogoMark({ className = 'h-7 w-7' }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true" fill="none">
      <rect x="1" y="1" width="30" height="30" stroke="currentColor" strokeWidth="1.5" />
      <path d="M7 10h12M7 16h18M7 22h8" stroke="#cff56a" strokeWidth="2" />
      <path d="M19 19l5 3-5 3z" fill="#3d7bff" />
    </svg>
  );
}

function NavItem({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end={to === '/workspace'}
      className={({ isActive }) =>
        `font-mono text-[11px] uppercase tracking-[0.14em] px-2 py-2 transition-colors border-b-2 ${
          isActive ? 'text-ivory border-lime' : 'text-ivory-dim border-transparent hover:text-ivory'
        }`
      }
    >
      {children}
    </NavLink>
  );
}

export function Layout() {
  const { status, statusError, db } = useStore();
  const aiLabel = statusError
    ? 'Server offline'
    : !status
      ? 'Checking server…'
      : status.aiConfigured
        ? `AI ready · ${status.provider}`
        : 'AI not configured · demo only';
  const dotClass = statusError ? 'bg-danger' : !status ? 'bg-muted' : status.aiConfigured ? 'bg-turq' : 'bg-lime';

  return (
    <div className="flex min-h-screen flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-lime focus:px-3 focus:py-2 focus:text-ink">
        Skip to main content
      </a>
      <header className="sticky top-0 z-40 border-b border-line-soft bg-ink/95 shadow-[0_10px_30px_rgba(0,0,0,0.18)] backdrop-blur">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-x-6 gap-y-1 px-4 py-3 sm:px-6">
          <Link to="/" className="group flex items-center gap-2.5 text-ivory" aria-label="BriefReady home">
            <LogoMark className="h-7 w-7 text-ivory transition-colors group-hover:text-turq" />
            <span className="font-display text-lg font-semibold tracking-tight">BriefReady</span>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-3" aria-label="Main">
            <NavItem to="/workspace">Workspace{db.projects.length > 0 ? ` (${db.projects.length})` : ''}</NavItem>
            <NavItem to="/new">New brief</NavItem>
            <NavItem to="/settings">Settings</NavItem>
          </nav>
          <div
            className="flex items-center gap-2 font-mono text-[10.5px] uppercase tracking-[0.12em] text-ivory-dim"
            title={statusError ?? undefined}
          >
            <span className={`inline-block h-2 w-2 rounded-full ${dotClass}`} aria-hidden="true" />
            <span>{aiLabel}</span>
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-line-soft px-4 py-6 text-ivory-dim sm:px-6">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 text-xs sm:flex-row sm:items-center sm:justify-between">
          <p>
            <span className="font-display text-sm font-semibold text-ivory">BriefReady</span> — the AI can draft. A person must approve.
          </p>
          <p className="max-w-xl text-muted">
            Round 1 product. “BriefReady” is a working name; a brand conflict check is pending. Drafts and versions are stored only in this browser.
          </p>
        </div>
      </footer>
    </div>
  );
}

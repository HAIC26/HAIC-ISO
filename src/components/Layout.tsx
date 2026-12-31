import {
  BookOpen, ClipboardCheck, FileStack, FolderOpen, History, LayoutDashboard, LogIn, LogOut, Menu, Moon,
  ScrollText, Settings, Sun, Wrench,
} from 'lucide-react';
import { signOut } from 'firebase/auth';
import { useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useApp } from '../context/app';
import { ACCENTS, usePrefs } from '../context/prefs';
import type { Lang } from '../i18n';
import { publicUrl } from '../lib/api';
import { clearCache } from '../lib/data';
import { auth } from '../lib/firebase';

const NAV = [
  ['/', 'dashboard', LayoutDashboard], ['/procedures', 'procedures', FileStack],
  ['/work-instructions', 'workInstructions', Wrench], ['/checklists', 'checklists', ClipboardCheck],
  ['/library', 'library', FolderOpen], ['/standards', 'standards', ScrollText],
  ['/versions', 'versions', History],
] as const;

export default function Layout({ children }: { children: ReactNode }) {
  const { t, pick, lang, mode, accent, set } = usePrefs();
  const { branding, user, isAdmin } = useApp();
  const [open, setOpen] = useState(false);
  const { pathname } = useLocation();

  const item = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-accent text-on-accent font-semibold' : 'hover:bg-bg'}`;

  return (
    <div className="min-h-screen md:flex">
      {open && <button className="fixed inset-0 z-20 bg-black/40 md:hidden" aria-label={t('close')} onClick={() => setOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-30 flex w-64 flex-col overflow-y-auto border-r border-line bg-surface p-3 transition-transform md:sticky md:top-0 md:h-screen md:shrink-0 md:translate-x-0 ${open ? '' : '-translate-x-full'}`}>
        <Link to="/" className="mb-4 flex items-center gap-3 px-2">
          {branding.logoKey
            ? <img src={publicUrl(branding.logoKey)} alt="" className="h-10 w-10 rounded object-contain" />
            : <BookOpen className="text-accent" size={28} />}
          <span className="min-w-0">
            <span className="block font-bold">{branding.appName || 'ISO'}</span>
            <span className="block truncate text-xs text-muted">{branding.companyName}</span>
          </span>
        </Link>
        <nav className="space-y-1" onClick={() => setOpen(false)}>
          {NAV.map(([to, key, Icon]) => (
            <NavLink key={to} to={to} end={to === '/'} className={item}><Icon size={18} className="shrink-0" />{t(key)}</NavLink>
          ))}
          {isAdmin && <NavLink to="/admin" className={item}><Settings size={18} />{t('admin')}</NavLink>}
        </nav>
        <div className="mt-auto space-y-2 pt-4">
          <select className="input" aria-label={t('language')} value={lang} onChange={(e) => set({ lang: e.target.value as Lang })}>
            <option value="en">English</option>
            <option value="vi">Tiếng Việt</option>
            <option value="both">English + Tiếng Việt</option>
          </select>
          <div className="flex gap-2">
            <select className="input" aria-label={t('theme')} value={accent} onChange={(e) => set({ accent: e.target.value })}>
              {ACCENTS.map(([value, name]) => <option key={value} value={value}>{name}</option>)}
            </select>
            <button className="btn" aria-label={t('darkMode')} title={t('darkMode')} onClick={() => set({ mode: mode === 'dark' ? 'light' : 'dark' })}>
              {mode === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
          {user ? (
            <button className="btn w-full" onClick={() => { clearCache(); signOut(auth); }}><LogOut size={16} />{t('logout')}</button>
          ) : (
            <Link className="btn w-full" to="/login" onClick={() => setOpen(false)}><LogIn size={16} />{t('login')}</Link>
          )}
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-10 flex items-center gap-3 border-b border-line bg-surface px-4 py-3">
          <button className="btn md:hidden" aria-label={t('menu')} onClick={() => setOpen(true)}><Menu size={18} /></button>
          <p className="truncate text-sm font-medium">{pick(branding.header) || branding.companyName || branding.appName}</p>
        </header>
        <main key={pathname} className="mx-auto w-full max-w-5xl flex-1 p-4 md:p-6">{children}</main>
        <footer className="border-t border-line px-4 py-3 text-xs text-muted">
          <p>{pick(branding.footer) || `© ${new Date().getFullYear()} ${branding.companyName || branding.appName}`}</p>
          <p>{[branding.address, branding.phone, branding.email, branding.website].filter(Boolean).join(' · ')}</p>
          <p>{pick(branding.info)}</p>
        </footer>
      </div>
    </div>
  );
}

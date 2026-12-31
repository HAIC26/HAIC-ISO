import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { both, STRINGS, type Key, type Lang } from '../i18n';
import type { L } from '../lib/types';

export const ACCENTS = [
  ['corporate', 'Corporate Blue'], ['navy', 'Navy Blue'], ['emerald', 'Emerald Green'],
  ['teal', 'Teal'], ['purple', 'Purple'], ['cyber', 'Cyber Blue'],
] as const;

interface Prefs { lang: Lang; mode: 'light' | 'dark'; accent: string }

// Visitor preferences live only in this browser, never in Firestore.
function load(): Prefs {
  const fallback: Prefs = {
    lang: 'both',
    mode: matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    accent: 'corporate',
  };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem('iso.prefs') ?? '{}') };
  } catch {
    return fallback;
  }
}

interface PrefsValue extends Prefs {
  set: (patch: Partial<Prefs>) => void;
  t: (key: Key) => string;
  pick: (value?: L) => string;
}
const Context = createContext<PrefsValue>(null!);
export const usePrefs = () => useContext(Context);

export function PrefsProvider({ children }: { children: ReactNode }) {
  const [prefs, setPrefs] = useState(load);
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', prefs.mode === 'dark');
    root.dataset.accent = prefs.accent;
    root.lang = prefs.lang === 'en' ? 'en' : 'vi';
    try { localStorage.setItem('iso.prefs', JSON.stringify(prefs)); } catch { /* private mode */ }
  }, [prefs]);
  const t = useCallback((key: Key) => both(STRINGS[key][0], STRINGS[key][1], prefs.lang), [prefs.lang]);
  const pick = useCallback((v?: L) => both(v?.en ?? '', v?.vi ?? '', prefs.lang), [prefs.lang]);
  const set = useCallback((patch: Partial<Prefs>) => setPrefs((p) => ({ ...p, ...patch })), []);
  return <Context.Provider value={{ ...prefs, set, t, pick }}>{children}</Context.Provider>;
}

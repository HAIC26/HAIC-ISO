import { X } from 'lucide-react';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { usePrefs } from '../context/prefs';
import type { L } from '../lib/types';

/** Turns provider quota errors into a clear message. */
export function useErrorText() {
  const { t } = usePrefs();
  return useCallback((error: unknown) => {
    const e = error as { code?: string; message?: string };
    if (e?.code === 'resource-exhausted') return t('quota');
    return e?.message ?? String(error);
  }, [t]);
}

export function useAsync<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data?: T; error?: unknown; loading: boolean }>({ loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let live = true;
    setState((s) => ({ ...s, loading: true, error: undefined }));
    load().then(
      (data) => live && setState({ data, loading: false }),
      (error) => live && setState({ error, loading: false }),
    );
    return () => { live = false; };
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

export function State({ loading, error, empty }: { loading?: boolean; error?: unknown; empty?: boolean }) {
  const { t } = usePrefs();
  const text = useErrorText();
  if (error) return <p role="alert" className="card text-danger">{text(error)}</p>;
  if (loading) return <p className="text-muted">{t('loading')}</p>;
  if (empty) return <p className="card text-muted">{t('empty')}</p>;
  return null;
}

/** Runs an admin action with busy state and error display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const text = useErrorText();
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      return true;
    } catch (e) {
      console.error(e);
      setError(text(e));
      return false;
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, run };
}

export function PageTitle({ children, actions }: { children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold text-balance">{children}</h1>
      {actions}
    </div>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const { t } = usePrefs();
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-black/50 p-2 sm:p-6">
      <div role="dialog" aria-modal="true" aria-label={title} className="card mx-auto max-w-3xl space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button type="button" className="btn" onClick={onClose} aria-label={t('close')}><X size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium text-muted">{label}</span>
      {children}
    </label>
  );
}

export const emptyL = (): L => ({ en: '', vi: '' });

export function BiInput({ label, value, onChange, area }: { label: string; value?: L; onChange: (v: L) => void; area?: boolean }) {
  const v = value ?? emptyL();
  const Tag = area ? 'textarea' : 'input';
  return (
    <fieldset className="space-y-1">
      <legend className="text-sm font-medium text-muted">{label}</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(['en', 'vi'] as const).map((lang) => (
          <Tag key={lang} className="input" rows={area ? 4 : undefined} placeholder={lang.toUpperCase()}
            aria-label={`${label} (${lang})`} value={v[lang]}
            onChange={(e) => onChange({ ...v, [lang]: e.target.value })} />
        ))}
      </div>
    </fieldset>
  );
}

export const formatSize = (bytes: number) =>
  bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(1)} KB`
    : bytes < 1024 ** 3 ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
      : `${(bytes / 1024 ** 3).toFixed(2)} GB`;
export const formatDate = (ms?: number | null) => (ms ? new Date(ms).toLocaleDateString('en-GB') : '—');
export const rev = (n: number) => String(n).padStart(2, '0');

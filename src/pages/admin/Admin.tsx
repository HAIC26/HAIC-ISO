import { Plus, Trash2 } from 'lucide-react';
import { doc, deleteDoc, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { BiInput, Field, PageTitle, State, emptyL, formatSize, rev, useAction, useAsync } from '../../components/ui';
import { useApp } from '../../context/app';
import { usePrefs } from '../../context/prefs';
import { deleteFile, publicUrl, publishFile, uploadFile, usage } from '../../lib/api';
import { clearCache, list, newId, recentLogs, saveBranding } from '../../lib/data';
import { db } from '../../lib/firebase';
import { listVersions } from '../../lib/documents';
import type { Category, IsoDocument } from '../../lib/types';
import ContentAdmin from './ContentAdmin';
import DocumentsAdmin from './DocumentsAdmin';

const TABS = ['library', 'categories', 'procedures', 'workInstructions', 'checklists', 'standards', 'branding', 'storage', 'logs'] as const;

export default function Admin() {
  const { t } = usePrefs();
  const [tab, setTab] = useState<(typeof TABS)[number]>('library');
  useEffect(() => clearCache(), []);
  return (
    <>
      <PageTitle>{t('admin')}</PageTitle>
      <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {TABS.map((key) => (
          <button key={key} className={`${tab === key ? 'btn-primary' : 'btn'} shrink-0`} onClick={() => setTab(key)}>{t(key)}</button>
        ))}
      </div>
      {tab === 'library' && <DocumentsAdmin />}
      {tab === 'categories' && <Categories />}
      {tab === 'procedures' && <ContentAdmin key={tab} kind="procedures" />}
      {tab === 'workInstructions' && <ContentAdmin key={tab} kind="work_instructions" />}
      {tab === 'checklists' && <ContentAdmin key={tab} kind="checklist_templates" />}
      {tab === 'standards' && <ContentAdmin key={tab} kind="standards" />}
      {tab === 'branding' && <BrandingForm />}
      {tab === 'storage' && <Storage />}
      {tab === 'logs' && <Logs />}
    </>
  );
}

function Categories() {
  const { t } = usePrefs();
  const { data, loading, error, reload } = useAsync(() => list<Category>('document_categories'), []);
  const [rows, setRows] = useState<Category[]>([]);
  const action = useAction();
  useEffect(() => { if (data) setRows([...data].sort((a, b) => a.order - b.order)); }, [data]);
  const done = async (fn: () => Promise<unknown>) => { if (await action.run(fn)) { clearCache(); reload(); } };
  return (
    <div className="space-y-2">
      <State loading={loading} error={error} />
      {action.error && <p role="alert" className="text-danger">{action.error}</p>}
      {rows.map((c) => (
        <div key={c.id} className="card space-y-2">
          <BiInput label={t('name')} value={c.name} onChange={(name) => setRows(rows.map((r) => (r.id === c.id ? { ...r, name } : r)))} />
          <Field label={t('order')}><input type="number" className="input w-28" value={c.order} onChange={(e) => setRows(rows.map((r) => (r.id === c.id ? { ...r, order: Number(e.target.value) } : r)))} /></Field>
          <div className="flex gap-1">
            <button className="btn-primary" disabled={action.busy} onClick={() => done(() => setDoc(doc(db, 'document_categories', c.id), { name: c.name, order: c.order }))}>{t('save')}</button>
            <button className="btn-danger" disabled={action.busy} aria-label={t('delete')} onClick={() => confirm(t('confirmDelete')) && done(() => deleteDoc(doc(db, 'document_categories', c.id)))}><Trash2 size={14} /></button>
          </div>
        </div>
      ))}
      <button className="btn" onClick={() => setRows([...rows, { id: newId('document_categories'), name: emptyL(), order: rows.length + 1 }])}><Plus size={14} />{t('create')}</button>
    </div>
  );
}

function BrandingForm() {
  const { t } = usePrefs();
  const { branding, reloadBranding } = useApp();
  const [form, setForm] = useState(branding);
  const [saved, setSaved] = useState(false);
  const action = useAction();
  useEffect(() => setForm(branding), [branding]);

  const text = (key: 'companyName' | 'appName' | 'address' | 'phone' | 'email' | 'website', label: Parameters<typeof t>[0]) => (
    <Field label={t(label)}><input className="input" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></Field>
  );
  const uploadLogo = (file: File) => action.run(async () => {
    if (!/\.(png|jpe?g)$/i.test(file.name)) throw new Error('PNG / JPG only');
    const { objectKey } = await uploadFile('company-logo', file);
    const logoKey = await publishFile(objectKey);
    await saveBranding({ ...branding, logoKey });
    if (branding.logoKey) await deleteFile(branding.logoKey).catch(() => undefined);
    await reloadBranding();
  });

  return (
    <form className="card space-y-3" onSubmit={async (e) => {
      e.preventDefault();
      setSaved(await action.run(async () => { await saveBranding({ ...form, logoKey: branding.logoKey }); await reloadBranding(); }));
    }}>
      {branding.logoKey && <img src={publicUrl(branding.logoKey)} alt="" className="h-16 object-contain" />}
      <Field label={t('logo')}><input type="file" accept=".png,.jpg,.jpeg" className="input" disabled={action.busy} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) uploadLogo(f); }} /></Field>
      {text('companyName', 'companyName')}
      {text('appName', 'appName')}
      <BiInput label={t('headerText')} value={form.header} onChange={(header) => setForm({ ...form, header })} />
      <BiInput label={t('footerText')} value={form.footer} onChange={(footer) => setForm({ ...form, footer })} />
      {text('address', 'address')}
      {text('phone', 'phone')}
      {text('email', 'email')}
      {text('website', 'website')}
      <BiInput label={t('companyInfo')} value={form.info} onChange={(info) => setForm({ ...form, info })} area />
      {action.error && <p role="alert" className="text-danger">{action.error}</p>}
      {saved && <p className="text-ok">{t('saved')}</p>}
      <button className="btn-primary" disabled={action.busy}>{t('save')}</button>
    </form>
  );
}

const FREE_BYTES = 1024 ** 3; // Workers KV free plan

function Storage() {
  const { t } = usePrefs();
  const { data, loading, error } = useAsync(() => Promise.all([listVersions(), list<IsoDocument>('documents')]), []);
  const [measured, setMeasured] = useState<{ bytes: number; count: number; capBytes: number }>();
  const action = useAction();
  if (!data) return <State loading={loading} error={error} />;
  const [versions, documents] = data;
  const bytes = versions.reduce((sum, v) => sum + v.fileSize, 0);
  const publishedCount = versions.filter((v) => v.visibility === 'published').length;
  const percent = ((measured?.bytes ?? bytes) / FREE_BYTES) * 100;
  const stats = [
    ['totalFiles', versions.length], ['totalStorage', formatSize(bytes)], ['publishedFiles', publishedCount],
    ['privateFiles', versions.length - publishedCount], ['remaining', formatSize(Math.max(FREE_BYTES - bytes, 0))],
  ] as const;
  return (
    <div className="space-y-3">
      <p className="card text-sm text-muted">{t('estimateNote')}</p>
      {percent >= 90 ? <p role="alert" className="card text-danger">{t('warn90')}</p> : percent >= 70 && <p role="alert" className="card text-warn">{t('warn70')}</p>}
      <div className="grid gap-3 sm:grid-cols-3">
        {stats.map(([key, value]) => (
          <div key={key} className="card"><p className="text-2xl font-bold tabular-nums">{value}</p><p className="text-sm text-muted">{t(key)}</p></div>
        ))}
      </div>
      <div className="h-3 overflow-hidden rounded-full border border-line"><div className="h-full bg-accent" style={{ width: `${Math.min(percent, 100)}%` }} /></div>
      <button className="btn" disabled={action.busy} onClick={() => action.run(async () => setMeasured(await usage()))}>{t('measure')}</button>
      {action.error && <p role="alert" className="text-danger">{action.error}</p>}
      {measured && <p className="card text-sm">{t('measured')}: {measured.count} · {formatSize(measured.bytes)} / {formatSize(measured.capBytes)} (cap)</p>}
      <h2 className="font-semibold">{t('largest')}</h2>
      <ul className="card text-sm">
        {[...versions].sort((a, b) => b.fileSize - a.fileSize).slice(0, 10).map((v) => (
          <li key={v.id} className="flex justify-between gap-3 py-1">
            <span className="min-w-0 break-all">{documents.find((d) => d.id === v.documentId)?.code} · {rev(v.revision)} · {v.originalFileName}</span>
            <span className="shrink-0 tabular-nums">{formatSize(v.fileSize)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Logs() {
  const { data, loading, error } = useAsync(recentLogs, []);
  return (
    <>
      <State loading={loading} error={error} empty={data?.length === 0} />
      <ul className="space-y-1 text-sm">
        {data?.map((l) => (
          <li key={l.id} className="card break-all">
            <span className="text-muted">{new Date(l.createdAt).toLocaleString('en-GB')}</span> · <b>{l.action}</b> · {l.target} · {l.email}
          </li>
        ))}
      </ul>
    </>
  );
}

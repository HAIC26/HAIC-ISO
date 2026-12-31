import { ArrowLeft, Download, ExternalLink, Printer, RotateCcw, Sheet } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useApp } from '../context/app';
import { usePrefs } from '../context/prefs';
import { PageTitle, State, formatDate, formatSize, rev, useAsync } from '../components/ui';
import { publicUrl, saveBlob } from '../lib/api';
import { list } from '../lib/data';
import { listVersions } from '../lib/documents';
import type { Category, Content, IsoDocument, Item, Related, Section, Step } from '../lib/types';

const Preview = lazy(() => import('../components/Preview'));
const published = { status: 'published' };
const byCode = (a: { code?: string }, b: { code?: string }) => (a.code ?? '').localeCompare(b.code ?? '', undefined, { numeric: true });
const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order;

function Search({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const { t } = usePrefs();
  return <input type="search" className="input max-w-xs" placeholder={t('search')} aria-label={t('search')} value={value} onChange={(e) => onChange(e.target.value)} />;
}
const matches = (q: string, ...values: (string | undefined)[]) => !q || values.join(' ').toLowerCase().includes(q.toLowerCase());

export function Dashboard() {
  const { t, pick } = usePrefs();
  const { data, loading, error } = useAsync(() => Promise.all([
    list<Content>('procedures', published), list<Content>('work_instructions', published),
    list<Content>('checklist_templates', published), list<IsoDocument>('documents', published),
    list<Content>('standards', published),
  ]), []);
  const cards = [['procedures', '/procedures'], ['workInstructions', '/work-instructions'], ['checklists', '/checklists'], ['library', '/library'], ['standards', '/standards']] as const;
  return (
    <>
      <PageTitle>{t('dashboard')}</PageTitle>
      <State loading={loading} error={error} />
      {data && (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {cards.map(([key, to], i) => (
              <Link key={to} to={to} className="card hover:border-accent">
                <p className="text-3xl font-bold text-accent tabular-nums">{data[i].length}</p>
                <p className="text-sm text-muted">{t(key)}</p>
              </Link>
            ))}
          </div>
          <h2 className="mt-6 mb-2 font-semibold">{t('library')}</h2>
          <DocumentRows documents={[...data[3]].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 8)} pick={pick} />
          {!data[3].length && <State empty />}
        </>
      )}
    </>
  );
}

function DocumentRows({ documents, pick }: { documents: IsoDocument[]; pick: (v: IsoDocument['title']) => string }) {
  const { t } = usePrefs();
  return (
    <ul className="space-y-2">
      {documents.map((d) => (
        <li key={d.id}>
          <Link to={`/library/${d.id}`} className="card flex flex-wrap items-center justify-between gap-2 hover:border-accent">
            <span><span className="mr-2 font-mono text-sm text-accent">{d.code}</span>{pick(d.title)}</span>
            {d.file && <span className="badge">{t('revision')} {rev(d.file.revision)} · {formatDate(d.file.publishedAt)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Procedures, work instructions, checklists and standards share one list layout. */
export function ContentList({ collection, titleKey, base }: { collection: string; titleKey: 'procedures' | 'workInstructions' | 'checklists' | 'standards'; base: string }) {
  const { t, pick } = usePrefs();
  const [q, setQ] = useState('');
  const { data, loading, error } = useAsync(() => list<Content>(collection, published), [collection]);
  const rows = (data ?? []).filter((r) => matches(q, r.code, r.title?.en, r.title?.vi)).sort(byCode);
  return (
    <>
      <PageTitle actions={<Search value={q} onChange={setQ} />}>{t(titleKey)}</PageTitle>
      <State loading={loading} error={error} empty={!!data && !rows.length} />
      <ul className="space-y-2">
        {rows.map((r) => (
          <li key={r.id}>
            <Link to={`${base}/${r.id}`} className="card block hover:border-accent">
              <span className="mr-2 font-mono text-sm text-accent">{r.code}</span>
              <span className="font-medium">{pick(r.title)}</span>
              <span className="mt-1 line-clamp-2 block text-sm text-muted">{pick(r.description)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function RelatedDocs({ sourceId }: { sourceId: string }) {
  const { t, pick } = usePrefs();
  const { data, error } = useAsync(async () => {
    const [links, documents] = await Promise.all([
      list<Related>('related_documents', { sourceId, status: 'published' }),
      list<IsoDocument>('documents', published),
    ]);
    return documents.filter((d) => links.some((l) => l.documentId === d.id));
  }, [sourceId]);
  if (error) return <State error={error} />;
  if (!data?.length) return null;
  return <section className="mt-6"><h2 className="mb-2 font-semibold">{t('related')}</h2><DocumentRows documents={data} pick={pick} /></section>;
}

export function ContentDetail({ collection, base }: { collection: string; base: string }) {
  const { id = '' } = useParams();
  const { t, pick } = usePrefs();
  const { data, loading, error } = useAsync(async () => (await list<Content>(collection, published)).find((r) => r.id === id) ?? null, [collection, id]);
  return (
    <>
      <Link to={base} className="btn no-print mb-3" aria-label={t('close')}><ArrowLeft size={16} /></Link>
      <State loading={loading} error={error} />
      {data === null && <p className="card">{t('notFound')}</p>}
      {data && (
        <>
          <PageTitle actions={<button className="btn no-print" onClick={() => print()}><Printer size={16} />{t('print')}</button>}>
            <span className="mr-2 font-mono text-accent">{data.code}</span>{pick(data.title)}
          </PageTitle>
          {pick(data.description) && <p className="mb-4 whitespace-pre-wrap text-muted">{pick(data.description)}</p>}
          {pick(data.content) && <div className="card whitespace-pre-wrap">{pick(data.content)}</div>}
          {data.url && /^https?:\/\//i.test(data.url) && (
            <a className="btn mt-3" href={data.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} />{t('link')}</a>
          )}
          {collection === 'procedures' && <Steps procedureId={id} />}
          {collection === 'work_instructions' && data.procedureId && (
            <Link className="btn mt-3" to={`/procedures/${data.procedureId}`}>{t('procedure')}</Link>
          )}
          {collection === 'checklist_templates' && <Checklist templateId={id} name={data.code || id} />}
          <RelatedDocs sourceId={id} />
        </>
      )}
    </>
  );
}

function Steps({ procedureId }: { procedureId: string }) {
  const { t, pick } = usePrefs();
  const { data, loading, error } = useAsync(() => list<Step>('procedure_steps', { procedureId, status: 'published' }), [procedureId]);
  return (
    <section className="mt-4">
      <h2 className="mb-2 font-semibold">{t('steps')}</h2>
      <State loading={loading} error={error} empty={data?.length === 0} />
      <ol className="space-y-2">
        {[...(data ?? [])].sort(byOrder).map((s, i) => (
          <li key={s.id} className="card flex gap-3">
            <span className="font-bold text-accent tabular-nums">{i + 1}</span>
            <div>
              <p className="font-medium">{pick(s.title)}</p>
              <p className="whitespace-pre-wrap text-sm text-muted">{pick(s.description)}</p>
              {s.responsible && <p className="mt-1 text-sm">{t('responsible')}: {s.responsible}</p>}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Checklist({ templateId, name }: { templateId: string; name: string }) {
  const { t, pick } = usePrefs();
  const storageKey = `iso.checklist.${templateId}`;
  const [ticks, setTicks] = useState<Record<string, boolean>>(() => {
    try { return JSON.parse(localStorage.getItem(storageKey) ?? '{}'); } catch { return {}; }
  });
  const save = (next: Record<string, boolean>) => {
    setTicks(next);
    try { localStorage.setItem(storageKey, JSON.stringify(next)); } catch { /* private mode */ }
  };
  const { data, loading, error } = useAsync(() => Promise.all([
    list<Section>('checklist_sections', { templateId, status: 'published' }),
    list<Item>('checklist_items', { templateId, status: 'published' }),
  ]), [templateId]);
  if (!data) return <State loading={loading} error={error} />;
  const [sections, items] = data;
  const ordered = [...sections].sort(byOrder).map((s) => ({ section: s, items: items.filter((i) => i.sectionId === s.id).sort(byOrder) }));
  const done = items.filter((i) => ticks[i.id]).length;

  const exportCsv = () => {
    // Prefix formula characters so spreadsheets treat cells as text.
    const cell = (v: string) => `"${v.replace(/^[=+\-@\t\r]/, "'$&").replace(/"/g, '""')}"`;
    const rows = [['Section', 'Item', 'Required', 'Completed'], ...ordered.flatMap(({ section, items }) =>
      items.map((i) => [pick(section.title), pick(i.text), i.required ? 'Yes' : 'No', ticks[i.id] ? 'Yes' : 'No']))];
    saveBlob(new Blob(['\ufeff' + rows.map((r) => r.map(cell).join(',')).join('\r\n')], { type: 'text/csv' }), `${name}.csv`);
  };

  return (
    <section className="mt-4 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="badge tabular-nums">{t('completed')}: {done} / {items.length}</span>
        <button className="btn no-print" onClick={() => save({})}><RotateCcw size={16} />{t('reset')}</button>
        <button className="btn no-print" onClick={exportCsv}><Sheet size={16} />{t('exportCsv')}</button>
      </div>
      <p className="no-print text-xs text-muted">{t('checklistLocal')}</p>
      {ordered.map(({ section, items }) => (
        <fieldset key={section.id} className="card">
          <legend className="px-1 font-semibold">{pick(section.title)}</legend>
          {items.map((i) => (
            <label key={i.id} className="flex items-start gap-3 py-1.5">
              <input type="checkbox" className="mt-1 h-4 w-4 accent-[var(--accent)]" checked={!!ticks[i.id]} onChange={(e) => save({ ...ticks, [i.id]: e.target.checked })} />
              <span>{pick(i.text)} {i.required && <span className="badge text-warn">{t('required')}</span>}</span>
            </label>
          ))}
        </fieldset>
      ))}
    </section>
  );
}

export function Library() {
  const { t, pick } = usePrefs();
  const [q, setQ] = useState('');
  const [category, setCategory] = useState('');
  const [type, setType] = useState('');
  const { data, loading, error } = useAsync(() => Promise.all([list<IsoDocument>('documents', published), list<Category>('document_categories')]), []);
  const [documents = [], categories = []] = data ?? [];
  const rows = documents
    .filter((d) => (!category || d.categoryId === category) && (!type || d.type === type) && matches(q, d.code, d.title.en, d.title.vi))
    .sort(byCode);
  return (
    <>
      <PageTitle actions={<Search value={q} onChange={setQ} />}>{t('library')}</PageTitle>
      <div className="mb-3 flex flex-wrap gap-2">
        <select className="input w-auto" aria-label={t('category')} value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">{t('category')}: {t('all')}</option>
          {[...categories].sort(byOrder).map((c) => <option key={c.id} value={c.id}>{pick(c.name)}</option>)}
        </select>
        <select className="input w-auto" aria-label={t('type')} value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">{t('type')}: {t('all')}</option>
          <option value="document">{t('document')}</option>
          <option value="form">{t('form')}</option>
        </select>
      </div>
      <State loading={loading} error={error} empty={!!data && !rows.length} />
      <DocumentRows documents={rows} pick={pick} />
    </>
  );
}

export function DocumentPage() {
  const { id = '' } = useParams();
  const { t, pick } = usePrefs();
  const { data, loading, error } = useAsync(async () => (await list<IsoDocument>('documents', published)).find((d) => d.id === id) ?? null, [id]);
  return (
    <>
      <Link to="/library" className="btn mb-3" aria-label={t('close')}><ArrowLeft size={16} /></Link>
      <State loading={loading} error={error} />
      {data === null && <p className="card">{t('notFound')}</p>}
      {data?.file && (
        <>
          <PageTitle actions={<a className="btn-primary" href={publicUrl(data.file.objectKey, true)}><Download size={16} />{t('download')}</a>}>
            <span className="mr-2 font-mono text-accent">{data.code}</span>{pick(data.title)}
          </PageTitle>
          <p className="mb-2 text-sm text-muted">{t('revision')} {rev(data.file.revision)} · {formatDate(data.file.publishedAt)} · {data.file.originalFileName} · {formatSize(data.file.fileSize)}</p>
          <p className="mb-4 whitespace-pre-wrap">{pick(data.description)}</p>
          <Suspense fallback={<State loading />}>
            <Preview url={publicUrl(data.file.objectKey)} mimeType={data.file.mimeType} name={data.file.originalFileName} />
          </Suspense>
        </>
      )}
    </>
  );
}

/** Visitors see current revisions; administrators also see the full history. */
export function Versions() {
  const { t, pick } = usePrefs();
  const { isAdmin } = useApp();
  const { data, loading, error } = useAsync(async () => ({
    documents: await list<IsoDocument>('documents', isAdmin ? {} : published),
    versions: isAdmin ? await listVersions() : [],
  }), [isAdmin]);
  const rows = [...(data?.documents ?? [])].sort(byCode);
  return (
    <>
      <PageTitle>{t('versions')}</PageTitle>
      <State loading={loading} error={error} empty={!!data && !rows.length} />
      <div className="space-y-2">
        {rows.map((d) => (
          <div key={d.id} className="card">
            <p><span className="mr-2 font-mono text-sm text-accent">{d.code}</span>{pick(d.title)}
              {d.file && <span className="badge ml-2 text-ok">{t('revision')} {rev(d.file.revision)} · {formatDate(d.file.publishedAt)}</span>}</p>
            {isAdmin && (
              <ul className="mt-2 text-sm text-muted">
                {data!.versions.filter((v) => v.documentId === d.id).map((v) => (
                  <li key={v.id}>{t('revision')} {rev(v.revision)} · {formatDate(v.uploadedAt)} · {t(v.visibility === 'published' ? 'published' : v.publishedAt ? 'superseded' : 'draft')} · {v.note}</li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </>
  );
}

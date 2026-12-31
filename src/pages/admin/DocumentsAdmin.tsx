import { Download, Eye, Pencil, Plus, Trash2, Upload } from 'lucide-react';
import { lazy, Suspense, useState } from 'react';
import { BiInput, Field, Modal, State, emptyL, formatDate, formatSize, rev, useAction, useAsync } from '../../components/ui';
import { usePrefs } from '../../context/prefs';
import { ACCEPT, downloadPrivate, privateUrl, saveBlob } from '../../lib/api';
import { list } from '../../lib/data';
import {
  addRevision, createDocument, deleteDocument, deleteVersion, listVersions, publishVersion, replaceDraftFile,
  saveDocumentInfo, unpublishDocument,
} from '../../lib/documents';
import type { Category, IsoDocument, Version } from '../../lib/types';

const Preview = lazy(() => import('../../components/Preview'));

export default function DocumentsAdmin() {
  const { t, pick } = usePrefs();
  const { data, loading, error, reload } = useAsync(() => Promise.all([list<IsoDocument>('documents'), list<Category>('document_categories')]), []);
  const [documents = [], categories = []] = data ?? [];
  const [editing, setEditing] = useState<string>(); // document id or 'new'
  const [progress, setProgress] = useState('');
  const action = useAction();

  const bulk = async (files: File[]) => {
    await action.run(async () => {
      const failures: string[] = [];
      for (const [i, file] of files.entries()) {
        setProgress(`${i + 1} / ${files.length}: ${file.name}`);
        const name = file.name.replace(/\.[^.]+$/, '');
        try {
          await createDocument({ code: name.slice(0, 40), title: { en: name, vi: name }, description: emptyL(), categoryId: '', type: 'document' }, file);
        } catch (e) {
          failures.push(`${file.name}: ${(e as Error).message}`);
        }
      }
      if (failures.length) throw new Error(failures.join(' | '));
    });
    setProgress('');
    reload();
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <button className="btn-primary" onClick={() => setEditing('new')}><Plus size={16} />{t('create')}</button>
        <label className="btn" title={t('bulkHint')}>
          <Upload size={16} />{t('bulkUpload')}
          <input type="file" multiple accept={ACCEPT} className="sr-only" disabled={action.busy}
            onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ''; if (files.length) bulk(files); }} />
        </label>
        <span className="text-sm text-muted">{progress || t('bulkHint')}</span>
      </div>
      {action.error && <p role="alert" className="text-danger">{action.error}</p>}
      <State loading={loading} error={error} empty={data && !documents.length} />
      {[...documents].sort((a, b) => a.code.localeCompare(b.code, undefined, { numeric: true })).map((d) => (
        <div key={d.id} className="card flex flex-wrap items-center justify-between gap-2">
          <span><span className="mr-2 font-mono text-sm text-accent">{d.code}</span>{pick(d.title)}
            <span className={`badge ml-2 ${d.status === 'published' ? 'text-ok' : 'text-warn'}`}>{t(d.status)}{d.file && ` · ${rev(d.file.revision)}`}</span></span>
          <button className="btn" onClick={() => setEditing(d.id)}><Pencil size={14} />{t('edit')}</button>
        </div>
      ))}
      {editing && (
        <DocumentEditor key={`${editing}-${documents.some((d) => d.id === editing)}`} document={documents.find((d) => d.id === editing)} categories={categories}
          onClose={() => setEditing(undefined)} onChanged={reload} onCreated={(id) => setEditing(id)} />
      )}
    </div>
  );
}

function DocumentEditor({ document, categories, onClose, onChanged, onCreated }: {
  document?: IsoDocument; categories: Category[]; onClose: () => void; onChanged: () => void; onCreated: (id: string) => void;
}) {
  const { t, pick } = usePrefs();
  const [info, setInfo] = useState(() => ({
    code: document?.code ?? '', title: document?.title ?? emptyL(), description: document?.description ?? emptyL(),
    categoryId: document?.categoryId ?? '', type: document?.type ?? ('document' as const),
  }));
  const [note, setNote] = useState('');
  const [preview, setPreview] = useState<Version>();
  const action = useAction();
  const { data: versions = [], reload, error } = useAsync(async () => (document ? listVersions(document.id) : []), [document?.id]);

  const run = async (fn: () => Promise<unknown>) => {
    await action.run(fn);
    reload();
    onChanged();
  };
  const picker = (label: string, onFile: (f: File) => void, primary = false) => (
    <label className={primary ? 'btn-primary' : 'btn'}>
      <Upload size={14} />{label}
      <input type="file" accept={ACCEPT} className="sr-only" disabled={action.busy}
        onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onFile(f); }} />
    </label>
  );

  return (
    <Modal title={document ? `${document.code} – ${pick(document.title)}` : t('create')} onClose={onClose}>
      <form className="space-y-3" onSubmit={async (e) => {
        e.preventDefault();
        if (document) await run(() => saveDocumentInfo(document.id, info));
        else await action.run(async () => { const id = await createDocument(info); onChanged(); onCreated(id); });
      }}>
        <Field label={t('code')}><input className="input" required value={info.code} onChange={(e) => setInfo({ ...info, code: e.target.value })} /></Field>
        <BiInput label={t('title')} value={info.title} onChange={(title) => setInfo({ ...info, title })} />
        <BiInput label={t('description')} value={info.description} onChange={(description) => setInfo({ ...info, description })} area />
        <div className="grid gap-2 sm:grid-cols-2">
          <Field label={t('category')}>
            <select className="input" value={info.categoryId} onChange={(e) => setInfo({ ...info, categoryId: e.target.value })}>
              <option value="">—</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{pick(c.name)}</option>)}
            </select>
          </Field>
          <Field label={t('type')}>
            <select className="input" value={info.type} onChange={(e) => setInfo({ ...info, type: e.target.value as IsoDocument['type'] })}>
              <option value="document">{t('document')}</option>
              <option value="form">{t('form')}</option>
            </select>
          </Field>
        </div>
        <button className="btn-primary" disabled={action.busy}>{t('save')}</button>
      </form>

      {action.busy && <p className="text-muted">{t('loading')}</p>}
      {action.error && <p role="alert" className="text-danger">{action.error}</p>}

      {document && (
        <section className="space-y-2 border-t border-line pt-3">
          <h3 className="font-semibold">{t('history')}</h3>
          <div className="flex flex-wrap gap-2">
            <input className="input flex-1" placeholder={t('note')} aria-label={t('note')} value={note} onChange={(e) => setNote(e.target.value)} />
            {picker(t('newRevision'), (f) => run(async () => { await addRevision(document.id, f, note); setNote(''); }), true)}
          </div>
          <State error={error} />
          {versions.map((v) => (
            <div key={v.id} className="card space-y-2">
              <p className="text-sm">
                <b>{t('revision')} {rev(v.revision)}</b>
                <span className="badge ml-2">{t(v.visibility === 'published' ? 'published' : v.publishedAt ? 'superseded' : 'draft')}</span>
                <span className="ml-2 break-all text-muted">{v.originalFileName} · {formatSize(v.fileSize)} · {formatDate(v.uploadedAt)} · {t('uploadedBy')} {v.uploadedBy.slice(0, 8)}</span>
              </p>
              {v.note && <p className="text-sm">{v.note}</p>}
              <div className="flex flex-wrap gap-1">
                {v.visibility === 'published'
                  ? <button className="btn" disabled={action.busy} onClick={() => run(() => unpublishDocument(document, versions))}>{t('unpublish')}</button>
                  : <button className="btn-primary" disabled={action.busy} onClick={() => run(() => publishVersion(document, v, versions))}>{t('publish')}</button>}
                {v.visibility === 'private' && <button className="btn" onClick={() => setPreview(v)}><Eye size={14} />{t('preview')}</button>}
                {v.visibility === 'private' && (
                  <button className="btn" onClick={() => action.run(async () => saveBlob(await downloadPrivate(v.objectKey), v.originalFileName))} aria-label={t('download')}><Download size={14} /></button>
                )}
                {!v.publishedAt && picker(t('replaceFile'), (f) => run(() => replaceDraftFile(v, f)))}
                {v.visibility === 'private' && (
                  <button className="btn-danger" disabled={action.busy} aria-label={t('delete')} onClick={() => confirm(t('confirmDelete')) && run(() => deleteVersion(v))}><Trash2 size={14} /></button>
                )}
              </div>
              {preview?.id === v.id && v.visibility === 'private' && (
                <Suspense fallback={<State loading />}><Preview url={privateUrl(v.objectKey)} mimeType={v.mimeType} name={v.originalFileName} isPrivate /></Suspense>
              )}
            </div>
          ))}
          <button className="btn-danger" disabled={action.busy}
            onClick={async () => { if (confirm(t('confirmDelete')) && (await action.run(() => deleteDocument(document)))) { onChanged(); onClose(); } }}>
            <Trash2 size={14} />{t('delete')} {t('document')}
          </button>
        </section>
      )}
    </Modal>
  );
}

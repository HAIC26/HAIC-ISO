import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { BiInput, Field, Modal, State, emptyL, useAction, useAsync } from '../../components/ui';
import { usePrefs } from '../../context/prefs';
import { CHILDREN, deleteContent, list, newId, saveContent } from '../../lib/data';
import type { Category, Content, IsoDocument, Item, Related, Section, Status, Step } from '../../lib/types';

export type Kind = 'procedures' | 'work_instructions' | 'checklist_templates' | 'standards';
type Draft = Content & { steps: Step[]; sections: Section[]; items: Item[]; documentIds: string[] };

function move<T extends { id: string }>(rows: T[], id: string, delta: number): T[] {
  const next = [...rows];
  const i = next.findIndex((r) => r.id === id);
  const j = i + delta;
  if (j < 0 || j >= next.length) return rows;
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function RowButtons({ onUp, onDown, onRemove }: { onUp: () => void; onDown: () => void; onRemove: () => void }) {
  const { t } = usePrefs();
  return (
    <div className="flex justify-end gap-1">
      <button type="button" className="btn" onClick={onUp} aria-label={`${t('order')} ↑`}><ArrowUp size={14} /></button>
      <button type="button" className="btn" onClick={onDown} aria-label={`${t('order')} ↓`}><ArrowDown size={14} /></button>
      <button type="button" className="btn-danger" onClick={onRemove} aria-label={t('delete')}><Trash2 size={14} /></button>
    </div>
  );
}

export default function ContentAdmin({ kind }: { kind: Kind }) {
  const { t, pick } = usePrefs();
  const { data, loading, error, reload } = useAsync(() => list<Content>(kind), [kind]);
  const [draft, setDraft] = useState<Draft>();
  const action = useAction();

  const open = (row?: Content) => action.run(async () => {
    const base: Draft = {
      ...(row ?? { id: newId(kind), status: 'draft', code: '', title: emptyL(), description: emptyL() }),
      steps: [], sections: [], items: [], documentIds: [],
    };
    if (row) {
      const order = <T extends { order: number }>(rows: T[]) => [...rows].sort((a, b) => a.order - b.order);
      if (kind === 'procedures') base.steps = order(await list<Step>('procedure_steps', { procedureId: row.id }));
      if (kind === 'checklist_templates') {
        base.sections = order(await list<Section>('checklist_sections', { templateId: row.id }));
        base.items = order(await list<Item>('checklist_items', { templateId: row.id }));
      }
      base.documentIds = (await list<Related>('related_documents', { sourceId: row.id })).map((r) => r.documentId);
    }
    setDraft(base);
  });

  const persist = async (d: Draft) => {
    const { id, steps, sections, items, documentIds, ...data } = d;
    const children: Record<string, ({ id: string } & Record<string, unknown>)[]> = {
      related_documents: documentIds.map((documentId) => ({ id: `${id}_${documentId}`, sourceType: kind, sourceId: id, documentId })),
    };
    if (CHILDREN[kind]?.[0][0] === 'procedure_steps') children.procedure_steps = steps.map((s, order) => ({ ...s, procedureId: id, order }));
    if (kind === 'checklist_templates') {
      children.checklist_sections = sections.map((s, order) => ({ ...s, templateId: id, order }));
      children.checklist_items = items.map((i, order) => ({ ...i, templateId: id, order }));
    }
    // Firestore rejects undefined values.
    await saveContent(kind, id, JSON.parse(JSON.stringify(data)), children);
  };

  return (
    <div className="space-y-2">
      <button className="btn-primary" disabled={action.busy} onClick={() => open()}><Plus size={16} />{t('create')}</button>
      {action.error && !draft && <p role="alert" className="text-danger">{action.error}</p>}
      <State loading={loading} error={error} empty={data?.length === 0} />
      {data?.map((row) => (
        <div key={row.id} className="card flex flex-wrap items-center justify-between gap-2">
          <span><span className="mr-2 font-mono text-sm text-accent">{row.code}</span>{pick(row.title)}
            <span className={`badge ml-2 ${row.status === 'published' ? 'text-ok' : 'text-warn'}`}>{t(row.status)}</span></span>
          <span className="flex gap-1">
            <button className="btn" disabled={action.busy} onClick={() => open(row)}><Pencil size={14} />{t('edit')}</button>
            <button className="btn-danger" disabled={action.busy} aria-label={t('delete')}
              onClick={async () => confirm(t('confirmDelete')) && (await action.run(() => deleteContent(kind, row.id))) && reload()}>
              <Trash2 size={14} />
            </button>
          </span>
        </div>
      ))}
      {draft && (
        <Editor kind={kind} draft={draft} setDraft={setDraft} busy={action.busy} error={action.error}
          onSave={async () => { if (await action.run(() => persist(draft))) { setDraft(undefined); reload(); } }} />
      )}
    </div>
  );
}

function Editor({ kind, draft, setDraft, onSave, busy, error }: {
  kind: Kind; draft: Draft; setDraft: (d?: Draft) => void; onSave: () => void; busy: boolean; error: string;
}) {
  const { t, pick } = usePrefs();
  const set = (patch: Partial<Draft>) => setDraft({ ...draft, ...patch });
  const { data: lookups } = useAsync(() => Promise.all([list<IsoDocument>('documents'), list<Content>('procedures'), list<Category>('document_categories')]), []);
  const [documents = [], procedures = []] = lookups ?? [];
  const replace = <T extends { id: string }>(rows: T[], next: T) => rows.map((r) => (r.id === next.id ? next : r));
  const status: Status = draft.status;

  return (
    <Modal title={draft.code || t('create')} onClose={() => setDraft(undefined)}>
      <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); onSave(); }}>
        <Field label={t('code')}><input className="input" required value={draft.code ?? ''} onChange={(e) => set({ code: e.target.value })} /></Field>
        <BiInput label={t('title')} value={draft.title} onChange={(title) => set({ title })} />
        <BiInput label={t('description')} value={draft.description} onChange={(description) => set({ description })} area />
        {(kind === 'work_instructions' || kind === 'standards') && (
          <BiInput label={t('content')} value={draft.content} onChange={(content) => set({ content })} area />
        )}
        {kind === 'work_instructions' && (
          <Field label={t('procedure')}>
            <select className="input" value={draft.procedureId ?? ''} onChange={(e) => set({ procedureId: e.target.value })}>
              <option value="">—</option>
              {procedures.map((p) => <option key={p.id} value={p.id}>{p.code} {pick(p.title)}</option>)}
            </select>
          </Field>
        )}
        {kind === 'standards' && (
          <Field label={t('link')}><input className="input" type="url" placeholder="https://" value={draft.url ?? ''} onChange={(e) => set({ url: e.target.value })} /></Field>
        )}

        {kind === 'procedures' && (
          <section className="space-y-2">
            <h3 className="font-semibold">{t('steps')}</h3>
            {draft.steps.map((s) => (
              <div key={s.id} className="card space-y-2">
                <BiInput label={t('title')} value={s.title} onChange={(title) => set({ steps: replace(draft.steps, { ...s, title }) })} />
                <BiInput label={t('description')} value={s.description} area onChange={(description) => set({ steps: replace(draft.steps, { ...s, description }) })} />
                <Field label={t('responsible')}><input className="input" value={s.responsible} onChange={(e) => set({ steps: replace(draft.steps, { ...s, responsible: e.target.value }) })} /></Field>
                <RowButtons onUp={() => set({ steps: move(draft.steps, s.id, -1) })} onDown={() => set({ steps: move(draft.steps, s.id, 1) })}
                  onRemove={() => set({ steps: draft.steps.filter((x) => x.id !== s.id) })} />
              </div>
            ))}
            <button type="button" className="btn" onClick={() => set({ steps: [...draft.steps, { id: newId('procedure_steps'), procedureId: draft.id, order: 0, title: emptyL(), description: emptyL(), responsible: '', status }] })}>
              <Plus size={14} />{t('addStep')}
            </button>
          </section>
        )}

        {kind === 'checklist_templates' && (
          <section className="space-y-2">
            <h3 className="font-semibold">{t('sections')}</h3>
            {draft.sections.map((s) => (
              <div key={s.id} className="card space-y-2">
                <BiInput label={t('title')} value={s.title} onChange={(title) => set({ sections: replace(draft.sections, { ...s, title }) })} />
                <RowButtons onUp={() => set({ sections: move(draft.sections, s.id, -1) })} onDown={() => set({ sections: move(draft.sections, s.id, 1) })}
                  onRemove={() => set({ sections: draft.sections.filter((x) => x.id !== s.id), items: draft.items.filter((i) => i.sectionId !== s.id) })} />
                {draft.items.filter((i) => i.sectionId === s.id).map((i) => (
                  <div key={i.id} className="space-y-1 border-l-2 border-accent pl-3">
                    <BiInput label={t('content')} value={i.text} onChange={(text) => set({ items: replace(draft.items, { ...i, text }) })} />
                    <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={i.required} onChange={(e) => set({ items: replace(draft.items, { ...i, required: e.target.checked }) })} />{t('required')}</label>
                    <RowButtons onUp={() => set({ items: move(draft.items, i.id, -1) })} onDown={() => set({ items: move(draft.items, i.id, 1) })}
                      onRemove={() => set({ items: draft.items.filter((x) => x.id !== i.id) })} />
                  </div>
                ))}
                <button type="button" className="btn" onClick={() => set({ items: [...draft.items, { id: newId('checklist_items'), templateId: draft.id, sectionId: s.id, order: 0, text: emptyL(), required: false, status }] })}>
                  <Plus size={14} />{t('addItem')}
                </button>
              </div>
            ))}
            <button type="button" className="btn" onClick={() => set({ sections: [...draft.sections, { id: newId('checklist_sections'), templateId: draft.id, order: 0, title: emptyL(), status }] })}>
              <Plus size={14} />{t('addSection')}
            </button>
          </section>
        )}

        <fieldset>
          <legend className="text-sm font-medium text-muted">{t('related')}</legend>
          <div className="max-h-40 overflow-y-auto rounded-lg border border-line p-2">
            {documents.map((d) => (
              <label key={d.id} className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={draft.documentIds.includes(d.id)}
                  onChange={(e) => set({ documentIds: e.target.checked ? [...draft.documentIds, d.id] : draft.documentIds.filter((x) => x !== d.id) })} />
                {d.code} {pick(d.title)}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label={t('status')}>
          <select className="input" value={draft.status} onChange={(e) => set({ status: e.target.value as Status })}>
            <option value="draft">{t('draft')}</option>
            <option value="published">{t('published')}</option>
          </select>
        </Field>
        {error && <p role="alert" className="text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" className="btn" onClick={() => setDraft(undefined)}>{t('cancel')}</button>
          <button className="btn-primary" disabled={busy}>{busy ? t('loading') : t('save')}</button>
        </div>
      </form>
    </Modal>
  );
}

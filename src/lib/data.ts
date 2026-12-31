// Firestore data services for all content except file revisions (see documents.ts).
import {
  addDoc, collection, doc, getDoc, getDocs, limit, orderBy, query, setDoc, where, writeBatch,
  type QueryConstraint, type WriteBatch,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import type { Branding, Status } from './types';

type Row = { id: string };
const cache = new Map<string, Promise<unknown[]>>();
export const clearCache = () => cache.clear();

/** Cached for the session to stay well inside the daily read quota. */
export function list<T extends Row>(name: string, filters: Record<string, string> = {}): Promise<T[]> {
  const key = name + JSON.stringify(filters);
  let result = cache.get(key);
  if (!result) {
    const constraints: QueryConstraint[] = Object.entries(filters).map(([f, v]) => where(f, '==', v));
    result = getDocs(query(collection(db, name), ...constraints)).then((snap) =>
      snap.docs.map((d) => ({ ...d.data(), id: d.id })),
    );
    result.catch(() => cache.delete(key));
    cache.set(key, result);
  }
  return result as Promise<T[]>;
}

export const newId = (name: string) => doc(collection(db, name)).id;

export async function log(action: string, target: string) {
  const user = auth.currentUser;
  if (!user) return;
  await addDoc(collection(db, 'activity_logs'), {
    action, target, uid: user.uid, email: user.email, createdAt: Date.now(),
  }).catch(() => undefined);
}

export const recentLogs = async () =>
  (await getDocs(query(collection(db, 'activity_logs'), orderBy('createdAt', 'desc'), limit(100)))).docs.map(
    (d) => ({ id: d.id, ...(d.data() as { action: string; target: string; email: string; createdAt: number }) }),
  );

/** Firestore batches hold at most 500 writes. */
async function commit(ops: ((b: WriteBatch) => void)[]) {
  for (let i = 0; i < ops.length; i += 450) {
    const batch = writeBatch(db);
    ops.slice(i, i + 450).forEach((op) => op(batch));
    await batch.commit();
  }
}

export const CHILDREN: Record<string, [collection: string, field: string][]> = {
  procedures: [['procedure_steps', 'procedureId']],
  checklist_templates: [['checklist_sections', 'templateId'], ['checklist_items', 'templateId']],
};

async function childDocs(name: string, id: string) {
  const specs: [string, string][] = [...(CHILDREN[name] ?? []), ['related_documents', 'sourceId']];
  const snaps = await Promise.all(specs.map(([c, f]) => getDocs(query(collection(db, c), where(f, '==', id)))));
  return specs.map(([c], i) => ({ collection: c, docs: snaps[i].docs }));
}

/**
 * Saves a parent with its children. Children copy the parent's status, because security
 * rules decide public visibility record by record.
 */
export async function saveContent(
  name: string,
  id: string,
  data: Record<string, unknown> & { status: Status },
  children: Record<string, (Record<string, unknown> & Row)[]>,
) {
  const existing = await childDocs(name, id);
  const ops: ((b: WriteBatch) => void)[] = [];
  for (const { collection: c, docs } of existing) {
    if (!(c in children)) continue;
    const keep = new Set(children[c].map((r) => r.id));
    docs.filter((d) => !keep.has(d.id)).forEach((d) => ops.push((b) => b.delete(d.ref)));
  }
  for (const [c, rows] of Object.entries(children)) {
    rows.forEach(({ id: rowId, ...row }) => ops.push((b) => b.set(doc(db, c, rowId), { ...row, status: data.status })));
  }
  const parent = (b: WriteBatch) => b.set(doc(db, name, id), { ...data, updatedAt: Date.now() });
  // When hiding, hide the parent first; when publishing, reveal it last.
  if (data.status === 'draft') ops.unshift(parent);
  else ops.push(parent);
  await commit(ops);
  clearCache();
  await log(`save:${data.status}`, `${name}/${id}`);
}

export async function deleteContent(name: string, id: string) {
  const ops: ((b: WriteBatch) => void)[] = [(b) => b.delete(doc(db, name, id))];
  for (const { docs } of await childDocs(name, id)) docs.forEach((d) => ops.push((b) => b.delete(d.ref)));
  await commit(ops);
  clearCache();
  await log('delete', `${name}/${id}`);
}

export const emptyBranding: Branding = {
  companyName: '', address: '', phone: '', email: '', website: '', info: { en: '', vi: '' }, logoKey: '',
  appName: 'ISO', header: { en: '', vi: '' }, footer: { en: '', vi: '' },
};

export async function loadBranding(): Promise<Branding> {
  const [company, app] = await Promise.all([
    getDoc(doc(db, 'company_settings', 'public')),
    getDoc(doc(db, 'app_settings', 'public')),
  ]);
  return { ...emptyBranding, ...company.data(), ...app.data() };
}

export async function saveBranding({ appName, header, footer, ...company }: Branding) {
  await setDoc(doc(db, 'company_settings', 'public'), company);
  await setDoc(doc(db, 'app_settings', 'public'), { appName: appName || 'ISO', header, footer });
  await log('save', 'branding');
}

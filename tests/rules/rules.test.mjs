import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { assertFails, assertSucceeds, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where } from 'firebase/firestore';

let env;
const PUBLIC = ['documents', 'procedures', 'procedure_steps', 'work_instructions', 'checklist_templates',
  'checklist_sections', 'checklist_items', 'standards', 'related_documents'];

before(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-iso',
    firestore: { rules: readFileSync('firestore.rules', 'utf8') },
  });
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    for (const c of PUBLIC) {
      await setDoc(doc(db, c, 'pub'), { status: 'published' });
      await setDoc(doc(db, c, 'draft'), { status: 'draft' });
    }
    await setDoc(doc(db, 'company_settings', 'public'), { companyName: 'X' });
    await setDoc(doc(db, 'company_settings', 'internal'), { note: 'x' });
    await setDoc(doc(db, 'document_versions', 'v1'), { storageProvider: 'cloudflare-kv' });
  });
});
after(() => env.cleanup());

const anon = () => env.unauthenticatedContext().firestore();
const user = () => env.authenticatedContext('u1').firestore();
const admin = () => env.authenticatedContext('a1', { admin: true }).firestore();

test('visitors read published content only', async () => {
  for (const c of PUBLIC) {
    await assertSucceeds(getDoc(doc(anon(), c, 'pub')));
    await assertFails(getDoc(doc(anon(), c, 'draft')));
    await assertSucceeds(getDocs(query(collection(anon(), c), where('status', '==', 'published'))));
    await assertFails(getDocs(collection(anon(), c)));
  }
});

test('visitors and non-admins cannot write', async () => {
  for (const c of [...PUBLIC, 'document_categories', 'company_settings', 'app_settings']) {
    await assertFails(setDoc(doc(anon(), c, 'x'), { status: 'published' }));
    await assertFails(setDoc(doc(user(), c, 'x'), { status: 'published' }));
  }
});

test('versions, logs and users are private', async () => {
  await assertFails(getDoc(doc(anon(), 'document_versions', 'v1')));
  await assertFails(getDoc(doc(user(), 'document_versions', 'v1')));
  await assertFails(getDoc(doc(user(), 'activity_logs', 'x')));
  await assertFails(setDoc(doc(user(), 'users', 'u1'), { role: 'admin' }));
  await assertFails(getDoc(doc(anon(), 'company_settings', 'internal')));
  await assertSucceeds(getDoc(doc(anon(), 'company_settings', 'public')));
});

test('admin can manage content but not forge privileges or edit logs', async () => {
  await assertSucceeds(setDoc(doc(admin(), 'documents', 'new'), { status: 'draft' }));
  await assertSucceeds(deleteDoc(doc(admin(), 'documents', 'new')));
  await assertFails(setDoc(doc(admin(), 'documents', 'bin'), { status: 'draft', base64: 'x' }));
  await assertSucceeds(getDoc(doc(admin(), 'document_versions', 'v1')));
  await assertFails(setDoc(doc(admin(), 'users', 'a1'), { admin: true }));
  await assertSucceeds(setDoc(doc(admin(), 'activity_logs', 'l1'), { uid: 'a1' }));
  await assertFails(deleteDoc(doc(admin(), 'activity_logs', 'l1')));
});

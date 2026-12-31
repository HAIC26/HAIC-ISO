// Revision control. Storage is changed through the Worker first, then Firestore is updated in one batch.
import { collection, deleteDoc, doc, getDocs, query, runTransaction, setDoc, updateDoc, where, writeBatch } from 'firebase/firestore';
import { deleteFile, publishFile, unpublishFile, uploadFile } from './api';
import { clearCache, log, newId } from './data';
import { db } from './firebase';
import type { IsoDocument, Version } from './types';

export async function listVersions(documentId?: string): Promise<Version[]> {
  const base = collection(db, 'document_versions');
  const snap = await getDocs(documentId ? query(base, where('documentId', '==', documentId)) : base);
  return snap.docs.map((d) => ({ ...(d.data() as Version), id: d.id })).sort((a, b) => b.revision - a.revision);
}

export async function saveDocumentInfo(id: string, data: Pick<IsoDocument, 'code' | 'title' | 'description' | 'categoryId' | 'type'>) {
  await updateDoc(doc(db, 'documents', id), { ...data, updatedAt: Date.now() });
  clearCache();
  await log('edit', `documents/${id}`);
}

export async function createDocument(info: Pick<IsoDocument, 'code' | 'title' | 'description' | 'categoryId' | 'type'>, file?: File) {
  const id = newId('documents');
  await setDoc(doc(db, 'documents', id), {
    ...info, status: 'draft', latestRevision: 0, publishedVersionId: null, file: null,
    createdAt: Date.now(), updatedAt: Date.now(),
  });
  clearCache();
  await log('create', `documents/${id}`);
  if (file) {
    try {
      await addRevision(id, file, '');
    } catch (error) {
      await deleteDoc(doc(db, 'documents', id)).catch(() => undefined);
      clearCache();
      throw error;
    }
  }
  return id;
}

export async function addRevision(documentId: string, file: File, note: string) {
  const uploaded = await uploadFile(documentId, file);
  const versionRef = doc(db, 'document_versions', newId('document_versions'));
  try {
    // The revision number is allocated atomically with the version record.
    await runTransaction(db, async (tx) => {
      const ref = doc(db, 'documents', documentId);
      const snap = await tx.get(ref);
      if (!snap.exists()) throw new Error('Document no longer exists.');
      const revision = (snap.data().latestRevision ?? 0) + 1;
      tx.set(versionRef, {
        ...uploaded, documentId, storageProvider: 'cloudflare-kv', revision,
        uploadedAt: Date.now(), visibility: 'private', publishedAt: null, note,
      });
      tx.update(ref, { latestRevision: revision, updatedAt: Date.now() });
    });
  } catch (error) {
    await deleteFile(uploaded.objectKey).catch(() => undefined);
    throw error;
  }
  clearCache();
  await log('upload', `documents/${documentId}`);
}

/** Only for revisions that were never published; published history is immutable. */
export async function replaceDraftFile(version: Version, file: File) {
  if (version.publishedAt) throw new Error('Published revisions cannot be replaced. Create a new revision.');
  const uploaded = await uploadFile(version.documentId, file);
  try {
    await updateDoc(doc(db, 'document_versions', version.id), { ...uploaded, uploadedAt: Date.now() });
  } catch (error) {
    await deleteFile(uploaded.objectKey).catch(() => undefined);
    throw error;
  }
  await deleteFile(version.objectKey);
  await log('replace', `documents/${version.documentId} rev ${version.revision}`);
}

export async function publishVersion(document: IsoDocument, version: Version, versions: Version[]) {
  const previous = versions.find((v) => v.visibility === 'published' && v.id !== version.id);
  const publishedKey = version.visibility === 'published' ? version.objectKey : await publishFile(version.objectKey);
  let previousKey: string | undefined;
  try {
    if (previous) previousKey = await unpublishFile(previous.objectKey);
    const publishedAt = Date.now();
    const batch = writeBatch(db);
    batch.update(doc(db, 'document_versions', version.id), { objectKey: publishedKey, visibility: 'published', publishedAt });
    if (previous) batch.update(doc(db, 'document_versions', previous.id), { objectKey: previousKey, visibility: 'private' });
    batch.update(doc(db, 'documents', document.id), {
      status: 'published', publishedVersionId: version.id, updatedAt: publishedAt,
      file: {
        objectKey: publishedKey, originalFileName: version.originalFileName, mimeType: version.mimeType,
        fileSize: version.fileSize, revision: version.revision, publishedAt,
      },
    });
    await batch.commit();
  } catch (error) {
    if (version.visibility !== 'published') await unpublishFile(publishedKey).catch(() => undefined);
    if (previous && previousKey) await publishFile(previousKey).catch(() => undefined);
    throw error;
  }
  clearCache();
  await log('publish', `documents/${document.id} rev ${version.revision}`);
}

export async function unpublishDocument(document: IsoDocument, versions: Version[]) {
  const current = versions.find((v) => v.visibility === 'published');
  const key = current ? await unpublishFile(current.objectKey) : undefined;
  try {
    const batch = writeBatch(db);
    if (current) batch.update(doc(db, 'document_versions', current.id), { objectKey: key, visibility: 'private' });
    batch.update(doc(db, 'documents', document.id), { status: 'draft', publishedVersionId: null, file: null, updatedAt: Date.now() });
    await batch.commit();
  } catch (error) {
    if (key) await publishFile(key).catch(() => undefined);
    throw error;
  }
  clearCache();
  await log('unpublish', `documents/${document.id}`);
}

export async function deleteVersion(version: Version) {
  if (version.visibility === 'published') throw new Error('Unpublish this document before deleting its current revision.');
  await deleteFile(version.objectKey);
  const batch = writeBatch(db);
  batch.delete(doc(db, 'document_versions', version.id));
  await batch.commit();
  await log('delete-revision', `documents/${version.documentId} rev ${version.revision}`);
}

export async function deleteDocument(document: IsoDocument) {
  const versions = await listVersions(document.id);
  if (document.status === 'published') await unpublishDocument(document, versions);
  for (const version of await listVersions(document.id)) await deleteVersion(version);
  const links = await getDocs(query(collection(db, 'related_documents'), where('documentId', '==', document.id)));
  const batch = writeBatch(db);
  links.docs.forEach((d) => batch.delete(d.ref));
  batch.delete(doc(db, 'documents', document.id));
  await batch.commit();
  clearCache();
  await log('delete', `documents/${document.id}`);
}

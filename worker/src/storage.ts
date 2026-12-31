// File storage on Workers KV. Values are limited to 25 MiB; metadata to 1024 bytes.
export interface FileMeta {
  size: number;
  type: string;
  name: string;
  uid: string;
  doc: string;
  at: string;
}

export const putFile = (kv: KVNamespace, key: string, body: ArrayBuffer | ReadableStream, meta: FileMeta) =>
  kv.put(key, body, { metadata: meta });

/** One KV read returns both the content stream and its metadata. */
export async function openFile(kv: KVNamespace, key: string) {
  const { value, metadata } = await kv.getWithMetadata<FileMeta>(key, 'stream');
  return value && metadata ? { body: value, meta: metadata } : null;
}

export async function statFile(kv: KVNamespace, key: string): Promise<FileMeta | null> {
  const file = await openFile(kv, key);
  await file?.body.cancel();
  return file?.meta ?? null;
}

/** Sums stored sizes from key metadata (KV list operations have their own daily quota). */
export async function storageUsage(kv: KVNamespace) {
  let cursor: string | undefined;
  let bytes = 0;
  let count = 0;
  do {
    const page = await kv.list<FileMeta>({ cursor, limit: 1000 });
    for (const key of page.keys) {
      bytes += key.metadata?.size ?? 0;
      count += 1;
    }
    cursor = page.list_complete ? undefined : page.cursor;
  } while (cursor);
  return { bytes, count };
}

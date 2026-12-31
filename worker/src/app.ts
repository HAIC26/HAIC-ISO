import type { JWTVerifyGetKey } from 'jose';
import { HttpError, verifyAdmin, type AdminUser } from './auth';
import {
  DOCUMENT_ID, FILE_TYPES, extensionOf, isValidKey, matchesMagic, sanitizeFileName,
} from './files';
import { openFile, putFile, statFile, storageUsage } from './storage';

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  FILES: KVNamespace;
  FIREBASE_PROJECT_ID: string;
  ALLOWED_ORIGINS: string;
  MAX_UPLOAD_MB?: string;
  STORAGE_CAP_GB?: string;
  PUBLIC_LIMITER?: RateLimiter;
  ADMIN_LIMITER?: RateLimiter;
}

const HARD_LIMIT_MB = 25; // Workers KV value limit (25 MiB)
const MB = 1024 * 1024;
const GB = 1024 * MB;

export const maxUploadBytes = (env: Env) =>
  Math.min(Number(env.MAX_UPLOAD_MB) || 25, HARD_LIMIT_MB) * MB;
const capBytes = (env: Env) => (Number(env.STORAGE_CAP_GB) || 0.9) * GB;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

async function rateLimit(limiter: RateLimiter | undefined, request: Request) {
  if (!limiter) return;
  const { success } = await limiter.limit({ key: request.headers.get('CF-Connecting-IP') ?? 'local' });
  if (!success) throw new HttpError(429, 'rate_limited', 'Too many requests. Please wait a minute.');
}

async function upload(request: Request, env: Env, user: AdminUser): Promise<Response> {
  const documentId = request.headers.get('X-Document-Id') ?? '';
  if (!DOCUMENT_ID.test(documentId)) throw new HttpError(400, 'bad_document_id', 'Invalid document id.');

  let originalName: string;
  try {
    originalName = decodeURIComponent(request.headers.get('X-File-Name') ?? '').slice(-150);
  } catch {
    throw new HttpError(400, 'bad_file_name', 'Invalid file name.');
  }
  const ext = extensionOf(originalName);
  const mimeType = FILE_TYPES[ext];
  if (!mimeType) throw new HttpError(415, 'unsupported_type', 'Unsupported file type.');
  if ((request.headers.get('Content-Type') ?? '').split(';')[0].trim() !== mimeType) {
    throw new HttpError(415, 'mime_mismatch', 'MIME type does not match the file extension.');
  }
  const size = Number(request.headers.get('Content-Length'));
  if (!Number.isInteger(size) || size <= 0 || !request.body) {
    throw new HttpError(411, 'length_required', 'Empty file or unknown length.');
  }
  if (size > maxUploadBytes(env)) {
    throw new HttpError(413, 'too_large', `File exceeds ${maxUploadBytes(env) / MB} MB.`);
  }
  if ((await storageUsage(env.FILES)).bytes + size > capBytes(env)) {
    throw new HttpError(507, 'storage_cap', 'Storage safety cap reached. Upload refused; delete old files first.');
  }

  // The content is checked before anything is written.
  const content = await request.arrayBuffer();
  if (content.byteLength !== size) throw new HttpError(400, 'incomplete', 'Upload was incomplete.');
  if (!matchesMagic(ext, new Uint8Array(content, 0, Math.min(8, content.byteLength)))) {
    throw new HttpError(415, 'content_mismatch', 'File content does not match its extension.');
  }
  const objectKey = `private/${documentId}/${crypto.randomUUID()}-${sanitizeFileName(originalName)}`;
  const uploadedAt = new Date().toISOString();
  await putFile(env.FILES, objectKey, content, {
    size, type: mimeType, name: originalName, uid: user.uid, doc: documentId, at: uploadedAt,
  });

  console.log(JSON.stringify({ event: 'upload', objectKey, size, uid: user.uid }));
  return json(
    { objectKey, originalFileName: originalName, mimeType, fileSize: size, uploadedAt, uploadedBy: user.uid },
    201,
  );
}

/**
 * Publish/unpublish = write under the other prefix, then remove the source. Safe to retry.
 * The target is not read first: KV caches "not found", which would delay the new file.
 */
async function move(env: Env, key: string, to: 'published' | 'private'): Promise<string> {
  const from = to === 'published' ? 'private' : 'published';
  if (!key.startsWith(`${from}/`)) throw new HttpError(400, 'bad_key', `Key must start with ${from}/`);
  const target = `${to}/${key.slice(from.length + 1)}`;
  const source = await openFile(env.FILES, key);
  if (!source) {
    if (await statFile(env.FILES, target)) return target; // already moved
    throw new HttpError(404, 'not_found', 'File not found. A just-uploaded file may need a minute.');
  }
  await putFile(env.FILES, target, source.body, source.meta);
  await env.FILES.delete(key);
  return target;
}

function parseRange(header: string | null, size: number): { start: number; end: number } | null | 'invalid' {
  const match = header ? /^bytes=(\d*)-(\d*)$/.exec(header) : null;
  if (!match || (!match[1] && !match[2])) return null; // ignore unsupported forms
  let start: number;
  let end = size - 1;
  if (!match[1]) {
    start = Math.max(size - Number(match[2]), 0);
    if (Number(match[2]) === 0) return 'invalid';
  } else {
    start = Number(match[1]);
    if (match[2]) end = Math.min(Number(match[2]), size - 1);
  }
  return start >= size || start > end ? 'invalid' : { start, end };
}

async function serve(request: Request, env: Env, key: string, isPublic: boolean): Promise<Response> {
  const file = await openFile(env.FILES, key);
  if (!file) throw new HttpError(404, 'not_found', 'File not found.');
  const { body, meta } = file;

  const ext = extensionOf(key);
  const name = meta.name || key.split('/').pop()!;
  const inline = ['pdf', 'png', 'jpg', 'jpeg'].includes(ext) && !new URL(request.url).searchParams.has('download');
  const etag = `"${key.split('/').pop()!.slice(0, 36)}-${meta.size}"`;
  const headers = new Headers({
    'Content-Type': FILE_TYPES[ext],
    'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${key.split('/').pop()!.slice(37)}"; filename*=UTF-8''${encodeURIComponent(name)}`,
    'Accept-Ranges': 'bytes',
    'X-Content-Type-Options': 'nosniff',
    ETag: etag,
    // Revalidate every time so that unpublishing reaches browsers quickly.
    'Cache-Control': isPublic ? 'public, max-age=0, must-revalidate' : 'private, no-store',
  });
  if (isPublic && request.headers.get('If-None-Match') === etag) {
    await body.cancel();
    return new Response(null, { status: 304, headers });
  }
  const range = parseRange(request.headers.get('Range'), meta.size);
  if (range === 'invalid') {
    await body.cancel();
    headers.set('Content-Range', `bytes */${meta.size}`);
    return new Response(null, { status: 416, headers });
  }
  if (range) {
    const all = await new Response(body).arrayBuffer();
    headers.set('Content-Range', `bytes ${range.start}-${range.end}/${meta.size}`);
    return new Response(new Uint8Array(all, range.start, range.end - range.start + 1), { status: 206, headers });
  }
  headers.set('Content-Length', String(meta.size));
  return new Response(body, { headers });
}

function keyFromPath(raw: string): string {
  let key = '';
  try {
    key = decodeURIComponent(raw);
  } catch { /* invalid */ }
  if (!isValidKey(key)) throw new HttpError(400, 'bad_key', 'Invalid object key.');
  return key;
}

async function route(request: Request, env: Env, keys: () => JWTVerifyGetKey): Promise<Response> {
  const { pathname } = new URL(request.url);
  const method = request.method;
  const admin = async () => {
    await rateLimit(env.ADMIN_LIMITER, request);
    return verifyAdmin(request, env.FIREBASE_PROJECT_ID, keys());
  };

  if (method === 'GET' && pathname === '/api/health') {
    return json({ ok: true, maxUploadBytes: maxUploadBytes(env) });
  }

  if (method === 'GET' && pathname.startsWith('/api/files/public/')) {
    await rateLimit(env.PUBLIC_LIMITER, request);
    const key = keyFromPath(pathname.slice('/api/files/public/'.length));
    if (!key.startsWith('published/')) throw new HttpError(403, 'forbidden', 'This file is not public.');
    return serve(request, env, key, true);
  }

  if (method === 'GET' && pathname.startsWith('/api/files/private/')) {
    await admin();
    return serve(request, env, keyFromPath(pathname.slice('/api/files/private/'.length)), false);
  }

  if (method === 'GET' && pathname.startsWith('/api/files/metadata/')) {
    await admin();
    const key = keyFromPath(pathname.slice('/api/files/metadata/'.length));
    const meta = await statFile(env.FILES, key);
    if (!meta) throw new HttpError(404, 'not_found', 'File not found.');
    return json({
      objectKey: key, fileSize: meta.size, mimeType: meta.type, originalFileName: meta.name,
      uploadedAt: meta.at, uploadedBy: meta.uid, documentId: meta.doc,
    });
  }

  if (method === 'GET' && pathname === '/api/usage') {
    await admin();
    return json({ ...(await storageUsage(env.FILES)), capBytes: capBytes(env) });
  }

  if (method === 'POST' && pathname === '/api/files/upload') {
    return upload(request, env, await admin());
  }

  if (method === 'POST' && (pathname === '/api/files/publish' || pathname === '/api/files/unpublish')) {
    const user = await admin();
    const body = (await request.json().catch(() => null)) as { objectKey?: unknown } | null;
    if (!isValidKey(body?.objectKey)) throw new HttpError(400, 'bad_key', 'Invalid object key.');
    const objectKey = await move(env, body.objectKey, pathname.endsWith('/publish') ? 'published' : 'private');
    console.log(JSON.stringify({ event: pathname.split('/').pop(), objectKey, uid: user.uid }));
    return json({ objectKey });
  }

  if (method === 'DELETE' && pathname.startsWith('/api/files/')) {
    const user = await admin();
    const key = keyFromPath(pathname.slice('/api/files/'.length));
    // Also remove the other-prefix copy, in case an interrupted publish left one behind.
    const rest = key.slice(key.indexOf('/') + 1);
    await Promise.all([env.FILES.delete(`private/${rest}`), env.FILES.delete(`published/${rest}`)]);
    console.log(JSON.stringify({ event: 'delete', objectKey: key, uid: user.uid }));
    return json({ deleted: key });
  }

  throw new HttpError(404, 'not_found', 'Unknown endpoint.');
}

function withCors(response: Response, origin: string | null): Response {
  const headers = new Headers(response.headers);
  headers.set('Vary', 'Origin');
  if (origin) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Expose-Headers', 'Accept-Ranges, Content-Range, Content-Length, Content-Disposition, ETag');
  }
  return new Response(response.body, { status: response.status, headers });
}

export async function handle(request: Request, env: Env, keys: () => JWTVerifyGetKey): Promise<Response> {
  const origin = request.headers.get('Origin');
  const allowed = env.ALLOWED_ORIGINS.split(',').map((o) => o.trim()).filter(Boolean);
  if (origin && !allowed.includes(origin)) {
    return withCors(json({ error: 'origin_not_allowed', message: 'Origin not allowed.' }, 403), null);
  }
  if (request.method === 'OPTIONS') {
    return withCors(
      new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Authorization, Content-Type, Range, X-Document-Id, X-File-Name, If-None-Match',
          'Access-Control-Max-Age': '86400',
        },
      }),
      origin,
    );
  }
  try {
    return withCors(await route(request, env, keys), origin);
  } catch (error) {
    if (error instanceof HttpError) {
      return withCors(json({ error: error.code, message: error.message }, error.status), origin);
    }
    console.error(error);
    return withCors(
      json({ error: 'server_error', message: 'Storage service error. A provider limit may have been reached.' }, 500),
      origin,
    );
  }
}

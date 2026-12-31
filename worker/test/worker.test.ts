import { build } from 'esbuild';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import { Miniflare } from 'miniflare';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const PROJECT = 'demo-iso';
const ORIGIN = 'https://demo.github.io';
const PDF = new TextEncoder().encode('%PDF-1.4\nhello world, this is a test file');
let mf: Miniflare;
let base: URL;
let privateKey: CryptoKey;
let otherKey: CryptoKey;

type Claims = Record<string, unknown>;
async function token(claims: Claims = { admin: true }, o: { key?: CryptoKey; aud?: string; iss?: string; exp?: string } = {}) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ auth_time: now, ...claims })
    .setProtectedHeader({ alg: 'RS256', kid: 'k1' })
    .setSubject('admin-uid')
    .setIssuedAt(now)
    .setIssuer(o.iss ?? `https://securetoken.google.com/${PROJECT}`)
    .setAudience(o.aud ?? PROJECT)
    .setExpirationTime(o.exp ?? '1h')
    .sign(o.key ?? privateKey);
}

// Real HTTP against workerd (like a browser), so Content-Length is sent for uploads.
const call = (path: string, init: RequestInit = {}) => fetch(new URL(path, base), init);
const auth = async () => ({ Authorization: `Bearer ${await token()}` });

async function upload(name: string, type: string, body: Uint8Array, documentId = 'doc1') {
  return call('/api/files/upload', {
    method: 'POST',
    headers: { ...(await auth()), 'Content-Type': type, 'X-Document-Id': documentId, 'X-File-Name': encodeURIComponent(name) },
    body,
  });
}
const post = async (path: string, objectKey: string) =>
  call(path, { method: 'POST', headers: { ...(await auth()), 'Content-Type': 'application/json' }, body: JSON.stringify({ objectKey }) });

beforeAll(async () => {
  const pair = await generateKeyPair('RS256');
  privateKey = pair.privateKey;
  otherKey = (await generateKeyPair('RS256')).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), kid: 'k1', alg: 'RS256' };
  const out = await build({ entryPoints: ['test/entry.ts'], bundle: true, format: 'esm', write: false, target: 'es2022' });
  mf = new Miniflare({
    modules: true,
    script: out.outputFiles[0].text,
    compatibilityDate: '2026-08-01',
    kvNamespaces: ['FILES'],
    bindings: {
      FIREBASE_PROJECT_ID: PROJECT, ALLOWED_ORIGINS: ORIGIN, MAX_UPLOAD_MB: '1',
      STORAGE_CAP_GB: '0.01', TEST_JWKS: JSON.stringify({ keys: [jwk] }),
    },
  });
  base = await mf.ready;
});
afterAll(() => mf.dispose());

describe('authentication', () => {
  const usage = async (t?: string) => (await call('/api/usage', { headers: t ? { Authorization: `Bearer ${t}` } : {} })).status;
  it('rejects a missing or garbage token', async () => {
    expect(await usage()).toBe(401);
    expect(await usage('abc.def.ghi')).toBe(401);
  });
  it('rejects bad signature, issuer, audience and expiry', async () => {
    expect(await usage(await token({ admin: true }, { key: otherKey }))).toBe(401);
    expect(await usage(await token({ admin: true }, { iss: 'https://securetoken.google.com/x' }))).toBe(401);
    expect(await usage(await token({ admin: true }, { aud: 'x' }))).toBe(401);
    expect(await usage(await token({ admin: true }, { exp: '-1h' }))).toBe(401);
  });
  it('rejects non-admin users, including a string "true" claim', async () => {
    expect(await usage(await token({}))).toBe(403);
    expect(await usage(await token({ admin: 'true' }))).toBe(403);
    expect(await usage(await token({ role: 'admin' }))).toBe(403);
    const res = await call('/api/files/upload', { method: 'POST', headers: { Authorization: `Bearer ${await token({})}` }, body: PDF });
    expect(res.status).toBe(403);
  });
  it('accepts an admin', async () => expect(await usage(await token())).toBe(200));
});

describe('file lifecycle', () => {
  it('uploads privately, publishes, serves ranges, unpublishes and deletes', async () => {
    const res = await upload('Quy trình Đào tạo.pdf', 'application/pdf', PDF);
    expect(res.status).toBe(201);
    const meta = (await res.json()) as { objectKey: string; fileSize: number };
    expect(meta.objectKey).toMatch(/^private\/doc1\/[0-9a-f-]{36}-Quy-trinh-Dao-tao\.pdf$/);
    expect(meta.fileSize).toBe(PDF.length);

    expect((await call(`/api/files/public/${meta.objectKey}`)).status).toBe(403);
    expect((await call(`/api/files/private/${meta.objectKey}`)).status).toBe(401);
    expect((await call(`/api/files/private/${meta.objectKey}`, { headers: await auth() })).status).toBe(200);
    const info = await call(`/api/files/metadata/${meta.objectKey}`, { headers: await auth() });
    expect(await info.json()).toMatchObject({ uploadedBy: 'admin-uid', documentId: 'doc1' });

    const published = ((await (await post('/api/files/publish', meta.objectKey)).json()) as { objectKey: string }).objectKey;
    expect(published).toBe(meta.objectKey.replace('private/', 'published/'));
    expect((await post('/api/files/publish', meta.objectKey)).status).toBe(200); // retry is safe
    expect((await call(`/api/files/private/${meta.objectKey}`, { headers: await auth() })).status).toBe(404);

    const full = await call(`/api/files/public/${published}`);
    expect(full.status).toBe(200);
    expect(full.headers.get('Content-Type')).toBe('application/pdf');
    expect(full.headers.get('Content-Disposition')).toContain('inline');
    expect(full.headers.get('Content-Disposition')).toContain(encodeURIComponent('Đào'));
    expect((await full.arrayBuffer()).byteLength).toBe(PDF.length);

    const part = await call(`/api/files/public/${published}`, { headers: { Range: 'bytes=0-3' } });
    expect(part.status).toBe(206);
    expect(await part.text()).toBe('%PDF');
    expect(part.headers.get('Content-Range')).toBe(`bytes 0-3/${PDF.length}`);
    const suffix = await call(`/api/files/public/${published}`, { headers: { Range: 'bytes=-4' } });
    expect(await suffix.text()).toBe('file');
    expect((await call(`/api/files/public/${published}`, { headers: { Range: 'bytes=999-' } })).status).toBe(416);
    const cached = await call(`/api/files/public/${published}`, { headers: { 'If-None-Match': full.headers.get('ETag')! } });
    expect(cached.status).toBe(304);

    expect((await post('/api/files/unpublish', published)).status).toBe(200);
    expect((await call(`/api/files/public/${published}`)).status).toBe(404);

    const del = await call(`/api/files/${meta.objectKey}`, { method: 'DELETE', headers: await auth() });
    expect(del.status).toBe(200);
    expect((await call(`/api/files/private/${meta.objectKey}`, { headers: await auth() })).status).toBe(404);
  });

  it('gives every new version its own key', async () => {
    const a = (await (await upload('a.pdf', 'application/pdf', PDF)).json()) as { objectKey: string };
    const b = (await (await upload('a.pdf', 'application/pdf', PDF)).json()) as { objectKey: string };
    expect(a.objectKey).not.toBe(b.objectKey);
  });

  it('delete also removes a published twin left by an interrupted publish', async () => {
    const { objectKey } = (await (await upload('t.pdf', 'application/pdf', PDF)).json()) as { objectKey: string };
    const published = ((await (await post('/api/files/publish', objectKey)).json()) as { objectKey: string }).objectKey;
    await call(`/api/files/${objectKey}`, { method: 'DELETE', headers: await auth() });
    expect((await call(`/api/files/public/${published}`)).status).toBe(404);
  });

  it('requires auth for delete and publish', async () => {
    const key = 'private/doc1/00000000-0000-0000-0000-000000000000-a.pdf';
    expect((await call(`/api/files/${key}`, { method: 'DELETE' })).status).toBe(401);
    expect((await call('/api/files/publish', { method: 'POST', body: JSON.stringify({ objectKey: key }) })).status).toBe(401);
  });
});

describe('validation', () => {
  it('rejects unsupported type, MIME mismatch, fake content, bad id', async () => {
    expect((await upload('a.exe', 'application/octet-stream', PDF)).status).toBe(415);
    expect((await upload('a.pdf', 'image/png', PDF)).status).toBe(415);
    expect((await upload('a.png', 'image/png', PDF)).status).toBe(415);
    expect((await upload('a.pdf', 'application/pdf', PDF, '../x')).status).toBe(400);
  });
  it('enforces the size limit', async () => {
    expect((await upload('big.pdf', 'application/pdf', new Uint8Array(1024 * 1024 + 1))).status).toBe(413);
  });
  it('accepts a long Vietnamese file name (KV metadata limit)', async () => {
    const res = await upload(`${'Đào tạo ữ '.repeat(30)}.pdf`, 'application/pdf', PDF);
    expect(res.status).toBe(201);
  });
  it('rejects traversal and arbitrary keys', async () => {
    for (const key of ['published/..%2Fprivate%2Fx.pdf', 'published/x.pdf', 'published%2F%252e%252e', 'company/logo.png']) {
      expect((await call(`/api/files/public/${key}`)).status).toBe(400);
    }
  });
  it('stops uploading at the storage cap', async () => {
    const big = new Uint8Array(1024 * 1024);
    big.set(PDF);
    let status = 201;
    for (let i = 0; i < 12 && status === 201; i++) status = (await upload(`f${i}.pdf`, 'application/pdf', big)).status;
    expect(status).toBe(507);
  });
});

describe('CORS', () => {
  it('allows only the configured origin', async () => {
    const ok = await call('/api/files/upload', { method: 'OPTIONS', headers: { Origin: ORIGIN } });
    expect(ok.status).toBe(204);
    expect(ok.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    const bad = await call('/api/health', { headers: { Origin: 'https://evil.example' } });
    expect(bad.status).toBe(403);
    expect(bad.headers.get('Access-Control-Allow-Origin')).toBeNull();
  });
});

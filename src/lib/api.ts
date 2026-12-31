// Client for the Cloudflare Worker. No storage credentials exist in the browser.
import { auth } from './firebase';

export const WORKER = String(import.meta.env.VITE_WORKER_URL ?? '').replace(/\/+$/, '');

const MIME: Record<string, string> = {
  pdf: 'application/pdf', doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
};
export const ACCEPT = Object.keys(MIME).map((e) => `.${e}`).join(',');

export const publicUrl = (key: string, download = false) => `${WORKER}/api/files/public/${key}${download ? '?download=1' : ''}`;
export const privateUrl = (key: string) => `${WORKER}/api/files/private/${key}`;

export async function authHeaders(): Promise<Record<string, string>> {
  const token = await auth.currentUser?.getIdToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const response = await fetch(WORKER + path, { ...init, headers: { ...(await authHeaders()), ...init.headers } });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    throw new Error(body.message ?? `Storage API error ${response.status}`);
  }
  return response.json() as Promise<T>;
}

export interface Uploaded {
  objectKey: string; originalFileName: string; mimeType: string; fileSize: number; uploadedBy: string;
}

export const health = () => request<{ maxUploadBytes: number }>('/api/health');
export const usage = () => request<{ bytes: number; count: number; capBytes: number }>('/api/usage');

export async function uploadFile(documentId: string, file: File): Promise<Uploaded> {
  const mime = MIME[file.name.split('.').pop()?.toLowerCase() ?? ''];
  if (!mime) throw new Error(`Unsupported file type: ${file.name}`);
  const { maxUploadBytes } = await health();
  if (!file.size || file.size > maxUploadBytes) {
    throw new Error(`${file.name}: maximum ${maxUploadBytes / 1048576} MB`);
  }
  return request<Uploaded>('/api/files/upload', {
    method: 'POST',
    headers: { 'Content-Type': mime, 'X-Document-Id': documentId, 'X-File-Name': encodeURIComponent(file.name) },
    body: file,
  });
}

const move = async (action: 'publish' | 'unpublish', objectKey: string) =>
  (await request<{ objectKey: string }>(`/api/files/${action}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ objectKey }),
  })).objectKey;
export const publishFile = (key: string) => move('publish', key);
export const unpublishFile = (key: string) => move('unpublish', key);
export const deleteFile = (key: string) => request(`/api/files/${key}`, { method: 'DELETE' });

export async function downloadPrivate(key: string): Promise<Blob> {
  const response = await fetch(privateUrl(key), { headers: await authHeaders() });
  if (!response.ok) throw new Error(`Download failed (${response.status})`);
  return response.blob();
}

export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const FILE_TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
};

const OLE = [0xd0, 0xcf, 0x11, 0xe0];
const ZIP = [0x50, 0x4b, 0x03, 0x04];
const MAGIC: Record<string, number[]> = {
  pdf: [0x25, 0x50, 0x44, 0x46],
  doc: OLE, xls: OLE, ppt: OLE,
  docx: ZIP, xlsx: ZIP, pptx: ZIP,
  jpg: [0xff, 0xd8, 0xff], jpeg: [0xff, 0xd8, 0xff],
  png: [0x89, 0x50, 0x4e, 0x47],
};

export function extensionOf(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot < 0 ? '' : name.slice(dot + 1).toLowerCase();
}

export function matchesMagic(ext: string, bytes: Uint8Array): boolean {
  const magic = MAGIC[ext];
  return !!magic && magic.every((b, i) => bytes[i] === b);
}

/** ASCII-only key segment. The original (Unicode) name is kept in metadata. */
export function sanitizeFileName(name: string): string {
  const ext = extensionOf(name);
  const base = name
    .slice(0, name.length - ext.length - 1)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
  return `${base || 'file'}.${ext}`;
}

export const DOCUMENT_ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Only keys this Worker could have generated are accepted (no traversal, no arbitrary keys). */
const KEY =
  /^(private|published)\/[A-Za-z0-9_-]{1,80}\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}-[A-Za-z0-9_-]{1,80}\.(pdf|docx?|xlsx?|pptx?|jpe?g|png)$/;

export function isValidKey(key: unknown): key is string {
  return typeof key === 'string' && KEY.test(key);
}

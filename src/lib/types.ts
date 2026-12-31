export interface L { en: string; vi: string }
export type Status = 'draft' | 'published';

export interface Content {
  id: string;
  status: Status;
  code?: string;
  title?: L;
  description?: L;
  content?: L;
  procedureId?: string;
  url?: string;
  updatedAt?: number;
}

export interface Category { id: string; name: L; order: number }

export interface Step { id: string; procedureId: string; order: number; title: L; description: L; responsible: string; status: Status }
export interface Section { id: string; templateId: string; order: number; title: L; status: Status }
export interface Item { id: string; templateId: string; sectionId: string; order: number; text: L; required: boolean; status: Status }
export interface Related { id: string; sourceType: string; sourceId: string; documentId: string; status: Status }

export interface PublicFile {
  objectKey: string; originalFileName: string; mimeType: string; fileSize: number; revision: number; publishedAt: number;
}

export interface IsoDocument {
  id: string;
  code: string;
  title: L;
  description: L;
  categoryId: string;
  type: 'document' | 'form';
  status: Status;
  latestRevision: number;
  publishedVersionId: string | null;
  file: PublicFile | null;
  createdAt: number;
  updatedAt: number;
}

export interface Version {
  id: string;
  documentId: string;
  storageProvider: 'cloudflare-kv';
  objectKey: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  revision: number;
  uploadedAt: number;
  uploadedBy: string;
  visibility: 'private' | 'published';
  publishedAt: number | null;
  note: string;
}

export interface Branding {
  companyName: string; address: string; phone: string; email: string; website: string; info: L; logoKey: string;
  appName: string; header: L; footer: L;
}

import { ChevronLeft, ChevronRight, ZoomIn, ZoomOut } from 'lucide-react';
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerSrc from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type { PDFDocumentProxy, RenderTask } from 'pdfjs-dist';
import { useEffect, useRef, useState } from 'react';
import { usePrefs } from '../context/prefs';
import { authHeaders } from '../lib/api';

pdfjs.GlobalWorkerOptions.workerSrc = workerSrc;

/** Canvas rendering, because mobile browsers cannot reliably show PDFs inside an iframe. */
function PdfViewer({ url, isPrivate }: { url: string; isPrivate: boolean }) {
  const { t } = usePrefs();
  const canvas = useRef<HTMLCanvasElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [pdf, setPdf] = useState<PDFDocumentProxy>();
  const [page, setPage] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    let task: ReturnType<typeof pdfjs.getDocument> | undefined;
    setPdf(undefined);
    setPage(1);
    setFailed(false);
    (async () => {
      // One request per view: every range request would cost a full KV read.
      task = pdfjs.getDocument({ url, disableRange: true, httpHeaders: isPrivate ? await authHeaders() : undefined });
      const loaded = await task.promise;
      if (!cancelled) setPdf(loaded as unknown as PDFDocumentProxy);
    })().catch(() => !cancelled && setFailed(true));
    return () => { cancelled = true; task?.destroy(); };
  }, [url, isPrivate]);

  useEffect(() => {
    if (!pdf) return;
    let render: RenderTask | undefined;
    let cancelled = false;
    pdf.getPage(page).then((p) => {
      const node = canvas.current;
      if (cancelled || !node || !box.current) return;
      const scale = (box.current.clientWidth / p.getViewport({ scale: 1 }).width) * zoom;
      const viewport = p.getViewport({ scale });
      const ratio = Math.min(devicePixelRatio || 1, 2);
      node.width = viewport.width * ratio;
      node.height = viewport.height * ratio;
      node.style.width = `${viewport.width}px`;
      render = p.render({ canvas: node, viewport, transform: [ratio, 0, 0, ratio, 0, 0] });
      render.promise.catch(() => undefined);
    });
    return () => { cancelled = true; render?.cancel(); };
  }, [pdf, page, zoom]);

  if (failed) return <p className="card text-danger">{t('previewError')}</p>;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <button className="btn" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label={t('previous')}><ChevronLeft size={16} /></button>
        <span className="tabular-nums">{t('page')} {page} / {pdf?.numPages ?? '…'}</span>
        <button className="btn" disabled={!pdf || page >= pdf.numPages} onClick={() => setPage(page + 1)} aria-label={t('next')}><ChevronRight size={16} /></button>
        <button className="btn" disabled={zoom <= 0.5} onClick={() => setZoom(zoom - 0.25)} aria-label={`${t('zoom')} -`}><ZoomOut size={16} /></button>
        <button className="btn" disabled={zoom >= 3} onClick={() => setZoom(zoom + 0.25)} aria-label={`${t('zoom')} +`}><ZoomIn size={16} /></button>
      </div>
      <div ref={box} className="max-h-[75vh] overflow-auto rounded-lg border border-line bg-white">
        <canvas ref={canvas} className="mx-auto block" />
      </div>
    </div>
  );
}

export default function Preview({ url, mimeType, name, isPrivate = false }: { url: string; mimeType: string; name: string; isPrivate?: boolean }) {
  const { t } = usePrefs();
  const [blob, setBlob] = useState('');
  const image = mimeType.startsWith('image/');
  useEffect(() => {
    if (!image || !isPrivate) return;
    let objectUrl = '';
    authHeaders()
      .then((headers) => fetch(url, { headers }))
      .then((r) => r.blob())
      .then((b) => setBlob((objectUrl = URL.createObjectURL(b))))
      .catch(() => undefined);
    return () => URL.revokeObjectURL(objectUrl);
  }, [url, image, isPrivate]);

  if (mimeType === 'application/pdf') return <PdfViewer url={url} isPrivate={isPrivate} />;
  if (image) return <img src={isPrivate ? blob || undefined : url} alt={name} className="mx-auto max-h-[75vh] rounded-lg border border-line" />;
  return <p className="card text-muted">{t('noPreview')}</p>;
}

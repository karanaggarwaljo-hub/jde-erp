'use client';

/**
 * Draws the pages of a PDF as JPEG pictures in the browser, for the AI to read (lib/scan-pages.ts
 * says why). Uses pdf.js (pdfjs-dist), loaded only when a PDF is scanned.
 *
 * pdf.js normally runs in a separate worker file, which would have to be served from a URL that
 * matches the library's version exactly. Instead its worker code is loaded as an ordinary module and
 * handed to pdf.js through `globalThis.pdfjsWorker`, which pdf.js uses to run on the page itself
 * (PDFWorker's main-thread handler). A bill is a page or two, so that costs nothing noticeable.
 * The "legacy" build is used because it also runs on older phone browsers.
 */

import { DOCUMENT_SCAN_DIMENSION } from '@/lib/imageResize';
import { MAX_SCAN_PAGES, SCAN_BODY_BUDGET, pagesThatFit, type PageImage } from '@/lib/scan-pages';

type PdfJs = typeof import('pdfjs-dist');

let loading: Promise<PdfJs> | null = null;

function loadPdfJs(): Promise<PdfJs> {
  loading ??= (async () => {
    const [pdfjs, worker] = await Promise.all([
      import('pdfjs-dist/legacy/build/pdf.mjs') as Promise<PdfJs>,
      import('pdfjs-dist/legacy/build/pdf.worker.min.mjs') as Promise<{ WorkerMessageHandler: unknown }>,
    ]);
    (globalThis as { pdfjsWorker?: unknown }).pdfjsWorker = worker;
    return pdfjs;
  })();
  loading.catch(() => { loading = null; });
  return loading;
}

async function drawPages(pdfjs: PdfJs, bytes: Uint8Array, maxDimension: number, quality: number): Promise<PageImage[]> {
  // Errors only: pdf.js otherwise warns in the console that it is running without a worker file.
  const task = pdfjs.getDocument({ data: bytes, verbosity: pdfjs.VerbosityLevel.ERRORS });
  const document = await task.promise;
  try {
    const pages: PageImage[] = [];
    for (let number = 1; number <= Math.min(document.numPages, MAX_SCAN_PAGES); number += 1) {
      const page = await document.getPage(number);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(4, maxDimension / Math.max(base.width, base.height));
      const viewport = page.getViewport({ scale });
      const canvas = window.document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      // White behind the page: a PDF page has no background, and black shows through a JPEG.
      await page.render({ canvas, viewport, background: '#ffffff' }).promise;
      const base64 = canvas.toDataURL('image/jpeg', quality).split(',')[1] ?? '';
      page.cleanup();
      if (base64) pages.push({ base64, mimeType: 'image/jpeg' });
    }
    return pages;
  } finally {
    await task.destroy();
  }
}

/**
 * Pictures of a PDF's first pages that fit beside the PDF in one request (`pdfBase64Length` is the
 * PDF's own size once base64-encoded). Drawn sharp first; if they do not all fit, drawn again
 * smaller, and then only the leading pages that fit are sent. Never throws: a PDF that cannot be
 * drawn gives no pictures, and the scan falls back to sending the PDF alone, as before.
 */
export async function pdfPageImages(file: Blob, pdfBase64Length: number): Promise<PageImage[]> {
  try {
    const pdfjs = await loadPdfJs();
    const bytes = new Uint8Array(await file.arrayBuffer());
    const budget = SCAN_BODY_BUDGET - pdfBase64Length;
    if (budget <= 0) return [];
    for (const [maxDimension, quality] of [[DOCUMENT_SCAN_DIMENSION, 0.85], [1600, 0.72]] as const) {
      // pdf.js may take ownership of the bytes it is given, so each try gets its own copy.
      const pages = await drawPages(pdfjs, bytes.slice(), maxDimension, quality);
      const fit = pagesThatFit(pages.map((page) => page.base64.length), budget);
      if (fit === pages.length || maxDimension !== DOCUMENT_SCAN_DIMENSION) return pages.slice(0, fit);
    }
    return [];
  } catch (error) {
    console.warn('Could not draw the PDF pages; sending the PDF alone.', error);
    return [];
  }
}

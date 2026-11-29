// Picks the fastest safe place to run the PDF engine: a Web Worker when the phone supports
// OffscreenCanvas, otherwise the main thread (still one page at a time, yielding between pages).
import * as Comlink from "comlink";
import type { PdfWorkerApi } from "./pdf.worker";
import { makePdf, makeThumb, type PdfItem, type PdfOptions, type PdfResult, type Progress } from "./engine";

export interface PdfEngine {
  thumb(file: Blob): Promise<Blob>;
  make(items: PdfItem[], opts: PdfOptions, onProgress: (p: Progress) => void): Promise<PdfResult>;
}

let enginePromise: Promise<PdfEngine> | null = null;

export function getEngine(): Promise<PdfEngine> {
  return (enginePromise ??= (async () => {
    try {
      const worker = new Worker(new URL("./pdf.worker.ts", import.meta.url), { type: "module" });
      const remote = Comlink.wrap<PdfWorkerApi>(worker);
      const ok = await Promise.race([remote.capable(), new Promise<boolean>((r) => setTimeout(() => r(false), 2500))]);
      if (ok)
        return {
          thumb: (f) => remote.thumb(f),
          make: (items, opts, cb) => remote.make(items, opts, Comlink.proxy(cb)),
        };
      worker.terminate();
    } catch {
      /* fall through to main thread */
    }
    return { thumb: makeThumb, make: makePdf };
  })());
}

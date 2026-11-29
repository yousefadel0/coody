import * as Comlink from "comlink";
import { makePdf, makeThumb, workerCapable, type PdfItem, type PdfOptions, type Progress } from "./engine";

const api = {
  capable: () => workerCapable(),
  thumb: (file: Blob) => makeThumb(file),
  make: (items: PdfItem[], opts: PdfOptions, onProgress: (p: Progress) => void) => makePdf(items, opts, onProgress),
};

export type PdfWorkerApi = typeof api;
Comlink.expose(api);

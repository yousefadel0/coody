import * as Comlink from "comlink";
import type { PhotosWorkerApi } from "./photos.worker";
import type { PhotoOptions, PhotoProgress, PhotoResult } from "./engine";

/** Runs in a Web Worker; the engine has no DOM needs, so the main thread is a safe fallback. */
export async function runOrganize(inputs: File[], opts: PhotoOptions, onProgress: (p: PhotoProgress) => void): Promise<PhotoResult> {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./photos.worker.ts", import.meta.url), { type: "module" });
    const api = Comlink.wrap<PhotosWorkerApi>(worker);
    return await api.organize(inputs, opts, Comlink.proxy(onProgress));
  } catch (e) {
    if (!worker) {
      const { organize } = await import("./engine");
      return organize(inputs, opts, onProgress);
    }
    throw e;
  } finally {
    worker?.terminate(); // free the memory right away
  }
}

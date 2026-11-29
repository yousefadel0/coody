import * as Comlink from "comlink";
import type { MergeWorkerApi } from "./merge.worker";
import type { MergeLabels, MergeOptions, MergeProgress, MergeResult } from "./engine";

/** SheetJS is heavy; it only ever loads inside this worker, and the worker is dropped when done. */
export async function runMerge(files: File[], opts: MergeOptions, labels: MergeLabels, onProgress: (p: MergeProgress) => void): Promise<MergeResult> {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./merge.worker.ts", import.meta.url), { type: "module" });
    const api = Comlink.wrap<MergeWorkerApi>(worker);
    return await api.merge(files, opts, labels, Comlink.proxy(onProgress));
  } catch (e) {
    if (!worker) {
      const { merge } = await import("./engine");
      return merge(files, opts, labels, onProgress);
    }
    throw e;
  } finally {
    worker?.terminate();
  }
}

import * as Comlink from "comlink";
import { merge, type MergeLabels, type MergeOptions, type MergeProgress } from "./engine";

const api = {
  merge: (files: File[], opts: MergeOptions, labels: MergeLabels, onProgress: (p: MergeProgress) => void) => merge(files, opts, labels, onProgress),
};
export type MergeWorkerApi = typeof api;
Comlink.expose(api);

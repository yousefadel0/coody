import * as Comlink from "comlink";
import { organize, type PhotoOptions, type PhotoProgress } from "./engine";

const api = {
  organize: (inputs: File[], opts: PhotoOptions, onProgress: (p: PhotoProgress) => void) => organize(inputs, opts, onProgress),
};
export type PhotosWorkerApi = typeof api;
Comlink.expose(api);

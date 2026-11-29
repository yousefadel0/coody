import * as Comlink from "comlink";
import { analyzeFollow } from "./engine";

const api = { analyzeFollow };
export type FbWorkerApi = typeof api;
Comlink.expose(api);

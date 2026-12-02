import * as Comlink from "comlink";
import { wrapDemo, wrapFile } from "./engine";

const api = { wrapFile, wrapDemo };
export type WrappedWorkerApi = typeof api;
Comlink.expose(api);

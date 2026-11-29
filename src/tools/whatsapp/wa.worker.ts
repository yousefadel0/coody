import * as Comlink from "comlink";
import { analyze } from "./engine";

const api = { analyze };
export type WaWorkerApi = typeof api;
Comlink.expose(api);

// "دمج ملفات إكسيل": many .xlsx/.xls/.csv -> one clean sheet + a summary sheet.
// Runs in a Web Worker; SheetJS is only ever loaded here.
import * as XLSX from "xlsx";
import { cleanHeader, decodeText, fmtDate, fromSerial, headerKey, parseCsv, tidy, type Cell, type Row } from "./table";
import { buildXlsx } from "./xlsx-writer";

export interface MergeOptions {
  source: boolean;
  allSheets: boolean;
  dedupe: boolean;
}
export interface MergeLabels {
  sourceCol: string;
  sheetMerged: string;
  sheetSummary: string;
  summaryFile: string;
  summaryRows: string;
  emptyCol: string; // "عمود {n}"
  badType: string;
  badRead: string;
}
export interface MergeProgress {
  frac: number;
  name?: string;
  phase: "read" | "header" | "sheets" | "concat" | "dedupe" | "save";
  row?: number;
  sheets?: number;
}
export interface MergeResult {
  blob: Blob;
  parts: [string, number][];
  rows: number;
  cols: number;
  removed: number;
  partial: string[];
  bad: string[];
  preview: { header: string[]; rows: string[][] };
}

const SHEET_EXT = /\.(xlsx|xlsm|xlsb|xls|ods)$/i;
const TEXT_EXT = /\.(csv|tsv|txt)$/i;

/** Read one SheetJS sheet into rows, turning date-formatted numbers into real (UTC-naive) dates. */
function sheetRows(ws: XLSX.WorkSheet): Row[] {
  const ref = ws["!ref"];
  if (!ref) return [];
  const range = XLSX.utils.decode_range(ref);
  const dense = (ws as unknown as { "!data"?: (XLSX.CellObject | undefined)[][] })["!data"];
  const rows: Row[] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const src = dense?.[r];
    const row: Row = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const cell = dense ? src?.[c] : ws[XLSX.utils.encode_cell({ r, c })];
      let v: Cell = null;
      if (cell) {
        if (cell.t === "n") v = cell.z && XLSX.SSF.is_date(cell.z as string) ? fromSerial(cell.v as number) : (cell.v as number);
        else if (cell.t === "d") v = cell.v instanceof Date ? new Date(Date.UTC(cell.v.getFullYear(), cell.v.getMonth(), cell.v.getDate(), cell.v.getHours(), cell.v.getMinutes(), cell.v.getSeconds())) : null;
        else if (cell.t === "b") v = !!cell.v;
        else if (cell.t === "e") v = cell.w ?? null;
        else if (cell.t === "s") v = cell.v === undefined ? null : String(cell.v);
      }
      row.push(v);
    }
    rows.push(row);
  }
  return rows;
}

export async function merge(files: File[], opts: MergeOptions, L: MergeLabels, onProgress: (p: MergeProgress) => void): Promise<MergeResult> {
  const parts: { label: string; header: string[]; data: Row[] }[] = [];
  const bad: string[] = [];
  const n = files.length;
  const emptyName = (k: number) => L.emptyCol.replace("{n}", String(k));

  for (let i = 0; i < n; i++) {
    const f = files[i];
    onProgress({ frac: (i / n) * 0.8, name: f.name, phase: "read" });
    try {
      const buf = new Uint8Array(await f.arrayBuffer());
      let sheets: { name: string; rows: Row[] }[];
      if (TEXT_EXT.test(f.name) || f.type === "text/csv") {
        sheets = [{ name: "", rows: parseCsv(decodeText(buf)) }];
      } else if (SHEET_EXT.test(f.name)) {
        const wb = XLSX.read(buf, { type: "array", dense: true, cellDates: false, cellNF: true, sheets: opts.allSheets ? undefined : 0 });
        const names = opts.allSheets ? wb.SheetNames : wb.SheetNames.slice(0, 1);
        sheets = names.map((name) => ({ name, rows: sheetRows(wb.Sheets[name]) }));
        if (names.length > 1) onProgress({ frac: (i / n) * 0.8, phase: "sheets", sheets: names.length });
      } else {
        bad.push(`${f.name} (${L.badType})`);
        continue;
      }
      const multi = sheets.length > 1;
      const before = parts.length;
      for (const s of sheets) {
        const tbl = tidy(s.rows, emptyName);
        if (!tbl || !tbl.data.length) continue;
        if (tbl.headerRow > 0) onProgress({ frac: (i / n) * 0.8, phase: "header", row: tbl.headerRow + 1 });
        parts.push({ label: multi ? `${f.name} / ${s.name}` : f.name, header: tbl.header, data: tbl.data });
      }
      if (parts.length === before) bad.push(`${f.name} (${L.badRead})`); // opened, but no table inside
    } catch {
      bad.push(`${f.name} (${L.badRead})`);
    }
  }
  if (!parts.length) return { blob: new Blob([]), parts: [], rows: 0, cols: 0, removed: 0, partial: [], bad, preview: { header: [], rows: [] } };

  // union of columns, matched by a forgiving key ("Name " == "name")
  onProgress({ frac: 0.82, phase: "concat" });
  const order: string[] = [];
  const display = new Map<string, string>();
  const presence = new Map<string, number>();
  for (const p of parts) {
    const keys = new Set<string>();
    for (const h of p.header) {
      const k = headerKey(cleanHeader(h));
      if (!display.has(k)) {
        display.set(k, h);
        order.push(k);
      }
      keys.add(k);
    }
    keys.forEach((k) => presence.set(k, (presence.get(k) || 0) + 1));
  }
  const header = (opts.source ? [L.sourceCol] : []).concat(order.map((k) => display.get(k)!));

  let rows: Row[] = [];
  for (const p of parts) {
    const pos = p.header.map((h) => order.indexOf(headerKey(cleanHeader(h))));
    for (const r of p.data) {
      const out: Row = new Array(order.length).fill(null);
      pos.forEach((to, from) => {
        if (to >= 0 && out[to] === null) out[to] = r[from] ?? null;
      });
      rows.push(opts.source ? [p.label, ...out] : out);
    }
  }

  let removed = 0;
  if (opts.dedupe) {
    onProgress({ frac: 0.88, phase: "dedupe" });
    const seen = new Set<string>();
    rows = rows.filter((r) => {
      const k = JSON.stringify(opts.source ? r.slice(1) : r);
      if (seen.has(k)) {
        removed++;
        return false;
      }
      seen.add(k);
      return true;
    });
  }

  const partial = parts.length > 1 ? order.filter((k) => (presence.get(k) || 0) < parts.length).map((k) => display.get(k)!) : [];
  const counts: [string, number][] = parts.map((p) => [p.label, p.data.length]);

  onProgress({ frac: 0.92, phase: "save" });
  const blob = buildXlsx([
    { name: L.sheetMerged, header, rows },
    { name: L.sheetSummary, header: [L.summaryFile, L.summaryRows], rows: counts },
  ]);
  const show = (v: Cell) => (v === null || v === undefined ? "" : v instanceof Date ? fmtDate(v) : typeof v === "number" ? v.toLocaleString("en-US", { maximumFractionDigits: 4 }) : String(v));
  onProgress({ frac: 1, phase: "save" });
  return {
    blob,
    parts: counts,
    rows: rows.length,
    cols: order.length,
    removed,
    partial,
    bad,
    preview: { header, rows: rows.slice(0, 8).map((r) => r.map(show)) },
  };
}

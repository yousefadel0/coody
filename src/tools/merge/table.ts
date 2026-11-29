// Pure table helpers for "دمج ملفات إكسيل": CSV parsing, text decoding, header detection. Unit-tested.
// Dates are kept as JS Dates in "UTC-naive" form (the wall-clock value lives in the UTC fields),
// so Excel serial numbers round-trip exactly.

export type Cell = string | number | boolean | Date | null;
export type Row = Cell[];

const isEmpty = (v: Cell | undefined) => v === null || v === undefined || v === "";

/** UTF-8 first; if the bytes aren't valid UTF-8, it's almost always old Arabic Excel (Windows-1256). */
export function decodeText(buf: ArrayBuffer | Uint8Array): string {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  for (const enc of ["utf-8", "windows-1256"]) {
    try {
      return new TextDecoder(enc, { fatal: true }).decode(bytes).replace(/^﻿/, "");
    } catch {
      /* try the next one */
    }
  }
  return new TextDecoder("windows-1252").decode(bytes);
}

/** Pick the delimiter that splits the first lines most consistently: , ; tab | */
function sniffDelimiter(text: string): string {
  const lines = text.split(/\r?\n/).filter(Boolean).slice(0, 10);
  let best = ",",
    bestScore = -1;
  for (const d of [",", ";", "\t", "|"]) {
    const counts = lines.map((l) => l.split(d).length - 1);
    const min = Math.min(...counts);
    const score = min > 0 ? min * 10 + counts.filter((c) => c === counts[0]).length : 0;
    if (score > bestScore) {
      best = d;
      bestScore = score;
    }
  }
  return best;
}

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/;

/** Text from a CSV cell -> number / date / text. Phone numbers & IDs with leading zeros stay text. */
export function coerce(raw: string): Cell {
  const t = raw.trim();
  if (t === "") return null;
  if (/^[-+]?(\d{1,3}(,\d{3})+|\d+)(\.\d+)?$/.test(t) && !/^[-+]?0\d/.test(t) && t.replace(/\D/g, "").length < 16) return Number(t.replace(/,/g, ""));
  const m = t.match(ISO_DATE);
  if (m) {
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0)));
    if (d.getUTCMonth() === +m[2] - 1) return d;
  }
  return t;
}

export function parseCsv(text: string): Row[] {
  const delim = sniffDelimiter(text);
  const rows: Row[] = [];
  let row: Row = [],
    cur = "",
    q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"' && cur === "") q = true;
    else if (ch === delim) {
      row.push(coerce(cur));
      cur = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(coerce(cur));
      rows.push(row);
      row = [];
      cur = "";
    } else cur += ch;
  }
  if (cur !== "" || row.length) {
    row.push(coerce(cur));
    rows.push(row);
  }
  return rows;
}

/** "  Customer   Name " -> "Customer Name". Also drops invisible characters Excel loves (NBSP, zero-width, RTL marks). */
export function cleanHeader(v: Cell): string {
  if (v instanceof Date) return fmtDate(v);
  return String(v ?? "")
    .replace(/[  -‏‪-‮⁦-⁩﻿]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Key used to match the same column across files: case-insensitive, whitespace-insensitive. */
export const headerKey = (h: string) => h.toLowerCase().replace(/\s+/g, "");

export interface Tidy {
  header: string[];
  data: Row[];
  headerRow: number; // 0-based index in the original rows
}

/**
 * Find the real table: skip title rows above it ("تقرير مبيعات شهر 11"),
 * take the first wide row that is mostly text as the header, drop empty columns.
 */
export function tidy(input: Row[], emptyName: (n: number) => string = (n) => `عمود ${n}`): Tidy | null {
  const idx: number[] = [];
  input.forEach((r, i) => r && r.some((v) => !isEmpty(v)) && idx.push(i));
  if (!idx.length) return null;
  const rows = idx.map((i) => input[i]);

  const look = rows.slice(0, 20);
  const filled = look.map((r) => r.filter((v) => !isEmpty(v)).length);
  const top = Math.max(...filled);
  let h = 0;
  if (top >= 2) {
    h = look.findIndex((r, i) => {
      if (filled[i] < Math.max(2, Math.ceil(0.7 * top))) return false;
      const texts = r.filter((v) => typeof v === "string" && v.trim() !== "").length;
      return texts >= Math.ceil(filled[i] * 0.6);
    });
    if (h < 0) h = filled.findIndex((c) => c >= Math.max(2, 0.8 * top));
  }

  const width = Math.max(...rows.map((r) => r.length));
  const seen = new Map<string, number>();
  const header = Array.from({ length: width }, (_, i) => {
    let n = cleanHeader(rows[h][i] ?? null);
    if (!n) n = emptyName(i + 1);
    const k = headerKey(n);
    const c = (seen.get(k) || 0) + 1;
    seen.set(k, c);
    return c > 1 ? `${n} (${c})` : n;
  });
  const body = rows.slice(h + 1).map((r) => header.map((_, i) => (typeof r[i] === "string" ? (r[i] as string).trim() || null : (r[i] ?? null))));
  const keep = header.map((name, i) => body.some((r) => !isEmpty(r[i])) || !name.startsWith(emptyName(0).replace(/\d+$/, "")));
  return {
    header: header.filter((_, i) => keep[i]),
    data: body.map((r) => r.filter((_, i) => keep[i])),
    headerRow: idx[h],
  };
}

export function fmtDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  const base = `${d.getUTCFullYear()}-${p(d.getUTCMonth() + 1)}-${p(d.getUTCDate())}`;
  return d.getUTCHours() || d.getUTCMinutes() ? `${base} ${p(d.getUTCHours())}:${p(d.getUTCMinutes())}` : base;
}

export const toSerial = (d: Date) => (d.getTime() - Date.UTC(1899, 11, 30)) / 86_400_000;
export const fromSerial = (n: number) => new Date(Math.round(n * 86_400_000) + Date.UTC(1899, 11, 30));

// "رتّب صورك": photos/videos (or ZIPs of them) -> one ZIP with folders by date and files named by date.
// Streams everything: ZIPs are read chunk by chunk, each photo is handled then dropped, output is stored
// (photos are already compressed, re-compressing just burns battery).
import { Unzip, UnzipInflate, Zip, ZipPassThrough } from "fflate";
import exifr from "exifr/dist/lite.esm.mjs";
import { IMG_RE, VID_RE, baseName, extOf, folderFor, isJunk, leafName, nameDate, plausible, stripExt, uniquer, type Split } from "./dates";
import { decodeName, readZipDates } from "./zipdir";

export interface PhotoOptions {
  split: Split;
  dedupe: boolean;
  videos: boolean;
}
export interface PhotoProgress {
  frac: number;
  name?: string;
  folder?: string;
  source?: "exif" | "name" | "file" | "none";
  dupe?: boolean;
}
export interface PhotoResult {
  blob: Blob;
  photos: number;
  videos: number;
  dupes: number;
  noDate: number;
  folders: [string, number][];
  badZips: string[];
}

interface Entry {
  name: string; // leaf name, for display + extension
  data: Uint8Array;
  fallback: Date | null; // file modified time or zip entry time
}

/** fflate decodes non-UTF8-flagged names as latin1; turn them back into real (UTF-8 / cp1256) text. */
function fixName(name: string): string {
  if (!/[\u0080-ÿ]/.test(name) || /[^\u0000-ÿ]/.test(name)) return name;
  return decodeName(Uint8Array.from(name, (c) => c.charCodeAt(0)), false);
}

async function hash(data: Uint8Array): Promise<string> {
  const h = new Uint8Array(await crypto.subtle.digest("SHA-256", data as BufferSource));
  let s = "";
  for (let i = 0; i < 16; i++) s += h[i].toString(16).padStart(2, "0");
  return s;
}

// exifr "lite" can't map tag names, so ask for the EXIF block with numeric keys.
const DATE_TIME_ORIGINAL = 36867,
  DATE_TIME_DIGITIZED = 36868;
const EXIF_OPTS = { ifd0: false, ifd1: false, gps: false, interop: false, xmp: false, icc: false, iptc: false, jfif: false, exif: true, translateKeys: false, translateValues: false, reviveValues: true, mergeOutput: true } as const;

async function exifDate(data: Uint8Array): Promise<Date | null> {
  try {
    const out = (await exifr.parse(data, EXIF_OPTS as never)) as Record<number, unknown> | undefined;
    const d = out?.[DATE_TIME_ORIGINAL] ?? out?.[DATE_TIME_DIGITIZED];
    return d instanceof Date && plausible(d) ? d : null;
  } catch {
    return null;
  }
}

export async function organize(inputs: File[], opts: PhotoOptions, onProgress: (p: PhotoProgress) => void): Promise<PhotoResult> {
  const total = inputs.reduce((s, f) => s + f.size, 0) || 1;
  let done = 0;

  // ---- output zip (streamed into chunks) ----
  const parts: Uint8Array[] = [];
  let zipErr: unknown = null;
  const zip = new Zip((err, chunk) => {
    if (err) zipErr = err;
    else parts.push(chunk);
  });
  const nameIn = uniquer();
  const seen = new Set<string>();
  const folders = new Map<string, number>();
  let photos = 0,
    videos = 0,
    dupes = 0,
    noDate = 0;
  const badZips: string[] = [];

  async function handle(e: Entry) {
    const isVid = VID_RE.test(e.name);
    if (!isVid && !IMG_RE.test(e.name)) return;
    if (isVid && !opts.videos) return;
    if (opts.dedupe) {
      const h = await hash(e.data);
      if (seen.has(h)) {
        dupes++;
        onProgress({ frac: done / total, name: e.name, dupe: true });
        return;
      }
      seen.add(h);
    }
    let when: Date | null = null;
    let source: PhotoProgress["source"] = "none";
    if (!isVid && (when = await exifDate(e.data))) source = "exif";
    else if ((when = nameDate(e.name))) source = "name";
    else if (plausible(e.fallback)) {
      when = e.fallback;
      source = "file";
    }
    if (!when) noDate++;
    const folder = folderFor(when, opts.split);
    const path = nameIn(folder, when ? baseName(when) : stripExt(e.name), extOf(e.name));
    const f = new ZipPassThrough(path);
    f.mtime = when ?? new Date();
    zip.add(f);
    f.push(e.data, true);
    if (zipErr) throw zipErr;
    folders.set(folder, (folders.get(folder) || 0) + 1);
    isVid ? videos++ : photos++;
    onProgress({ frac: done / total, name: e.name, folder, source });
  }

  for (const file of inputs) {
    if (/\.zip$/i.test(file.name) || file.type === "application/zip" || file.type === "application/x-zip-compressed") {
      try {
        await readZipStream(file, handle, (bytes) => {
          done += bytes;
        });
      } catch {
        badZips.push(file.name);
      }
    } else {
      const data = new Uint8Array(await file.arrayBuffer());
      done += file.size;
      await handle({ name: file.name, data, fallback: file.lastModified ? new Date(file.lastModified) : null });
    }
  }

  zip.end();
  if (zipErr) throw zipErr;
  onProgress({ frac: 1 });
  const sorted = [...folders.entries()].sort((a, b) => (a[0] === "" ? -1 : b[0] === "" ? 1 : a[0].localeCompare(b[0])));
  return { blob: new Blob(parts as BlobPart[], { type: "application/zip" }), photos, videos, dupes, noDate, folders: sorted, badZips };
}

/** Stream a ZIP: read 1 MB at a time, hand each finished entry to `handle`, keep nothing else. */
async function readZipStream(file: File, handle: (e: Entry) => Promise<void>, onBytes: (n: number) => void) {
  const dates = await readZipDates(file);
  const ready: Entry[] = [];
  let failed: unknown = null;
  const uz = new Unzip((f) => {
    const name = fixName(f.name);
    if (name.endsWith("/") || isJunk(name)) return;
    if (!IMG_RE.test(name) && !VID_RE.test(name)) return; // don't even inflate non-media
    const chunks: Uint8Array[] = [];
    f.ondata = (err, dat, final) => {
      if (err) {
        failed = err;
        return;
      }
      chunks.push(dat);
      if (final) {
        let len = 0;
        for (const c of chunks) len += c.length;
        const data = chunks.length === 1 ? chunks[0] : new Uint8Array(len);
        if (chunks.length > 1) {
          let o = 0;
          for (const c of chunks) {
            data.set(c, o);
            o += c.length;
          }
        }
        ready.push({ name: leafName(name), data, fallback: dates.get(name) ?? null });
      }
    };
    f.start();
  });
  uz.register(UnzipInflate);

  const reader = file.stream().getReader();
  for (;;) {
    const { value, done } = await reader.read();
    if (value) {
      uz.push(value, false);
      onBytes(value.length);
    }
    if (done) uz.push(new Uint8Array(0), true);
    if (failed) throw failed;
    while (ready.length) await handle(ready.shift()!);
    if (done) break;
  }
}

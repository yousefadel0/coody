// Photos -> one PDF. Runs inside a Web Worker (OffscreenCanvas) or on the main thread as a fallback.
// No libraries: images are re-encoded as JPEG and embedded with DCTDecode in a tiny hand-written PDF.

export type PageSize = "a4" | "orig";
export type Quality = "small" | "normal" | "high";
export interface PdfOptions {
  size: PageSize;
  quality: Quality;
  scan: boolean;
}
export interface PdfItem {
  file: Blob;
  rot: number; // extra user rotation, degrees (0/90/180/270)
}
export interface Progress {
  i: number; // index of the page being processed
  n: number;
  phase: "open" | "fix" | "scan" | "add" | "save";
}
export interface PdfResult {
  blob: Blob;
  pages: number;
  bad: number[]; // indexes that could not be read
}

const QUALITY: Record<Quality, { maxSide: number; q: number }> = {
  small: { maxSide: 1400, q: 0.6 },
  normal: { maxSide: 2000, q: 0.8 },
  high: { maxSide: 3000, q: 0.9 },
};

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(w: number, h: number): AnyCanvas {
  if (typeof OffscreenCanvas !== "undefined") return new OffscreenCanvas(w, h);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

async function toJpeg(c: AnyCanvas, q: number): Promise<Uint8Array> {
  const blob =
    "convertToBlob" in c
      ? await c.convertToBlob({ type: "image/jpeg", quality: q })
      : await new Promise<Blob>((res, rej) => (c as HTMLCanvasElement).toBlob((b) => (b ? res(b) : rej(new Error("encode"))), "image/jpeg", q));
  return new Uint8Array(await blob.arrayBuffer());
}

/** Decode with EXIF orientation applied. */
export async function decode(file: Blob, resizeWidth?: number): Promise<ImageBitmap | HTMLImageElement> {
  const opts: ImageBitmapOptions = { imageOrientation: "from-image" };
  if (resizeWidth) Object.assign(opts, { resizeWidth, resizeQuality: "medium" });
  try {
    return await createImageBitmap(file, opts);
  } catch (e) {
    if (typeof document === "undefined") throw e; // in a worker: let the caller handle it
    return await new Promise((res, rej) => {
      const url = URL.createObjectURL(file);
      const im = new Image();
      im.onload = () => {
        URL.revokeObjectURL(url);
        res(im);
      };
      im.onerror = () => {
        URL.revokeObjectURL(url);
        rej(new Error("decode"));
      };
      im.src = url;
    });
  }
}

const dims = (img: ImageBitmap | HTMLImageElement) => ({ w: "naturalWidth" in img ? img.naturalWidth : img.width, h: "naturalHeight" in img ? img.naturalHeight : img.height });
const release = (img: ImageBitmap | HTMLImageElement) => "close" in img && img.close();

/** Small JPEG preview for the thumbnail grid (keeps memory low on phones). */
export async function makeThumb(file: Blob, max = 280): Promise<Blob> {
  const img = await decode(file, max);
  const { w, h } = dims(img);
  const s = Math.min(1, max / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * s)),
    ch = Math.max(1, Math.round(h * s));
  const c = makeCanvas(cw, ch);
  (c.getContext("2d") as Ctx).drawImage(img, 0, 0, cw, ch);
  release(img);
  const bytes = await toJpeg(c, 0.72);
  return new Blob([bytes as BlobPart], { type: "image/jpeg" });
}

/** Grayscale + auto-contrast: the "scanner look". */
export function scanEffect(ctx: Ctx, w: number, h: number) {
  const d = ctx.getImageData(0, 0, w, h);
  const a = d.data;
  const hist = new Uint32Array(256);
  for (let i = 0; i < a.length; i += 4) {
    const g = (a[i] * 0.299 + a[i + 1] * 0.587 + a[i + 2] * 0.114) | 0;
    a[i] = g;
    hist[g]++;
  }
  const total = w * h;
  let lo = 0,
    hi = 255,
    acc = 0;
  for (let i = 0; i < 256; i++) {
    acc += hist[i];
    if (acc > total * 0.02) {
      lo = i;
      break;
    }
  }
  acc = 0;
  for (let i = 255; i >= 0; i--) {
    acc += hist[i];
    if (acc > total * 0.08) {
      hi = i;
      break;
    }
  }
  const span = Math.max(1, hi - lo);
  for (let i = 0; i < a.length; i += 4) {
    let v = ((a[i] - lo) * 255) / span;
    v = v > 255 ? 255 : v < 0 ? 0 : v;
    a[i] = a[i + 1] = a[i + 2] = v;
  }
  ctx.putImageData(d, 0, 0);
}

interface Page {
  jpg: Uint8Array;
  w: number;
  h: number;
  pw: number;
  ph: number;
  x: number;
  y: number;
  dw: number;
  dh: number;
}

async function renderPage(item: PdfItem, opts: PdfOptions, report: (p: Progress["phase"]) => void): Promise<Page> {
  const { maxSide, q } = QUALITY[opts.quality];
  report("open");
  const img = await decode(item.file);
  const { w, h } = dims(img);
  report("fix");
  const rot = ((item.rot % 360) + 360) % 360;
  const swap = rot % 180 !== 0;
  const s = Math.min(1, maxSide / Math.max(w, h));
  const cw = Math.round((swap ? h : w) * s),
    ch = Math.round((swap ? w : h) * s);
  const c = makeCanvas(cw, ch);
  const ctx = c.getContext("2d") as Ctx;
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, cw, ch);
  ctx.translate(cw / 2, ch / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, (-w * s) / 2, (-h * s) / 2, w * s, h * s);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  release(img);
  if (opts.scan) {
    report("scan");
    scanEffect(ctx, cw, ch);
  }
  const jpg = await toJpeg(c, q);
  c.width = c.height = 1; // free canvas memory right away (matters on low-end Android)

  let pw: number, ph: number, x: number, y: number, dw: number, dh: number;
  if (opts.size === "a4") {
    const land = cw > ch;
    pw = land ? 841.89 : 595.28;
    ph = land ? 595.28 : 841.89;
    const m = 18,
      k = Math.min((pw - 2 * m) / cw, (ph - 2 * m) / ch);
    dw = cw * k;
    dh = ch * k;
    x = (pw - dw) / 2;
    y = (ph - dh) / 2;
  } else {
    const k = 841.89 / Math.max(cw, ch);
    pw = cw * k;
    ph = ch * k;
    x = 0;
    y = 0;
    dw = pw;
    dh = ph;
  }
  report("add");
  return { jpg, w: cw, h: ch, pw, ph, x, y, dw, dh };
}

const enc = new TextEncoder();

export function buildPdf(pages: Page[]): Blob {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let pos = 0;
  const push = (b: string | Uint8Array) => {
    const u = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(u);
    pos += u.length;
  };
  const obj = (n: number, body: () => void) => {
    offsets[n] = pos;
    push(`${n} 0 obj\n`);
    body();
    push(`\nendobj\n`);
  };
  push("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  const n = pages.length;
  const kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ");
  obj(1, () => push("<< /Type /Catalog /Pages 2 0 R >>"));
  obj(2, () => push(`<< /Type /Pages /Kids [${kids}] /Count ${n} >>`));
  pages.forEach((p, i) => {
    const pageN = 3 + i * 3,
      imgN = pageN + 1,
      contN = pageN + 2;
    const content = `q ${p.dw.toFixed(2)} 0 0 ${p.dh.toFixed(2)} ${p.x.toFixed(2)} ${p.y.toFixed(2)} cm /Im0 Do Q`;
    obj(pageN, () =>
      push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.pw.toFixed(2)} ${p.ph.toFixed(2)}] /Resources << /XObject << /Im0 ${imgN} 0 R >> >> /Contents ${contN} 0 R >>`),
    );
    obj(imgN, () => {
      push(`<< /Type /XObject /Subtype /Image /Width ${p.w} /Height ${p.h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpg.length} >>\nstream\n`);
      push(p.jpg);
      push("\nendstream");
    });
    obj(contN, () => push(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`));
  });
  const xref = pos,
    total = 3 + n * 3;
  push(`xref\n0 ${total}\n0000000000 65535 f \n`);
  for (let i = 1; i < total; i++) push(String(offsets[i]).padStart(10, "0") + " 00000 n \n");
  push(`trailer\n<< /Size ${total} /Root 1 0 R /Info << /Producer (Coody - coody.app) >> >>\nstartxref\n${xref}\n%%EOF`);
  return new Blob(chunks as BlobPart[], { type: "application/pdf" });
}

/** One page at a time, so 50 photos never sit decoded in memory together. */
export async function makePdf(items: PdfItem[], opts: PdfOptions, onProgress?: (p: Progress) => void): Promise<PdfResult> {
  const pages: Page[] = [];
  const bad: number[] = [];
  const n = items.length;
  for (let i = 0; i < n; i++) {
    try {
      pages.push(await renderPage(items[i], opts, (phase) => onProgress?.({ i, n, phase })));
    } catch {
      bad.push(i);
    }
    await new Promise((r) => setTimeout(r, 0)); // breathe: keeps the UI responsive on the main-thread fallback
  }
  onProgress?.({ i: n, n, phase: "save" });
  if (!pages.length) return { blob: new Blob([]), pages: 0, bad };
  return { blob: buildPdf(pages), pages: pages.length, bad };
}

/** Can this environment do the work off the main thread? */
export function workerCapable(): boolean {
  try {
    return typeof OffscreenCanvas !== "undefined" && !!new OffscreenCanvas(1, 1).getContext("2d") && "convertToBlob" in OffscreenCanvas.prototype;
  } catch {
    return false;
  }
}

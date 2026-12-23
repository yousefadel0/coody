// The invoice as an image (1080px wide, as tall as it needs), drawn on the phone.
// Three looks. The Coody line at the bottom and the shop's own logo depend on Plus.
import { ar } from "../../strings/ar";
import { money } from "../split/calc";
import { invoiceNo, lineTotal, shortDate, totals, usableLines, type Invoice, type Shop, type ThemeId } from "./model";

const T = ar.invoice.paper;
const W = 1080;
const M = 84; // side margin
const DISPLAY = "Lalezar, 'Cairo Variable', sans-serif";
const BODY = "'Cairo Variable', Cairo, sans-serif";

interface Look {
  bg: string;
  head: string;
  headInk: string;
  headSub: string;
  accent: string;
  ink: string;
  muted: string;
  rule: string;
  stripe: string;
  total: string;
  totalInk: string;
}
const LOOKS: Record<ThemeId, Look> = {
  classic: { bg: "#FFFDF7", head: "#FFFDF7", headInk: "#1E1B18", headSub: "#6B6257", accent: "#B5322B", ink: "#1E1B18", muted: "#6B6257", rule: "#EADFC7", stripe: "#FBF6EA", total: "#1E1B18", totalInk: "#FBF6EA" },
  royal: { bg: "#141B2D", head: "#0E1422", headInk: "#F7D27A", headSub: "#C9BFA6", accent: "#F2B632", ink: "#FBF6EA", muted: "#AEB4C6", rule: "#34405F", stripe: "#1A2338", total: "#F2B632", totalInk: "#141B2D" },
  poster: { bg: "#FBF6EA", head: "#B5322B", headInk: "#FBF6EA", headSub: "#F7D27A", accent: "#B5322B", ink: "#1E1B18", muted: "#6B6257", rule: "#E3D4B4", stripe: "#F6EEDC", total: "#F2B632", totalInk: "#1E1B18" },
};

function loadImg(src: string): Promise<HTMLImageElement> {
  return new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number, maxLines: number): string[] {
  const out: string[] = [];
  let cur = "";
  for (let word of text.split(/\s+/).filter(Boolean)) {
    if (cur && ctx.measureText(`${cur} ${word}`).width > max) {
      out.push(cur);
      cur = "";
    }
    // one endless word: cut it instead of running off the page
    while (ctx.measureText(word).width > max && word.length > 1) {
      let n = word.length - 1;
      while (n > 1 && ctx.measureText(word.slice(0, n)).width > max) n--;
      out.push(word.slice(0, n));
      word = word.slice(n);
    }
    cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur);
  if (out.length > maxLines) {
    out.length = maxLines;
    out[maxLines - 1] = `${out[maxLines - 1].slice(0, -1)}…`;
  }
  return out;
}

/** Biggest size that fits on one line. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, min: number, font: (s: number) => string) {
  let s = size;
  ctx.font = font(s);
  while (s > min && ctx.measureText(text).width > max) ctx.font = font(--s);
}

export interface PaperOptions {
  /** Plus: the shop's logo and no Coody line */
  plus: boolean;
  host: string;
}

export async function renderInvoice(inv: Invoice, shop: Shop, opt: PaperOptions): Promise<Blob> {
  const sample = `${shop.name}${inv.customer} فاتورة 0123`;
  await Promise.all([`80px Lalezar`, `700 32px 'Cairo Variable'`, `900 32px 'Cairo Variable'`].map((f) => document.fonts.load(f, sample))).catch(() => {});
  const logo = opt.plus && shop.logo ? await loadImg(shop.logo).catch(() => null) : null;

  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = 10;
  const measured = paint(cv.getContext("2d")!, 10, inv, shop, opt, logo); // first pass only measures
  cv.height = measured;
  paint(cv.getContext("2d")!, measured, inv, shop, opt, logo);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
}

function paint(ctx: CanvasRenderingContext2D, H: number, inv: Invoice, shop: Shop, opt: PaperOptions, logo: HTMLImageElement | null): number {
  const L = LOOKS[inv.theme];
  const t = totals(inv);
  const right = W - M;
  const body = (w: number, s: number) => `${w} ${s}px ${BODY}`;
  const put = (text: string, x: number, y: number, align: CanvasTextAlign, color: string, dir: CanvasDirection = "rtl") => {
    ctx.direction = dir;
    ctx.textAlign = align;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.direction = "rtl";
  };
  const rule = (y: number, color = L.rule, h = 3) => {
    ctx.fillStyle = color;
    ctx.fillRect(M, y, W - M * 2, h);
  };
  ctx.textBaseline = "middle";
  ctx.fillStyle = L.bg;
  ctx.fillRect(0, 0, W, H);

  /* head: the shop is the star, not us */
  const headH = 300;
  ctx.fillStyle = L.head;
  ctx.fillRect(0, 0, W, headH);
  ctx.fillStyle = L.accent;
  if (inv.theme === "poster") ctx.fillStyle = "#F2B632";
  ctx.fillRect(0, inv.theme === "classic" ? 0 : headH - 10, W, inv.theme === "classic" ? 16 : 10);
  let sx = right;
  if (logo) {
    const box = 150;
    const k = Math.min(box / logo.width, box / logo.height);
    const lw = logo.width * k,
      lh = logo.height * k;
    ctx.drawImage(logo, right - lw, 150 - lh / 2, lw, lh);
    sx = right - lw - 32;
  }
  const shopMax = sx - M - 300;
  fit(ctx, shop.name, shopMax, 84, 40, (s) => `${s}px ${DISPLAY}`);
  put(shop.name, sx, shop.phone ? 128 : 154, "right", L.headInk);
  if (shop.phone) {
    ctx.font = body(700, 32);
    put(shop.phone, sx, 204, "right", L.headSub, "ltr");
  }
  ctx.font = `62px ${DISPLAY}`;
  put(T.title, M, 104, "left", L.headInk);
  ctx.font = body(900, 34);
  put(invoiceNo(inv.no), M, 166, "left", L.headSub, "ltr");
  ctx.font = body(600, 30);
  put(shortDate(inv.at), M, 212, "left", L.headSub, "ltr");

  /* who it's for */
  let y = headH + 56;
  ctx.font = body(700, 28);
  put(T.to, right, y, "right", L.muted);
  y += 54;
  fit(ctx, inv.customer || T.guest, W - M * 2 - (inv.phone ? 320 : 0), 50, 30, (s) => body(900, s));
  put(inv.customer || T.guest, right, y, "right", L.ink);
  if (inv.phone) {
    ctx.font = body(700, 32);
    put(inv.phone, M, y, "left", L.muted, "ltr");
  }
  if (inv.address) {
    ctx.font = body(600, 30);
    for (const row of wrap(ctx, inv.address, W - M * 2, 3)) {
      y += 46;
      put(row, right, y, "right", L.muted);
    }
  }
  y += 64;

  /* items */
  const colQty = 470,
    colPrice = 356,
    colSum = M + 16;
  ctx.fillStyle = L.stripe;
  ctx.fillRect(M, y, W - M * 2, 66);
  ctx.font = body(800, 28);
  put(T.item, right - 16, y + 34, "right", L.muted);
  put(T.qty, colQty, y + 34, "center", L.muted);
  put(T.price, colPrice, y + 34, "center", L.muted);
  put(T.sum, colSum, y + 34, "left", L.muted);
  y += 66;
  const num = (n: number) => money(n, "").trim();
  for (const l of usableLines(inv.lines)) {
    ctx.font = body(800, 34);
    const names = wrap(ctx, l.name.trim() || T.noName, right - 16 - (colQty + 50), 2);
    const h = 46 * names.length + 36;
    names.forEach((n, i) => put(n, right - 16, y + 18 + 24 + i * 46, "right", L.ink));
    const mid = y + h / 2;
    ctx.font = body(700, 32);
    put(String(l.qty), colQty, mid, "center", L.ink, "ltr");
    fit(ctx, num(l.price), 120, 32, 18, (s) => body(700, s));
    put(num(l.price), colPrice, mid, "center", L.ink, "ltr");
    fit(ctx, num(lineTotal(l)), 180, 34, 18, (s) => body(900, s));
    put(num(lineTotal(l)), colSum, mid, "left", L.ink, "ltr");
    y += h;
    rule(y, L.rule, 2);
  }
  y += 28;

  /* the sums */
  const row = (label: string, value: string, color = L.ink) => {
    ctx.font = body(700, 32);
    put(label, right - 16, y + 26, "right", L.muted);
    ctx.font = body(800, 34);
    put(value, colSum, y + 26, "left", color);
    y += 56;
  };
  const sym = ar.invoice.sym;
  if (t.discount || t.shipping) row(T.sub, money(t.sub, sym));
  if (t.discount) row(inv.discountPct ? `${T.discount} ${Math.min(100, inv.discount)}%` : T.discount, `− ${money(t.discount, sym)}`, L.accent);
  if (t.shipping) row(T.shipping, money(t.shipping, sym));
  y += 14;
  ctx.fillStyle = L.total;
  ctx.fillRect(M, y, W - M * 2, 120);
  ctx.font = `50px ${DISPLAY}`;
  put(T.total, right - 32, y + 64, "right", L.totalInk);
  fit(ctx, money(t.total, sym), 540, 72, 36, (s) => `${s}px ${DISPLAY}`);
  put(money(t.total, sym), M + 32, y + 64, "left", L.totalInk);
  y += 120 + 24;
  if (t.due > 0 && t.paid > 0) {
    row(T.paid, money(t.paid, sym));
    row(T.due, money(t.due, sym), L.accent);
  }

  /* paid stamp, or where to send the money */
  if (t.due === 0) {
    ctx.save();
    ctx.translate(W / 2, y + 66);
    ctx.rotate(-0.07);
    ctx.font = `60px ${DISPLAY}`;
    const sw = ctx.measureText(T.paidStamp).width + 80;
    ctx.lineWidth = 7;
    const green = inv.theme === "royal" ? "#8FD6A4" : "#2E7D4F";
    ctx.strokeStyle = green;
    ctx.strokeRect(-sw / 2, -50, sw, 100);
    put(T.paidStamp, 0, 4, "center", green);
    ctx.restore();
    y += 150;
  } else if (shop.pay) {
    y += 10;
    ctx.lineWidth = 3;
    ctx.setLineDash([14, 10]);
    ctx.strokeStyle = L.accent;
    ctx.strokeRect(M, y, W - M * 2, 96);
    ctx.setLineDash([]);
    ctx.font = body(800, 32);
    put(T.payTo, right - 28, y + 50, "right", L.muted);
    const lab = ctx.measureText(T.payTo).width;
    fit(ctx, shop.pay, W - M * 2 - lab - 90, 36, 20, (s) => body(900, s));
    put(shop.pay, M + 28, y + 50, "left", L.ink, /[\u0600-\u06FF]/.test(shop.pay) ? "rtl" : "ltr");
    y += 124;
  }
  if (inv.note.trim()) {
    ctx.font = body(600, 30);
    for (const n of wrap(ctx, inv.note.trim(), W - M * 2, 4)) {
      put(n, right, y + 26, "right", L.muted);
      y += 46;
    }
    y += 14;
  }
  y += 20;
  ctx.font = `42px ${DISPLAY}`;
  put(T.thanks, W / 2, y + 24, "center", L.accent);
  y += 76;
  if (!opt.plus) {
    rule(y);
    y += 14;
    ctx.font = body(700, 26);
    put(`${T.madeWith}  ·  ${opt.host}`, W / 2, y + 28, "center", L.muted);
    y += 58;
  }
  return Math.ceil(y + 26);
}

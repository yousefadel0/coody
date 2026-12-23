// فاتورة في 20 ثانية: the numbers and the notebook behind it. Pure (no DOM), unit-tested.
// Invoices live on the phone only (localStorage), so there is a backup file too.
export interface Shop {
  name: string;
  phone: string;
  /** where customers send the money: an InstaPay address or a wallet number, printed as typed */
  pay: string;
  /** small data-URL image (Plus) */
  logo?: string;
  /** the usual delivery price: new invoices start with it */
  shipping?: number;
  /** the published shop page: its name in the link, the key that lets this phone change it, and what was last sent */
  link?: { id: string; key: string; sent: string };
}
export interface Product {
  name: string;
  price: number;
  /** the id of its photo on the shop page */
  photo?: string;
}
export const PHOTO_ID = /^[a-f0-9]{16}$/;
export interface Line {
  id: string;
  name: string;
  price: number; // per unit
  qty: number;
}
export type ThemeId = "classic" | "royal" | "poster";
/** Where an order is. Money is tracked apart (paid): cash on delivery arrives last. */
export const STATUSES = ["new", "confirmed", "shipped", "delivered", "returned"] as const;
export type Status = (typeof STATUSES)[number];
export const isOpen = (i: { status?: Status }) => i.status === "new" || i.status === "confirmed" || i.status === "shipped";
export interface Invoice {
  id: string;
  no: number;
  at: number; // created (ms)
  customer: string;
  phone: string;
  lines: Line[];
  shipping: number;
  discount: number;
  /** true: discount is a percentage of the items (never of the delivery) */
  discountPct?: boolean;
  paid: number;
  note: string;
  theme: ThemeId;
  address?: string;
  /** missing: a plain invoice nobody is following as an order */
  status?: Status;
}
export interface Book {
  shop: Shop;
  seq: number; // last invoice number used (never reused, even after a delete)
  invoices: Invoice[]; // newest first
  catalog: Product[]; // the shop's own price list
}
export interface Totals {
  sub: number;
  discount: number;
  shipping: number;
  total: number;
  paid: number;
  due: number;
}

export const emptyBook = (): Book => ({ shop: { name: "", phone: "", pay: "" }, seq: 0, invoices: [], catalog: [] });

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const pos = (n: unknown, max = 1e9) => (typeof n === "number" && Number.isFinite(n) ? Math.min(max, Math.max(0, n)) : 0);

export const lineTotal = (l: Line) => r2(pos(l.price) * pos(l.qty, 1e6));
export const usableLines = (lines: Line[]) => lines.filter((l) => l.price > 0 && l.qty > 0);

/** The discount never eats the shipping, and nobody can pay more than the total. */
export function totals(i: Pick<Invoice, "lines" | "shipping" | "discount" | "discountPct" | "paid">): Totals {
  const sub = r2(usableLines(i.lines).reduce((s, l) => s + lineTotal(l), 0));
  const discount = Math.min(sub, r2(i.discountPct ? (sub * pos(i.discount, 100)) / 100 : pos(i.discount)));
  const shipping = r2(pos(i.shipping));
  const total = r2(sub - discount + shipping);
  const paid = Math.min(total, r2(pos(i.paid)));
  return { sub, discount, shipping, total, paid, due: r2(total - paid) };
}

const sameDay = (a: number, b: number) => new Date(a).toDateString() === new Date(b).toDateString();

export function dashboard(list: Invoice[], now = Date.now()) {
  let today = 0,
    due = 0,
    owing = 0;
  for (const i of list) {
    if (i.status === "returned") continue; // no sale, nobody owes
    const t = totals(i);
    if (sameDay(i.at, now)) today += t.total;
    if (t.due > 0) (due += t.due), owing++;
  }
  return { today: r2(today), due: r2(due), owing, count: list.length };
}

/** What this shop sells most lately: one tap adds it with its last price. */
export function quickItems(list: Invoice[], max = 6): { name: string; price: number }[] {
  const seen = new Map<string, { price: number; n: number }>();
  for (const i of list.slice(0, 60))
    for (const l of i.lines) {
      const name = l.name.trim();
      if (!name || !(l.price > 0)) continue;
      const s = seen.get(name);
      if (s) s.n++;
      else seen.set(name, { price: l.price, n: 1 }); // newest first, so this is the latest price
    }
  return [...seen.entries()]
    .sort((a, b) => b[1].n - a[1].n)
    .slice(0, max)
    .map(([name, { price }]) => ({ name, price }));
}

/** Everything the shop sells: best sellers first, at the price list's price; then the rest of the list. */
export function products(book: Book, max = 400): Product[] {
  const price = new Map(book.catalog.map((p) => [p.name, p.price]));
  const sold = quickItems(book.invoices, 100).map((p) => ({ name: p.name, price: price.get(p.name) ?? p.price }));
  const have = new Set(sold.map((p) => p.name));
  return [...sold, ...book.catalog.filter((p) => !have.has(p.name)).map(({ name, price }) => ({ name, price }))].slice(0, max);
}

/** "٠١٠١٢٣٤٥٦٧٨" / "+20 101 234 5678" → "201012345678" for wa.me. "" when it isn't a phone number. */
export function waPhone(raw: string): string {
  let d = raw
    .replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0))
    .replace(/[^\d+]/g, "");
  const intl = d.startsWith("+") || d.startsWith("00");
  d = d.replace(/\D/g, "").replace(/^00/, "");
  if (/^01[0125]\d{8}$/.test(d)) return `2${d}`;
  if (/^1[0125]\d{8}$/.test(d)) return `20${d}`;
  if (/^201[0125]\d{8}$/.test(d)) return d;
  return intl && d.length >= 9 && d.length <= 15 ? d : "";
}

/* ---------------- reading saved data / a backup file: trust nothing ---------------- */
const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : "");
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" ? (v as Record<string, unknown>) : {});

function cleanInvoice(v: unknown): Invoice | null {
  const o = obj(v);
  const id = str(o.id, 40);
  if (!id || !Array.isArray(o.lines)) return null;
  return {
    id,
    no: Math.floor(pos(o.no, 1e7)),
    at: pos(o.at, 1e14) || Date.now(),
    customer: str(o.customer, 60),
    phone: str(o.phone, 25),
    lines: o.lines.slice(0, 60).map((l, i) => {
      const x = obj(l);
      return { id: str(x.id, 40) || String(i), name: str(x.name, 80), price: pos(x.price), qty: pos(x.qty, 1e6) };
    }),
    shipping: pos(o.shipping),
    discount: pos(o.discount),
    ...(o.discountPct === true ? { discountPct: true } : {}),
    paid: pos(o.paid),
    note: str(o.note, 200),
    ...(str(o.address, 260) ? { address: str(o.address, 260) } : {}),
    ...(STATUSES.includes(o.status as Status) ? { status: o.status as Status } : {}),
    theme: o.theme === "royal" || o.theme === "poster" ? o.theme : "classic",
  };
}

export function parseBook(text: string): Book | null {
  try {
    const o = obj(JSON.parse(text));
    if (!Array.isArray(o.invoices)) return null;
    const s = obj(o.shop);
    const logo = typeof s.logo === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(s.logo) && s.logo.length < 400_000 ? s.logo : undefined;
    const l = obj(s.link);
    const link = /^[a-z0-9-]{3,30}$/.test(str(l.id, 40)) && /^[\w-]{30,80}$/.test(str(l.key, 90)) ? { id: str(l.id, 40), key: str(l.key, 90), sent: str(l.sent, 12_000) } : undefined;
    const invoices = o.invoices.map(cleanInvoice).filter((x): x is Invoice => !!x);
    return {
      shop: { name: str(s.name, 40), phone: str(s.phone, 25), pay: str(s.pay, 60), ...(logo ? { logo } : {}), ...(pos(s.shipping) ? { shipping: pos(s.shipping) } : {}), ...(link ? { link } : {}) },
      seq: Math.max(Math.floor(pos(o.seq, 1e7)), ...invoices.map((i) => i.no), 0),
      invoices,
      catalog: (Array.isArray(o.catalog) ? o.catalog : [])
        .slice(0, 300)
        .map((p): Product => ({ name: str(obj(p).name, 80), price: pos(obj(p).price), ...(PHOTO_ID.test(str(obj(p).photo, 20)) ? { photo: str(obj(p).photo, 20) } : {}) }))
        .filter((p) => p.name && p.price > 0),
    };
  } catch {
    return null;
  }
}

/** Restoring never deletes: invoices on this phone stay, missing ones come back. */
export function mergeBooks(here: Book, backup: Book): Book {
  const ids = new Set(here.invoices.map((i) => i.id));
  return {
    // a new phone gets its shop link back even if the name was typed again
    shop: here.shop.name ? { ...here.shop, ...(!here.shop.link && backup.shop.link ? { link: backup.shop.link } : {}) } : backup.shop,
    seq: Math.max(here.seq, backup.seq),
    catalog: [...here.catalog, ...backup.catalog.filter((p) => !here.catalog.some((h) => h.name === p.name))],
    invoices: [...here.invoices, ...backup.invoices.filter((i) => !ids.has(i.id))].sort((a, b) => b.at - a.at),
  };
}

export const invoiceNo = (n: number) => `#${String(n).padStart(4, "0")}`;
export const shortDate = (ms: number) => {
  const d = new Date(ms);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

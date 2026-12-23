// Reads a customer's WhatsApp message ("عايزة شنطة كروس وطرحتين، منة 010…") and fills the invoice.
// Plain rules, on the phone, no AI and no server. It only recognises items the seller already has,
// and it never guesses between two that look alike: it asks. The seller always reviews before sending.
import { waPhone, type Invoice, type Product } from "./model";

export interface Order {
  customer: string;
  phone: string;
  lines: { name: string; price: number; qty: number }[];
  /** "شنطة" when the shop has two kinds of شنطة: the seller picks */
  ask: { word: string; qty: number; options: Product[] }[];
  /** only for orders that came through the shop's own link */
  shop?: { address: string; total: number; missing: string[] };
}

const western = (s: string) => s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x0660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x06f0));

/** One spelling for every way people type a word. */
export const norm = (s: string) =>
  western(s)
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه");

const words = (s: string) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const bare = (w: string) => (w.length > 4 ? w.replace(/^(?:بال|وال|لل|ال)/, "") : w);
/** طرحه / طرحتين / طرحات / طرح → طرح */
const stem = (w: string) => (w.length > 4 ? w.replace(/(?:تين|ين|ات|ه)$/, "") : w.length > 3 ? w.replace(/ه$/, "") : w);

function same(word: string, item: string): { dual: boolean } | null {
  const tries = [word, bare(word)];
  if (word.startsWith("و") && word.length > 3) tries.push(word.slice(1), bare(word.slice(1)));
  if (tries.includes(item)) return { dual: false };
  for (const t of tries) if (t === `${item}ات` || t === `${item}ين` || (stem(t).length >= 3 && stem(t) === stem(item))) return { dual: /ين$/.test(t) };
  return null;
}

const COUNT: Record<string, number> = { واحد: 1, واحده: 1, اتنين: 2, اثنين: 2, تلاته: 3, تلات: 3, ثلاثه: 3, اربعه: 4, اربع: 4, خمسه: 5, خمس: 5, سته: 6, ست: 6, سبعه: 7, سبع: 7, تمانيه: 8, تمن: 8, تسعه: 9, تسع: 9, عشره: 10, عشر: 10 };
const count = (w?: string): number => {
  if (!w) return 0;
  if (/^\d{1,2}$/.test(w)) return +w <= 50 ? +w : 0; // bigger numbers are prices, sizes or addresses
  return COUNT[w] ?? COUNT[w.replace(/^و/, "")] ?? 0;
};
const PIECES = /^(?:قطع|قطعه|حبات|حبه|حته|حتت)$/;
const WANT = /^(?:عايز|عايزه|عاوز|عاوزه|هاخد|محتاج|محتاجه)$/;
const NOT = new Set(["مش", "بدل", "بلاش", "غير"]);

// words that prove a piece of text isn't a person's name
const NOT_NAME = new Set(
  (
    "عايز عايزه عاوز عاوزه محتاج محتاجه ممكن لو سمحت سمحتي سلام السلام عليكم وعليكم مساء صباح الخير النور الفل اهلا هاي شكرا تمام اوك ok hi hello بكام كام السعر سعر متاح موجود لون مقاس " +
    "العنوان عنوان شارع ش عماره عمارة شقه الدور دور برج محافظه مدينه حي ميدان جنب امام بجوار القاهره الجيزه اسكندريه الاسكندريه المنصوره طنطا اسيوط سوهاج المعادي مدينتي التجمع اكتوبر فيصل الهرم " +
    "رقم رقمي تليفون موبايل واتس واتساب الشحن التوصيل اوردر طلب الطلب ده دي دول و في من ل مع كلمني كلميني ابعت ابعتي ابعتها ابعتيها جدا يوم بكره النهارده بس كمان انا الاسم اسمي باسم حضرتك يا"
  )
    .split(" ")
    .map(norm),
);
const PHONE = /(?:(?:\+|00)?\s?20[\s-]?)?0?1[0125](?:[\s-]?\d){8}(?!\d)/;
const MARK = "\u0001";

function nameIn(piece: string, products: Product[]): string {
  const clean = piece.replace(new RegExp(MARK, "g"), " ").replace(/[^\p{L}\s]/gu, " ").replace(/\s+/g, " ").trim();
  const ws = clean ? clean.split(" ") : [];
  if (ws.includes("على")) return ""; // "كلمني على 010…" (the name is spelled علي)
  if (!ws.length || ws.length > 3 || clean.length < 2) return "";
  for (const w of ws) {
    const n = norm(w);
    if (NOT_NAME.has(n) || COUNT[n] || products.some((p) => words(p.name).some((x) => same(n, bare(x))))) return "";
  }
  return clean;
}

/** An order sent from the shop's link (orderText in shoplink.ts). Prices are always the seller's own, never the message's. */
export function readShopOrder(text: string, products: Product[]): Order | null {
  const rows = western(text.slice(0, 8000)).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").split("\n").map((r) => r.trim());
  const from = rows.findIndex((r) => r.includes("🛒 طلب جديد من"));
  if (from < 0) return null;
  const field = (k: string) => rows.slice(from).find((r) => r.startsWith(`${k}: `))?.slice(k.length + 2).trim() ?? "";
  const byName = new Map(products.map((p) => [norm(p.name), p]));
  const lines: Order["lines"] = [];
  const missing: string[] = [];
  for (const r of rows.slice(from + 1)) {
    const m = r.match(/^• (.+) × (\d{1,3}) = [\d.]+$/);
    if (!m) continue;
    const p = byName.get(norm(m[1]));
    if (p) lines.push({ ...p, qty: Math.max(1, +m[2]) });
    else missing.push(`${m[1]} × ${m[2]}`);
  }
  if (!lines.length && !missing.length) return null;
  const wa = waPhone(field("الموبايل"));
  const note = field("ملاحظة");
  return {
    customer: field("الاسم").slice(0, 60),
    phone: wa.startsWith("20") ? `0${wa.slice(2)}` : wa,
    lines,
    ask: [],
    shop: { address: [field("العنوان"), note && `(${note})`].filter(Boolean).join(" ").slice(0, 260), total: parseFloat(field("الإجمالي")) || 0, missing },
  };
}

export function parseOrder(text: string, products: Product[], past: Invoice[] = []): Order {
  const direct = readShopOrder(text, products);
  if (direct) return direct;
  let body = western(text.slice(0, 3000)).replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "").replace(/\u00a0/g, " ");
  let sender = "";
  // copied from WhatsApp with its "[23/12, 1:05 PM] منة: " prefix
  body = body.replace(/^\s*\[[^\]\n]{5,40}\]\s*([^:\n]{1,40}):\s?/gm, (_, who: string) => {
    sender ||= who.trim();
    return "";
  });

  const found = body.match(PHONE)?.[0] ?? sender.match(PHONE)?.[0] ?? "";
  const wa = waPhone(found);
  const phone = wa.startsWith("20") ? `0${wa.slice(2)}` : wa;
  if (found) body = body.replace(found, ` ${MARK} `);

  /* items */
  const items = products.map((p) => ({ p, w: words(p.name).map(bare) })).filter((x) => x.w.length && !/^\d+$/.test(x.w[0]));
  // "|" keeps commas and new lines: a number belongs to the item on its own side of them.
  // (no regex lookbehind here: iPhones before iOS 16.4 can't even load a file that has it)
  const toks = body
    .replace(/[×*]/g, " ")
    .replace(/(^|[^a-z])x(\s?\d)/gi, "$1 $2")
    .replace(/(\d\s?)x(?![a-z])/gi, "$1 ")
    .split(/[\n,،;؛+]|\.(?!\d)/)
    .flatMap((part) => [...words(part), "|"]);
  const at = (i: number) => {
    let best = 0,
      hits: { p: Product; dual: boolean; whole: boolean }[] = [];
    if (i >= toks.length) return { best, hits };
    for (const { p, w } of items) {
      let k = 0,
        dual = false;
      for (; k < w.length && i + k < toks.length; k++) {
        const s = same(toks[i + k], w[k]);
        if (!s) break;
        if (k === 0) dual = s.dual;
      }
      if (!k || k < best) continue;
      if (k > best) (best = k), (hits = []);
      hits.push({ p, dual, whole: k === w.length });
    }
    return { best, hits };
  };
  /** "التيشيرت الأسود 3 قطع": the count can sit a couple of words later, in the same phrase */
  const pieces = (from: number) => {
    for (let k = from; k < from + 3 && toks[k] && toks[k] !== "|" && !at(k).best; k++) if (count(toks[k]) && PIECES.test(toks[k + 1] ?? "")) return count(toks[k]);
    return 0;
  };
  const lines = new Map<string, Order["lines"][number]>();
  const ask = new Map<string, Order["ask"][number]>();
  for (let i = 0; i < toks.length; ) {
    const { best, hits } = at(i);
    if (!best) {
      i++;
      continue;
    }
    const next = i + best;
    const refused = NOT.has(toks[i - 1]) || (NOT.has(toks[i - 2]) && !count(toks[i - 1]) && toks[i - 1] !== "|");
    if (!refused) {
      // "2 طرحة", "طرحتين", "طرحة 2" (unless that 2 belongs to the next item)
      const after = at(next + 1).best ? 0 : count(toks[next]);
      const qty = count(toks[i - 1]) || (hits[0].dual ? 2 : 0) || after || pieces(next) || 1;
      const whole = hits.filter((h) => h.whole);
      const pick = hits.length === 1 ? hits[0] : whole.length === 1 ? whole[0] : null;
      if (pick) {
        // mentioned twice ("عايزة الشنطة… الشنطة دي بكام") is still one order line
        const old = lines.get(pick.p.name);
        lines.set(pick.p.name, { ...pick.p, qty: Math.max(qty, old?.qty ?? 0) });
      } else {
        const word = toks.slice(i, next).join(" ");
        ask.set(word, { word, qty, options: hits.map((h) => h.p).slice(0, 6) });
      }
    }
    i = next;
  }

  // "بكام الكيكة؟ عايزة اتنين": one item, and the count said on its own
  if (lines.size === 1 && !ask.size) {
    const only = [...lines.values()][0];
    const k = toks.findIndex((w, j) => WANT.test(w) && count(toks[j + 1]) > 0 && !at(j + 2).best);
    if (only.qty === 1 && k >= 0) only.qty = count(toks[k + 1]);
  }

  /* who: someone we know by phone, "اسمي منة", the bit next to the number, or the WhatsApp sender */
  let customer = phone ? (past.find((x) => x.customer && waPhone(x.phone) === wa)?.customer ?? "") : "";
  if (!customer) {
    const said = body.match(/(?:^|[\s,،.])(?:الاسم|الإسم|اسمي|إسمي|باسم|بإسم)\s*[:：\-]?\s*([^\n,،.\u0001\d]{2,40})/)?.[1];
    if (said) {
      const ws = said.trim().split(/\s+/);
      for (let k = Math.min(3, ws.length); k && !customer; k--) customer = nameIn(ws.slice(0, k).join(" "), products);
    }
  }
  if (!customer && found) {
    const parts = body.split(/[\n,،.]+|\s-\s/);
    const j = parts.findIndex((x) => x.includes(MARK));
    for (const x of j < 0 ? [] : [parts[j], parts[j - 1], parts[j + 1]]) if (x && !customer) customer = nameIn(x, products);
  }
  if (!customer) {
    // the line just above the address
    const rows = body.split("\n").map((x) => x.trim()).filter(Boolean);
    const j = rows.findIndex((x) => /(?:^|\s)(?:العنوان|عنوان|شارع|ش|عمار[ةه]|شق[ةه])(?:\s|:|$)/.test(x));
    if (j > 0) customer = nameIn(rows[j - 1], products);
  }
  if (!customer && sender && !PHONE.test(sender)) customer = nameIn(sender, []);
  return { customer: customer.slice(0, 60), phone, lines: [...lines.values()], ask: [...ask.values()] };
}

/** The price list, typed or pasted: one item per line with its price ("شنطة كروس 420 جنيه"). */
export function parseCatalog(text: string): { items: Product[]; bad: string[] } {
  const items = new Map<string, Product>();
  const bad: string[] = [];
  for (const raw of text.slice(0, 40_000).split("\n")) {
    const line = western(raw).replace(/[\u200e\u200f]/g, "").trim();
    if (!line) continue;
    // the price is the last number on the line, or the first when the line starts with it
    const m = line.match(/^(.*?)[\s:=\-–]*(\d[\d,]*(?:[.٫]\d+)?)\s*(?:ج\.?م?\.?|جنيه|جنيها|egp|le|l\.e\.?)?\s*$/i) ?? line.match(/^()(\d[\d,]*(?:[.٫]\d+)?)\s*(?:ج\.?م?\.?|جنيه|egp|le)?[\s:=\-–]+(.+)$/i);
    const name = (m?.[1] || m?.[3] || "").replace(/^[\s•*\-–]+|[\s:=\-–]+$/g, "").slice(0, 80);
    const price = m ? parseFloat(m[2].replace(/,/g, "").replace("٫", ".")) : 0;
    if (!/\p{L}/u.test(name) || !(price > 0)) bad.push(raw.trim());
    else if (items.size < 300) items.set(norm(name), { name, price });
  }
  return { items: [...items.values()], bad };
}

export interface Customer {
  name: string;
  phone: string;
  last: Invoice;
}
/** People who bought before, matching what's typed so far. Newest first. */
export function findCustomers(past: Invoice[], typed: string, max = 4): Customer[] {
  const q = norm(typed.trim());
  if (!q) return [];
  const out = new Map<string, Customer>();
  for (const i of past) {
    if (!i.customer || !norm(i.customer).split(" ").some((_, k, a) => a.slice(k).join(" ").startsWith(q))) continue;
    const key = waPhone(i.phone) || norm(i.customer);
    if (!out.has(key)) out.set(key, { name: i.customer, phone: i.phone, last: i });
    if (out.size >= max) break;
  }
  return [...out.values()];
}

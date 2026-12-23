// The mini shop: a page customers order from. Its public part (name, WhatsApp number, prices) is published to
// api/shop.ts under a short name, so the link is readable and stays the same when prices change.
// readShop/shopHash pack the same data into text: used to notice changes, and to open first-version links (/s#…).
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { PHOTO_ID, waPhone, type Product, type Shop } from "./model";

export const SHOP_MAX = 60; // the same limit as api/shop.ts

export interface PublicShop {
  name: string;
  phone: string; // 2010…
  shipping: number;
  items: Product[];
}

/** The name in the link: what the seller types becomes "noor-store". */
export const cleanId = (s: string) =>
  s
    .toLowerCase()
    .replace(/[\s_.]+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .replace(/^-/, "")
    .slice(0, 30);
export const okId = (s: string) => /^[a-z0-9][a-z0-9-]{1,28}[a-z0-9]$/.test(s);

export const newKey = () => toUrl(crypto.getRandomValues(new Uint8Array(24)));

async function call(method: string, body: object): Promise<"ok" | "taken" | "failed"> {
  try {
    const r = await fetch("/api/shop", { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    return r.ok ? "ok" : r.status === 403 ? "taken" : "failed";
  } catch {
    return "failed";
  }
}
export const publishShop = (id: string, key: string, hash: string) => call("PUT", { id, key, shop: readShop(hash) });
/** The photo's id, or why it didn't go. */
export async function uploadPhoto(id: string, key: string, jpeg: Blob): Promise<{ photo: string } | "limit" | "failed"> {
  try {
    const b = new Uint8Array(await jpeg.arrayBuffer());
    const photo = btoa(Array.from(b, (c) => String.fromCharCode(c)).join(""));
    const r = await fetch("/api/shop", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, key, photo }) });
    if (r.status === 429 || r.status === 409) return "limit";
    return r.ok ? ((await r.json()) as { photo: string }) : "failed";
  } catch {
    return "failed";
  }
}
export const photoUrl = (id: string, photo: string) => `/api/shop?id=${id}&photo=${photo}`;

export const removeShop = (id: string, key: string) => call("DELETE", { id, key });

/** null: no such shop. "failed": no connection, worth another try. */
export async function fetchShop(id: string): Promise<PublicShop | null | "failed"> {
  try {
    const r = await fetch(`/api/shop?id=${encodeURIComponent(id)}`);
    if (r.status === 404) return null;
    return r.ok ? ((await r.json()) as PublicShop) : "failed";
  } catch {
    return "failed";
  }
}

const toUrl = (u: Uint8Array) => btoa(Array.from(u, (c) => String.fromCharCode(c)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromUrl = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const r2 = (n: number) => Math.round(n * 100) / 100;
const flat = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** "" until the shop has a name, a real WhatsApp number and at least one item. */
export function shopHash(shop: Shop, catalog: Product[]): string {
  const phone = waPhone(shop.phone);
  if (!shop.name.trim() || !phone || !catalog.length) return "";
  const data = [1, shop.name.trim(), phone, shop.shipping ?? 0, catalog.slice(0, SHOP_MAX).map((p) => (p.photo ? [p.name, p.price, p.photo] : [p.name, p.price]))];
  return toUrl(deflateSync(strToU8(JSON.stringify(data)), { level: 9 }));
}

/** Anyone can write a link, so everything in it is checked. */
export function readShop(hash: string): PublicShop | null {
  try {
    const raw = hash.replace(/^#/, "");
    if (!raw || raw.length > 12_000) return null;
    const [v, name, phone, shipping, items] = JSON.parse(strFromU8(inflateSync(fromUrl(raw)))) as unknown[];
    if (v !== 1 || typeof name !== "string" || typeof phone !== "string" || !Array.isArray(items)) return null;
    const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0 && n < 1e7;
    const list: Product[] = [];
    for (const x of items.slice(0, SHOP_MAX) as unknown[]) {
      if (!Array.isArray(x) || typeof x[0] !== "string" || !x[0].trim() || !ok(x[1]) || !x[1]) continue;
      list.push({ name: flat(x[0], 80), price: x[1], ...(typeof x[2] === "string" && PHOTO_ID.test(x[2]) ? { photo: x[2] } : {}) });
    }
    const wa = waPhone(`+${phone.replace(/\D/g, "")}`);
    if (!name.trim() || !wa || !list.length) return null;
    return { name: flat(name, 40), phone: wa, shipping: ok(shipping) ? shipping : 0, items: list };
  } catch {
    return null;
  }
}

export interface Buyer {
  name: string;
  phone: string;
  address: string;
  note: string;
}

/** The WhatsApp message the customer sends. readShopOrder (order.ts) reads exactly this back. */
export function orderText(shop: PublicShop, cart: { name: string; price: number; qty: number }[], who: Buyer): string {
  const total = r2(cart.reduce((s, l) => s + l.price * l.qty, 0) + shop.shipping);
  return [
    `🛒 طلب جديد من ${shop.name}`,
    ...cart.map((l) => `• ${l.name} × ${l.qty} = ${r2(l.price * l.qty)}`),
    ...(shop.shipping ? [`الشحن: ${shop.shipping}`] : []),
    `الإجمالي: ${total}`,
    `الاسم: ${flat(who.name, 60)}`,
    `الموبايل: ${flat(who.phone, 20)}`,
    `العنوان: ${flat(who.address, 140)}`,
    ...(who.note.trim() ? [`ملاحظة: ${flat(who.note, 100)}`] : []),
  ].join("\n");
}

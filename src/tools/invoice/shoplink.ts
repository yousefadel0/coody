// The mini shop, first version: the whole shop (name, WhatsApp number, prices) travels inside the link,
// after the "#". Browsers never send that part to a server, so nothing is stored anywhere.
// The price of that: change a price and you share a new link.
import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import { waPhone, type Product, type Shop } from "./model";

export const SHOP_MAX = 60; // keeps the link short enough for WhatsApp

export interface PublicShop {
  name: string;
  phone: string; // 2010…
  shipping: number;
  items: Product[];
}

const toUrl = (u: Uint8Array) => btoa(Array.from(u, (c) => String.fromCharCode(c)).join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromUrl = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
const r2 = (n: number) => Math.round(n * 100) / 100;
const flat = (s: string, max: number) => s.replace(/\s+/g, " ").trim().slice(0, max);

/** "" until the shop has a name, a real WhatsApp number and at least one item. */
export function shopHash(shop: Shop, catalog: Product[]): string {
  const phone = waPhone(shop.phone);
  if (!shop.name.trim() || !phone || !catalog.length) return "";
  const data = [1, shop.name.trim(), phone, shop.shipping ?? 0, catalog.slice(0, SHOP_MAX).map((p) => [p.name, p.price])];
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
      list.push({ name: flat(x[0], 80), price: x[1] });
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

// The only thing Coody keeps on a server: a seller's PUBLIC shop page (name, WhatsApp number, items, prices, photos),
// so its link can be short and stay the same when prices change. Invoices and customers never come here.
//   GET    /api/shop?id=noor                    -> the shop
//   PUT    /api/shop  { id, key, shop }         -> publish / update (the key lives on the seller's phone)
//   DELETE /api/shop  { id, key }               -> take it down, photos too
//   PUT    /api/shop  { id, key, photo }        -> one product photo (base64 JPEG), answers { photo: "its id" }
//   GET    /api/shop?id=noor&photo=<its id>     -> the photo
// Storage: Upstash Redis over REST; its URL and token come from Vercel's environment.
// Self-contained on purpose: Vercel builds this file apart from the app.
declare const process: { env: Record<string, string | undefined> };

const ID = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
const RESERVED = new Set(["admin", "api", "coody", "shop", "shops", "store", "test", "help", "support", "plus", "invoice", "login", "vercel", "instapay", "whatsapp", "facebook", "instagram", "tiktok"]);
const MAX_BODY = 95_000; // a photo is about 50 KB, two thirds of that again as text
const MAX_PHOTO = 60_000;
const PHOTOS_PER_SHOP = 120;
const PHOTOS_PER_DAY = 150;
const PHOTO = /^[a-f0-9]{16}$/;
const MAX_ITEMS = 60;
const WRITES_PER_HOUR = 40;

interface Saved {
  k: string; // sha-256 of the seller's key, never the key itself
  s: PublicShop;
}
interface PublicShop {
  name: string;
  phone: string;
  shipping: number;
  items: { name: string; price: number; photo?: string }[];
}

const json = (status: number, body: unknown, cache = "no-store") => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": cache } });

async function redis<T>(...cmd: (string | number)[]): Promise<T> {
  const url = process.env.KV_REST_API_URL;
  const token = process.env.KV_REST_API_TOKEN;
  if (!url || !token) throw new Error("storage is not connected");
  const r = await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error(`storage ${r.status}`);
  return ((await r.json()) as { result: T }).result;
}
// the trial site and the real one share a database but never each other's names
const space = () => (process.env.VERCEL_ENV === "production" ? "" : "preview:");
const slot = (id: string) => `${space()}shop:${id}`;
const photoSlot = (id: string, photo: string) => `${space()}photo:${id}:${photo}`;
const photoList = (id: string) => `${space()}photos:${id}`; // photo id -> when it was uploaded

const sha = async (s: string) => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s))), (b) => b.toString(16).padStart(2, "0")).join("");

function cleanShop(v: unknown): PublicShop | null {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const text = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\s\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, max) : "");
  const num = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x >= 0 && x < 1e7 ? x : -1);
  const name = text(o.name, 40);
  const phone = text(o.phone, 20);
  if (!name || !/^\d{9,15}$/.test(phone) || !Array.isArray(o.items)) return null;
  const items = o.items
    .slice(0, MAX_ITEMS)
    .map((v) => {
      const i = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
      return { name: text(i.name, 80), price: num(i.price), ...(typeof i.photo === "string" && PHOTO.test(i.photo) ? { photo: i.photo } : {}) };
    })
    .filter((i) => i.name && i.price > 0);
  return items.length ? { name, phone, shipping: Math.max(0, num(o.shipping)), items } : null;
}

/** Checks every write: size, shape, and not too many from one place. */
async function readWrite(req: Request): Promise<{ id: string; key: string; shop?: unknown; photo?: unknown } | Response> {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { error: "too_big" });
  let o: Record<string, unknown>;
  try {
    o = (JSON.parse(raw) ?? {}) as Record<string, unknown>;
  } catch {
    return json(400, { error: "bad_request" });
  }
  const { id, key, shop, photo } = o;
  if (typeof id !== "string" || !ID.test(id) || typeof key !== "string" || !/^[\w-]{30,80}$/.test(key)) return json(400, { error: "bad_request" });
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "?";
  const pic = photo !== undefined;
  const gate = `${space()}${pic ? "rate-photo" : "rate"}:${(await sha(`coody:${ip}`)).slice(0, 24)}`;
  // SET NX first, so the counter always has its limited life
  await redis("SET", gate, 0, "EX", pic ? 86_400 : 3600, "NX");
  if ((await redis<number>("INCR", gate)) > (pic ? PHOTOS_PER_DAY : WRITES_PER_HOUR)) return json(429, { error: "slow_down" });
  return { id, key, shop, photo };
}
const load = async (id: string): Promise<Saved | null> => {
  const v = await redis<string | null>("GET", slot(id));
  return v ? (JSON.parse(v) as Saved) : null;
};
async function addPhoto(id: string, key: string, data: unknown): Promise<Response> {
  if (typeof data !== "string" || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) return json(400, { error: "bad_photo" });
  let bytes: string;
  try {
    bytes = atob(data);
  } catch {
    return json(400, { error: "bad_photo" });
  }
  // JPEG only, whatever the sender calls it
  if (bytes.length > MAX_PHOTO || !bytes.startsWith("\u00ff\u00d8\u00ff")) return json(400, { error: "bad_photo" });
  const owner = await load(id);
  if (!owner || owner.k !== (await sha(key))) return json(403, { error: "taken" });
  if ((await redis<number>("HLEN", photoList(id))) >= PHOTOS_PER_SHOP) return json(409, { error: "full" });
  const photo = (await sha(data)).slice(0, 16);
  await redis("SET", photoSlot(id, photo), data);
  await redis("HSET", photoList(id), photo, Date.now());
  return json(201, { photo });
}
/** Forgets photos the shop no longer shows. Fresh ones are left alone: their product is about to be published. */
async function dropPhotos(id: string, keep: Set<string>, olderThan: number) {
  const all = (await redis<string[] | null>("HGETALL", photoList(id))) ?? [];
  for (let i = 0; i < all.length; i += 2) {
    if (keep.has(all[i]) || Number(all[i + 1]) > olderThan) continue;
    await redis("DEL", photoSlot(id, all[i]));
    await redis("HDEL", photoList(id), all[i]);
  }
}
const guard = async (run: () => Promise<Response>) => {
  try {
    return await run();
  } catch (e) {
    console.error("shop api:", (e as Error).message);
    return json(503, { error: "unavailable" });
  }
};

export const GET = (req: Request) =>
  guard(async () => {
    const q = new URL(req.url, "http://localhost").searchParams;
    const id = q.get("id") ?? "";
    if (!ID.test(id)) return json(404, { error: "not_found" });
    const photo = q.get("photo");
    if (photo !== null) {
      const data = PHOTO.test(photo) ? await redis<string | null>("GET", photoSlot(id, photo)) : null;
      if (!data) return json(404, { error: "not_found" });
      // the id is made from the picture itself, so a copy never goes stale; a day is enough for closed shops to fade
      return new Response(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)), { headers: { "Content-Type": "image/jpeg", "X-Content-Type-Options": "nosniff", "Cache-Control": "public, max-age=86400, s-maxage=86400" } });
    }
    const saved = await load(id);
    // ten seconds of cache takes the load of a busy shop and still shows a new price almost at once
    return saved ? json(200, saved.s, "public, max-age=0, s-maxage=10") : json(404, { error: "not_found" });
  });

export const PUT = (req: Request) =>
  guard(async () => {
    const w = await readWrite(req);
    if (w instanceof Response) return w;
    if (w.photo !== undefined) return addPhoto(w.id, w.key, w.photo);
    const s = cleanShop(w.shop);
    if (!s) return json(400, { error: "bad_shop" });
    if (RESERVED.has(w.id)) return json(403, { error: "taken" });
    const value = JSON.stringify({ k: await sha(w.key), s } satisfies Saved);
    // NX: two sellers asking for one name at the same moment can't both get it
    if ((await redis<string | null>("SET", slot(w.id), value, "NX")) === "OK") return json(201, { ok: true });
    const old = await load(w.id);
    if (old && old.k !== (await sha(w.key))) return json(403, { error: "taken" });
    await redis("SET", slot(w.id), value);
    await dropPhotos(w.id, new Set(s.items.flatMap((i) => i.photo ?? [])), Date.now() - 3_600_000);
    return json(200, { ok: true });
  });

export const DELETE = (req: Request) =>
  guard(async () => {
    const w = await readWrite(req);
    if (w instanceof Response) return w;
    const old = await load(w.id);
    if (old && old.k !== (await sha(w.key))) return json(403, { error: "taken" });
    if (old) {
      await dropPhotos(w.id, new Set(), Infinity);
      await redis("DEL", slot(w.id));
    }
    return json(200, { ok: true });
  });

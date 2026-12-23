// The only thing Coody keeps on a server: a seller's PUBLIC shop page (name, WhatsApp number, items, prices),
// so its link can be short and stay the same when prices change. Invoices and customers never come here.
//   GET    /api/shop?id=noor                    -> the shop
//   PUT    /api/shop  { id, key, shop }         -> publish / update (the key lives on the seller's phone)
//   DELETE /api/shop  { id, key }               -> take it down
// Storage: Upstash Redis over REST; its URL and token come from Vercel's environment.
// Self-contained on purpose: Vercel builds this file apart from the app.
declare const process: { env: Record<string, string | undefined> };

const ID = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
const RESERVED = new Set(["admin", "api", "coody", "shop", "shops", "store", "test", "help", "support", "plus", "invoice", "login", "vercel", "instapay", "whatsapp", "facebook", "instagram", "tiktok"]);
const MAX_BODY = 30_000;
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
  items: { name: string; price: number }[];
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
    .map((i) => ({ name: text((i as Record<string, unknown> | null)?.name, 80), price: num((i as Record<string, unknown> | null)?.price) }))
    .filter((i) => i.name && i.price > 0);
  return items.length ? { name, phone, shipping: Math.max(0, num(o.shipping)), items } : null;
}

/** Checks every write: size, shape, and not too many from one place. */
async function readWrite(req: Request): Promise<{ id: string; key: string; shop?: unknown } | Response> {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return json(413, { error: "too_big" });
  let o: Record<string, unknown>;
  try {
    o = (JSON.parse(raw) ?? {}) as Record<string, unknown>;
  } catch {
    return json(400, { error: "bad_request" });
  }
  const { id, key, shop } = o;
  if (typeof id !== "string" || !ID.test(id) || typeof key !== "string" || !/^[\w-]{30,80}$/.test(key)) return json(400, { error: "bad_request" });
  const ip = req.headers.get("x-real-ip") || req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "?";
  const gate = `${space()}rate:${(await sha(`coody:${ip}`)).slice(0, 24)}`;
  // SET NX first, so the counter always has its one-hour life
  await redis("SET", gate, 0, "EX", 3600, "NX");
  if ((await redis<number>("INCR", gate)) > WRITES_PER_HOUR) return json(429, { error: "slow_down" });
  return { id, key, shop };
}
const load = async (id: string): Promise<Saved | null> => {
  const v = await redis<string | null>("GET", slot(id));
  return v ? (JSON.parse(v) as Saved) : null;
};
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
    const id = new URL(req.url, "http://localhost").searchParams.get("id") ?? "";
    if (!ID.test(id)) return json(404, { error: "not_found" });
    const saved = await load(id);
    // ten seconds of cache takes the load of a busy shop and still shows a new price almost at once
    return saved ? json(200, saved.s, "public, max-age=0, s-maxage=10") : json(404, { error: "not_found" });
  });

export const PUT = (req: Request) =>
  guard(async () => {
    const w = await readWrite(req);
    if (w instanceof Response) return w;
    const s = cleanShop(w.shop);
    if (!s) return json(400, { error: "bad_shop" });
    if (RESERVED.has(w.id)) return json(403, { error: "taken" });
    const value = JSON.stringify({ k: await sha(w.key), s } satisfies Saved);
    // NX: two sellers asking for one name at the same moment can't both get it
    if ((await redis<string | null>("SET", slot(w.id), value, "NX")) === "OK") return json(201, { ok: true });
    const old = await load(w.id);
    if (old && old.k !== (await sha(w.key))) return json(403, { error: "taken" });
    await redis("SET", slot(w.id), value);
    return json(200, { ok: true });
  });

export const DELETE = (req: Request) =>
  guard(async () => {
    const w = await readWrite(req);
    if (w instanceof Response) return w;
    const old = await load(w.id);
    if (old && old.k !== (await sha(w.key))) return json(403, { error: "taken" });
    if (old) await redis("DEL", slot(w.id));
    return json(200, { ok: true });
  });

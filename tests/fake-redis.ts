// Stands in for Upstash so the real api/shop.ts can run in tests.
export function fakeRedis() {
  const db = new Map<string, string>();
  const hashes = new Map<string, Map<string, string>>();
  const env = (globalThis as unknown as { process: { env: Record<string, string> } }).process.env;
  env.KV_REST_API_URL = "https://kv.test";
  env.KV_REST_API_TOKEN = "t";
  const real = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (String(url) !== "https://kv.test") return real(url, init);
    const [op, key, value, ...rest] = JSON.parse(String(init!.body)) as string[];
    let result: unknown = null;
    if (op === "GET") result = db.get(key) ?? null;
    else if (op === "SET") {
      if (rest.includes("NX") && db.has(key)) result = null;
      else db.set(key, String(value)), (result = "OK");
    } else if (op === "INCR") db.set(key, String((result = Number(db.get(key) ?? 0) + 1)));
    else if (op === "HSET") hashes.set(key, (hashes.get(key) ?? new Map()).set(value, String(rest[0])));
    else if (op === "HLEN") result = hashes.get(key)?.size ?? 0;
    else if (op === "HGETALL") result = [...(hashes.get(key) ?? [])].flat();
    else if (op === "HDEL") hashes.get(key)?.delete(value);
    else if (op === "DEL") result = db.delete(key) ? 1 : 0;
    return new Response(JSON.stringify({ result }));
  }) as typeof fetch;
  return { db, restore: () => void (globalThis.fetch = real) };
}

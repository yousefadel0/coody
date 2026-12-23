import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DELETE, GET, PUT } from "../../api/shop";
import { fakeRedis } from "../fake-redis";

let kv: ReturnType<typeof fakeRedis>;
beforeEach(() => void (kv = fakeRedis()));
afterEach(() => kv.restore());

const KEY = "k".repeat(32), OTHER = "z".repeat(32);
const shop = { name: "متجر نور", phone: "201012345678", shipping: 60, items: [{ name: "شنطة", price: 420 }] };
const send = (method: string, body: unknown, ip = "1.1.1.1") => new Request("https://x/api/shop", { method, body: typeof body === "string" ? body : JSON.stringify(body), headers: { "x-real-ip": ip } });
const get = (id: string) => GET(new Request(`https://x/api/shop?id=${id}`));

describe("shop api", () => {
  it("publish, read, change a price under the same link, take down", async () => {
    expect((await PUT(send("PUT", { id: "noor", key: KEY, shop }))).status).toBe(201);
    expect(await (await get("noor")).json()).toEqual(shop);
    expect((await PUT(send("PUT", { id: "noor", key: KEY, shop: { ...shop, items: [{ name: "شنطة", price: 450 }] } }))).status).toBe(200);
    expect((await (await get("noor")).json()).items[0].price).toBe(450);
    expect((await DELETE(send("DELETE", { id: "noor", key: KEY }))).status).toBe(200);
    expect((await get("noor")).status).toBe(404);
  });
  it("nobody else can change or remove it, and the key is never stored or shown", async () => {
    await PUT(send("PUT", { id: "noor", key: KEY, shop }));
    expect((await PUT(send("PUT", { id: "noor", key: OTHER, shop: { ...shop, phone: "201111111111" } }))).status).toBe(403);
    expect((await DELETE(send("DELETE", { id: "noor", key: OTHER }))).status).toBe(403);
    expect(await (await get("noor")).json()).toEqual(shop);
    expect([...kv.db.values()].join()).not.toContain(KEY);
  });
  it("keeps only the public fields", async () => {
    await PUT(send("PUT", { id: "noor", key: KEY, shop: { ...shop, pay: "secret", invoices: [1], items: [{ name: " شنطة\n", price: 1, cost: 5 }, { name: "x", price: -1 }, null] } }));
    expect(await (await get("noor")).json()).toEqual({ ...shop, items: [{ name: "شنطة", price: 1 }] });
  });
  it("refuses bad names, bad shops, big bodies and floods", async () => {
    for (const id of ["No", "a", "../x", "نور", "-ab", "x".repeat(40), 5]) expect((await PUT(send("PUT", { id, key: KEY, shop }))).status).toBe(400);
    expect((await PUT(send("PUT", { id: "admin", key: KEY, shop }))).status).toBe(403);
    expect((await PUT(send("PUT", { id: "noor", key: KEY, shop: { ...shop, phone: "javascript:" } }))).status).toBe(400);
    expect((await PUT(send("PUT", "null"))).status).toBe(400);
    expect((await PUT(send("PUT", "x".repeat(100_000)))).status).toBe(413);
    let last = 0;
    for (let i = 0; i < 45; i++) last = (await PUT(send("PUT", { id: "noor", key: KEY, shop }, "9.9.9.9"))).status;
    expect(last).toBe(429);
  });
  it("photos: only the owner adds them, only real JPEGs, and they go when the shop stops showing them", async () => {
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(500, 7)]).toString("base64");
    const put = (photo: unknown, key = KEY) => PUT(send("PUT", { id: "noor", key, photo }));
    expect((await put(jpg)).status).toBe(403); // no shop yet
    await PUT(send("PUT", { id: "noor", key: KEY, shop }));
    expect((await put(jpg, OTHER)).status).toBe(403);
    for (const bad of [Buffer.from("<svg onload=1>").toString("base64"), "%%%", 5, Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(65_000)]).toString("base64")]) expect((await put(bad)).status).toBe(400);
    const { photo } = await (await put(jpg)).json();
    const see = () => GET(new Request(`https://x/api/shop?id=noor&photo=${photo}`));
    const r = await see();
    expect(r.headers.get("content-type")).toBe("image/jpeg");
    expect(Buffer.from(await r.arrayBuffer()).toString("base64")).toBe(jpg);
    await PUT(send("PUT", { id: "noor", key: KEY, shop: { ...shop, items: [{ ...shop.items[0], photo }] } }));
    expect((await (await get("noor")).json()).items[0].photo).toBe(photo);
    await PUT(send("PUT", { id: "noor", key: KEY, shop })); // uploaded a moment ago: kept
    expect((await see()).status).toBe(200);
    await DELETE(send("DELETE", { id: "noor", key: KEY }));
    expect((await see()).status).toBe(404);
  });
  it("says it's unavailable when storage isn't connected", async () => {
    kv.restore();
    (globalThis as unknown as { process: { env: Record<string, string | undefined> } }).process.env.KV_REST_API_URL = "";
    expect((await get("noor")).status).toBe(503);
  });
});

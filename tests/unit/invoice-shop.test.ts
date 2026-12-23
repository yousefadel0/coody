import { deflateSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { dashboard, emptyBook, mergeBooks, parseBook, type Invoice } from "../../src/tools/invoice/model";
import { parseOrder } from "../../src/tools/invoice/order";
import { cleanId, newKey, okId, orderText, readShop, SHOP_MAX, shopHash } from "../../src/tools/invoice/shoplink";

const catalog = [{ name: "شنطة كروس", price: 420 }, { name: "طرحة شيفون (أسود × أبيض)", price: 149.5 }];
const shop = { name: "متجر نور", phone: "01012345678", pay: "noor@instapay", shipping: 60 };
const link = () => readShop(`#${shopHash(shop, catalog)}`)!;
const pack = (v: unknown) => Buffer.from(deflateSync(strToU8(JSON.stringify(v)))).toString("base64url");
const buyer = { name: "منة علي", phone: "٠١١١٢٣٤٥٦٧٨", address: "المعادي\nشارع ٩، عمارة 12", note: "لون أسود" };

describe("the shop's link", () => {
  it("carries the shop and its prices, and nothing private", () => {
    expect(link()).toEqual({ name: "متجر نور", phone: "201012345678", shipping: 60, items: catalog });
  });
  it("needs a name, a WhatsApp number and items", () => {
    expect(shopHash({ ...shop, phone: "123" }, catalog)).toBe("");
    expect(shopHash({ ...shop, name: " " }, catalog)).toBe("");
    expect(shopHash(shop, [])).toBe("");
  });
  it("a full shop still fits in a message", () => {
    const many = Array.from({ length: 80 }, (_, i) => ({ name: `منتج تجريبي مقاس ${i} لون ${i * 7}`, price: 100 + i }));
    const h = shopHash(shop, many);
    expect(h.length).toBeLessThan(2500);
    expect(readShop(h)!.items).toHaveLength(SHOP_MAX);
  });
  it("broken or made-up links open nothing", () => {
    for (const h of ["", "#", "#abc", "#%%%", `#${"A".repeat(20_000)}`, pack({}), pack([2, "x", "201012345678", 0, [["a", 1]]]), pack([1, "x", "javascript:", 0, [["a", 1]]]), pack([1, "x", "201012345678", 0, [["a", -5], [{}, 3], null]])]) expect(readShop(h)).toBeNull();
  });
});

describe("an order from the link", () => {
  const msg = orderText(link(), [{ ...catalog[0], qty: 1 }, { ...catalog[1], qty: 2 }], buyer);
  it("comes back whole: items, person, address and note", () => {
    const o = parseOrder(`[23/12, 1:05 PM] +20 111 234 5678: ${msg}`, catalog);
    expect(o).toMatchObject({ customer: "منة علي", phone: "01112345678", ask: [] });
    expect(o.lines).toEqual([{ ...catalog[0], qty: 1 }, { ...catalog[1], qty: 2 }]);
    expect(o.shop).toEqual({ address: "المعادي شارع 9، عمارة 12 (لون أسود)", total: 779, missing: [] });
  });
  it("uses the seller's price even if the message was edited, and says what isn't sold any more", () => {
    const o = parseOrder(msg.replace("= 420", "= 1"), [{ name: "شنطة كروس", price: 450 }]);
    expect(o.lines).toEqual([{ name: "شنطة كروس", price: 450, qty: 1 }]);
    expect(o.shop!.missing).toEqual(["طرحة شيفون (أسود × أبيض) × 2"]);
  });
});

it("orders keep their step and address; a returned one is not a sale", () => {
  const i = (o: Partial<Invoice>): Invoice => ({ id: "a", no: 1, at: Date.now(), customer: "", phone: "", lines: [{ id: "1", name: "x", price: 100, qty: 1 }], shipping: 0, discount: 0, paid: 0, note: "", theme: "classic", ...o });
  const list = [i({ status: "shipped", address: "المعادي" }), i({ id: "b", status: "returned" }), i({ id: "c" })];
  expect(dashboard(list)).toMatchObject({ today: 200, due: 200, owing: 2 });
  const back = parseBook(JSON.stringify({ ...emptyBook(), invoices: [...list, { ...i({ id: "d" }), status: "hacked" }] }))!.invoices;
  expect(back.map((x) => x.status)).toEqual(["shipped", "returned", undefined, undefined]);
  expect(back[0].address).toBe("المعادي");
});

it("link names are tidied, and a backup brings the shop's link to a new phone", () => {
  expect(cleanId("Noor  Store_1 متجر!")).toBe("noor-store-1-");
  expect([okId("noor-store"), okId("no"), okId("noor-"), okId("a b c")]).toEqual([true, false, false, false]);
  const key = newKey();
  expect(key).toMatch(/^[\w-]{32}$/);
  const old = parseBook(JSON.stringify({ ...emptyBook(), shop: { ...shop, link: { id: "noor", key, sent: "x" } } }))!;
  expect(mergeBooks({ ...emptyBook(), shop: { name: "نور", phone: "", pay: "" } }, old).shop.link).toEqual({ id: "noor", key, sent: "x" });
  expect(parseBook(JSON.stringify({ invoices: [], shop: { name: "x", link: { id: "../", key: "1" } } }))!.shop.link).toBeUndefined();
});

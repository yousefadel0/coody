import { describe, expect, it } from "vitest";
import { dashboard, emptyBook, mergeBooks, parseBook, quickItems, totals, waPhone, type Invoice } from "../../src/tools/invoice/model";
import { PLUS, planPrice } from "../../src/plus/config";

const inv = (o: Partial<Invoice> = {}): Invoice => ({
  id: "a", no: 1, at: Date.UTC(2026, 11, 23, 12), customer: "منة", phone: "", note: "", theme: "classic",
  lines: [{ id: "1", name: "طرحة", price: 150, qty: 2 }, { id: "2", name: "شنطة", price: 420.5, qty: 1 }],
  shipping: 60, discount: 20.5, paid: 0, ...o,
});

describe("invoice totals", () => {
  it("items − discount + shipping, then what is left to pay", () => {
    expect(totals(inv({ paid: 200 }))).toEqual({ sub: 720.5, discount: 20.5, shipping: 60, total: 760, paid: 200, due: 560 });
  });
  it("no floating point dust", () => {
    expect(totals(inv({ lines: [{ id: "1", name: "", price: 0.1, qty: 3 }], shipping: 0, discount: 0 })).total).toBe(0.3);
  });
  it("5% is of the items only, not the delivery, and survives saving", () => {
    const five = inv({ lines: [{ id: "1", name: "شنطة", price: 1380, qty: 1 }], discount: 5, discountPct: true });
    expect(totals(five)).toMatchObject({ discount: 69, total: 1371 });
    expect(totals({ ...five, discount: 500 }).total).toBe(60);
    const back = parseBook(JSON.stringify({ ...emptyBook(), invoices: [five, inv()] }))!;
    expect(back.invoices.map((i) => totals(i).discount)).toEqual([69, 20.5]);
  });
  it("a silly discount or payment can't go below zero", () => {
    const t = totals(inv({ discount: 99999, paid: 99999 }));
    expect(t.total).toBe(60); // shipping is still owed
    expect(t.due).toBe(0);
    expect(totals(inv({ shipping: NaN, discount: -5, paid: -5 })).due).toBe(720.5);
  });
});

describe("the notebook", () => {
  it("today's sales and who still owes", () => {
    const now = inv().at;
    const d = dashboard([inv(), inv({ id: "b", at: now - 3 * 864e5, paid: 700 }), inv({ id: "c", paid: 760 })], now);
    expect(d).toEqual({ today: 1520, due: 820, owing: 2, count: 3 });
  });
  it("suggests the most sold items with their latest price", () => {
    const older = inv({ id: "b", lines: [{ id: "1", name: "طرحة", price: 100, qty: 1 }] });
    expect(quickItems([inv(), older])[0]).toEqual({ name: "طرحة", price: 150 });
  });
  it("Egyptian numbers become wa.me numbers, junk doesn't", () => {
    for (const s of ["01012345678", "٠١٠١٢٣٤٥٦٧٨", "+20 101 234 5678", "0020 1012345678", "1012345678"]) expect(waPhone(s)).toBe("201012345678");
    expect(waPhone("+966 50 123 4567")).toBe("966501234567");
    for (const s of ["", "0101", "013 1234567", "منة"]) expect(waPhone(s)).toBe("");
  });
});

describe("backup", () => {
  it("round-trips, and restoring never deletes or duplicates", () => {
    const old = { ...emptyBook(), shop: { name: "متجر نور", phone: "", pay: "" }, seq: 2, invoices: [inv({ id: "x", no: 2 }), inv()] };
    const back = parseBook(JSON.stringify(old))!;
    expect(back).toEqual(old);
    const merged = mergeBooks({ ...emptyBook(), seq: 5, invoices: [inv({ paid: 760 })] }, back);
    expect(merged.invoices.map((i) => i.id).sort()).toEqual(["a", "x"]);
    expect(merged.invoices.find((i) => i.id === "a")!.paid).toBe(760); // this phone wins
    expect(merged.seq).toBe(5);
    expect(merged.shop.name).toBe("متجر نور");
  });
  it("rejects files that aren't ours and strips a poisoned logo", () => {
    expect(parseBook("hello")).toBeNull();
    expect(parseBook("{}")).toBeNull();
    const b = parseBook(JSON.stringify({ shop: { name: "x", logo: "https://evil.example/a.png" }, invoices: [{ id: "a", lines: [{ price: "12" }] }, 5] }))!;
    expect(b.shop.logo).toBeUndefined();
    expect(b.invoices).toHaveLength(1);
    expect(b.invoices[0].lines[0].price).toBe(0);
  });
});

describe("Plus prices", () => {
  it("a bundle is never dearer than paying monthly", () => {
    expect(planPrice(1)).toBe(PLUS.priceEGP);
    expect(planPrice(2)).toBe(2 * PLUS.priceEGP);
    for (const p of PLUS.plans) expect(p.price).toBeLessThanOrEqual(p.months * PLUS.priceEGP);
  });
});

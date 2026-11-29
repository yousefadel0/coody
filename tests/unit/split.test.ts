import { describe, expect, it } from "vitest";
import { NO_EXTRAS, computeSplit, parseAmount, type Item, type Person } from "../../src/tools/split/calc";

const P = (...names: string[]): Person[] => names.map((n, i) => ({ id: `p${i}`, name: n }));
const item = (price: number, shares: string[], qty = 1): Item => ({ id: Math.random().toString(36), name: "", price, qty, shares });
const total = (r: ReturnType<typeof computeSplit>, id: string) => r.people.find((p) => p.id === id)!.total;

describe("bill split", () => {
  const people = P("أحمد", "سارة", "كريم");

  it("everyone pays what they ate; shared items split equally", () => {
    const r = computeSplit(people, [item(100, ["p0"]), item(60, ["p1", "p2"]), item(30, ["p0", "p1", "p2"])], NO_EXTRAS);
    expect(people.map((p) => total(r, p.id))).toEqual([110, 40, 40]);
    expect(r.bill).toBe(190);
  });

  it("service and tax are % of each person's food, delivery and tip split equally between eaters", () => {
    const r = computeSplit(people, [item(100, ["p0"]), item(50, ["p1"])], { ...NO_EXTRAS, servicePct: 12, taxPct: 14, delivery: 30, tip: 20 });
    const a = r.people[0];
    expect([a.service, a.tax, a.delivery, a.tip]).toEqual([12, 14, 15, 10]);
    expect(total(r, "p0")).toBe(151);
    expect(total(r, "p2")).toBe(0); // Karim ate nothing: pays nothing, not even delivery
    expect(r.bill).toBe(100 + 50 + 12 + 6 + 14 + 7 + 30 + 20);
  });

  it("tax can include service (Egyptian receipts often do)", () => {
    const r = computeSplit(P("a"), [item(100, ["p0"])], { ...NO_EXTRAS, servicePct: 12, taxPct: 14, taxOnService: true });
    expect(r.people[0].tax).toBe(15.68);
  });

  it("discount: by amount (proportional) and 100% off", () => {
    const r = computeSplit(people, [item(150, ["p0"]), item(50, ["p1"])], { ...NO_EXTRAS, discount: 40 });
    expect([total(r, "p0"), total(r, "p1")]).toEqual([120, 40]);
    const free = computeSplit(people, [item(150, ["p0"])], { ...NO_EXTRAS, discountMode: "pct", discount: 100, delivery: 15 });
    expect(total(free, "p0")).toBe(15);
  });

  it("rounds to 0.5 / 1 and shows who absorbs the difference", () => {
    const r = computeSplit(people, [item(100, ["p0", "p1", "p2"])], NO_EXTRAS, 1, "p1");
    expect(r.roundDiff).toBe(1); // 33 + 33 + 33 = 99, the bill is 100
    expect(r.absorber).toBe("p1"); // the payer
    expect(people.map((p) => total(r, p.id))).toEqual([33, 34, 33]);
    expect(r.people.reduce((a, p) => a + p.total, 0)).toBe(100);
    const half = computeSplit(P("a", "b"), [item(10.3, ["p0"]), item(10.1, ["p1"])], NO_EXTRAS, 0.5);
    expect([half.people[0].total + half.people[1].total]).toEqual([20.4]);
  });

  it("who pays whom: everyone sends their share to the payer", () => {
    const r = computeSplit(people, [item(100, ["p0"]), item(60, ["p1"]), item(40, ["p2"])], NO_EXTRAS, 0, "p0");
    expect(r.transfers).toEqual([
      { from: "p1", to: "p0", amount: 60 },
      { from: "p2", to: "p0", amount: 40 },
    ]);
  });

  it("knows who would have won with 'let's just split it equally'", () => {
    const r = computeSplit(people, [item(300, ["p0"]), item(60, ["p1"]), item(60, ["p2"])], NO_EXTRAS);
    expect(r.equalGain).toEqual({ id: "p0", amount: 160 }); // equal share would be 140
  });

  it("edge cases: no items, unassigned items, decimals, 20+ people", () => {
    expect(computeSplit(people, [], NO_EXTRAS).bill).toBe(0);
    expect(computeSplit(people, [item(80, [])], NO_EXTRAS).unassigned).toBe(80);
    const many = P(...Array.from({ length: 25 }, (_, i) => `شخص ${i + 1}`));
    const r = computeSplit(many, [item(1000, many.map((p) => p.id))], NO_EXTRAS);
    expect(r.people.every((p) => p.total === 40)).toBe(true);
    expect(parseAmount("١٢٫٥")).toBe(12.5);
    expect(parseAmount("12,75 ج.م")).toBe(12.75);
    expect(parseAmount("")).toBe(0);
  });
});

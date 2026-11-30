import { describe, expect, it } from "vitest";
import { amountAt, currentIndex, decode, draw, due, encode, late, monthLabel, months, monthStatus, pot, slots, syncOrder, timing, validate, type Jamaeya } from "../../src/tools/jamaeya/model";

const J = (over: Partial<Jamaeya> = {}): Jamaeya => ({
  id: "j1",
  name: "جمعية الشلة",
  amount: 1000,
  start: "2026-12",
  members: [
    { id: "a", name: "أحمد", shares: 1 },
    { id: "s", name: "سارة", shares: 2 },
    { id: "k", name: "كريم", shares: 1 },
  ],
  order: ["s", "a", "k", "s"],
  locked: true,
  paid: {},
  createdAt: 0,
  ...over,
});

describe("jamaeya", () => {
  it("two shares = pays double, receives twice; months = total shares", () => {
    const j = J();
    expect(months(j)).toBe(4);
    expect(slots(j)).toEqual(["a", "s", "s", "k"]);
    expect(pot(j, 0)).toBe(4000);
    expect(due(j, j.members[1], 0)).toBe(2000);
  });

  it("month labels in Arabic, rolling over the year", () => {
    expect(monthLabel("2026-12", 0)).toBe("ديسمبر 2026");
    expect(monthLabel("2026-12", 1)).toBe("يناير 2027");
    expect(currentIndex("2026-12", new Date(2027, 1, 10))).toBe(2);
  });

  it("the draw is a real shuffle and keeps every share", () => {
    const ids = slots(J());
    const order = draw(ids, () => 0.99);
    expect(order.slice().sort()).toEqual(ids.slice().sort());
    const seen = new Set<string>();
    for (let i = 0; i < 40; i++) seen.add(draw(ids).join());
    expect(seen.size).toBeGreaterThan(3);
  });

  it("tracks who paid, the collected amount, and who is late", () => {
    const j = J({ paid: { 0: ["a", "s"], 1: ["a", "s", "k"] } });
    const m0 = monthStatus(j, 0);
    expect(m0.receiver?.name).toBe("سارة");
    expect(m0.collected).toBe(3000);
    expect(m0.unpaid.map((m) => m.name)).toEqual(["كريم"]);
    expect(monthStatus(j, 1).complete).toBe(true);
    expect(late(j, new Date(2027, 0, 15)).map((l) => `${l.member.name}@${l.month}`)).toEqual(["كريم@0"]);
  });

  it("changing the amount mid-way only affects later months", () => {
    const j = J({ amountChanges: [{ fromMonth: 2, amount: 1500 }] });
    expect(amountAt(j, 1)).toBe(1000);
    expect(pot(j, 2)).toBe(6000);
  });

  it("keeps the order valid when a member is deleted or gets a second share", () => {
    const j = J({ members: [{ id: "a", name: "أحمد", shares: 2 }, { id: "k", name: "كريم", shares: 1 }] });
    expect(syncOrder(j)).toEqual(["a", "k", "a"]);
  });

  it("early vs late receivers, for the friendly debate", () => {
    expect(timing(J(), 0)).toBe("early");
    expect(timing(J(), 3)).toBe("late");
  });

  it("moves to another phone as a link, Arabic names intact", () => {
    const j = J({ paid: { 0: ["a"] } });
    const back = decode(encode(j))!;
    expect(back.name).toBe("جمعية الشلة");
    expect(back.members.map((m) => m.name)).toEqual(["أحمد", "سارة", "كريم"]);
    expect(back.paid[0]).toEqual(["a"]);
    expect(decode("not-a-jamaeya")).toBeNull();
  });

  it("validates: name, amount, 2-30 members", () => {
    expect(validate(J())).toBeNull();
    expect(validate(J({ name: " " }))).toBe("name");
    expect(validate(J({ amount: 0 }))).toBe("amount");
    expect(validate(J({ members: [{ id: "a", name: "أ", shares: 1 }] }))).toBe("members");
    expect(validate(J({ members: Array.from({ length: 31 }, (_, i) => ({ id: `${i}`, name: `${i}`, shares: 1 as const })) }))).toBe("tooMany");
  });
});

import { clean as cleanJ, decode as decodeJ, encode as encodeJ, blank as blankJ } from "../../src/tools/jamaeya/model";
describe("jamaeya from outside is rebuilt safely", () => {
  it("keeps a real one, rejects junk and tampered shapes", () => {
    const j = { ...blankJ("2026-12"), name: "جمعية", amount: 1000, members: [{ id: "a1", name: "منى", shares: 1 as const }, { id: "b2", name: "كريم", shares: 2 as const }] };
    expect(decodeJ(encodeJ(j))?.members.length).toBe(2);
    expect(cleanJ({ ...j, members: [{ id: "a1", name: { evil: 1 }, shares: 1 }] })).toBeNull();
    expect(cleanJ({ ...j, amount: "1000" })).toBeNull();
    expect(cleanJ({ ...j, members: Array.from({ length: 500 }, (_, i) => ({ id: "m" + i, name: "x", shares: 1 })) })).toBeNull();
    expect(cleanJ({ ...j, paid: { 0: ["a1", "ghost", 5] }, order: ["a1", "zzz"] })).toMatchObject({ paid: { 0: ["a1"] }, order: ["a1"] });
    expect(cleanJ(null)).toBeNull();
  });
});

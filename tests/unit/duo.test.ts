import { describe, expect, it } from "vitest";
import { MOOD, createPokeBrain, greetingFor, picker, recommend, type Ctx } from "../../src/duo/script";
import { hostLines } from "../../src/strings/host-lines.ar";

const tools = [
  { id: "followback", title: "مين مش عاملك فولو باك؟", episode: 9 },
  { id: "pdf", title: "صور الورق ← PDF", episode: 6 },
];
const ctx = (o: Partial<Ctx> = {}): Ctx => ({ now: new Date(2026, 10, 30, 15, 0), visits: 0, pokesBefore: 0, runs: {}, tools, handle: "@c0ody", ...o });
const seq = () => {
  let i = 0;
  return () => (i++ % 5) / 5;
};

describe("the duo", () => {
  it("every line is spoken by one of them and every mood maps to a real drawing", () => {
    const all = [...hostLines.banter, ...Object.values(hostLines.poke).flat(), ...Object.values(hostLines.greet).flat()];
    for (const d of all) for (const [who, text, mood] of d) {
      expect(["host", "tea"]).toContain(who);
      expect(text.length).toBeGreaterThan(0);
      if (mood) expect(MOOD[mood]).toBeDefined();
    }
  });

  it("they banter as a pair: most dialogues have both of them talking", () => {
    const both = hostLines.banter.filter((d) => d.some(([w]) => w === "host") && d.some(([w]) => w === "tea"));
    expect(both.length).toBe(hostLines.banter.length);
    expect(hostLines.banter.length).toBeGreaterThanOrEqual(10);
  });

  it("the glass is not always happy: some moods make it grumpy, dizzy or sleepy", () => {
    const glassMoods = new Set(Object.values(MOOD).map((m) => m.glass));
    for (const g of ["angry", "dizzy", "sleepy", "sweat", "love"]) expect(glassMoods.has(g as never)).toBe(true);
  });

  it("pokes escalate: hello → … → redirect with buttons → sulk (ignores you) → sorry makes up", () => {
    const b = createPokeBrain(seq());
    const c = ctx();
    const plays = Array.from({ length: 10 }, () => b.poke(c, "home"));
    expect(plays[5].replies?.map((r) => r.action.kind)).toEqual(["scroll-tools", "open-tool"]);
    expect(plays[9].sulkMs).toBeGreaterThan(0);
    expect(plays[9].lines.some(([, , m]) => m === "sulk")).toBe(true);
    const during = b.poke(ctx({ now: new Date(c.now.getTime() + 1000) }), "home");
    expect(during.replies?.[0].action.kind).toBe("dismiss");
    const sorry = b.sorry(ctx({ now: new Date(c.now.getTime() + 1500) }));
    expect(sorry?.lines.map(([, t]) => t).join(" ")).toContain("مين مش عاملك فولو باك؟");
  });

  it("5 quick taps: he spills the tea and she gets angry (once)", () => {
    const b = createPokeBrain(seq());
    const first = b.rapid(ctx());
    expect(first.effect).toBe("spill");
    expect(first.lines.some(([w, , m]) => w === "tea" && (m === "annoyed" || m === "sulk"))).toBe(true);
    expect(b.rapid(ctx()).effect).toBeUndefined();
  });

  it("greets by time of day, welcomes you back, and teases you for leaving empty-handed", () => {
    const first = (l: ReturnType<typeof greetingFor>) => l[0][1];
    const firsts = (list: typeof hostLines.greet.night) => list.map((d) => d[0][1].replace("{time}", "2:15").replace("{cups}", "3"));
    expect(firsts(hostLines.greet.night)).toContain(first(greetingFor(ctx({ now: new Date(2026, 10, 30, 2, 15) }), false, picker(seq()))));
    expect(firsts(hostLines.greet.leftEmpty)).toContain(first(greetingFor(ctx(), true, picker(seq()))));
    expect(firsts(hostLines.greet.back)).toContain(first(greetingFor(ctx({ visits: 3, runs: { pdf: 3 } }), false, picker(seq()))));
  });

  it("recommends the newest tool you haven't tried", () => {
    expect(recommend(ctx())?.id).toBe("followback");
    expect(recommend(ctx({ runs: { followback: 2 }, lastTool: "followback" }))?.id).toBe("pdf");
  });
});

describe("the voice (tone rules from host-lines.ar.ts)", () => {
  const all = (o: unknown): string[][] => {
    if (Array.isArray(o) && Array.isArray(o[0]) && typeof o[0][0] === "string") return [o.map((l: unknown[]) => String(l[1]))];
    if (Array.isArray(o)) return o.flatMap(all);
    if (o && typeof o === "object") return Object.values(o).flatMap(all);
    return [];
  };
  const dialogues = all({ greet: hostLines.greet, arrival: hostLines.arrival, banter: hostLines.banter, poke: hostLines.poke, tool: hostLines.tool, jamaeya: hostLines.jamaeya, soon: hostLines.soon });

  it("never talks down to the person using it", () => {
    const rude = ["فاضي", "جاسوس", "مش وراك", "غبي", "رخم", "بايخ", "مضحوك", "حمار", "اسكت"];
    for (const d of dialogues) for (const t of d) for (const w of rude) expect(t, `"${t}" contains "${w}"`).not.toContain(w);
  });

  it("short and snappy: max 4 lines per dialogue, max 90 characters per line", () => {
    for (const d of dialogues) {
      expect(d.length).toBeLessThanOrEqual(4);
      for (const t of d) expect(t.length, t).toBeLessThanOrEqual(90);
    }
  });

  it("at least 5 variants for every everyday moment", () => {
    const g = hostLines.greet;
    for (const list of [g.morning, g.day, g.evening, g.night, g.back, g.leftEmpty, g.newest, hostLines.arrival, hostLines.poke.first, hostLines.poke.playful, hostLines.poke.suspicious, hostLines.tool.picked.few, hostLines.tool.picked.many, hostLines.tool.working, hostLines.tool.error, hostLines.soon, hostLines.jamaeya.paid, hostLines.jamaeya.land])
      expect(list.length).toBeGreaterThanOrEqual(5);
  });
});

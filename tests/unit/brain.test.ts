import { describe, expect, it } from "vitest";
import { createScriptBrain, recommend, type MascotContext, type Reply } from "../../src/mascot/brain";
import { ar } from "../../src/strings/ar";

const s = ar.mascot.script;
const tools = [
  { id: "pdf", title: "صور الورق ← PDF", episode: 6 },
  { id: "photos", title: "رتّب صورك", episode: 5 },
  { id: "merge", title: "دمج ملفات إكسيل", episode: 4 },
];
const ctx = (over: Partial<MascotContext> = {}): MascotContext => ({
  where: "home",
  now: new Date(2026, 10, 29, 15, 0, 0),
  visits: 0,
  pokesBefore: 0,
  runs: {},
  tools,
  ...over,
});
const seq = () => {
  let i = 0;
  return () => (i++ % 7) / 7;
};

async function pokeN(n: number, c = ctx()) {
  const brain = createScriptBrain(seq());
  const out: Reply[] = [];
  for (let i = 0; i < n; i++) out.push((await brain.respond({ type: "poke" }, c))!);
  return { brain, out };
}

describe("mascot brain", () => {
  it("escalates instead of looping: hello → playful → suspicious → points you to the tools", async () => {
    const { out } = await pokeN(6);
    expect(s.first).toContain(out[0].text);
    expect(s.playful).toContain(out[1].text);
    expect(s.suspicious).toContain(out[3].text);
    expect(out[5].text).toBe(s.redirect);
    expect(out[5].replies?.map((r) => r.action.kind)).toEqual(["scroll-tools", "open-tool"]);
  });

  it("gets annoyed, dizzy, then sulks and ignores you for a few seconds", async () => {
    const c = ctx();
    const { brain, out } = await pokeN(10, c);
    expect(s.annoyed).toContain(out[6].text);
    expect(s.dizzy).toContain(out[8].text);
    expect(out[9].mood).toBe("sulk");
    expect(out[9].sulkMs).toBeGreaterThan(0);
    const during = await brain.respond({ type: "poke" }, ctx({ now: new Date(c.now.getTime() + 1000) }));
    expect(s.sulking).toContain(during!.text);
    const after = await brain.respond({ type: "poke" }, ctx({ now: new Date(c.now.getTime() + 6000) }));
    expect(after!.text).toContain("صالحتك");
    expect(after!.replies?.[0].action).toEqual({ kind: "open-tool", id: "pdf" });
  });

  it("forgives you right away if you say sorry", async () => {
    const { brain } = await pokeN(10);
    const r = await brain.respond({ type: "reply", action: { kind: "dismiss" } }, ctx());
    expect(r!.text).toContain("صالحتك");
  });

  it("asks for a follow and hands out a trophy for the truly stubborn", async () => {
    const c = ctx();
    const brain = createScriptBrain(seq());
    const out: Reply[] = [];
    for (let i = 0; i < 16; i++) out.push((await brain.respond({ type: "poke" }, ctx({ now: new Date(c.now.getTime() + i * 1000 + (i >= 10 ? 6000 : 0)) })))!);
    expect(out.some((r) => r.replies?.some((q) => q.action.kind === "follow"))).toBe(true);
    expect(out.find((r) => r.effect === "confetti")?.text).toBe(s.trophy);
  });

  it("recognises a returning poker, rapid taps and long presses", async () => {
    const brain = createScriptBrain(seq());
    expect(s.returning).toContain((await brain.respond({ type: "poke" }, ctx({ pokesBefore: 40 })))!.text);
    expect(s.rapid).toContain((await brain.respond({ type: "rapid" }, ctx()))!.text);
    expect(s.longpress).toContain((await brain.respond({ type: "longpress" }, ctx()))!.text);
  });

  it("never repeats the same line twice in a row", async () => {
    const brain = createScriptBrain(() => 0); // worst case: random always says "first item"
    await brain.respond({ type: "poke" }, ctx());
    const a = await brain.respond({ type: "poke" }, ctx());
    const b = await brain.respond({ type: "poke" }, ctx());
    expect(a!.text).not.toBe(b!.text);
  });

  it("nudges idle visitors once, only on the home page", async () => {
    const brain = createScriptBrain(seq());
    expect((await brain.respond({ type: "idle" }, ctx()))!.text).toBe(s.idle);
    expect(await brain.respond({ type: "idle" }, ctx())).toBeNull();
  });

  it("stays on-task inside a tool", async () => {
    const brain = createScriptBrain(seq());
    for (let i = 0; i < 12; i++) expect(s.inTool).toContain((await brain.respond({ type: "poke" }, ctx({ where: "tool" })))!.text);
  });
});

describe("recommendations", () => {
  it("suggests the newest tool you haven't tried", () => {
    expect(recommend(ctx())?.id).toBe("pdf");
    expect(recommend(ctx({ runs: { pdf: 3 }, lastTool: "pdf" }))?.id).toBe("photos");
    expect(recommend(ctx({ runs: { pdf: 1, photos: 1, merge: 5 } }))?.id).toBe("merge");
  });
});

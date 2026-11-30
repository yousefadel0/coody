// The duo's brain (pure, unit-tested): picks which dialogue to play for a moment.
// Kept behind a tiny interface so a chatbot can replace it later without touching the UI.
import { hostLines, type DuoMood, type Dialogue, type Line } from "../strings/host-lines.ar";
import type { HostPose } from "../characters";

export type Action = { kind: "scroll-tools" } | { kind: "open-tool"; id: string } | { kind: "follow" } | { kind: "dismiss" };
export interface QuickReply {
  label: string;
  action: Action;
}
export interface Play {
  lines: Line[];
  replies?: QuickReply[];
  effect?: "confetti" | "spill";
  sulkMs?: number;
}
export interface ToolInfo {
  id: string;
  title: string;
  episode?: number;
}
export interface Ctx {
  now: Date;
  visits: number;
  pokesBefore: number;
  runs: Record<string, number>;
  lastTool?: string;
  tools: ToolInfo[];
  handle: string;
}

/** Glass effects drawn over the glass he's holding. */
export type GlassFx = "calm" | "love" | "excited" | "angry" | "sweat" | "sleepy" | "dizzy";

/** One mood drives BOTH of them: his drawing and the glass's mood go together. */
export const MOOD: Record<DuoMood, { pose: HostPose; glass: GlassFx; motion: string }> = {
  idle: { pose: "mischievous", glass: "calm", motion: "breathe" },
  talk: { pose: "mischievous", glass: "calm", motion: "nod" },
  happy: { pose: "wink", glass: "love", motion: "bounce" },
  laugh: { pose: "laughing", glass: "love", motion: "giggle" },
  point: { pose: "pointing", glass: "calm", motion: "nod" },
  celebrate: { pose: "amazed", glass: "excited", motion: "hop" },
  sip: { pose: "sipping", glass: "love", motion: "breathe" },
  wink: { pose: "wink", glass: "calm", motion: "nod" },
  think: { pose: "thinking", glass: "calm", motion: "tilt" },
  work: { pose: "thinking", glass: "sweat", motion: "jitter" },
  shocked: { pose: "shocked", glass: "excited", motion: "shock" },
  annoyed: { pose: "bored-grumpy", glass: "angry", motion: "huff" },
  bored: { pose: "bored", glass: "sleepy", motion: "sway" },
  error: { pose: "bored-dizzy", glass: "dizzy", motion: "wobble" },
  sulk: { pose: "bored-grumpy", glass: "angry", motion: "sulk" },
};

export function fill(s: string, vars: Record<string, string | number>): string {
  return s.replace(/\{(\w+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
}
export const fillLines = (d: Dialogue, vars: Record<string, string | number>): Line[] => d.map(([w, t, m]) => [w, fill(t, vars), m] as Line);

/** Pick without repeating the previous pick of the same list. */
export function picker(rand: () => number = Math.random) {
  const last = new Map<unknown, number>();
  return <T>(list: readonly T[]): T => {
    if (list.length === 1) return list[0];
    let i = Math.floor(rand() * list.length);
    if (i === last.get(list)) i = (i + 1) % list.length;
    last.set(list, i);
    return list[i];
  };
}

/** Newest tool you haven't tried; else your favourite. */
export function recommend(ctx: Ctx): ToolInfo | undefined {
  const byNewest = [...ctx.tools].sort((a, b) => (b.episode ?? 0) - (a.episode ?? 0));
  const untried = byNewest.filter((t) => !ctx.runs[t.id] && t.id !== ctx.lastTool);
  if (untried.length) return untried[0];
  const fav = Object.entries(ctx.runs).sort((a, b) => b[1] - a[1])[0]?.[0];
  return byNewest.find((t) => t.id === fav) ?? byNewest[0];
}

const P = hostLines.poke;

/** Escalating reactions to pokes: hello → jokes → suspicion → "go try a tool" → annoyed → dizzy → sulk → make up → stubborn. */
export function createPokeBrain(rand: () => number = Math.random) {
  const pick = picker(rand);
  let pokes = 0,
    sulkUntil = 0,
    sulked = false,
    madeUp = false,
    spilled = false;

  const tryTool = (ctx: Ctx): QuickReply[] => {
    const t = recommend(ctx);
    return t ? [{ label: `جرّب ${t.title}`, action: { kind: "open-tool", id: t.id } }] : [];
  };
  const showTools: QuickReply = { label: "وريني الأدوات 👇", action: { kind: "scroll-tools" } };
  const follow = (ctx: Ctx): QuickReply => ({ label: `تابع ${ctx.handle}`, action: { kind: "follow" } });
  const sorry: QuickReply = { label: "آسف 🙏", action: { kind: "dismiss" } };
  const vars = (ctx: Ctx) => ({ tool: recommend(ctx)?.title ?? "", handle: ctx.handle });

  return {
    get pokes() {
      return pokes;
    },
    poke(ctx: Ctx, where: "home" | "tool"): Play {
      const now = ctx.now.getTime();
      if (now < sulkUntil) return { lines: fillLines(pick(P.sulking), vars(ctx)), replies: [sorry] };
      pokes++;
      if (where === "tool") return { lines: fillLines(pick(P.first), vars(ctx)) };
      if (sulked && !madeUp) {
        madeUp = true;
        return { lines: fillLines(pick(P.makeUp), vars(ctx)), replies: tryTool(ctx) };
      }
      if (pokes === 1) return { lines: fillLines(pick(ctx.pokesBefore >= 20 ? hostLines.greet.back : P.first), { ...vars(ctx), cups: Object.values(ctx.runs).reduce((a, b) => a + b, 0) }) };
      if (pokes <= 3) return { lines: fillLines(pick(P.playful), vars(ctx)) };
      if (pokes <= 5) return { lines: fillLines(pick(P.suspicious), vars(ctx)) };
      if (pokes === 6) return { lines: fillLines(pick(P.redirect), vars(ctx)), replies: [showTools, ...tryTool(ctx)] };
      if (pokes <= 8) return { lines: fillLines(pick(P.annoyed), vars(ctx)), replies: [{ label: "طيب طيب 👇", action: { kind: "scroll-tools" } }] };
      if (pokes === 9) return { lines: fillLines(pick(P.dizzy), vars(ctx)) };
      if (pokes === 10 && !sulked) {
        sulked = true;
        sulkUntil = now + 6000;
        return { lines: fillLines(pick(P.sulk), vars(ctx)), replies: [sorry], sulkMs: 6000 };
      }
      if (pokes === 15) return { lines: [["host", "خلاص إنت كسبت 🏆", "celebrate"], ["tea", "خد كونفيتي وسيبنا نشرب الشاي 🎉", "celebrate"]], effect: "confetti", replies: [follow(ctx)] };
      const st = pick(P.stubborn);
      return { lines: fillLines(st, vars(ctx)), replies: st.some(([, t]) => t.includes("فولو")) ? [follow(ctx)] : undefined };
    },
    /** 5 quick taps: he spills the tea, she gets angry (once per visit), then just shocked lines */
    rapid(ctx: Ctx): Play {
      pokes++;
      if (!spilled) {
        spilled = true;
        sulkUntil = ctx.now.getTime() + 4000;
        return { lines: fillLines(pick(P.spill), vars(ctx)), effect: "spill", replies: [sorry] };
      }
      return { lines: fillLines(pick(P.rapid), vars(ctx)) };
    },
    longpress(ctx: Ctx): Play {
      return { lines: fillLines(pick(P.longpress), vars(ctx)) };
    },
    /** "آسف 🙏" makes her forgive you right away */
    sorry(ctx: Ctx): Play | null {
      if (ctx.now.getTime() >= sulkUntil && madeUp) return null;
      sulkUntil = 0;
      madeUp = true;
      return { lines: fillLines(pick(P.makeUp), vars(ctx)), replies: tryTool(ctx) };
    },
  };
}

/** Greeting for the home page: time of day, coming back, or left a tool without trying. */
export function greetingFor(ctx: Ctx, leftEmpty: boolean, pick = picker()): Line[] {
  const g = hostLines.greet;
  const h = ctx.now.getHours();
  const cups = Object.values(ctx.runs).reduce((a, b) => a + b, 0);
  const time = `${h % 12 || 12}:${String(ctx.now.getMinutes()).padStart(2, "0")}`;
  const vars = { time, cups };
  if (leftEmpty) return fillLines(pick(g.leftEmpty), vars);
  if (h < 5) return fillLines(pick(g.night), vars);
  if (ctx.visits > 0 && cups > 0) return fillLines(pick(g.back.filter((d) => cups > 1 || !d.some(([, t]) => t.includes("{cups}")))), vars);
  if (ctx.visits > 0) return fillLines(pick(g.back.filter((d) => !d.some(([, t]) => t.includes("{cups}")))), vars);
  if (h < 12) return fillLines(pick(g.morning), vars);
  if (h < 17) return fillLines(pick(g.day), vars);
  return fillLines(pick(g.evening), vars);
}

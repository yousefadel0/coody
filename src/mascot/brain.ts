// ==========================================================
// The tea glass's "brain".
// UI sends events (poke, rapid taps, long press, idle, a quick-reply tap) plus context about the person
// (visits, tools used, time of day). The brain answers with a Reply: what to say, which mood, which
// quick-reply buttons to show, and side effects.
//
// Today it's a hand-written script (scriptBrain). Tomorrow a chatbot can implement the same `Brain`
// interface (respond() may return a Promise) and the UI won't change.
// ==========================================================
import { ar, t } from "../strings/ar";
import type { Mood } from "../components/Mascot";

export type Action = { kind: "scroll-tools" } | { kind: "open-tool"; id: string } | { kind: "follow" } | { kind: "dismiss" };

export type MascotEvent =
  | { type: "poke" }
  | { type: "rapid" } // several taps in a burst
  | { type: "longpress" }
  | { type: "idle" } // been here a while without doing anything
  | { type: "reply"; action: Action }; // tapped a quick-reply button

export interface QuickReply {
  label: string;
  action: Action;
}

export interface Reply {
  text: string;
  mood: Mood;
  replies?: QuickReply[];
  effect?: "confetti";
  /** how long the bubble stays (ms) */
  holdMs?: number;
  /** ignore pokes for this long (ms): the glass is upset */
  sulkMs?: number;
}

export interface ToolInfo {
  id: string;
  title: string;
  episode?: number;
}

export interface MascotContext {
  where: "home" | "tool";
  now: Date;
  visits: number; // before this one
  pokesBefore: number; // pokes in earlier visits
  runs: Record<string, number>;
  lastTool?: string;
  tools: ToolInfo[]; // tools that are ready to use
}

export interface Brain {
  respond(e: MascotEvent, ctx: MascotContext): Reply | null | Promise<Reply | null>;
}

/** Which tool to recommend: one they haven't tried (newest episode first), else the one they use most. */
export function recommend(ctx: MascotContext): ToolInfo | undefined {
  const byNewest = [...ctx.tools].sort((a, b) => (b.episode ?? 0) - (a.episode ?? 0));
  const untried = byNewest.filter((tl) => !ctx.runs[tl.id] && tl.id !== ctx.lastTool);
  if (untried.length) return untried[0];
  const fav = Object.entries(ctx.runs).sort((a, b) => b[1] - a[1])[0]?.[0];
  return byNewest.find((tl) => tl.id === fav) ?? byNewest[0];
}

/** Pick from a list without repeating the previous pick. */
function picker(rand: () => number) {
  const last = new Map<readonly string[], number>();
  return (list: readonly string[]) => {
    if (list.length === 1) return list[0];
    let i = Math.floor(rand() * list.length);
    if (i === last.get(list)) i = (i + 1) % list.length;
    last.set(list, i);
    return list[i];
  };
}

/**
 * The scripted personality. Escalates with how much you poke it in this visit:
 *  1 hello → 2-3 playful → 4-5 suspicious → 6 points you to a tool → 7-8 annoyed → 9 dizzy
 *  → 10 sulks (ignores you for a few seconds) → makes up and recommends a tool → stubborn banter,
 *  asks you to follow, and a confetti trophy at 15.
 */
export function createScriptBrain(rand: () => number = Math.random): Brain & { readonly pokes: number } {
  const s = ar.mascot.script;
  const r = ar.mascot.replies;
  const pick = picker(rand);
  let pokes = 0;
  let sulkUntil = 0;
  let sulked = false;
  let madeUp = false;
  let trophy = false;
  let idleShown = false;

  const toolReply = (tool?: ToolInfo): QuickReply[] => (tool ? [{ label: t(r.tryTool, { tool: tool.title }), action: { kind: "open-tool", id: tool.id } }] : []);
  const showTools: QuickReply = { label: r.showTools, action: { kind: "scroll-tools" } };
  const follow: QuickReply = { label: t(r.follow, { handle: ar.brand.handle }), action: { kind: "follow" } };
  const sorry: QuickReply = { label: r.sorry, action: { kind: "dismiss" } };

  function suggestion(ctx: MascotContext): Reply {
    const tool = recommend(ctx);
    const last = ctx.tools.find((tl) => tl.id === ctx.lastTool);
    const text = tool && last && last.id !== tool.id ? t(s.suggestBack, { last: last.title, tool: tool.title }) : t(s.suggest, { tool: tool?.title ?? "" });
    return { text, mood: "idea", replies: toolReply(tool), holdMs: 6000 };
  }

  return {
    get pokes() {
      return pokes;
    },
    respond(e, ctx) {
      const nowMs = ctx.now.getTime();

      if (e.type === "reply") {
        // "آسف 🙏" while it's upset: it forgives you on the spot
        if (e.action.kind === "dismiss" && nowMs < sulkUntil) {
          sulkUntil = 0;
          madeUp = true;
          const tool = recommend(ctx);
          return { text: t(s.makeUp, { tool: tool?.title ?? "" }), mood: "success", replies: toolReply(tool), holdMs: 6000 };
        }
        return null; // other actions are performed by the UI
      }

      if (e.type === "idle") {
        if (idleShown || pokes > 0 || ctx.where !== "home") return null;
        idleShown = true;
        return { text: s.idle, mood: "idea", replies: [showTools], holdMs: 6000 };
      }

      // upset: no escalation, just grumbles
      // (keeps the "sorry" button around, and stays turned away until the sulk is over)
      if (nowMs < sulkUntil) return { text: pick(s.sulking), mood: "sulk", replies: [sorry], holdMs: Math.max(1200, sulkUntil - nowMs) };

      if (e.type === "longpress") return { text: pick(s.longpress), mood: "shocked", holdMs: 2600 };

      pokes++;
      if (e.type === "rapid") return { text: pick(s.rapid), mood: "shocked", holdMs: 2400 };

      if (ctx.where === "tool") return { text: pick(s.inTool), mood: pokes % 2 ? "idle" : "idea", holdMs: 2200 };

      if (sulked && !madeUp) {
        madeUp = true;
        const tool = recommend(ctx);
        return { text: t(s.makeUp, { tool: tool?.title ?? "" }), mood: "success", replies: toolReply(tool), holdMs: 6000 };
      }

      if (pokes === 1) {
        if (ctx.pokesBefore >= 20) return { text: pick(s.returning), mood: "success", holdMs: 2600 };
        return { text: pick(s.first), mood: "idle", holdMs: 2200 };
      }
      if (pokes <= 3) return { text: pick(s.playful), mood: pokes === 2 ? "shocked" : "success", holdMs: 2400 };
      if (pokes <= 5) return { text: pick(s.suspicious), mood: "thinking", holdMs: 2600 };
      if (pokes === 6) {
        const tool = recommend(ctx);
        return { text: s.redirect, mood: "idea", replies: [showTools, ...toolReply(tool)], holdMs: 7000 };
      }
      if (pokes <= 8) return { text: pick(s.annoyed), mood: "shocked", replies: [{ label: r.okOk, action: { kind: "scroll-tools" } }], holdMs: 4000 };
      if (pokes === 9) return { text: pick(s.dizzy), mood: "error", holdMs: 2600 };
      if (pokes === 10 && !sulked) {
        sulked = true;
        sulkUntil = nowMs + 5000;
        const h = ctx.now.getHours();
        const time = `${h % 12 || 12}:${String(ctx.now.getMinutes()).padStart(2, "0")}`;
        return { text: h < 5 ? t(s.sulkNight, { time }) : s.sulk, mood: "sulk", replies: [sorry], holdMs: 5000, sulkMs: 5000 };
      }
      if (pokes >= 15 && !trophy) {
        trophy = true;
        return { text: s.trophy, mood: "success", effect: "confetti", replies: [follow], holdMs: 5000 };
      }
      if (pokes % 4 === 0) return { text: s.followPitch, mood: "idea", replies: [follow], holdMs: 5000 };
      if (pokes % 5 === 0) return suggestion(ctx);
      return { text: pick(s.stubborn), mood: pokes % 2 ? "thinking" : "success", holdMs: 2600 };
    },
  };
}

// The duo's live state: who's talking, their shared mood, playback of dialogues, the ambient banter
// between them, reactions to what the user does, and the "quiet" / sound settings.
import { useEffect, useState } from "preact/hooks";
import { hostLines, type DuoMood, type Dialogue, type Line, type Who } from "../strings/host-lines.ar";
import { createPokeBrain, fillLines, greetingFor, picker, type Action, type Ctx, type Play, type QuickReply } from "./script";
import { countVisit, readMemory } from "../lib/memory";
import { TOOLS, toolRoute } from "../tools";
import { navigate } from "../lib/router";
import { confetti, vibrate } from "../lib/fx";
import { track } from "../lib/analytics";
import { prefersReducedMotion } from "../lib/env";
import { prefetchHost } from "../characters";
import { pop, sip } from "./sound";

export interface Bubble {
  id: number;
  who: Who;
  text: string;
  replies?: QuickReply[];
}
export interface DuoState {
  mood: DuoMood;
  restMood: DuoMood;
  bubble: Bubble | null;
  quiet: boolean;
  sound: boolean;
  /** inline stages on screen (hero, picker, result…): the corner duo hides while any is visible */
  stagesInView: number;
  spill: number; // bumps to replay the spill effect
}

const QUIET_KEY = "coody.duo.quiet";
const SOUND_KEY = "coody.duo.sound";
const IG_URL = "https://www.instagram.com/c0ody/";

const ls = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};

let state: DuoState = { mood: "idle", restMood: "idle", bubble: null, quiet: ls(QUIET_KEY) === "1", sound: ls(SOUND_KEY) === "1", stagesInView: 0, spill: 0 };
const listeners = new Set<(s: DuoState) => void>();
const set = (p: Partial<DuoState>) => {
  state = { ...state, ...p };
  listeners.forEach((l) => l(state));
};

export function useDuo(): DuoState {
  const [s, setS] = useState(state);
  useEffect(() => {
    listeners.add(setS);
    setS(state);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}

/* ---------------------------- playback ---------------------------- */
let seq = 0;
let bubbleId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSpoke = 0;
let playing = false;
const pick = picker();
const brain = createPokeBrain();

const readTime = (t: string) => Math.min(4200, Math.max(1600, 900 + t.length * 55));

function play(p: Play | readonly Line[] | null, opts: { force?: boolean } = {}) {
  if (!p) return;
  const isLines = (x: Play | readonly Line[]): x is readonly Line[] => Array.isArray(x);
  const lines = isLines(p) ? p : p.lines;
  const replies = isLines(p) ? undefined : p.replies;
  if (state.quiet && !opts.force) return;
  if (!isLines(p) && p.effect === "confetti") confetti(60);
  if (!isLines(p) && p.effect === "spill") {
    set({ spill: state.spill + 1 });
    vibrate([30, 40, 60]);
  }
  clearTimeout(timer);
  playing = true;
  const id = ++seq;
  const step = (i: number) => {
    if (id !== seq) return;
    if (i >= lines.length) {
      timer = setTimeout(() => {
        if (id !== seq) return;
        playing = false;
        set({ bubble: null, mood: state.restMood });
      }, replies?.length ? 5500 : 300);
      return;
    }
    const [who, text, mood] = lines[i];
    const last = i === lines.length - 1;
    set({ bubble: { id: ++bubbleId, who, text, replies: last ? replies : undefined }, mood: mood ?? state.restMood });
    lastSpoke = Date.now();
    if (state.sound) pop();
    timer = setTimeout(() => step(i + 1), readTime(text) + (last ? 600 : 0));
  };
  step(0);
}

function ctx(): Ctx {
  const before = countVisit();
  const now = readMemory();
  return {
    now: new Date(),
    visits: before.visits,
    pokesBefore: before.pokes,
    runs: now.runs,
    lastTool: now.lastTool,
    tools: TOOLS.filter((t) => t.status === "ready").map((t) => ({ id: t.id, title: t.titleAr, episode: t.episode })),
    handle: "@c0ody",
  };
}

/* ---------------------------- ambient banter ---------------------------- */
let lastActivity = Date.now();
let banterTimer: ReturnType<typeof setInterval> | undefined;
function startBanter() {
  if (banterTimer) return;
  const mark = () => (lastActivity = Date.now());
  ["pointerdown", "keydown", "scroll"].forEach((e) => addEventListener(e, mark, { passive: true }));
  banterTimer = setInterval(() => {
    const quietFor = Date.now() - Math.max(lastSpoke, lastActivity);
    const onTool = location.pathname.startsWith("/t/");
    // home: they chat every ~25 s of calm; inside a tool: at most once every ~40 s, never while busy
    if (document.hidden || state.quiet || playing || state.restMood === "work") return;
    if (quietFor < (onTool ? 40_000 : 25_000)) return;
    play(pick(hostLines.banter));
  }, 5000);
}

/* ---------------------------- public API ---------------------------- */
let workLoop: ReturnType<typeof setInterval> | undefined;
let rapidTaps: number[] = [];
let pressTimer: ReturnType<typeof setTimeout> | undefined;
let pressed = false;

export const duo = {
  start() {
    startBanter();
    prefetchHost("pointing", "laughing", "wink", "amazed", "sipping", "thinking", "shocked", "bored-grumpy");
  },
  play,
  /** one line from one of them (tool coaching, quick reactions) */
  say(who: Who, text: string, mood?: DuoMood) {
    play([[who, text, mood]] as Line[]);
  },
  dialogue(d: Dialogue | readonly Dialogue[], vars: Record<string, string | number> = {}) {
    const one = (Array.isArray(d[0]?.[0]) ? pick(d as readonly Dialogue[]) : d) as Dialogue;
    play(fillLines(one, vars));
  },
  setRest(mood: DuoMood) {
    set({ restMood: mood, mood: playing ? state.mood : mood });
  },
  greet(leftEmpty: boolean) {
    const c = ctx();
    play(greetingFor(c, leftEmpty, pick));
  },
  arrival(toolTitle: string) {
    play(fillLines(pick(hostLines.arrival), { tool: toolTitle }));
  },
  newest() {
    if (lastSpoke && Date.now() - lastSpoke < 2500) return;
    play(fillLines(pick(hostLines.greet.newest), {}));
  },
  toolIntro(id: string) {
    const d = hostLines.tool.intro[id] ?? hostLines.tool.intro.default;
    play(fillLines(pick(d), {}));
  },
  picked(n: number) {
    dispatchEvent(new Event("coody:activity"));
    play(fillLines(pick(n > 25 ? hostLines.tool.picked.many : hostLines.tool.picked.few), { n }), { force: true });
  },
  /** busy: he thinks hard, the glass sweats, funny lines rotate every ~1.6 s */
  working(on: boolean) {
    clearInterval(workLoop);
    if (on) dispatchEvent(new Event("coody:activity"));
    if (!on) return set({ restMood: "idle" });
    set({ restMood: "work", mood: "work" });
    const tick = () => play(pick(hostLines.tool.working), { force: true });
    tick();
    workLoop = setInterval(tick, 1700);
  },
  success(tool: string, vars: Record<string, string | number> = {}) {
    clearInterval(workLoop);
    set({ restMood: "sip" });
    const d = hostLines.tool.success[tool] ?? hostLines.tool.success.default;
    play(fillLines(pick(d), vars), { force: true });
    if (state.sound) setTimeout(sip, 400);
  },
  error() {
    clearInterval(workLoop);
    set({ restMood: "idle" });
    play(pick(hostLines.tool.error), { force: true });
  },
  dismiss() {
    clearTimeout(timer);
    seq++;
    playing = false;
    set({ bubble: null, mood: state.restMood });
  },
  setQuiet(q: boolean) {
    try {
      localStorage.setItem(QUIET_KEY, q ? "1" : "0");
    } catch {
      /* */
    }
    if (q) duo.dismiss();
    set({ quiet: q });
  },
  setSound(on: boolean) {
    try {
      localStorage.setItem(SOUND_KEY, on ? "1" : "0");
    } catch {
      /* */
    }
    set({ sound: on });
    if (on) pop();
  },
  stage(delta: 1 | -1) {
    set({ stagesInView: Math.max(0, state.stagesInView + delta) });
  },

  /* ---- touching them ---- */
  poke(where: "home" | "tool") {
    if (pressed) {
      pressed = false;
      return;
    }
    vibrate(10);
    const now = Date.now();
    rapidTaps = [...rapidTaps.filter((t) => now - t < 1500), now];
    if (rapidTaps.length >= 5) {
      rapidTaps = [];
      return play(brain.rapid(ctx()), { force: true });
    }
    play(brain.poke(ctx(), where), { force: true });
  },
  pressStart() {
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => {
      pressed = true;
      vibrate([20, 40, 20]);
      play(brain.longpress(ctx()), { force: true });
    }, 650);
  },
  pressEnd() {
    clearTimeout(pressTimer);
  },
  reply(r: QuickReply) {
    track("mascot_action", { action: r.action.kind });
    vibrate(8);
    if (r.action.kind === "dismiss") {
      const answer = brain.sorry(ctx());
      return answer ? play(answer, { force: true }) : duo.dismiss();
    }
    perform(r.action);
  },
};

function perform(a: Action) {
  duo.dismiss();
  if (a.kind === "scroll-tools") document.getElementById("tools")?.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "start" });
  else if (a.kind === "open-tool") navigate(toolRoute(a.id));
  else if (a.kind === "follow") window.open(IG_URL, "_blank", "noopener");
}

// Connects the brain to a mascot on screen: reads gestures (tap, rapid taps, long press),
// builds the context (what we know about this person, stored on their phone only), shows replies,
// and performs quick-reply actions.
import { useEffect, useRef, useState } from "preact/hooks";
import { createScriptBrain, type Action, type Brain, type MascotContext, type MascotEvent, type QuickReply, type Reply } from "./brain";
import { countVisit, readMemory, writeMemory } from "../lib/memory";
import { TOOLS, toolRoute } from "../tools";
import { navigate } from "../lib/router";
import { confetti, vibrate } from "../lib/fx";
import { track } from "../lib/analytics";
import type { Mood } from "../components/Mascot";

const IG_URL = "https://www.instagram.com/c0ody/";
const LONG_PRESS_MS = 650;
const RAPID_WINDOW_MS = 1500;
const RAPID_TAPS = 4;

// one personality per page load, shared by every mascot on screen
let shared: Brain | null = null;
const getBrain = () => (shared ??= createScriptBrain());

function context(where: MascotContext["where"]): MascotContext {
  const before = countVisit();
  const now = readMemory();
  return {
    where,
    now: new Date(),
    visits: before.visits,
    pokesBefore: before.pokes,
    runs: now.runs,
    lastTool: now.lastTool,
    tools: TOOLS.filter((t) => t.status === "ready").map((t) => ({ id: t.id, title: t.titleAr, episode: t.episode })),
  };
}

export interface MascotView {
  reply: Reply | null;
  /** changes every reply, so the bubble re-pops */
  replyKey: number;
  mood: Mood;
  onPoke: () => void;
  gestures: {
    onPointerDown: (e: PointerEvent) => void;
    onPointerUp: () => void;
    onPointerLeave: () => void;
    onContextMenu: (e: Event) => void;
  };
  onReply: (r: QuickReply) => void;
  /** say something from outside the brain (greetings, tool coaching) */
  say: (text: string, mood?: Mood, holdMs?: number, replies?: QuickReply[]) => void;
}

export function useMascot({ where, restMood = "idle", idleMs }: { where: MascotContext["where"]; restMood?: Mood; idleMs?: number }): MascotView {
  const [reply, setReply] = useState<Reply | null>(null);
  const [replyKey, setKey] = useState(0);
  const hide = useRef<ReturnType<typeof setTimeout>>();
  const press = useRef<ReturnType<typeof setTimeout>>();
  const pressed = useRef(false);
  const taps = useRef<number[]>([]);
  const rapidAt = useRef(0);

  const show = (r: Reply | null) => {
    if (!r) return;
    clearTimeout(hide.current);
    setReply(r);
    setKey((k) => k + 1);
    if (r.effect === "confetti") confetti(60);
    hide.current = setTimeout(() => setReply(null), r.holdMs ?? 2600);
  };

  const send = async (e: MascotEvent) => show(await getBrain().respond(e, context(where)));

  const perform = (a: Action) => {
    if (a.kind === "scroll-tools") {
      setReply(null);
      document.getElementById("tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else if (a.kind === "open-tool") navigate(toolRoute(a.id));
    else if (a.kind === "follow") window.open(IG_URL, "_blank", "noopener");
    else if (a.kind === "dismiss") setReply(null);
  };

  // nudge on the home page if nobody scrolls or taps for a while
  useEffect(() => {
    if (!idleMs) return;
    let timer = setTimeout(() => send({ type: "idle" }), idleMs);
    const cancel = () => clearTimeout(timer);
    addEventListener("scroll", cancel, { once: true, passive: true });
    return () => {
      cancel();
      removeEventListener("scroll", cancel);
    };
  }, [idleMs]);

  useEffect(() => () => [hide.current, press.current].forEach(clearTimeout), []);

  return {
    reply,
    replyKey,
    mood: reply?.mood ?? restMood,
    say: (text, mood = "idle", holdMs = 4000, replies) => show({ text, mood, holdMs, replies }),
    onPoke() {
      if (pressed.current) {
        pressed.current = false; // that was a long press, not a tap
        return;
      }
      vibrate(10);
      writeMemory((m) => m.pokes++);
      const now = Date.now();
      taps.current = [...taps.current.filter((t) => now - t < RAPID_WINDOW_MS), now];
      if (taps.current.length >= RAPID_TAPS && now - rapidAt.current > 3000) {
        rapidAt.current = now;
        return void send({ type: "rapid" });
      }
      send({ type: "poke" });
    },
    gestures: {
      onPointerDown() {
        clearTimeout(press.current);
        press.current = setTimeout(() => {
          pressed.current = true;
          vibrate([20, 40, 20]);
          send({ type: "longpress" });
        }, LONG_PRESS_MS);
      },
      onPointerUp: () => clearTimeout(press.current),
      onPointerLeave: () => clearTimeout(press.current),
      onContextMenu: (e) => e.preventDefault(), // long press on phones opens "save image" otherwise
    },
    async onReply(r) {
      track("mascot_action", { action: r.action.kind, where });
      vibrate(8);
      const answer = await getBrain().respond({ type: "reply", action: r.action }, context(where));
      if (answer) show(answer);
      else perform(r.action);
    },
  };
}

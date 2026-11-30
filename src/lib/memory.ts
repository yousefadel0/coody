import { recordUse } from "../plus/state";
import { ar } from "../strings/ar";

// What Coody remembers about you, stored ONLY on your phone (localStorage). Nothing is sent anywhere.
// Used to greet you back, remember your last tool, and count how much time you saved.

export interface Memory {
  visits: number;
  firstSeen: number;
  lastSeen: number;
  lastTool?: string;
  runs: Record<string, number>; // successful runs per tool
  items: number; // files handled in total
  pokes: number; // times the tea glass was poked (yes, really)
}

const KEY = "coody.memory.v1";
const blank = (): Memory => ({ visits: 0, firstSeen: Date.now(), lastSeen: 0, runs: {}, items: 0, pokes: 0 });

export function readMemory(): Memory {
  try {
    return { ...blank(), ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return blank();
  }
}

export function writeMemory(update: (m: Memory) => void): Memory {
  const m = readMemory();
  update(m);
  try {
    localStorage.setItem(KEY, JSON.stringify(m));
  } catch {
    /* private mode: just forget */
  }
  return m;
}

/** Called once per page load. Returns the memory as it was BEFORE this visit. */
let visitCounted = false;
let before: Memory | null = null;
export function countVisit(): Memory {
  if (!visitCounted) {
    before = readMemory();
    writeMemory((m) => {
      m.visits++;
      m.lastSeen = Date.now();
    });
    visitCounted = true;
  }
  return before!;
}

export function rememberRun(tool: string, items: number) {
  // counts toward the weekly free uses (kept on this phone), and tells the duo
  recordUse(tool);
  dispatchEvent(new CustomEvent("coody:used", { detail: tool }));
  writeMemory((m) => {
    m.runs[tool] = (m.runs[tool] || 0) + 1;
    m.items += items;
    m.lastTool = tool;
  });
}

export const totalRuns = (m: Memory) => Object.values(m.runs).reduce((a, b) => a + b, 0);

/** Time-of-day + "welcome back" greeting. Wording lives in strings/ar.ts (mascot.greet). */
export function greeting(m: Memory, now = new Date()): string {
  const g = ar.mascot.greet;
  const h = now.getHours();
  const back = m.visits > 0;
  if (h < 5) return back ? g.nightBack : g.night;
  if (h < 12) return back ? g.morningBack : g.morning;
  if (h < 17) return back ? g.dayBack : g.day;
  return back ? g.eveningBack : g.evening;
}

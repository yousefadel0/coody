// What Plus looks like on the SUBSCRIBER's phone: their device code, their code, their weekly usage.
// All in localStorage on their phone; nothing is sent anywhere.
import { useEffect, useState } from "preact/hooks";
import { PLUS } from "./config";
import { extractCode, newDeviceCode, verifyCode, type PlusPayload } from "./codes";

const DEVICE_KEY = "coody.device";
const CODE_KEY = "coody.plus";
const USAGE_KEY = "coody.usage.v1";
const WEEK = 7 * 86_400_000;

const get = (k: string) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const put = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* private mode */
  }
};

export function deviceCode(): string {
  let d = get(DEVICE_KEY);
  if (!d) {
    d = newDeviceCode();
    put(DEVICE_KEY, d);
  }
  return d;
}

/* ---------------- subscription status (verified once, cached) ---------------- */
export interface PlusStatus {
  active: boolean;
  until?: number;
  daysLeft?: number;
}
let status: PlusStatus = { active: false };
const listeners = new Set<(s: PlusStatus) => void>();
const emit = () => listeners.forEach((l) => l(status));

/** The latest time this phone has ever shown. Turning the clock back doesn't bring an expired code back. */
const SEEN_KEY = "coody.seen";
function trustedNow(): number {
  const t = Math.max(Date.now(), Number(get(SEEN_KEY)) || 0);
  put(SEEN_KEY, String(t));
  return t;
}

async function refresh() {
  const code = get(CODE_KEY);
  if (!code) {
    status = { active: false };
    return emit();
  }
  const now = trustedNow();
  const r = await verifyCode(code, deviceCode(), now);
  status = r.ok ? { active: true, until: r.payload.e, daysLeft: Math.ceil((r.payload.e - now) / 86_400_000) } : { active: false, until: undefined };
  emit();
}
refresh();

export const isPlus = () => status.active;
export const plusStatus = () => status;
export function usePlus(): PlusStatus {
  const [s, setS] = useState(status);
  useEffect(() => {
    listeners.add(setS);
    setS(status);
    return () => void listeners.delete(setS);
  }, []);
  return s;
}

/** Activate from a link, a pasted message, or the bare code. */
export async function activate(text: string): Promise<{ ok: true; payload: PlusPayload } | { ok: false; reason: "bad" | "device" | "expired" }> {
  const code = extractCode(text);
  if (!code) return { ok: false, reason: "bad" };
  const r = await verifyCode(code, deviceCode(), trustedNow());
  if (r.ok) {
    put(CODE_KEY, code);
    await refresh();
  }
  return r;
}

/* ---------------- weekly free uses (guests only) ---------------- */
type Usage = Record<string, number[]>;
const readUsage = (): Usage => {
  try {
    return JSON.parse(get(USAGE_KEY) || "{}");
  } catch {
    return {};
  }
};

export function usesThisWeek(tool: string, now = Date.now()): number {
  return (readUsage()[tool] ?? []).filter((t) => now - t < WEEK).length;
}
export const isMetered = (tool: string) => PLUS.meteredTools.includes(tool);
export function freeLeft(tool: string, now = Date.now()): number {
  if (isPlus() || !isMetered(tool)) return Infinity;
  return Math.max(0, PLUS.weeklyFree - usesThisWeek(tool, now));
}
/** When a free use comes back (the oldest use this week + 7 days). */
export function nextFreeAt(tool: string, now = Date.now()): number | null {
  const list = (readUsage()[tool] ?? []).filter((t) => now - t < WEEK).sort((a, b) => a - b);
  return list.length ? list[0] + WEEK : null;
}
export function recordUse(tool: string, now = Date.now()) {
  if (!isMetered(tool)) return;
  const u = readUsage();
  u[tool] = [...(u[tool] ?? []).filter((t) => now - t < WEEK), now];
  put(USAGE_KEY, JSON.stringify(u));
}
export function usageSummary(): { tool: string; uses: number }[] {
  return PLUS.meteredTools.map((tool) => ({ tool, uses: usesThisWeek(tool) }));
}

/* ---------------- the gate: tools ask before running ---------------- */
export type GateReason = { kind: "weekly"; tool: string } | { kind: "size"; tool: string; limit: number; what: string };
const SHEET = "coody:plus";
export function openPlus(reason?: GateReason) {
  window.dispatchEvent(new CustomEvent(SHEET, { detail: reason ?? null }));
}
export const onOpenPlus = (cb: (r: GateReason | null) => void) => {
  const h = (e: Event) => cb((e as CustomEvent).detail);
  addEventListener(SHEET, h);
  return () => removeEventListener(SHEET, h);
};

/** true = go ahead. false = the Plus sheet was opened instead (with a friendly reason). */
export function gate(tool: string, size?: { n: number; limit: number; what: string }): boolean {
  if (isPlus()) return true;
  if (size && size.n > size.limit) {
    openPlus({ kind: "size", tool, limit: size.limit, what: size.what });
    return false;
  }
  if (isMetered(tool) && freeLeft(tool) <= 0) {
    openPlus({ kind: "weekly", tool });
    return false;
  }
  return true;
}

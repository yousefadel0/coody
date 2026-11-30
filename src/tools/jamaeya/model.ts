// نظّم الجمعية: pure model (unit-tested). Everything is stored on the phone only.
// A member with "سهمين" pays double each month and receives twice; the number of months = total shares.

export interface Member {
  id: string;
  name: string;
  shares: 1 | 2;
}
export interface Jamaeya {
  id: string;
  name: string;
  amount: number; // per share, per month
  start: string; // "YYYY-MM"
  members: Member[];
  order: string[]; // member id for each month (a 2-share member appears twice)
  locked: boolean;
  paid: Record<number, string[]>; // month index -> member ids who paid
  amountChanges?: { fromMonth: number; amount: number }[];
  createdAt: number;
}

export const MONTHS_AR = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const MIN_MEMBERS = 2;
export const MAX_MEMBERS = 30;

let n = 0;
export const newId = () => `${Date.now().toString(36)}${(n++).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function blank(start = thisMonth()): Jamaeya {
  return { id: newId(), name: "", amount: 0, start, members: [], order: [], locked: false, paid: {}, createdAt: Date.now() };
}

export function thisMonth(d = new Date()): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

/** Each share is one month in the cycle. */
export const slots = (j: Pick<Jamaeya, "members">) => j.members.flatMap((m) => (m.shares === 2 ? [m.id, m.id] : [m.id]));
export const totalShares = (j: Pick<Jamaeya, "members">) => j.members.reduce((a, m) => a + m.shares, 0);
export const months = (j: Pick<Jamaeya, "members">) => totalShares(j);

/** The amount in force for a given month (if it was changed mid-way). */
export function amountAt(j: Jamaeya, month: number): number {
  let a = j.amount;
  for (const c of [...(j.amountChanges ?? [])].sort((x, y) => x.fromMonth - y.fromMonth)) if (month >= c.fromMonth) a = c.amount;
  return a;
}
/** What the receiver of a month gets: every share pays that month's amount. */
export const pot = (j: Jamaeya, month: number) => amountAt(j, month) * totalShares(j);
/** What a member owes in a month. */
export const due = (j: Jamaeya, m: Member, month: number) => amountAt(j, month) * m.shares;

export function monthLabel(start: string, i: number): string {
  const [y, mo] = start.split("-").map(Number);
  const d = new Date(y, mo - 1 + i, 1);
  return `${MONTHS_AR[d.getMonth()]} ${d.getFullYear()}`;
}

/** Index of the current month in the cycle (can be < 0 before it starts, >= months after it ends). */
export function currentIndex(start: string, now = new Date()): number {
  const [y, mo] = start.split("-").map(Number);
  return (now.getFullYear() - y) * 12 + (now.getMonth() - (mo - 1));
}

/** Fisher–Yates: the draw ("القرعة"). */
export function draw(ids: string[], rand: () => number = Math.random): string[] {
  const a = ids.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const k = Math.floor(rand() * (i + 1));
    [a[i], a[k]] = [a[k], a[i]];
  }
  return a;
}

/** Keep the order valid after members/shares change (before locking). */
export function syncOrder(j: Jamaeya): string[] {
  const want = slots(j);
  const left = [...want];
  const kept: string[] = [];
  for (const id of j.order) {
    const k = left.indexOf(id);
    if (k >= 0) {
      kept.push(id);
      left.splice(k, 1);
    }
  }
  return [...kept, ...left];
}

export interface MonthStatus {
  index: number;
  receiver: Member | undefined;
  pot: number;
  collected: number;
  paid: Member[];
  unpaid: Member[];
  complete: boolean;
}

export function monthStatus(j: Jamaeya, i: number): MonthStatus {
  const ids = new Set(j.paid[i] ?? []);
  const paid = j.members.filter((m) => ids.has(m.id));
  const unpaid = j.members.filter((m) => !ids.has(m.id));
  const collected = paid.reduce((a, m) => a + due(j, m, i), 0);
  const p = pot(j, i);
  return { index: i, receiver: j.members.find((m) => m.id === j.order[i]), pot: p, collected, paid, unpaid, complete: unpaid.length === 0 && j.members.length > 0 };
}

/** Members who haven't paid for a month that already started. */
export function late(j: Jamaeya, now = new Date()): { member: Member; month: number }[] {
  const cur = Math.min(currentIndex(j.start, now), months(j) - 1);
  const out: { member: Member; month: number }[] = [];
  for (let i = 0; i <= cur; i++) for (const m of monthStatus(j, i).unpaid) out.push({ member: m, month: i });
  return out;
}

/** "قبضت بدري" for the first half of the cycle, "قبضت متأخر" for the second. */
export const timing = (j: Jamaeya, i: number): "early" | "late" => (i < months(j) / 2 ? "early" : "late");

export function validate(j: Jamaeya): string | null {
  if (!j.name.trim()) return "name";
  if (!(j.amount > 0)) return "amount";
  if (j.members.length < MIN_MEMBERS) return "members";
  if (j.members.length > MAX_MEMBERS) return "tooMany";
  return null;
}

/* ---------- move it to another phone: a link or a file (no server) ---------- */
export function encode(j: Jamaeya): string {
  const json = JSON.stringify({ v: 1, j });
  const bytes = new TextEncoder().encode(json);
  let bin = "";
  bytes.forEach((b) => (bin += String.fromCharCode(b)));
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
export function decode(s: string): Jamaeya | null {
  try {
    const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
    const json = new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
    const o = JSON.parse(json);
    const j = (o?.j ?? o) as Jamaeya;
    if (!j || !Array.isArray(j.members) || typeof j.amount !== "number" || !j.start) return null;
    return { ...j, id: newId(), paid: j.paid ?? {}, order: j.order ?? [] };
  } catch {
    return null;
  }
}

/* ---------- storage ---------- */
const KEY = "coody.jamaeya.v1";
export function loadAll(): Jamaeya[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) || "[]");
  } catch {
    return [];
  }
}
export function saveAll(list: Jamaeya[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    /* storage full / private mode */
  }
}

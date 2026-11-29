// Fair bill split: everyone pays for what they ate. Pure, unit-tested.
// Service & tax are % of each person's food (after discount); delivery & tip are split equally
// between people who ate (or by share). Rounding differences are absorbed visibly.

export interface Person {
  id: string;
  name: string;
}
export interface Item {
  id: string;
  name: string;
  price: number; // per unit
  qty: number;
  shares: string[]; // person ids who shared it
}
export interface Extras {
  servicePct: number;
  taxPct: number;
  taxOnService: boolean;
  delivery: number;
  tip: number;
  discount: number;
  discountMode: "amount" | "pct";
  byShare: boolean; // delivery & tip by share instead of equally
}
export type Rounding = 0 | 0.5 | 1;

export interface PersonTotal {
  id: string;
  name: string;
  food: number;
  discount: number;
  service: number;
  tax: number;
  delivery: number;
  tip: number;
  exact: number;
  total: number; // rounded (and adjusted if this person absorbs the rounding difference)
}
export interface Transfer {
  from: string;
  to: string;
  amount: number;
}
export interface SplitResult {
  people: PersonTotal[];
  bill: number; // what the restaurant gets
  unassigned: number; // food nobody was ticked on
  roundDiff: number;
  absorber?: string; // person id
  equalGain: { id: string; amount: number } | null;
  transfers: Transfer[];
}

export const NO_EXTRAS: Extras = { servicePct: 0, taxPct: 0, taxOnService: false, delivery: 0, tip: 0, discount: 0, discountMode: "amount", byShare: false };

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : 0));

/** "١٢٫٥" / "12,5" / "12.5" -> 12.5 */
export function parseAmount(s: string): number {
  const n = parseFloat(
    s
      .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
      .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
      .replace(/[٫,]/g, ".")
      .replace(/[^\d.]/g, ""),
  );
  return Number.isFinite(n) ? n : 0;
}

export function computeSplit(people: Person[], items: Item[], ex: Extras, rounding: Rounding = 0, payerId?: string): SplitResult {
  const ids = new Set(people.map((p) => p.id));
  const food = new Map(people.map((p) => [p.id, 0]));
  let unassigned = 0;
  for (const it of items) {
    const cost = clamp(it.price, 0, 1e9) * clamp(it.qty, 0, 1e6);
    const sharers = it.shares.filter((s) => ids.has(s));
    if (!sharers.length) {
      unassigned += cost;
      continue;
    }
    for (const s of sharers) food.set(s, food.get(s)! + cost / sharers.length);
  }
  const foodTotal = [...food.values()].reduce((a, b) => a + b, 0);
  const discTotal = ex.discountMode === "pct" ? (foodTotal * clamp(ex.discount, 0, 100)) / 100 : clamp(ex.discount, 0, foodTotal);
  const eaters = people.filter((p) => food.get(p.id)! > 0);
  const sharePool = eaters.length ? eaters : people;

  const raw: number[] = []; // unrounded, so the bill adds up to the real receipt
  const rows: PersonTotal[] = people.map((p) => {
    const f = food.get(p.id)!;
    const ratio = foodTotal > 0 ? f / foodTotal : 0;
    const discount = discTotal * ratio;
    const base = f - discount;
    const service = (base * clamp(ex.servicePct, 0, 100)) / 100;
    const tax = ((base + (ex.taxOnService ? service : 0)) * clamp(ex.taxPct, 0, 100)) / 100;
    const inPool = sharePool.some((q) => q.id === p.id);
    const split = (x: number) => (ex.byShare && foodTotal > 0 ? clamp(x, 0, 1e9) * ratio : inPool ? clamp(x, 0, 1e9) / sharePool.length : 0);
    const delivery = split(ex.delivery);
    const tip = split(ex.tip);
    const exact = base + service + tax + delivery + tip;
    raw.push(exact);
    return { id: p.id, name: p.name, food: r2(f), discount: r2(discount), service: r2(service), tax: r2(tax), delivery: r2(delivery), tip: r2(tip), exact: r2(exact), total: 0 };
  });

  const bill = r2(raw.reduce((a, b) => a + b, 0));
  rows.forEach((r, i) => (r.total = rounding ? Math.round(raw[i] / rounding) * rounding : r2(raw[i])));
  const roundDiff = r2(bill - rows.reduce((a, r) => a + r.total, 0));
  let absorber: string | undefined;
  if (roundDiff !== 0 && rows.length) {
    // whoever paid the bill absorbs it; otherwise the biggest eater
    absorber = payerId && ids.has(payerId) ? payerId : [...rows].sort((a, b) => b.exact - a.exact)[0].id;
    const a = rows.find((r) => r.id === absorber)!;
    a.total = r2(a.total + roundDiff);
  }

  const equal = people.length ? bill / people.length : 0;
  const gainer = [...rows].sort((a, b) => b.exact - a.exact)[0];
  const gain = gainer ? r2(gainer.exact - equal) : 0;

  const transfers: Transfer[] = payerId && ids.has(payerId) ? rows.filter((r) => r.id !== payerId && r.total > 0).map((r) => ({ from: r.id, to: payerId, amount: r.total })) : [];

  return { people: rows, bill, unassigned: r2(unassigned), roundDiff, absorber, equalGain: gain >= 1 ? { id: gainer.id, amount: gain } : null, transfers };
}

export const CURRENCIES = [
  { code: "EGP", sym: "ج.م" },
  { code: "SAR", sym: "ر.س" },
  { code: "AED", sym: "د.إ" },
  { code: "KWD", sym: "د.ك" },
  { code: "USD", sym: "$" },
] as const;

export const money = (n: number, sym: string) => `${(Math.round(n * 100) / 100).toLocaleString("en-US", { maximumFractionDigits: 2 })} ${sym}`;

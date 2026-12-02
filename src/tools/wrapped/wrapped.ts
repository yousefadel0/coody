// جروبك رابد: a "year in review" for a WhatsApp group. Pure (no DOM), unit-tested.
// Everything is computed on the phone from the exported chat. Nothing leaves it.
import type { Chat } from "../whatsapp/parse";

export interface Wrapped {
  year: number;
  total: number; // messages this year
  members: number; // people who wrote this year
  perDay: number;
  topWords: { word: string; count: number }[];
  laughs: number; // "هههه" / "lol" / 😂🤣
  busiestMonth: { month: number; count: number } | null; // 0-11
  owl: { name: string; count: number } | null; // most messages 00:00-04:59
  talker: { name: string; count: number; share: number } | null;
  topEmoji: { emoji: string; count: number } | null;
  media: number;
  deleted: number;
  personality: PersonalityId;
}
export type PersonalityId = "laugh" | "owl" | "dead" | "photos" | "solo" | "chaos";

const EMOJI = /\p{Extended_Pictographic}/gu;
const LAUGH_WORD = /^(?:ه{3,}|[خ]{3,}|(?:ha){2,}h?|h{3,}|lo+l|xd+)$/i;
const LAUGH_EMOJI = /[😂🤣]/gu;
// words that say nothing about a group: never the "top word"
const STOP = new Set(
  (
    "في من على عن الى إلى مع ده دي دا ان إن أن انا انت إنت انتي هو هي احنا إحنا انتو هم يا لا لأ مش مش بس كده كدا طيب " +
    "اللي الي ايه إيه ليه ازاي إزاي فين امتى إمتى مين اه آه ايوه أيوه اوك ok و ف ب ل ما او أو ولا بقى خلاص كل حاجة حاجه " +
    "عشان علشان لو هو برضه بردو يعني اني إني اني انه إنه كان كانت هيا هوا عند لما بعد قبل تاني دلوقتي النهارده بكره امبارح " +
    "the a an to is i you it and of in on for that this my me so be are was not no yes"
  ).split(" "),
);

/** Same word, written differently: أ/إ/آ → ا, ى → ي, no tatweel, no tashkeel, repeated letters squeezed. */
export function normWord(raw: string): string {
  let w = raw
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]/gu, "");
  if (LAUGH_WORD.test(w)) return "هههه";
  w = w.replace(/(.)\1{2,}/gu, "$1$1"); // "حلوووو" → "حلوو"
  return w;
}

export function computeWrapped(chat: Chat, now = new Date()): Wrapped | null {
  if (!chat.messages.length) return null;
  // the year to wrap: this year if the group talked in it, else the latest year it talked
  const years = new Set(chat.messages.map((m) => m.t.getFullYear()));
  const year = years.has(now.getFullYear()) ? now.getFullYear() : Math.max(...years);
  const msgs = chat.messages.filter((m) => m.t.getFullYear() === year);

  const words = new Map<string, number>();
  const emojis = new Map<string, number>();
  const people = new Map<string, { msgs: number; night: number }>();
  const months = new Array(12).fill(0);
  let laughs = 0,
    media = 0,
    deleted = 0,
    night = 0;
  let first = msgs[0].t,
    last = msgs[0].t;

  for (const m of msgs) {
    if (m.t < first) first = m.t;
    if (m.t > last) last = m.t;
    months[m.t.getMonth()]++;
    const p = people.get(m.who) ?? { msgs: 0, night: 0 };
    p.msgs++;
    if (m.t.getHours() < 5) (p.night++, night++);
    people.set(m.who, p);
    if (m.kind === "media") media++;
    else if (m.kind === "deleted") deleted++;
    else {
      laughs += (m.text.match(LAUGH_EMOJI) || []).length;
      for (const e of m.text.match(EMOJI) || []) emojis.set(e, (emojis.get(e) || 0) + 1);
      for (const tok of m.text.split(/\s+/)) {
        if (/^https?:|^www\./i.test(tok)) continue;
        const w = normWord(tok);
        if (w === "هههه") {
          laughs++; // laughs get their own slide, so the "top word" is the group's real catchphrase
          continue;
        }
        if (w.length < 2 || /^\d+$/.test(w) || STOP.has(w)) continue;
        words.set(w, (words.get(w) || 0) + 1);
      }
    }
  }

  const total = msgs.length;
  const days = Math.max(1, Math.round((+last - +first) / 86_400_000) + 1);
  const ranked = [...people.entries()].sort((a, b) => b[1].msgs - a[1].msgs);
  const owlE = [...people.entries()].filter(([, p]) => p.night > 0).sort((a, b) => b[1].night - a[1].night)[0];
  const bm = months.reduce((best, c, i) => (c > (best?.count ?? 0) ? { month: i, count: c } : best), null as Wrapped["busiestMonth"]);
  const topEmoji = [...emojis.entries()].sort((a, b) => b[1] - a[1])[0];
  const talker = ranked[0] ? { name: ranked[0][0], count: ranked[0][1].msgs, share: Math.round((ranked[0][1].msgs / total) * 100) } : null;
  const perDay = Math.round((total / days) * 10) / 10;

  // one label for the whole group, from its strongest trait
  let personality: PersonalityId = "chaos";
  if (perDay < 3) personality = "dead";
  else if (talker && ranked.length > 2 && talker.share >= 50) personality = "solo";
  else if (laughs / total >= 0.2) personality = "laugh";
  else if (night / total >= 0.15) personality = "owl";
  else if (media / total >= 0.3) personality = "photos";

  return {
    year,
    total,
    members: people.size,
    perDay,
    topWords: [...words.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([word, count]) => ({ word, count })),
    laughs,
    busiestMonth: bm,
    owl: owlE ? { name: owlE[0], count: owlE[1].night } : null,
    talker,
    topEmoji: topEmoji ? { emoji: topEmoji[0], count: topEmoji[1] } : null,
    media,
    deleted,
    personality,
  };
}

/* ---------------- demo: a fake group (fake names, made-up messages) for screen recordings ---------------- */
export function demoChatText(year = new Date().getFullYear()): string {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const names = ["أحمد", "منة", "كريم", "سلمى", "عمر"];
  const weight = [0.34, 0.24, 0.18, 0.14, 0.1]; // أحمد is the talker
  const lines = ["ههههههههه", "هههههه 💀", "يا عم بجد 😂", "خلاص نتقابل بكره", "مين نازل؟", "ههههه لا", "حد صاحي؟", "💀💀💀", "يا جدعان بجد", "انا جاي", "اسكت 😂", "ماشي يا عم", "طب يلا", "هههههههه انا مت", "مين اللي قال كده 💀", "<Media omitted>", "هنعمل ايه النهارده", "يا عم بجد ههههه"];
  const out: string[] = [];
  for (let i = 0; i < 4200; i++) {
    // more chat in summer (August), lots of late nights
    const month = rnd() < 0.22 ? 7 : Math.floor(rnd() * 11.99);
    const day = 1 + Math.floor(rnd() * 28);
    const hour = rnd() < 0.18 ? Math.floor(rnd() * 4) : 10 + Math.floor(rnd() * 14) - (rnd() < 0.5 ? 0 : 1);
    const r = rnd();
    let k = 0,
      acc = weight[0];
    while (r > acc && k < names.length - 1) acc += weight[++k];
    const by = names[k];
    const owlLine = by === "كريم" && rnd() < 0.5;
    const h = owlLine ? 2 + Math.floor(rnd() * 2) : Math.min(23, Math.max(0, hour));
    out.push(`${day}/${month + 1}/${year}, ${h}:${String(Math.floor(rnd() * 60)).padStart(2, "0")} - ${by}: ${pick(lines)}`);
  }
  return out.join("\n");
}

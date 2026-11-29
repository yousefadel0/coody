// WhatsApp "Export chat" parser. Handles Android & iOS, 12h/24h, DMY/MDY/YMD, Arabic locale
// (Arabic-Indic digits, ص/م, Arabic comma, invisible direction marks), multi-line messages,
// system messages (EN + AR) and media/deleted placeholders. Pure: unit-tested with fixtures.

export type MsgKind = "text" | "media" | "deleted";
export interface Msg {
  t: Date;
  who: string;
  kind: MsgKind;
  text: string;
}
export type EventKind = "added" | "joined" | "left" | "removed" | "other";
export interface SysEvent {
  t: Date;
  kind: EventKind;
  actor?: string;
  targets: string[];
}
export interface Chat {
  messages: Msg[];
  events: SysEvent[];
  order: "DMY" | "MDY" | "YMD";
}

const MARKS = /[‎‏‪-‮⁦-⁩﻿؜]/g;

/** Digits to 0-9, Arabic comma to ",", odd spaces to " ", direction marks removed. */
export function clean(s: string): string {
  return s
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/،/g, ",")
    .replace(/[    ]/g, " ")
    .replace(MARKS, "");
}

/** Contact names: drop the "~ " WhatsApp adds for non-contacts, marks and extra spaces. */
export const cleanName = (n: string) => clean(n).replace(/^~\s*/, "").replace(/\s+/g, " ").trim();

const DATE = String.raw`(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4})`;
const TIME = String.raw`(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s?[Mm]\.?|ص|م)?`;
const IOS = new RegExp(String.raw`^\[${DATE},?\s+${TIME}\]\s*(.*)$`);
const ANDROID = new RegExp(String.raw`^${DATE},?\s+${TIME}\s*[-–—]\s+(.*)$`);

const MEDIA =
  /^(?:<\s*media omitted\s*>|<?\s*(?:image|video|audio|sticker|gif|document|contact card|voice message|photo)\s+omitted\s*>?|.*\s(?:image|video|audio|sticker|gif|document)\s+omitted|.*<attached:[^>]*>|<?\s*تم استبعاد الوسائط\s*>?|<?\s*الوسائط محذوفة\s*>?|(?:الصورة|الفيديو|الصوت|الملصق|المستند|صورة|فيديو|ملصق|صوت|مستند|الرسالة الصوتية|صورة متحركة)\s+(?:محذوفة|محذوف|مستبعدة|مستبعد|تم استبعادها|تم استبعاده))$/i;
const DELETED = /^(?:this message was deleted|you deleted this message|تم حذف هذه الرسالة|لقد حذفت هذه الرسالة|حذفت هذه الرسالة)\.?$/i;
const EDITED = /\s*<(?:this message was edited|تم تعديل هذه الرسالة)>\s*$/i;

const YOU = /^(?:you|أنت|انت|إنت)$/i;
const SPLIT_MULTI = (s: string) => {
  const parts = s.split(/\s*,\s*/);
  if (parts.length > 1) {
    const last = parts.pop()!;
    parts.push(...last.split(/\s+and\s+|\s+و(?=\S)/));
  } else if (/\s+and\s+/.test(s)) return s.split(/\s+and\s+/).map(cleanName).filter(Boolean);
  return parts.map(cleanName).filter(Boolean);
};

const SYSTEM: [RegExp, (m: RegExpMatchArray) => Omit<SysEvent, "t">][] = [
  [/^(.+?) added (.+)$/i, (m) => ({ kind: "added", actor: m[1], targets: SPLIT_MULTI(m[2]) })],
  [/^(.+?) joined using (?:this group's|a group|an|the group's) (?:invite )?link/i, (m) => ({ kind: "joined", actor: m[1], targets: [] })],
  [/^(.+?) joined (?:from the community|via invite link)/i, (m) => ({ kind: "joined", actor: m[1], targets: [] })],
  [/^(.+?) removed (.+)$/i, (m) => ({ kind: "removed", actor: m[1], targets: SPLIT_MULTI(m[2]) })],
  [/^(.+?) left$/i, (m) => ({ kind: "left", actor: m[1], targets: [] })],
  [/^(?:قام|قامت) (.+?) بإضافة (.+)$/, (m) => ({ kind: "added", actor: m[1], targets: SPLIT_MULTI(m[2]) })],
  [/^(.+?) (?:أضاف|أضافت|اضاف|اضافت) (.+)$/, (m) => ({ kind: "added", actor: m[1], targets: SPLIT_MULTI(m[2]) })],
  [/^(?:تمت|تم) إضافة (.+)$/, (m) => ({ kind: "added", targets: SPLIT_MULTI(m[1]) })],
  [/^(.+?) (?:انضم|انضمت) (?:باستخدام|من خلال|عبر|عن طريق) (?:رابط|ارتباط)/, (m) => ({ kind: "joined", actor: m[1], targets: [] })],
  [/^(?:قام|قامت) (.+?) بإزالة (.+)$/, (m) => ({ kind: "removed", actor: m[1], targets: SPLIT_MULTI(m[2]) })],
  [/^(.+?) (?:أزال|أزالت|ازال|ازالت) (.+)$/, (m) => ({ kind: "removed", actor: m[1], targets: SPLIT_MULTI(m[2]) })],
  [/^(.+?) (?:غادر|غادرت)$/, (m) => ({ kind: "left", actor: m[1], targets: [] })],
  [/^(?:غادر|غادرت) (.+)$/, (m) => ({ kind: "left", actor: m[1], targets: [] })],
  [/^(.+?) (?:changed|created|deleted|turned|pinned|reset|started|ended|updated)\s/i, (m) => ({ kind: "other", actor: m[1], targets: [] })],
  [/^(.+?) (?:غيّر|غير|غيّرت|غيرت|أنشأ|أنشأت|انشأ|حذف|ثبّت|ثبت|بدأ|بدأت)\s/, (m) => ({ kind: "other", actor: m[1], targets: [] })],
  [/end-to-end encrypted|مشفرة تمامًا|مشفرة تماما|طرفين|security code|رمز الأمان/i, () => ({ kind: "other", targets: [] })],
];

export function parseSystem(body: string): Omit<SysEvent, "t"> | null {
  const b = clean(body).trim();
  for (const [re, make] of SYSTEM) {
    const m = b.match(re);
    if (m) {
      const ev = make(m);
      const actor = ev.actor ? cleanName(ev.actor) : undefined;
      return { ...ev, actor: actor && !YOU.test(actor) ? actor : undefined, targets: ev.targets.filter((n) => !YOU.test(n)) };
    }
  }
  return null;
}

interface RawEntry {
  a: number;
  b: number;
  c: number;
  h: number;
  mi: number;
  s: number;
  ampm?: string;
  rest: string;
  lrm: boolean; // iOS marks system/media lines with an invisible LRM after "Name: "
}

export function parseChat(text: string): Chat {
  const raw: RawEntry[] = [];
  for (const line of text.replace(/\r\n?/g, "\n").split("\n")) {
    const c = clean(line);
    const m = c.match(IOS) || c.match(ANDROID);
    if (m) {
      raw.push({ a: +m[1], b: +m[2], c: +m[3], h: +m[4], mi: +m[5], s: +(m[6] || 0), ampm: m[7], rest: m[8], lrm: /:\s?‎/.test(line) });
    } else if (raw.length && line.trim() !== "") {
      raw[raw.length - 1].rest += "\n" + c; // multi-line message
    }
  }

  // day/month order: any first part > 12 means day-first; any second part > 12 means month-first
  let order: Chat["order"] = "DMY";
  if (raw.some((r) => r.a > 31)) order = "YMD";
  else if (raw.some((r) => r.a > 12)) order = "DMY";
  else if (raw.some((r) => r.b > 12)) order = "MDY";
  else if (raw.some((r) => r.ampm && /[ap]/i.test(r.ampm) && r.c < 100)) order = "MDY"; // US Android style default

  const messages: Msg[] = [];
  const events: SysEvent[] = [];
  for (const r of raw) {
    let [d, mo, y] = order === "DMY" ? [r.a, r.b, r.c] : order === "MDY" ? [r.b, r.a, r.c] : [r.c, r.b, r.a];
    if (y < 100) y += 2000;
    let h = r.h;
    if (r.ampm) {
      const pm = /^p/i.test(r.ampm) || r.ampm === "م";
      if (pm && h < 12) h += 12;
      if (!pm && h === 12) h = 0;
    }
    const t = new Date(y, mo - 1, d, h, r.mi, r.s);
    if (isNaN(+t)) continue;

    const idx = r.rest.indexOf(": ");
    const sender = idx > 0 && idx <= 80 ? cleanName(r.rest.slice(0, idx)) : null;
    const body = sender ? r.rest.slice(idx + 2) : r.rest;

    // system lines: Android has no "Name:", iOS uses "Group: ‎X added Y",
    // and a subject change can itself contain ": " ("X changed the subject to "a: b"")
    const subjectChange = !!sender && /\s(?:changed|غيّر|غير|غيرت|غيّرت)\s/i.test(sender);
    if (!sender || subjectChange || (r.lrm && !MEDIA.test(body.trim()) && parseSystem(body))) {
      const ev = parseSystem(subjectChange ? r.rest : body);
      if (ev) events.push({ t, ...ev });
      continue;
    }
    const txt = body.replace(EDITED, "").trim();
    const kind: MsgKind = DELETED.test(txt) ? "deleted" : MEDIA.test(txt) ? "media" : "text";
    messages.push({ t, who: sender, kind, text: kind === "text" ? txt : "" });
  }
  return { messages, events, order };
}

/* ---------------------------- stats ---------------------------- */

export interface Person {
  name: string;
  msgs: number;
  textMsgs: number;
  chars: number;
  words: number;
  media: number;
  deleted: number;
  night: number; // 00:00-04:59
  emojis: number;
  topEmojis: string[];
  first: Date;
  last: Date;
}
export interface Award {
  id: "talker" | "ghost" | "silent" | "owl" | "photographer" | "essayist" | "deleter" | "emoji";
  name?: string;
  value: number;
  extra?: string;
}
export interface Stats {
  total: number;
  people: Person[];
  members: number;
  ghosts: string[];
  silent: { name: string; days: number } | null;
  awards: Award[];
  hours: number[];
  busiestDay: { date: Date; count: number } | null;
  start: Date | null;
  end: Date | null;
}

const EMOJI = /\p{Extended_Pictographic}/gu;

export function computeStats(chat: Chat): Stats {
  const map = new Map<string, Person & { emojiMap: Map<string, number> }>();
  const hours = new Array(24).fill(0);
  const days = new Map<string, { date: Date; count: number }>();
  for (const m of chat.messages) {
    let p = map.get(m.who);
    if (!p) map.set(m.who, (p = { name: m.who, msgs: 0, textMsgs: 0, chars: 0, words: 0, media: 0, deleted: 0, night: 0, emojis: 0, topEmojis: [], first: m.t, last: m.t, emojiMap: new Map() }));
    p.msgs++;
    if (m.t < p.first) p.first = m.t;
    if (m.t > p.last) p.last = m.t;
    const h = m.t.getHours();
    hours[h]++;
    if (h < 5) p.night++;
    if (m.kind === "media") p.media++;
    else if (m.kind === "deleted") p.deleted++;
    else {
      p.textMsgs++;
      p.chars += m.text.length;
      p.words += m.text.split(/\s+/).filter(Boolean).length;
      for (const e of m.text.match(EMOJI) || []) {
        p.emojis++;
        p.emojiMap.set(e, (p.emojiMap.get(e) || 0) + 1);
      }
    }
    const key = `${m.t.getFullYear()}-${m.t.getMonth()}-${m.t.getDate()}`;
    const d = days.get(key) || { date: new Date(m.t.getFullYear(), m.t.getMonth(), m.t.getDate()), count: 0 };
    d.count++;
    days.set(key, d);
  }
  const people = [...map.values()]
    .map(({ emojiMap, ...p }) => ({ ...p, topEmojis: [...emojiMap.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([e]) => e) }))
    .sort((a, b) => b.msgs - a.msgs);

  // members: everyone who talked + everyone the system messages say joined / was added
  const gone = new Set<string>();
  const members = new Set<string>(people.map((p) => p.name));
  const evs = [...chat.events].sort((a, b) => +a.t - +b.t);
  for (const e of evs) {
    if (e.kind === "added") e.targets.forEach((n) => (members.add(n), gone.delete(n)));
    if (e.kind === "joined" && e.actor) (members.add(e.actor), gone.delete(e.actor));
    if (e.kind === "left" && e.actor) gone.add(e.actor);
    if (e.kind === "removed") e.targets.forEach((n) => gone.add(n));
    if ((e.kind === "added" || e.kind === "other" || e.kind === "removed") && e.actor) members.add(e.actor);
  }
  const talked = new Set(people.map((p) => p.name));
  const ghosts = [...members].filter((n) => !talked.has(n) && !gone.has(n));

  const all = chat.messages;
  const start = all.length ? all.reduce((a, m) => (m.t < a ? m.t : a), all[0].t) : null;
  const end = all.length ? all.reduce((a, m) => (m.t > a ? m.t : a), all[0].t) : null;
  const total = all.length;

  let silent: Stats["silent"] = null;
  if (end && people.length > 1)
    for (const p of people) {
      if (gone.has(p.name)) continue;
      const d = Math.floor((+end - +p.last) / 86_400_000);
      if (d > 0 && (!silent || d > silent.days)) silent = { name: p.name, days: d };
    }

  const best = <K extends keyof Person>(k: K, min = 1) => people.filter((p) => (p[k] as number) >= min).sort((a, b) => (b[k] as number) - (a[k] as number))[0];
  const awards: Award[] = [];
  const talker = people[0];
  if (talker) awards.push({ id: "talker", name: talker.name, value: talker.msgs, extra: `${Math.round((talker.msgs / total) * 100)}%` });
  if (ghosts.length) awards.push({ id: "ghost", value: ghosts.length, name: ghosts[0] });
  if (silent) awards.push({ id: "silent", name: silent.name, value: silent.days });
  const owl = best("night");
  if (owl) awards.push({ id: "owl", name: owl.name, value: owl.night });
  const photo = best("media");
  if (photo) awards.push({ id: "photographer", name: photo.name, value: photo.media });
  const minText = people.some((p) => p.textMsgs >= 5) ? 5 : 1;
  const essay = people.filter((p) => p.textMsgs >= minText).sort((a, b) => b.chars / b.textMsgs - a.chars / a.textMsgs)[0];
  if (essay && people.length > 1) awards.push({ id: "essayist", name: essay.name, value: Math.round(essay.chars / essay.textMsgs) });
  const del = best("deleted");
  if (del) awards.push({ id: "deleter", name: del.name, value: del.deleted });
  const emo = best("emojis");
  if (emo) awards.push({ id: "emoji", name: emo.name, value: emo.emojis, extra: emo.topEmojis.join("") });

  const busiestDay = [...days.values()].sort((a, b) => b.count - a.count)[0] ?? null;
  return { total, people, members: members.size, ghosts, silent, awards, hours, busiestDay, start, end };
}

/** "+20 10 1234 5678" -> "+20 10 •••• 5678". Names stay as they are. */
export function maskPhone(name: string): string {
  const digits = name.replace(/\D/g, "");
  if (!/^[+\d][\d\s\-().]{6,}$/.test(name.trim()) || digits.length < 8) return name;
  const tokens = name.trim().split(/\s+/);
  const last4 = digits.slice(-4);
  if (tokens.length >= 3) return `${tokens[0]} ${tokens[1]} •••• ${last4}`;
  return `${name.trim().startsWith("+") ? "+" : ""}${digits.slice(0, 4)} •••• ${last4}`;
}

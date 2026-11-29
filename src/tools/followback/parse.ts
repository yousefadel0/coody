// Instagram "Download your information" parser (followers / following and friends).
// Instagram keeps changing the format, so: find files by name pattern anywhere in the zip,
// walk any JSON shape looking for entries, read the username from value || title || href,
// and fall back to profile links when someone exported HTML.

export interface Account {
  user: string;
  ts?: number; // unix seconds (when you followed / they followed)
}
export type Kind = "followers" | "following" | "pending" | "unfollowed" | "close";
export type IgData = Record<Kind, Account[]>;

const RESERVED = new Set(["accounts", "explore", "p", "reel", "reels", "stories", "direct", "about", "legal", "privacy", "_u", "web", "developer", "help"]);

export const normUser = (s: string) => s.trim().replace(/^@+/, "").toLowerCase();

/** "https://www.instagram.com/_u/some.user/" -> "some.user" */
export function userFromHref(href: string): string | null {
  try {
    // a profile link has exactly one path segment (after an optional "_u/")
    const parts = new URL(href, "https://www.instagram.com").pathname.split("/").filter(Boolean).filter((p) => p !== "_u");
    const seg = parts.length === 1 ? parts[0] : "";
    return seg && /^[A-Za-z0-9._]{1,30}$/.test(seg) && !RESERVED.has(seg.toLowerCase()) ? normUser(seg) : null;
  } catch {
    return null;
  }
}

interface RawEntry {
  title?: string;
  href?: string;
  string_list_data?: { href?: string; value?: string; timestamp?: number }[];
}

export function accountFrom(e: RawEntry): Account | null {
  const sld = e.string_list_data?.[0];
  const raw = sld?.value || e.title || "";
  const user = raw && /^@?[A-Za-z0-9._]{1,30}$/.test(raw.trim()) ? normUser(raw) : userFromHref(sld?.href || e.href || "");
  if (!user) return null;
  return sld?.timestamp ? { user, ts: sld.timestamp } : { user };
}

/** Walk any JSON shape and collect everything that looks like an account entry. */
export function parseJsonList(json: unknown): Account[] {
  const out: Account[] = [];
  const walk = (node: unknown) => {
    if (Array.isArray(node)) node.forEach(walk);
    else if (node && typeof node === "object") {
      const o = node as RawEntry & Record<string, unknown>;
      if (Array.isArray(o.string_list_data) || (typeof o.title === "string" && typeof o.href === "string")) {
        const a = accountFrom(o);
        if (a) out.push(a);
      } else Object.values(o).forEach(walk);
    }
  };
  walk(json);
  return out;
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

/** HTML export: profile links, with the date that usually follows each link. */
export function parseHtmlList(html: string): Account[] {
  const out: Account[] = [];
  const re = /href="(https?:\/\/(?:www\.)?instagram\.com\/[^"]+)"/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const user = userFromHref(m[1]);
    if (!user) continue;
    const after = html.slice(re.lastIndex, re.lastIndex + 400).replace(/<[^>]+>/g, " ");
    const d = after.match(/\b([A-Z][a-z]{2}) (\d{1,2}), (\d{4})/);
    const ts = d && MONTHS[d[1].toLowerCase()] !== undefined ? Math.floor(new Date(+d[3], MONTHS[d[1].toLowerCase()], +d[2]).getTime() / 1000) : undefined;
    out.push(ts ? { user, ts } : { user });
  }
  return out;
}

export function classify(path: string): Kind | null {
  const p = path.toLowerCase().replace(/\\/g, "/");
  const leaf = p.split("/").pop() || "";
  if (!/\.(json|html?)$/.test(leaf)) return null;
  if (/^followers(_\d+)?\.(json|html?)$/.test(leaf)) return "followers";
  if (/^following\.(json|html?)$/.test(leaf)) return "following";
  if (/^pending_follow_requests\.(json|html?)$/.test(leaf)) return "pending";
  if (/^recently_unfollowed_(profiles|accounts)\.(json|html?)$/.test(leaf)) return "unfollowed";
  if (/^close_friends\.(json|html?)$/.test(leaf)) return "close";
  return null;
}

export class BrokenFile extends Error {}

/** files: path + text. Throws BrokenFile for unreadable JSON. */
export function collect(files: { path: string; text: string }[]): IgData {
  const data: IgData = { followers: [], following: [], pending: [], unfollowed: [], close: [] };
  for (const f of files) {
    const kind = classify(f.path);
    if (!kind) continue;
    let list: Account[];
    if (/\.json$/i.test(f.path)) {
      try {
        list = parseJsonList(JSON.parse(f.text));
      } catch {
        throw new BrokenFile(f.path);
      }
    } else list = parseHtmlList(f.text);
    data[kind].push(...list);
  }
  // de-duplicate, keep the earliest timestamp we saw
  for (const k of Object.keys(data) as Kind[]) {
    const m = new Map<string, Account>();
    for (const a of data[k]) {
      const prev = m.get(a.user);
      if (!prev || (a.ts && (!prev.ts || a.ts < prev.ts))) m.set(a.user, a);
    }
    data[k] = [...m.values()];
  }
  return data;
}

export interface Comparison {
  notBack: Account[]; // you follow them, they don't follow you
  fans: Account[]; // they follow you, you don't follow them
  mutual: Account[];
}

export function compare(d: IgData): Comparison {
  const followers = new Set(d.followers.map((a) => a.user));
  const following = new Set(d.following.map((a) => a.user));
  return {
    notBack: d.following.filter((a) => !followers.has(a.user)),
    fans: d.followers.filter((a) => !following.has(a.user)),
    mutual: d.following.filter((a) => followers.has(a.user)),
  };
}

export function toCsv(list: Account[]): string {
  const rows = [["username", "profile", "date"], ...list.map((a) => [a.user, `https://instagram.com/${a.user}`, a.ts ? new Date(a.ts * 1000).toISOString().slice(0, 10) : ""])];
  return "﻿" + rows.map((r) => r.join(",")).join("\r\n");
}

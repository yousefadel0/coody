// Pure helpers for "رتّب صورك": dates from file names, folder names, new file names. Unit-tested.
import { pad } from "../../lib/format";

export const MONTHS = ["يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو", "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر"];
export const NO_DATE = "من غير تاريخ";

export type Split = "month" | "year" | "day" | "none";

export const IMG_RE = /\.(jpe?g|png|heic|heif|webp|gif|bmp|tiff?|dng|avif)$/i;
export const VID_RE = /\.(mp4|mov|m4v|3gp|avi|mkv|webm)$/i;

/** A date is believable if it's after 1990 and not in the future. */
export function plausible(d: Date | null | undefined): d is Date {
  return !!d && !isNaN(+d) && d.getFullYear() >= 1990 && +d <= Date.now() + 86_400_000;
}

/**
 * Dates hidden in camera / WhatsApp / Pixel file names:
 * IMG_20261105_143201.jpg, IMG-20261105-WA0012.jpg, PXL_20261105_143201123.jpg,
 * Screenshot_2026-11-05-14-32-01.png, VID_20261105_143201.mp4, 2026-11-05 14.32.01.jpg
 */
export function nameDate(name: string): Date | null {
  const m = name.match(/(?:^|[^\d])((?:19|20)\d{2})[-_.]?(0[1-9]|1[0-2])[-_.]?(0[1-9]|[12]\d|3[01])(?:[-_ T.]?([01]\d|2[0-3])[-_.:]?([0-5]\d)[-_.:]?([0-5]\d))?/);
  if (!m) return null;
  const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
  if (d.getMonth() !== +m[2] - 1) return null; // e.g. Feb 31
  return plausible(d) ? d : null;
}

/** "2026/11 نوفمبر" (month), "2026" (year), "2026/11 نوفمبر/2026-11-29" (day), "" (none). */
export function folderFor(d: Date | null, split: Split): string {
  if (!d) return NO_DATE;
  const y = d.getFullYear(),
    mo = d.getMonth();
  const month = `${y}/${pad(mo + 1)} ${MONTHS[mo]}`;
  switch (split) {
    case "year":
      return `${y}`;
    case "day":
      return `${month}/${y}-${pad(mo + 1)}-${pad(d.getDate())}`;
    case "none":
      return "";
    default:
      return month;
  }
}

/** "2026-11-29 14.32.05" */
export function baseName(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}.${pad(d.getMinutes())}.${pad(d.getSeconds())}`;
}

export const extOf = (name: string) => (name.match(/\.[^./\\]+$/) || [""])[0].toLowerCase();
export const stripExt = (name: string) => name.replace(/\.[^./\\]+$/, "");
export const leafName = (path: string) => path.split(/[\\/]/).pop() || path;

/** Skip macOS junk, hidden files, thumbnails databases. */
export function isJunk(path: string): boolean {
  const leaf = leafName(path);
  return path.includes("__MACOSX") || leaf.startsWith(".") || /^(thumbs\.db|desktop\.ini)$/i.test(leaf);
}

/** Unique names inside the output zip: "x.jpg", "x (2).jpg", ... */
export function uniquer() {
  const used = new Set<string>();
  return (folder: string, base: string, ext: string) => {
    let name = base + ext,
      k = 2;
    const key = (n: string) => (folder ? `${folder}/${n}` : n).toLowerCase();
    while (used.has(key(name))) name = `${base} (${k++})${ext}`;
    used.add(key(name));
    return folder ? `${folder}/${name}` : name;
  };
}

/** Friendly label for a folder in the result list. */
export function folderLabel(folder: string): string {
  let m = folder.match(/^(\d{4})\/\d{2} ([^/]+)\/(\d{4}-\d{2}-\d{2})$/);
  if (m) return m[3];
  m = folder.match(/^(\d{4})\/\d{2} ([^/]+)$/);
  if (m) return `${m[2]} ${m[1]}`;
  return folder || "كلهم في مكان واحد";
}

/** "2.4 ميجا" / "640 كيلو" with Western digits. */
export function fmtSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1048576).toFixed(1)} ميجا`;
  return `${Math.max(1, Math.round(bytes / 1024))} كيلو`;
}

export const pad = (n: number, w = 2) => String(n).padStart(w, "0");

export const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

/** Natural sort key: IMG_2 before IMG_10. */
export const natKey = (s: string) => s.toLowerCase().replace(/\d+/g, (m) => m.padStart(12, "0"));
export const byNaturalName = (a: { name: string }, b: { name: string }) => (natKey(a.name) < natKey(b.name) ? -1 : 1);

export const isHeic = (f: File) => /image\/hei[cf]/i.test(f.type) || /\.(heic|heif)$/i.test(f.name);
export const isImage = (f: File) => f.type.startsWith("image/") || /\.(jpe?g|png|webp|heic|heif|gif|bmp|avif)$/i.test(f.name);

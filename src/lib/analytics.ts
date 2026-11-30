// Privacy-friendly analytics (Umami: no cookies, no personal data).
// Turned on only when VITE_UMAMI_ID is set at build time. Until then, events are just logged in dev.

export type EventName = "tool_open" | "tool_run" | "tool_success" | "tool_error" | "share_click" | "download_click" | "colab_click" | "follow_click" | "install_click" | "intro_skip" | "mascot_action";

type Umami = { track: (name: string, data?: Record<string, unknown>) => void };
declare global {
  interface Window {
    umami?: Umami;
  }
}

const SRC_KEY = "coody.src";
const queue: [string, Record<string, unknown>][] = [];

export function initAnalytics() {
  const src = new URLSearchParams(location.search).get("src");
  if (src) sessionStorage.setItem(SRC_KEY, src.slice(0, 40));

  const id = import.meta.env.VITE_UMAMI_ID as string | undefined;
  // no outside scripts, ever, on the page that holds the admin key
  if (!id || location.pathname.startsWith("/admin")) return;
  const s = document.createElement("script");
  s.defer = true;
  s.src = (import.meta.env.VITE_UMAMI_SRC as string | undefined) || "https://cloud.umami.is/script.js";
  s.dataset.websiteId = id;
  s.onload = () => {
    while (queue.length) {
      const [n, d] = queue.shift()!;
      window.umami?.track(n, d);
    }
  };
  document.head.append(s);
}

/** Counts only. Free text (error messages) is cut down so a file name or a number can never ride along. */
const scrub = (v: string) =>
  v
    .replace(/["'«»“”][^"'«»“”]*["'«»“”]/g, "…")
    .replace(/\S*[./\\@]\S*/g, "…")
    .replace(/\d{4,}/g, "…")
    .slice(0, 40);

export function track(name: EventName, raw: Record<string, string | number | boolean> = {}) {
  const data = Object.fromEntries(Object.entries(raw).map(([k, v]) => [k, typeof v === "string" ? scrub(v) : v]));
  const src = sessionStorage.getItem(SRC_KEY);
  const payload = src ? { ...data, src } : data;
  if (import.meta.env.DEV) console.debug("[track]", name, payload);
  try {
    if (window.umami) window.umami.track(name, payload);
    else if (queue.length < 50) queue.push([name, payload]);
  } catch {
    /* analytics must never break a tool */
  }
}

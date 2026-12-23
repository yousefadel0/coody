// Privacy-friendly analytics (Umami: no cookies, no personal data).
// Uses the default Umami website ID unless VITE_UMAMI_ID overrides it at build time.

export type EventName = "tool_open" | "tool_run" | "tool_success" | "tool_error" | "share_click" | "download_click" | "colab_click" | "follow_click" | "install_click" | "intro_skip" | "mascot_action";

type Umami = { track: (name: string, data?: Record<string, unknown>) => void };
declare global {
  interface Window {
    umami?: Umami;
  }
}

const SRC_KEY = "coody.src";
const VIDEO_ID_KEY = "coody.video_id";
const queue: [string, Record<string, unknown>][] = [];

export function initAnalytics() {
  const params = new URLSearchParams(location.search);
  const src = params.get("src");
  if (src) sessionStorage.setItem(SRC_KEY, src.slice(0, 40));
  // Only accept a short, opaque campaign ID. Never store free-form query text in analytics.
  const videoId = params.get("video_id")?.toLowerCase();
  if (videoId && /^[a-z0-9-]{1,40}$/.test(videoId)) sessionStorage.setItem(VIDEO_ID_KEY, videoId);

  // Umami Cloud (EU), cookie-free counts only. The website ID is public (it sits in every page anyway).
  const id = (import.meta.env.VITE_UMAMI_ID as string | undefined) || "dbd63a87-c366-480b-babe-f3c7c02e6cc3";
  // only the live site counts (not localhost, tests or previews), never the page that holds the admin key,
  // and never a customer's shop page: its link carries the seller's number
  if (!id || location.host !== new URL(__SITE__).host || location.pathname.startsWith("/admin") || /^\/s\/?$/.test(location.pathname)) return;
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
  const videoId = sessionStorage.getItem(VIDEO_ID_KEY);
  const payload = { ...data, ...(src ? { src } : {}), ...(videoId ? { video_id: videoId } : {}) };
  if (import.meta.env.DEV) console.debug("[track]", name, payload);
  try {
    if (window.umami) window.umami.track(name, payload);
    else if (queue.length < 50) queue.push([name, payload]);
  } catch {
    /* analytics must never break a tool */
  }
}

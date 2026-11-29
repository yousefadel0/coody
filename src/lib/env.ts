export type InAppInfo = {
  app: "instagram" | "tiktok" | "facebook" | "other";
  os: "android" | "ios" | "other";
};

/** Instagram / TikTok / Facebook in-app browsers often block downloads and sign-in. */
export function detectInApp(ua = navigator.userAgent || ""): InAppInfo | null {
  if (!/Instagram|FBAN|FBAV|FB_IAB|FBIOS|TikTok|musical_ly|BytedanceWebview|Bytedance/i.test(ua)) return null;
  const app = /Instagram/i.test(ua)
    ? "instagram"
    : /TikTok|musical_ly|Bytedance/i.test(ua)
      ? "tiktok"
      : /FBAN|FBAV|FB_IAB|FBIOS/i.test(ua)
        ? "facebook"
        : "other";
  return { app, os: detectOS(ua) };
}

export function detectOS(ua = navigator.userAgent || ""): InAppInfo["os"] {
  if (/Android/i.test(ua)) return "android";
  if (/iPhone|iPad|iPod/i.test(ua)) return "ios";
  return "other";
}

/** Android: this intent opens the same page in Chrome, out of the in-app webview. */
export function chromeIntentUrl(): string {
  const { host, pathname, search } = location;
  return `intent://${host}${pathname}${search}#Intent;scheme=https;package=com.android.chrome;end`;
}

export const isStandalone = () =>
  matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export const prefersReducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

import { useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { chromeIntentUrl, detectInApp } from "../lib/env";
import { copyText } from "../lib/share";

const DISMISS_KEY = "coody.inapp.dismissed";

/** Friendly "open in your real browser" banner for Instagram/TikTok/Facebook webviews. */
export function InAppBanner() {
  const info = detectInApp();
  const [hidden, setHidden] = useState(() => sessionStorage.getItem(DISMISS_KEY) === "1");
  const [copied, setCopied] = useState(false);
  if (!info || hidden) return null;

  const dots = info.os === "ios" ? "⋯" : "⋮";
  const [before, after] = ar.inApp.body.split("{dots}");

  return (
    <div class="inapp" role="note">
      <DotsHint dots={dots} />
      <div>
        <p>
          <b>{t(ar.inApp.title, { app: ar.inApp.apps[info.app] })}</b>
          <br />
          {before}
          <span class="dots-key">{dots}</span>
          {after}
        </p>
        <div class="inapp-actions">
          {info.os === "android" && (
            <button class="primary" onClick={() => (location.href = chromeIntentUrl())}>
              {ar.inApp.openChrome}
            </button>
          )}
          <button
            onClick={async () => {
              setCopied(await copyText(location.href));
            }}
          >
            {copied ? ar.inApp.copied : ar.inApp.copyLink}
          </button>
          <button
            onClick={() => {
              sessionStorage.setItem(DISMISS_KEY, "1");
              setHidden(true);
            }}
          >
            {ar.inApp.dismiss}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Tiny illustrated hint: a phone top bar with a finger tapping the menu dots. */
function DotsHint({ dots }: { dots: string }) {
  return (
    <svg class="inapp-art" viewBox="0 0 56 56" aria-hidden="true">
      <rect x="4" y="6" width="48" height="44" rx="8" fill="#FBF6EA" stroke="#F2B632" stroke-width="2.5" />
      <path d="M4 18h48" stroke="#F2B632" stroke-width="2" />
      <text x="44" y="16" text-anchor="middle" font-size="12" font-weight="900" fill="#141B2D">
        {dots}
      </text>
      <circle cx="44" cy="12" r="7" fill="none" stroke="#B5322B" stroke-width="2">
        <animate attributeName="r" values="5;10;5" dur="1.4s" repeatCount="indefinite" />
        <animate attributeName="opacity" values="1;0;1" dur="1.4s" repeatCount="indefinite" />
      </circle>
      <g>
        <animateTransform attributeName="transform" type="translate" values="0 6;0 0;0 6" dur="1.4s" repeatCount="indefinite" />
        <path d="M40 22v14l-4-3-3 3 7 9h10l3-10-6-3v-10a3.5 3.5 0 0 0-7 0z" fill="#F6EEDC" stroke="#141B2D" stroke-width="2" stroke-linejoin="round" />
      </g>
    </svg>
  );
}

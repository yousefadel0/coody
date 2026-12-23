import { defineConfig, type Plugin } from "vite";
import preact from "@preact/preset-vite";
import { VitePWA } from "vite-plugin-pwa";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { ar } from "./src/strings/ar";

// Public address used in link previews (Instagram / WhatsApp / Facebook need absolute URLs).
// Vercel sets VERCEL_PROJECT_PRODUCTION_URL at build time; add a custom domain there and this follows it.
const SITE = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || "coody-sepia.vercel.app"}`;

// Tools that get their own link-preview page at /t/<id>. New episode: add its id here too.
const SHARE_TOOLS = ["invoice", "wrapped", "jamaeya", "followback", "whatsapp", "split", "pdf", "photos", "merge"] as const;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * Link previews: crawlers don't run JavaScript, so we write a tiny static copy of index.html
 * for every tool (dist/t/<id>/index.html) with that tool's title and promise in the meta tags.
 * Vercel serves these files before the SPA fallback; the app itself behaves exactly the same.
 */
function linkPreviews(): Plugin {
  return {
    name: "coody-link-previews",
    apply: "build",
    // A build stamp makes index.html different on every release, so the offline copy (service worker)
    // always re-downloads it, together with the latest security headers.
    transformIndexHtml: (html) => html.replaceAll("%SITE%", SITE).replace("</head>", `  <meta name="build" content="${Date.now().toString(36)}" />
  </head>`),
    closeBundle() {
      const base = readFileSync("dist/index.html", "utf8");
      for (const id of SHARE_TOOLS) {
        const tool = ar[id];
        const title = `${tool.title} | كودي`;
        const desc = "promise" in tool ? tool.promise : tool.short;
        const og = `${SITE}/og/${id}.jpg`;
        const page = base
          .replace(/<title>[^<]*<\/title>/, `<title>${esc(title)}</title>`)
          .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(desc)}`)
          .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(title)}`)
          .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(desc)}`)
          .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITE}/t/${id}`)
          .replace(/(<meta property="og:image" content=")[^"]*/, `$1${og}`);
        mkdirSync(`dist/t/${id}`, { recursive: true });
        writeFileSync(`dist/t/${id}/index.html`, page);
      }
      // sellers' shop links (/s/noor): the preview can't know which shop it is, so it says what the page does
      const shop = base
        .replace(/<title>[^<]*<\/title>/, `<title>${esc(ar.shop.metaTitle)}</title>`)
        .replace(/(<meta name="description" content=")[^"]*/, `$1${esc(ar.shop.metaDesc)}`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${esc(ar.shop.metaTitle)}`)
        .replace(/(<meta property="og:description" content=")[^"]*/, `$1${esc(ar.shop.metaDesc)}`)
        .replace(/(<meta property="og:url" content=")[^"]*/, `$1${SITE}/s`)
        .replace("</head>", `  <meta name="robots" content="noindex" />\n  </head>`);
      mkdirSync("dist/s", { recursive: true });
      writeFileSync("dist/s/index.html", shop);
    },
  };
}

export default defineConfig({
  // the live site's address: activation links always point here, wherever /admin is opened
  define: { __SITE__: JSON.stringify(SITE) },
  plugins: [
    preact(),
    linkPreviews(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["icons/icon-192.png", "icons/apple-touch-icon.png", "mascot/*.webp", "brand/*.webp", "characters/host/mischievous.webp"],
      manifest: {
        name: "كودي | البرمجة على قد العقل",
        short_name: "كودي",
        description: "أدوات بتحل مشاكلك اليومية في ثواني، وكل حاجة بتشتغل على موبايلك.",
        lang: "ar",
        dir: "rtl",
        start_url: "/?src=pwa",
        scope: "/",
        display: "standalone",
        orientation: "portrait",
        theme_color: "#B5322B",
        background_color: "#F6EEDC",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      workbox: {
        navigateFallback: "/index.html",
        // /admin always comes from the network, so it always gets its strict security headers
        navigateFallbackDenylist: [/^\/admin/],
        globPatterns: ["**/*.{js,css,html,webp,png,woff2,svg}"],
        // Big and rarely needed, so cached the first time they're used instead of on install:
        // heic2any (iPhone photo converter) and engine-*.js (main-thread fallbacks for when Web Workers fail).
        globIgnores: ["**/heic2any-*.js", "**/engine-*.js", "**/og/**", "**/icons/*-512.png", "**/characters/**"],
        runtimeCaching: [
          { urlPattern: /\/assets\/(heic2any|engine)-.*\.js$/, handler: "CacheFirst", options: { cacheName: "coody-heavy" } },
          // كودي's poses: cached the first time each one shows up (only the idle pose loads up front)
          { urlPattern: /\/characters\/.*\.(webp|png)$/, handler: "CacheFirst", options: { cacheName: "coody-characters", expiration: { maxEntries: 80 } } },
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: "es" },
  build: { target: "es2020", cssCodeSplit: true },
});

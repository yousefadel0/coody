import { defineConfig } from "vite";
import preact from "@preact/preset-vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    preact(),
    VitePWA({
      registerType: "autoUpdate",
      injectRegister: "auto",
      includeAssets: ["icons/icon-192.png", "icons/apple-touch-icon.png", "mascot/*.webp", "brand/*.webp"],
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
        globPatterns: ["**/*.{js,css,html,webp,png,woff2,svg}"],
        // Big and rarely needed, so cached the first time they're used instead of on install:
        // heic2any (iPhone photo converter) and engine-*.js (main-thread fallbacks for when Web Workers fail).
        globIgnores: ["**/heic2any-*.js", "**/engine-*.js", "**/og/**", "**/icons/*-512.png"],
        runtimeCaching: [
          { urlPattern: /\/assets\/(heic2any|engine)-.*\.js$/, handler: "CacheFirst", options: { cacheName: "coody-heavy" } },
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: "es" },
  build: { target: "es2020", cssCodeSplit: true },
});

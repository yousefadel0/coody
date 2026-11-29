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
        // HEIC converter is big and rarely needed: cache it the first time it is used instead
        globIgnores: ["**/heic2any-*.js", "**/og/**", "**/icons/*-512.png"],
        runtimeCaching: [
          { urlPattern: /heic2any-.*\.js$/, handler: "CacheFirst", options: { cacheName: "coody-heavy" } },
        ],
        maximumFileSizeToCacheInBytes: 3 * 1024 * 1024,
      },
    }),
  ],
  worker: { format: "es" },
  build: { target: "es2020", cssCodeSplit: true },
});

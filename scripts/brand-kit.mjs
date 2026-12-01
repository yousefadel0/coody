// Profile pictures + covers for every platform, in the Coody poster style.
//   node scripts/brand-kit.mjs      -> brand/social/*.png
// Renders real HTML/CSS in Chromium (Playwright) so the Arabic text is shaped correctly with our own fonts.
// To change a line or a pose: edit TEXT / POSES below and run it again.
import { chromium } from "playwright";
import { mkdirSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const OUT = "brand/social";
mkdirSync(OUT, { recursive: true });
const url = (p) => pathToFileURL(resolve(p)).href;

const TEXT = {
  // Lalezar has no "…" glyph and headless Chrome draws ☕ badly, so: ellipsis in Cairo, no ☕
  slogan: 'مش سحر<span style="font-family:Cairo;font-weight:900">…</span> ده كودي ✨',
  sub: "شغل ساعة في شفطة شاي",
  handle: "@c0ody",
  tagline: "كل حلقة أداة تخلّص مشكلة",
};
const POSES = { profile: "wink", banner: "amazed" };

// Cairo skyline from the app, as plain SVG
const skyline = readFileSync("src/components/Skyline.tsx", "utf8")
  .match(/<svg[\s\S]*<\/svg>/)[0]
  .replace(/\{\/\*[\s\S]*?\*\/\}/g, "")
  .replace(/class=\{`[^`]*`\}/, 'class="skyline"');

const css = `
@font-face { font-family: Lalezar; src: url(${url("node_modules/@fontsource/lalezar/files/lalezar-arabic-400-normal.woff2")}); unicode-range: U+0600-06FF, U+200C-200E, U+2010-2011, U+204F, U+2E41, U+FB50-FDFF, U+FE70-FEFF; }
@font-face { font-family: Lalezar; src: url(${url("node_modules/@fontsource/lalezar/files/lalezar-latin-400-normal.woff2")}); }
@font-face { font-family: Cairo; src: url(${url("node_modules/@fontsource-variable/cairo/files/cairo-arabic-wght-normal.woff2")}); font-weight: 200 1000; }
@font-face { font-family: Cairo; src: url(${url("node_modules/@fontsource-variable/cairo/files/cairo-latin-wght-normal.woff2")}); font-weight: 200 1000; unicode-range: U+0000-00FF; }
* { box-sizing: border-box; margin: 0; }
html, body { width: var(--w); height: var(--h); overflow: hidden; }
body { position: relative; direction: rtl; font-family: Cairo, sans-serif; background: #f2b632; }
.rays { position: absolute; left: var(--cx); top: var(--cy); width: 6000px; height: 6000px; margin: -3000px 0 0 -3000px;
  background: repeating-conic-gradient(from 0deg, #f2b632 0 6deg, #f7d27a 6deg 12deg); }
.dots { position: absolute; inset: 0; background: radial-gradient(rgba(181,50,43,.16) 1.6px, transparent 1.8px) 0 0 / 14px 14px;
  -webkit-mask: radial-gradient(circle at var(--cx) var(--cy), transparent 25%, #000 75%); }
.grain { position: absolute; inset: 0; opacity: .22; mix-blend-mode: multiply;
  background: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='220' height='220'%3E%3Cfilter id='n'%3E%3CfeTurbulence baseFrequency='.85' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .35 0 0 0 0 .25 0 0 0 0 .15 0 0 0 .55 0'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E"); }
.frame { position: absolute; inset: var(--frame); border: calc(var(--u) * 1.2) solid #1e1b18; box-shadow: inset 0 0 0 calc(var(--u) * .8) #b5322b; pointer-events: none; }
.skyline { position: absolute; left: 0; right: 0; bottom: 0; width: 100%; height: var(--sky); opacity: .4; }
.host { position: absolute; filter: drop-shadow(calc(var(--u) * .7) calc(var(--u) * .9) 0 #1e1b18); }
.ribbon { position: relative; display: inline-block; padding: calc(var(--u) * .5) calc(var(--u) * 2.6) calc(var(--u) * .85);
  background: #b5322b; color: #fbf6ea; border: calc(var(--u) * .35) solid #1e1b18; font-family: Lalezar; line-height: 1.25; white-space: nowrap;
  box-shadow: 0 calc(var(--u) * .5) 0 #1e1b18; }
.ribbon::before, .ribbon::after { content: ""; position: absolute; top: calc(var(--u) * .9); width: calc(var(--u) * 2.4); height: 100%; background: #8e241f; border: calc(var(--u) * .35) solid #1e1b18; z-index: -1; }
.ribbon::before { right: calc(var(--u) * -1.9); clip-path: polygon(0 0, 100% 0, 70% 50%, 100% 100%, 0 100%); }
.ribbon::after { left: calc(var(--u) * -1.9); clip-path: polygon(0 0, 100% 0, 100% 100%, 0 100%, 30% 50%); }
.pill { display: inline-block; padding: calc(var(--u) * .2) calc(var(--u) * 1.4); background: #fbf6ea; color: #1e1b18; border: calc(var(--u) * .25) solid #1e1b18;
  border-radius: 999px; font-family: Lalezar; line-height: 1.5; box-shadow: 0 calc(var(--u) * .3) 0 #1e1b18; white-space: nowrap; }
.handle { font-family: Cairo; font-weight: 900; color: #fbf6ea; background: #1e1b18; padding: 0 .55em; border-radius: 999px; direction: ltr; letter-spacing: .02em; }
.stack { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
`;

function page({ w, h, body, cx = "50%", cy = "50%", u = 10, frame = 0, sky = 0 }) {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><style>${css}</style></head>
<body style="--w:${w}px;--h:${h}px;--cx:${cx};--cy:${cy};--u:${u}px;--frame:${frame}px;--sky:${sky}px">
<div class="rays"></div><div class="dots"></div>${sky ? skyline : ""}${body}<div class="grain"></div>${frame ? '<div class="frame"></div>' : ""}
</body></html>`;
}

const host = (pose) => url(`brand/characters/cut/${pose}.png`);
const wordmark = url("public/brand/wordmark.webp");

/* ---------- profile pictures (square; every platform shows them as a circle) ---------- */
const profileYoussef = page({
  w: 1080, h: 1080, cy: "42%", u: 14,
  body: `
  <div style="position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 0 34px #b5322b, inset 0 0 0 48px #1e1b18"></div>
  <img class="host" src="${host(POSES.profile)}" style="width:980px;left:50%;margin-left:-490px;top:96px">
  <div style="position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 400px #b5322b"></div>`,
});
const profileWordmark = page({
  w: 1080, h: 1080, u: 14,
  body: `
  <div style="position:absolute;inset:0;border-radius:50%;box-shadow:inset 0 0 0 34px #b5322b, inset 0 0 0 48px #1e1b18"></div>
  <img src="${wordmark}" style="position:absolute;width:780px;left:150px;top:200px;filter:drop-shadow(10px 12px 0 #1e1b18)">
  <div style="position:absolute;inset:0;border-radius:50%;box-shadow:0 0 0 400px #b5322b"></div>`,
});

/* ---------- covers / banners ---------- */
// safe = the part every device shows (the rest may be cropped)
function banner({ w, h, safe, u, hostH, wmH, sky, frame }) {
  const s = safe;
  return page({
    w, h, u, sky, frame, cx: `${s.x + s.w * 0.78}px`, cy: `${s.y + s.h * 0.55}px`,
    body: `
    <img class="host" src="${host(POSES.banner)}" style="height:${hostH}px;left:${s.x + s.w - hostH * 0.86}px;top:${s.y + s.h - hostH * 0.92}px">
    <div class="stack" style="left:${s.x}px;top:${s.y}px;width:${s.w - hostH * 0.78}px;height:${s.h};gap:${u * 1.2}px;height:${s.h}px">
      <img src="${wordmark}" style="height:${wmH}px;filter:drop-shadow(${u * 0.7}px ${u * 0.8}px 0 #1e1b18)">
      <div class="ribbon" style="font-size:${u * 4.2}px">${TEXT.slogan}</div>
      <div style="display:flex;gap:${u * 1.4}px;align-items:center;margin-top:${u * 0.6}px">
        <span class="pill" style="font-size:${u * 2.6}px">${TEXT.sub}</span>
        <span class="handle" style="font-size:${u * 2.6}px">${TEXT.handle}</span>
      </div>
    </div>`,
  });
}

const JOBS = [
  ["profile-youssef", 1080, 1080, profileYoussef],
  ["profile-wordmark", 1080, 1080, profileWordmark],
  // YouTube: 2560x1440, everything important in the centre 1546x423
  ["cover-youtube", 2560, 1440, banner({ w: 2560, h: 1440, safe: { x: 507, y: 508, w: 1546, h: 423 }, u: 13, hostH: 620, wmH: 190, sky: 170, frame: 0 })],
  // Facebook: 1640x624; phones crop the sides to about the centre 1110px
  ["cover-facebook", 1640, 624, banner({ w: 1640, h: 624, safe: { x: 265, y: 40, w: 1110, h: 540 }, u: 13, hostH: 600, wmH: 220, sky: 150, frame: 14 })],
  // X / Twitter: 1500x500; the profile picture covers the bottom-left
  ["cover-x", 1500, 500, banner({ w: 1500, h: 500, safe: { x: 330, y: 30, w: 1120, h: 430 }, u: 11, hostH: 430, wmH: 170, sky: 120, frame: 12 })],
  // LinkedIn: 1584x396
  ["cover-linkedin", 1584, 396, banner({ w: 1584, h: 396, safe: { x: 420, y: 20, w: 1100, h: 356 }, u: 9, hostH: 390, wmH: 140, sky: 90, frame: 10 })],
];

const browser = await chromium.launch();
const tmp = `${OUT}/.build`;
mkdirSync(tmp, { recursive: true });
for (const [name, w, h, html] of JOBS) {
  const file = `${tmp}/${name}.html`;
  writeFileSync(file, html);
  const p = await browser.newPage({ viewport: { width: w, height: h } });
  await p.goto(url(file));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({ path: `${OUT}/${name}.png` });
  await p.close();
  console.log(name, `${w}x${h}`);
}
await browser.close();
rmSync(tmp, { recursive: true, force: true });

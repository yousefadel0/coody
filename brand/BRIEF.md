# Coody (كودي) Tools App: Project Brief for Claude Code

> Paste this whole file as your first message. Attach `index.html` (our working v1) as a reference for behaviour, copy and tone. It is a prototype, not the target design. The goal is to rebuild it as a polished, scalable product.

---

## 1. Who we are

**Coody (كودي)** is an Arabic (Egyptian) Instagram / TikTok / Facebook page: **@c0ody**.
- **Slogan:** البرمجة على قد العقل ("Coding, made simple")
- **What we post:** short Reels (20–40s). Each one shows a real, annoying everyday problem and how a few lines of Python solve it in seconds.
- **The funnel:** viewer watches a Reel, comments a keyword (e.g. "PDF"), and an auto-DM sends a link. The link opens **the Coody app** directly on that episode's tool, and the viewer uses it right away.
- **Goal:** grow from about 35 to 10,000 followers in 30 days. The app is how we deliver value and build trust, and it gives people a reason to come back.

## 2. The product: a "virtual app" hub

A **mobile-first web app** (PWA) that feels like a native app:
- The **home screen** is a grid of big tool icons, one per episode. Every new episode adds a new icon, with a "جديد" (new) badge on the newest ones.
- **Every tool has its own deep link** (e.g. `/t/pdf`, `/t/photos`, `/t/merge`). The auto-DM sends that link, so the viewer lands on the tool, not on the home page.
- **Everything runs 100% in the user's browser.** No file is ever uploaded to a server. This is a core promise, shown in the UI as "ملفاتك مش بتتبعت لأي حد".
- **No login, no install required**, but it can be installed ("Add to Home Screen") and should keep working offline once it has been visited.
- **Every tool page has a "عايز تشوف الكود بايثون؟" link** to a Google Colab notebook. We are an educational brand: the app solves the problem, and the Colab teaches it.

## 3. Audience and hard constraints (read twice)

- **Audience is EVERYONE, not developers and not only office workers:** students, employees, shop owners, freelancers, parents. Most are **on a phone**, many on **low/mid-range Android**, often on mobile data.
- **Most visits come from inside the Instagram, TikTok or Facebook in-app browsers.** These webviews often block downloads and Google sign-in.
  - Detect them by user agent (`Instagram`, `FBAN`, `FBAV`, `FB_IAB`, `TikTok`, `musical_ly`, `BytedanceWebview`).
  - When detected, show a friendly top banner with a tiny illustrated hint: "دوس ⋯ واختار «افتح في المتصفح»".
  - Prefer the **Web Share API with files** (`navigator.share({files})`) as the primary "send/save" action when it is available, with a download link as the fallback.
- **RTL Arabic first.** All UI copy is in Egyptian colloquial Arabic. File names and numbers must render correctly inside RTL (use `<bdi dir="ltr">` for file names) and use Western digits (0-9).
- **Performance:** first load under about 150 KB JS on the home page. Lazy-load each tool's code and libraries. Do heavy work (image encoding, zip, PDF, Excel parsing) in **Web Workers** so the UI never freezes. Show real progress bars.
- **Memory safety on phones:** process files one by one and stream where possible. Warn gently above sensible limits (e.g. more than 300 photos or more than 500 MB).
- **Accessibility:** tap targets of 44px or more, 16px or larger inputs, visible focus, `prefers-reduced-motion` respected, good contrast.
- **Privacy-friendly analytics only** (Plausible or Umami, no cookies). We need to know which tools get used, for content decisions. Track events: `tool_open`, `tool_run`, `tool_success`, `tool_error`, `share_click`, `colab_click`, plus the `?src=` parameter from DM links.

## 4. Brand identity

**Concept:** an old Egyptian cinema/advertising poster (retro 50s–70s) that runs a modern coding UI inside it. That contrast is our signature.

| Token | Value (from current logo; refine, don't replace) | Use |
|---|---|---|
| Brick red | `#B5322B` (dark `#8E241F`) | Frames, primary buttons, logo |
| Sun yellow | `#F2B632` | Sunburst rays, badges, highlights |
| Cream paper | `#F6EEDC` / `#FBF6EA` | Backgrounds, cards (with subtle paper grain + halftone dots) |
| Dark olive | `#2F3B2A` | Card borders, secondary buttons |
| Terminal navy | `#141B2D` | Code/terminal windows, dark surfaces |
| Success green | `#2E7D4F` | Done states, download buttons |

- **Visual motifs:** sunburst rays from the centre, halftone dots, thick red poster frame, chunky offset "pressed" shadows on buttons and cards, a Cairo skyline silhouette (minarets, Cairo Tower, Nile bridge, palms), and a macOS-style terminal window with red/yellow/green dots for "code is running" moments.
- **Typography (suggestion, choose and justify):**
  - Display: a bold retro Arabic poster face, e.g. **Lalezar**, **Rakkas** or **Reem Kufi**, for titles and the logo feel.
  - Body/UI: **Cairo**, **IBM Plex Sans Arabic** or **Tajawal**.
  - Mono: **JetBrains Mono** for code snippets only.
  - Self-host fonts and subset them to Arabic + Latin to keep things fast.
- **Mascot: the Egyptian tea glass (كوباية الشاي).** This is our star. It is a red Egyptian tea glass (istikana) on a white saucer with a red rim, with big cartoon eyes and thin arms in white gloves, in old-cartoon style.
  - Its steam shows its mood: calm curls = relaxed, messy steam = stressed, steam shaped like "!" or a heart = shocked or happy, no steam = bored.
  - States needed (SVG or Lottie): idle (steam loop), thinking, working/sweating (while processing), shocked (tea splashes), celebrating (confetti), sipping tea (success), pointing, winking.
  - Use the mascot in empty states, loading, success and errors. **Success always ends with the mascot sipping tea + "☕ وخلص قبل ما الشاي يبرد"**. That line is our catchphrase.
- **Do not use:** neon, generic tech gradients, purple, glassmorphism, stock photos, or a cold "SaaS" look.

## 5. Voice and copy rules

- Speak to **one person** ("إنت", never "إنتو"), like a friend: يا معلم، يا صاحبي، بص، ولا يهمك.
- Lead with the result, not the technology: "PDF واحد من غير إعلانات ولا علامة مائية", not "Convert images using JavaScript".
- **No Modern Standard Arabic (فصحى)** in the UI. Short sentences. Light humour.
- Errors are friendly and actionable: "معرفتش أقرا الصورة دي، جرّب JPG أو PNG", never "Error 0x…".

## 6. Tool page template (every tool follows it)

1. Top bar: back button, tool icon + name, episode badge ("حلقة 6").
2. One-line promise (what you get, in plain words).
3. **One giant primary button** to pick files (camera roll friendly: `accept="image/*"` etc.).
4. Preview of what was picked (thumbnails or chips) with simple edit actions.
5. Options: **sensible defaults, so 90% of people never touch them**. Use segmented controls and switches, never dropdowns full of jargon.
6. "Go" button, then progress with the working mascot.
7. Result card: big success line, file size/count, **Share** (primary on mobile) and **Download**, plus "اعمل واحد تاني".
8. Footer links: "عايز تشوف الكود بايثون؟" (Colab) and "تابع @c0ody".

## 7. Tools in v1 (already working in the attached prototype; rebuild them properly)

### 7.1 صور الورق ← PDF (episode 6), route `/t/pdf`
- Pick photos of paper (JPG/PNG/WEBP/**HEIC from iPhone**, e.g. via `heic2any` lazy-loaded).
- Auto-fix orientation from EXIF. Manual reorder (drag on desktop; ▲/▼ or long-press drag on mobile), rotate 90°, delete.
- Options: page size A4 (default) or "same as photo"; file size small/normal/high; "scanner look" (grayscale + auto-contrast; ideally auto-crop/perspective-correct the paper, as a stretch goal).
- Output: one PDF (use `pdf-lib` or a hand-written writer). Show page count + MB, and warn if over about 15 MB for WhatsApp.

### 7.2 رتّب صورك (episode 5), route `/t/photos`
- Input: photos/videos picked from the gallery **or** one or more ZIP files (nested folders, `__MACOSX` ignored). Use `fflate` for zip in a worker.
- Date per file: EXIF DateTimeOriginal (use `exifr`, including HEIC), else a date in the file name (`IMG_20261105_143201`, `IMG-20261105-WA0012`, `PXL_…`), else the file's modified date, else a "من غير تاريخ" folder.
- Options: split by month (default) / year / day / none; remove exact duplicates (hash); include videos.
- Output: ZIP with folders like `2026/11 نوفمبر/` and files renamed `2026-11-29 14.32.05.jpg`. Show per-folder counts.

### 7.3 دمج ملفات إكسيل (episode 4), route `/t/merge`
- Input: .xlsx/.xlsm/.xls/.csv (use SheetJS, lazy-loaded). CSV encoding fallback: UTF-8, then Windows-1256 (old Arabic Excel).
- Smart header detection (skip title rows above the table), normalise column names (trim/collapse spaces), keep real dates as dates, add an optional "جاي منين" source column, include all sheets (option), optional duplicate-row removal.
- Warn when a column exists in only some files ("probably the same column with a different name"), listing those columns.
- Output: .xlsx with a RTL sheet, styled header, frozen first row, auto column widths, plus a "ملخص" sheet (rows per file). Show a small preview table.

## 8. Roadmap (design the architecture so adding one is about 1 file + 1 registry entry)

Mobile-first, real problems people actually face:
- HEIC (iPhone photos) to JPG in bulk
- Compress a video so it fits on WhatsApp
- Copy text from a photo (OCR, Arabic + English, e.g. Tesseract.js lazy-loaded)
- Resize/compress many photos for job applications or government forms (with presets like "under 200 KB")
- Merge PDFs / split a PDF / pick pages
- Remove photo metadata (location) before sharing
- Bulk rename files
- Clean a contacts/phone-numbers sheet (Egyptian number formats: 010/011/012/015, +20)

## 9. Architecture expectations

- **Stack (proposal, challenge it if you have a better reason):** Vite + TypeScript + Preact or React, plain CSS with design tokens (CSS custom properties) or Tailwind configured to the tokens above, `vite-plugin-pwa` for the manifest and offline support, and Web Workers via Comlink.
- **Tool registry:** a single `tools.ts` manifest (`id, route, icon, titleAr, promiseAr, episode, isNew, colabUrl, load: () => import('./tools/pdf')`). The home grid, routing, deep links and analytics all read from it.
- **Shared building blocks:** FilePicker, ThumbGrid (reorder/rotate/delete), OptionSegment, Switch, ProgressWithMascot, ResultCard (share + download), InAppBrowserBanner, Mascot (states), Toast.
- **Hosting:** static (Netlify / Vercel / GitHub Pages) with clean deep links (SPA fallback) and a custom domain later (e.g. `coody.app`). Add Open Graph images per tool so links in DMs show a nice preview card.
- **Testing:** unit tests for parsers (EXIF date, filename date, CSV, header detection) and Playwright e2e on mobile viewports (iPhone + low-end Android profile) for each tool, with fixture files (rotated photos, HEIC, Arabic CSV in cp1256, xlsx with title rows, zip with duplicates).

## 10. Deliverables and how to work with me

1. **First, don't code.** Give me: (a) your understanding in 10 lines, (b) the proposed stack and folder structure, (c) a design direction: 2 options described in words, plus the design tokens, (d) mascot plan (SVG vs Lottie), (e) questions you need answered.
2. Then build in phases, and show me each phase running before the next:
   - **Phase 1:** design system + home + one tool (PDF) end-to-end, deployed to a preview URL.
   - **Phase 2:** photos + merge tools, PWA, analytics, in-app browser handling.
   - **Phase 3:** polish: mascot animations, OG images, performance budget, e2e tests.
3. Keep all user-facing copy in one Arabic strings file so I can edit the wording without touching code.
4. Acceptance criteria for every tool: works inside the Instagram in-app browser on Android and iOS (or clearly guides the user out); works offline after the first visit; never uploads a file; finishes 20 photos on a mid-range Android in under about 10 seconds.

Reference attached: `index.html` (v1 prototype). Reuse its logic and wording where it is good; redesign everything else to the identity above.

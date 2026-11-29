# كودي ☕ Coody

> البرمجة على قد العقل. أدوات صغيرة بتحل مشاكل يومية، وكلها بتشتغل **جوه موبايل المستخدم**. مفيش ولا ملف بيترفع على سيرفر.

كل Reel على [@c0ody](https://www.instagram.com/c0ody/) ليها أداة هنا وليها لينك مباشر، زي `/t/pdf`. اللينك ده هو اللي بيتبعت في الـ DM.

---

## التحديثات اليومية (من غير ما تفهم في الكود)

| عايز تعمل إيه | الملف | إزاي |
|---|---|---|
| تغيّر أي كلام في الأبلكيشن | [`src/strings/ar.ts`](src/strings/ar.ts) | غيّر الجملة بين علامتي التنصيص `"…"` بس |
| تغيّر كلام الكوباية (الترحيب، الهزار، الردود) | `src/strings/ar.ts` ← `mascot` و `pdf.coach` | زي اللي فوق |
| تحط لينك Colab لحلقة | [`src/tools.ts`](src/tools.ts) | املى `colabUrl: "https://colab…"` |
| تشغّل أداة كانت «قريب» | `src/tools.ts` | غيّر `status: "soon"` لـ `status: "ready"` (بعد ما الأداة تتبني) |
| تغيّر الشريط المتحرك تحت الهيرو | `src/strings/ar.ts` ← `home.marquee` | زوّد أو امسح سطر |

> ختم «جديد» **بيتحط لوحده** على أحدث حلقتين. مش محتاج تشيله أو تحطه بإيدك.

## حلقة جديدة = أداة جديدة (للمطوّر)

1. اعمل فولدر `src/tools/<id>/index.tsx`، والـ default export يبقى component بياخد `{ tool }`.
   ابني الصفحة من القطع الجاهزة في [`src/components/ui.tsx`](src/components/ui.tsx):
   `Segment`, `Switch`, `WorkingStage`, `ResultCard`, `Oops`, `Coach` + `useCoach`.
2. حط الكلام بتاعها في `src/strings/ar.ts` تحت مفتاح باسمها.
3. زوّد سطر في `TOOLS` جوه `src/tools.ts`:
   ```ts
   { id: "heic", icon: "photos", titleAr: ar.heic.title, shortAr: ar.heic.short,
     episode: 7, colabUrl: "", status: "ready", load: () => import("./tools/heic") }
   ```
4. خلاص. الهوم، اللينك المباشر `/t/heic`، والـ analytics بيقروا من السطر ده لوحدهم.
5. الشغل التقيل (صور، zip، إكسيل) يتعمل في Web Worker. شوف `src/tools/pdf/client.ts` كمثال.

## الماسكوت (كوباية الشاي)

- الوضعيات في `public/mascot/*.webp`، ومقطوعة من [`brand/mascot-sheet.webp`](brand/mascot-sheet.webp) (شبكة 3×2 على خلفية خضرا).
- عندك وضعية جديدة؟ ارسمها على **نفس الخلفية الخضرا ونفس المقاس**، وحطها في الشيت، وزوّد اسمها في `POSES` جوه [`scripts/cut-assets.mjs`](scripts/cut-assets.mjs)، وبعدين:
  ```bash
  npm run assets
  ```
- الحركات (بيتنفس، بيعرق، بينط، بيدوخ…) معمولة بالكود في [`src/styles/mascot.css`](src/styles/mascot.css). المود بيتحدد من [`src/components/Mascot.tsx`](src/components/Mascot.tsx).
- وضعيات ناقصة ومحتاجينها: **بيشرب شاي** (شاشة النجاح) و**بيعرق وهو شغال**.

## ذاكرة المستخدم (على موبايله بس)

[`src/lib/memory.ts`](src/lib/memory.ts) بيحفظ في `localStorage` عدد الزيارات، وآخر أداة، وعدد الملفات. من خلالها الكوباية بتقول «نوّرت تاني» و«نكمّل…؟»، والهوم بيعرض «وفّرت حوالي X دقيقة». ولا حاجة من دي بتخرج من الموبايل.

## التشغيل

```bash
npm install
npm run dev      # http://localhost:5173  (‎?intro يشغّل الانترو تاني)
npm test         # اختبارات
npm run build    # نسخة الرفع في dist/
```

## الرفع (Vercel)

الريبو ده لو اتربط بـ Vercel، أي `push` على `main` بيترفع لوحده. الإعدادات في [`vercel.json`](vercel.json)، وفيه SPA fallback علشان اللينكات المباشرة تشتغل.

لو عايز تفعّل الإحصائيات (Umami، من غير cookies)، حط في إعدادات المشروع على Vercel:
`VITE_UMAMI_ID=<website id>`

## الهيكل

```
src/
  tools.ts          ← قايمة الأدوات (المصدر الوحيد)
  strings/ar.ts     ← كل الكلام العربي
  components/       ← Mascot, Intro, Skyline, ToolIcon, InAppBanner, ui (القطع المشتركة)
  pages/            ← Home, ToolPage
  tools/pdf/        ← حلقة 6: engine (بيشتغل في Worker) + الواجهة
  lib/              ← router, analytics, memory, share, env, fx
  styles/           ← tokens.css (الألوان والمقاسات) + باقي الستايلات
brand/              ← المصادر: اللوجو، شيت الماسكوت، البريف، النسخة الأولى
scripts/cut-assets.mjs ← بيقطّع اللوجو والماسكوت والأيقونات
```

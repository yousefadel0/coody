# برومبت الموشن جرافيك للريلز

> بتبعت البرومبت ده مع الصوت. انسخ **الجزء الثابت** كله، وتحته **بلوك الحلقة** بتاعة الريل. ولو الأداة بتسمح بمرفقات، ارفع معاه الملفات اللي في «المرفقات».

## المرفقات
- الصوت (الـ voice over)
- اللوجو: `public/brand/wordmark.webp`
- يوسف (صور مقصوصة من غير خلفية، أحسن للتحريك): `public/characters/host/` ← `amazed@2x.png`، `pointing@2x.png`، `wink@2x.png`، `shocked@2x.png`، `sipping@2x.png`، `laughing@2x.png`
- الكوباية (من غير خلفية): `public/mascot/` ← `celebrate.webp`، `shocked.webp`، `point.webp`، `idea.webp`
- تسجيل شاشة لوضع العرض بتاع الأداة (مثلاً `coody-sepia.vercel.app/t/jamaeya?demo=1`) على موبايل

## الجزء الثابت

```text
ROLE
You are a world-class motion designer and creative director. Make a vertical Instagram Reel that feels like a vintage Egyptian cinema poster came alive: bold, warm, funny, and premium. Every frame must look intentional. Impress in the first second and never let the energy drop.

FORMAT
- 9:16, 1080x1920, 30fps. Length = exactly the length of the attached voice-over.
- Keep all text and faces inside the safe zone: 150px clear at top, 380px clear at bottom, 120px clear on the right (Instagram UI).

THE VOICE-OVER IS THE MASTER CLOCK
- Transcribe the voice-over first. Every visual change lands on a word, a syllable or a pause in it.
- Key words in the voice-over pop on screen as kinetic type at the exact moment they are spoken.
- Cut or transform on every sentence end. No shot holds longer than 1.5 seconds without new motion.
- Small, punchy SFX on every pop, stamp and transition (whoosh, paper slap, stamp thud, glass clink, cash register "ching" for money). SFX sit under the voice, never over it. No music bed louder than -18 dB under the voice.

VISUAL WORLD (use these exact colors)
- Poster red #B5322B, deep red #8E241F, sun yellow #F2B632, deep sun #D9952A, paper cream #FBF6EA, ink #1E1B18, navy #141B2D, olive #2F3B2A, success green #2E7D4F.
- Backgrounds: rotating sunburst rays in sun yellow/deep sun, halftone dots, light paper grain, subtle film flicker and gate weave. Occasional navy "night" scene for contrast.
- Graphic devices: red ribbon banners with folded ends, rubber-stamp slams (rotated -8°, ink texture), torn-paper reveals, retro ticket and price-tag shapes, a Cairo skyline silhouette (minarets, domes, palms) along the bottom edge.
- Thick ink outlines (6px) and hard drop shadows offset down-right, like printed posters. No glossy gradients, no glassmorphism, no neon, no generic corporate stock footage.

CHARACTERS (from the attached images, never redesign them)
- Youssef (the host, an engineer who builds tools that save people time) and his tea glass are ONE duo. They are the stars of every scene.
- The tea glass mirrors Youssef's emotion: when he is amazed, it jumps and sparkles; when he winks, it winks; when he is shocked, the tea splashes; when he sips, steam curls up.
- Animate them as cut-out poster characters: squash-and-stretch pops, head tilts, little bounces on stressed syllables. Lip-sync is not required; react to the voice instead.
- They joke WITH the viewer, never AT them.
- Use ONLY the attached character images. If no character images are attached, do NOT draw or generate any person or mascot: leave the right third of the frame empty (sunburst only) so they can be added later.

MOTION LANGUAGE
- Snappy ease-out with overshoot (back-out) on every entrance; quick ease-in on exits.
- Kinetic Arabic typography: words slam in, scale from 140% to 100% with a 2-frame shake, then settle.
- Match cuts and whip pans between scenes; use the tea glass or a stamp as the transition object.
- Phone screen recordings sit inside a slightly tilted phone frame that floats and parallaxes over the sunburst; zoom-punch into the exact button being tapped, with a red circle highlight and a tap ripple.
- Numbers count up fast and land with a stamp.
- One "wow" moment around the middle: a full-screen reveal with the sunburst spinning faster, confetti made of paper and tea leaves, and Youssef amazed.

ARABIC TEXT RULES
- Egyptian Arabic, right-to-left, correctly joined letters (never broken or reversed). Display font Lalezar (or the closest bold Arabic poster font); small text in Cairo.
- Maximum 5 words on screen at once. Cream text on red, or ink text on yellow. Always readable on a phone in sunlight.
- Use only the on-screen lines given below plus the key words of the voice-over. Do not invent claims or prices.

STRUCTURE (follow the voice-over, these are proportions)
1. HOOK (first 0-2s): the problem in one image + the hook line slamming in. Youssef shocked, the glass splashes. This must stop the scroll.
2. PROBLEM (next ~15%): show the pain quickly and with humor.
3. THE TOOL (~50%): the screen recording, punched in on each step, each step labeled with 2-3 words.
4. WOW (~15%): the result reveal, biggest moment of the video.
5. CTA (last 3s): end card (see below), Youssef pointing at the comment button, the glass winking.

END CARD (always)
- Red ribbon: «مش سحر… ده كودي ✨»
- Under it on a cream pill: «شغل ساعة في شفطة شاي ☕»
- Big ticket-shaped box: «اكتب «[KEYWORD]» في الكومنت ⬇️»
- Small: «ملفاتك مش بتخرج من موبايلك 🔒» and the handle @c0ody
- The Coody wordmark stamps in last.

NEVER
- No real phone numbers, names, faces or chats on screen except the demo data in the screen recording.
- No other brands' logos except the platform the episode is about (WhatsApp, Instagram), and only small.
- No text over faces, no text in the unsafe zones, no static frame longer than 1.5s, no slow fades.
```

## بلوكات الحلقات (حط واحد تحت الجزء الثابت)

### حلقة 8: أشباح جروب الواتساب
```text
EPISODE
- Tool: "أشباح جروب الواتساب" — finds the silent members of a WhatsApp group from the exported chat, on the phone, without uploading anything.
- Keyword: أشباح
- Hook line on screen: «الجروب فيه 200 واحد… وبيتكلم 5 بس؟ 👻»
- Visual idea: group member avatars as little cut-out heads; the silent ones turn into cartoon ghosts and float up, Youssef shines the tea glass like a flashlight to catch them.
- Step labels: «صدّر الشات» ← «افتحه في كودي» ← «طلّع الأشباح»
- Wow moment: the ghost ranking card flips in like a cinema ticket, with the top "ghost" stamped «👻 أشبح واحد».
- Use the WhatsApp green #25D366 only as a tiny accent.
```

### حلقة 9: مين مش عاملك فولو باك؟
```text
EPISODE
- Tool: "مين مش عاملك فولو باك؟" — compares your Instagram followers and following from Instagram's own data download, on the phone, no password, no app.
- Keyword: فولو
- Hook line on screen: «مين مش عاملك فولو باك… من غير ما تدي باسوردك لحد؟»
- Visual idea: two columns of profile circles (followers / following) slide toward each other like a dance; the ones without a match get a red stamp «مش راجع».
- Step labels: «نزّل بياناتك من إنستجرام» ← «افتحها في كودي» ← «شوف الليستة»
- Wow moment: the count of non-followers counts up fast and lands with a stamp; Youssef sips calmly, the glass raises an eyebrow.
- Strong trust beat: a padlock stamp «من غير باسورد 🔒».
```

### حلقة 10: نظّم الجمعية
```text
EPISODE
- Tool: "نظّم الجمعية" — sets up a rotating savings group (جمعية), does a fair live draw for the turns, and tracks who paid each month.
- Keyword: جمعية
- Hook line on screen: «الجمعية كل شهر خناقة على الدور؟ 😅»
- Visual idea: a vintage lottery drum made of tea glasses spins; names pop out one by one onto a cinema-style schedule board with months.
- Step labels: «اكتب الأسامي» ← «القرعة قدام الكل» ← «تابع مين دفع»
- Wow moment: the draw: drum spins faster, sunburst spins, each name lands with a stamp «الشهر ده»; confetti of paper money and tea leaves. Youssef: amazed; the glass celebrates.
- Joke beat on screen (light, never mocking): «قابض بدري؟ عزومة علينا بقى ☕»
```

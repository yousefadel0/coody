// Everything drawn for the invoice episode, in the PREMIUM look (night navy + gold):
//   node scripts/invoice-art.mjs
//   -> public/og/invoice.jpg                                     (link preview)
//   -> docs/content/videos/ep17-invoice/assets/cover.png         (video cover, 1080x1920)
//   -> docs/content/videos/ep17-invoice/assets/storyboard.png    (6 style frames for Instinct)
import { chromium } from "playwright";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const OUT = "docs/content/videos/ep17-invoice/assets";
const TMP = `${OUT}/.build`;
mkdirSync(TMP, { recursive: true });
const url = (p) => pathToFileURL(resolve(p)).href;
const host = (pose) => url(`brand/characters/cut/${pose}.png`);
const font = (family, file, range = "") => `@font-face{font-family:${family};src:url(${url(`node_modules/${file}`)});font-weight:200 1000;${range}}`;
const AR = "unicode-range:U+0600-06FF,U+200C-200E,U+FB50-FDFF,U+FE70-FEFF;";

const css = `
${font("Lalezar", "@fontsource/lalezar/files/lalezar-latin-400-normal.woff2")}
${font("Lalezar", "@fontsource/lalezar/files/lalezar-arabic-400-normal.woff2", AR)}
${font("Cairo", "@fontsource-variable/cairo/files/cairo-latin-wght-normal.woff2")}
${font("Cairo", "@fontsource-variable/cairo/files/cairo-arabic-wght-normal.woff2", AR)}
*{box-sizing:border-box;margin:0}
body{direction:rtl;font-family:Cairo;color:#fbf6ea;background:#0e1422;overflow:hidden}
.f{position:relative;width:1080px;height:1920px;overflow:hidden;background:radial-gradient(75% 50% at 50% 42%,#3a4a78,#141b2d 62%,#0b101c)}
.f.red{background:radial-gradient(75% 50% at 50% 42%,#c9443b,#8e241f 62%,#4d120f)}
.f.gold{background:radial-gradient(75% 50% at 50% 42%,#ffe09a,#f2b632 60%,#c98a22)}
.rays{position:absolute;inset:-60%;background:repeating-conic-gradient(from 0deg at 50% 47%,rgba(247,210,122,.10) 0 5deg,transparent 5deg 12deg);-webkit-mask:radial-gradient(circle at 50% 47%,#000 5%,transparent 48%)}
.gold .rays{background:repeating-conic-gradient(from 0deg at 50% 47%,rgba(255,255,255,.35) 0 5deg,transparent 5deg 12deg)}
.edge{position:absolute;inset:34px;border:4px solid #e9b949;pointer-events:none}.edge:after{content:"";position:absolute;inset:10px;border:1.5px solid rgba(233,185,73,.55)}
.gold .edge{border-color:#141b2d}.gold .edge:after{border-color:rgba(20,27,45,.5)}
.t{position:absolute;right:110px;left:110px;text-align:center;font:400 118px/1.12 Lalezar;text-shadow:0 8px 0 rgba(0,0,0,.35)}
.gold .t{color:#141b2d;text-shadow:none}
.g{color:#f7d27a}.gold .g{color:#b5322b}
.h{position:absolute;filter:drop-shadow(0 26px 24px rgba(0,0,0,.55))}
.paper{position:absolute;width:560px;padding-bottom:30px;background:#fffdf7;color:#1e1b18;border-radius:8px;box-shadow:0 50px 70px -20px rgba(0,0,0,.8);font-weight:800}
.paper header{display:flex;justify-content:space-between;align-items:center;padding:24px 34px 22px;background:#0e1422;color:#f7d27a;border-bottom:8px solid #f2b632;border-radius:8px 8px 0 0;font:400 52px/1.2 Lalezar}
.paper header small{font:700 24px Cairo;color:#c9bfa6}
.paper p{display:flex;justify-content:space-between;margin:0 34px;padding:16px 0;border-bottom:2px solid #eadfc7;font-size:29px}
.paper .sum{margin:22px 34px 0;padding:10px 24px 16px;background:#f2b632;border:0;font:400 50px/1.3 Lalezar}
.stamp{position:absolute;padding:4px 34px 14px;border:9px solid #2e7d4f;color:#2e7d4f;font:400 84px/1.15 Lalezar;transform:rotate(-10deg);background:rgba(255,253,247,.88)}
.pill{position:absolute;left:50%;transform:translateX(-50%);padding:10px 46px 16px;border-radius:99px;background:#f2b632;color:#141b2d;font:900 46px/1.4 Cairo;white-space:nowrap}
.gold .pill{background:#141b2d;color:#f7d27a}
.note{position:absolute;width:470px;padding:40px 34px;background:#f6eedc;color:#3a332b;font:600 40px/1.9 Cairo;transform:rotate(7deg);box-shadow:0 30px 50px -10px rgba(0,0,0,.7)}
.note s{color:#8e241f;text-decoration-thickness:5px}
.chat{position:absolute;padding:26px 40px 32px;border-radius:12px 44px 44px 44px;background:#dff3d8;color:#1e1b18;font:700 46px/1.7 Cairo;box-shadow:0 30px 50px -14px rgba(0,0,0,.7)}
.badge{position:absolute;padding:2px 26px 10px;border:5px solid #f7d27a;color:#f7d27a;font:400 46px/1.3 Lalezar;transform:rotate(-8deg)}
.wm{position:absolute}
.count{position:absolute;font:400 300px/1 Lalezar;color:#f7d27a;direction:ltr}
.phone{position:absolute;width:520px;height:880px;border:16px solid #05070d;border-radius:62px;background:#e9dcc0;box-shadow:0 0 0 4px #e9b949,0 60px 80px -20px #000;overflow:hidden}
.phone img{width:100%;display:block}
`;
const paper = (style, stamp = "") => `<div class="paper" style="${style}"><header><span>متجر نور</span><small>فاتورة</small></header>
<p><span>شنطة كروس</span><span>420</span></p><p><span>طرحة شيفون × 2</span><span>300</span></p><p><span>شحن</span><span>60</span></p>
<div class="sum" style="display:flex;justify-content:space-between"><span>المطلوب</span><span>780 ج.م</span></div>${stamp}</div>`;
const frame = (cls, body) => `<div class="f ${cls}"><div class="rays"></div>${body}<div class="edge"></div></div>`;
const wm = (s) => `<img class="wm" src="${url("public/brand/wordmark.webp")}" style="${s}">`;
const doc = (w, h, body, extra = "") => `<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><style>${css}body{width:${w}px;height:${h}px}${extra}</style><body>${body}`;

/* cover: everything that matters sits inside the middle 1080x1350 */
const cover = frame("", `
  <div class="t" style="top:330px;font-size:150px">فاتورة<br><span class="g">في 20 ثانية</span></div>
  ${paper("left:110px;top:800px;transform:rotate(-7deg)")}
  <img class="h" src="${host("amazed")}" style="width:700px;right:54px;top:930px">
  <div class="stamp" style="left:84px;top:1300px;font-size:66px;border-width:7px;background:#fffdf7">تم الدفع</div>
  <div class="pill" style="top:1530px">باسم محلك</div>
  <div class="badge" style="right:120px;top:210px">حلقة 17</div>${wm("width:210px;left:110px;top:150px")}`);

const frames = [
  frame("red", `<div class="t" style="top:250px">الفاتورة<br>تطلع لوحدها؟!</div>
    <div class="note" style="left:130px;top:680px">شنطة 420<br>طرحه ×2 .. 300<br><s>شحن 50</s> 60<br>يبقى كام؟ 🤔</div>
    <img class="h" src="${host("shocked")}" style="width:820px;right:-60px;top:950px">`),
  frame("", `<div class="t" style="top:200px;font-size:110px">الصق <span class="g">رسالة الزبون</span></div>
    <div class="chat" style="right:110px;top:400px">عايزة شنطة كروس<br>وطرحتين شيفون لو سمحت 🌸<br>منة 01000000000</div>
    <div class="phone" style="left:120px;top:850px;transform:rotate(-4deg)"><img src="SHOT"></div>
    <img class="h" src="${host("pointing")}" style="width:560px;right:-10px;top:1220px">`),
  frame("", `${paper("left:260px;top:560px;transform:scale(1.45);transform-origin:top center")}<div class="t" style="top:240px">بُص بقى <span class="g">الشياكة</span></div>
    <img class="h" src="${host("sipping")}" style="width:520px;right:20px;top:1310px">`),
  frame("gold", `<div class="t" style="top:260px">مين <span class="g">لسه عليه؟</span></div>
    ${paper("left:110px;top:640px;transform:rotate(-9deg)")}${paper("left:330px;top:760px;transform:rotate(6deg)", `<div class="stamp" style="left:70px;top:190px;color:#b5322b;border-color:#b5322b">عليه 380</div>`)}
    <img class="h" src="${host("mischievous")}" style="width:700px;right:-30px;top:1180px">`),
  frame("", `${paper("left:260px;top:600px;transform:scale(1.3) rotate(-3deg)", `<div class="stamp" style="left:80px;top:180px;font-size:110px">تم الدفع</div>`)}
    <div class="t" style="top:260px">الفلوس <span class="g">وصلت</span></div><img class="h" src="${host("laughing")}" style="width:640px;right:0;top:1200px">`),
  frame("", `${wm("width:460px;left:310px;top:230px")}<div class="t" style="top:640px;font-size:96px">اكتب <span class="g">«فاتورة»</span><br>في الكومنت</div>
    <div class="pill" style="top:930px">15 فاتورة ببلاش كل شهر</div><img class="h" src="${host("wink")}" style="width:780px;left:150px;top:1080px">`),
];
const labels = ["1. الهوك", "2. اللصق", "3. الكشف", "4. الدفتر", "5. الختم", "6. النهاية"];

const og = `<div class="f" style="width:1200px;height:630px"><div class="rays"></div>
  <div class="t" style="right:60px;left:520px;top:120px;font-size:104px;text-align:right">فاتورة<br><span class="g">في 20 ثانية</span></div>
  <div class="pill" style="left:auto;right:60px;transform:none;top:400px;font-size:32px">باسم محلك، وتتبعت واتساب</div>
  ${paper("left:70px;top:64px;transform:rotate(-6deg) scale(.86);transform-origin:top left")}<div class="edge" style="inset:18px"></div></div>`;

const browser = await chromium.launch();
async function shot(name, w, h, html, path, opts = {}, scale = 1) {
  writeFileSync(`${TMP}/${name}.html`, html);
  const p = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
  await p.goto(url(`${TMP}/${name}.html`));
  await p.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await p.screenshot({ path, ...opts });
  await p.close();
  console.log(path);
}
// the real form, from the running app if there is one (npm run dev), so the frame shows the true screen
const app = process.argv[2] ?? "http://localhost:5173";
const phone = await browser.newPage({ viewport: { width: 390, height: 660 }, deviceScaleFactor: 2 });
await phone.addInitScript(() => localStorage.setItem("coody.intro.v1", "1"));
await phone.goto(`${app}/t/invoice?demo=1`);
await phone.locator(".inv-paste").click(); // the demo message fills the form
await phone.locator(".inv-found").waitFor();
await phone.locator(".inv-bar").evaluate(() => window.scrollTo(0, document.querySelector(".inv-customer").getBoundingClientRect().top + scrollY - 60));
await phone.waitForTimeout(500);
await phone.screenshot({ path: `${TMP}/form.png` });
await phone.close();

await shot("cover", 1080, 1920, doc(1080, 1920, cover), `${OUT}/cover.png`);
await shot("og", 1200, 630, doc(1200, 630, og), "public/og/invoice.jpg", { type: "jpeg", quality: 84 });
const cells = frames.map((f, i) => `<figure><div class="z">${f.replace("SHOT", url(`${TMP}/form.png`))}</div><figcaption>${labels[i]}</figcaption></figure>`).join("");
await shot("board", 1500, 1830, doc(1500, 1830, `<main>${cells}</main>`, `main{display:grid;grid-template-columns:repeat(3,1fr);gap:24px;padding:30px}figure{width:464px}.z{width:464px;height:825px;overflow:hidden}.z>.f{zoom:.4296}figcaption{padding-top:6px;text-align:center;font:400 34px/1.3 Lalezar;color:#f7d27a}`), `${OUT}/storyboard.png`);
await browser.close();
rmSync(TMP, { recursive: true, force: true });

// Cuts the brand source images in /brand into web-ready assets in /public.
//   node scripts/cut-assets.mjs
// - mascot-sheet.webp (3x2 poses on green screen) -> public/mascot/<pose>.webp (transparent, chroma keyed + despilled)
// - logo-source.webp (poster)                      -> public/brand/wordmark.webp (wordmark cut from the poster)
//                                                   -> public/icons/*.png, public/og/home.jpg
import sharp from "sharp";
import { mkdirSync } from "node:fs";

const SRC = "brand";
const OUT = "public";
for (const d of ["mascot", "brand", "icons", "og"]) mkdirSync(`${OUT}/${d}`, { recursive: true });

/* ---------------- mascot ---------------- */
// Order on the sheet, left->right, top->bottom.
const POSES = ["point", "shocked", "idea", "celebrate", "thinking", "dizzy"];

async function cutMascot() {
  const img = sharp(`${SRC}/mascot-sheet.webp`).ensureAlpha();
  const { width, height } = await img.metadata();
  const { data } = await img.raw().toBuffer({ resolveWithObject: true });
  const cols = 3, rows = 2, cw = Math.floor(width / cols), ch = Math.floor(height / rows);

  // chroma key + despill, in place
  for (let i = 0; i < data.length; i += 4) {
    let r = data[i], g = data[i + 1], b = data[i + 2];
    const mx = Math.max(r, b);
    const d = g - mx; // green dominance
    let a = 1;
    if (d > 28) a = 1 - Math.min(1, (d - 28) / (110 - 28));
    if (g > mx) g = Math.round(mx + (g - mx) * 0.15); // despill: kill the green cast on edges & steam
    data[i + 1] = g;
    data[i + 3] = Math.round(a * 255);
  }

  for (let k = 0; k < POSES.length; k++) {
    const cx = (k % cols) * cw, cy = Math.floor(k / cols) * ch;
    const cell = Buffer.alloc(cw * ch * 4);
    for (let y = 0; y < ch; y++) data.copy(cell, y * cw * 4, ((cy + y) * width + cx) * 4, ((cy + y) * width + cx + cw) * 4);
    // all poses share one canvas size so swapping moods never makes the glass jump
    await sharp(cell, { raw: { width: cw, height: ch, channels: 4 } })
      .resize(400, 400 * ch / cw | 0)
      .webp({ quality: 82, alphaQuality: 90, effort: 6 })
      .toFile(`${OUT}/mascot/${POSES[k]}.webp`);
    console.log("mascot", POSES[k]);
  }
}

/* ---------------- logo wordmark ---------------- */
// The wordmark has a thick dark outline. Flood-fill the bright poster background from the crop edge;
// the outline stops the fill, so the letters survive with their real hand-made texture.
async function cutWordmark() {
  const crop = { left: 120, top: 100, width: 860, height: 680 };
  const { data, info } = await sharp(`${SRC}/logo-source.webp`).extract(crop).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height;
  const lum = i => 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
  const T = 118;
  const bg = new Uint8Array(W * H);
  const q = new Int32Array(W * H); let qh = 0, qt = 0;
  const push = p => { if (!bg[p] && lum(p * 4) > T) { bg[p] = 1; q[qt++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (qh < qt) {
    const p = q[qh++], x = p % W, y = (p / W) | 0;
    if (x > 0) push(p - 1); if (x < W - 1) push(p + 1);
    if (y > 0) push(p - W); if (y < H - 1) push(p + W);
  }
  // 2) background pockets trapped between letters: bright regions too thick to be the yellow letter stroke
  const bright = new Uint8Array(W * H);
  for (let p = 0; p < W * H; p++) bright[p] = !bg[p] && lum(p * 4) > T ? 1 : 0;
  const R = 7, S = new Int32Array((W + 1) * (H + 1)); // integral image
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
    S[(y + 1) * (W + 1) + x + 1] = bright[y * W + x] + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
  const box = (x0, y0, x1, y1) => S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0];
  qh = qt = 0;
  const pushPocket = p => { if (bright[p] && !bg[p]) { bg[p] = 1; q[qt++] = p; } };
  for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++)
    if (bright[y * W + x] && box(x - R, y - R, x + R + 1, y + R + 1) === (2 * R + 1) ** 2) pushPocket(y * W + x);
  while (qh < qt) {
    const p = q[qh++], x = p % W, y = (p / W) | 0;
    if (x > 0) pushPocket(p - 1); if (x < W - 1) pushPocket(p + 1);
    if (y > 0) pushPocket(p - W); if (y < H - 1) pushPocket(p + W);
  }
  // 3) keep only the biggest solid blob (the wordmark) - drops the steam and the glass rim at the bottom
  const comp = new Int32Array(W * H).fill(-1); let best = -1, bestN = 0, id = 0;
  for (let s = 0; s < W * H; s++) {
    if (bg[s] || comp[s] >= 0) continue;
    qh = qt = 0; q[qt++] = s; comp[s] = id; let n = 0;
    while (qh < qt) {
      const p = q[qh++], x = p % W, y = (p / W) | 0; n++;
      for (const nb of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1])
        if (nb >= 0 && !bg[nb] && comp[nb] < 0) { comp[nb] = id; q[qt++] = nb; }
    }
    if (n > bestN) { bestN = n; best = id; }
    id++;
  }
  const alpha = Buffer.alloc(W * H);
  for (let p = 0; p < W * H; p++) alpha[p] = comp[p] === best ? 255 : 0;
  const soft = await sharp(alpha, { raw: { width: W, height: H, channels: 1 } }).blur(0.8).extractChannel(0).raw().toBuffer();
  for (let p = 0; p < W * H; p++) data[p * 4 + 3] = soft[p];
  await sharp(data, { raw: { width: W, height: H, channels: 4 } })
    .trim({ threshold: 1 })
    .resize({ width: 720 })
    .webp({ quality: 84, alphaQuality: 90, effort: 6 })
    .toFile(`${OUT}/brand/wordmark.webp`);
  console.log("wordmark");
}

/* ---------------- icons + og ---------------- */
async function icons() {
  const logo = `${SRC}/logo-source.webp`;
  for (const s of [192, 512]) await sharp(logo).resize(s, s).png({ palette: true, quality: 85, effort: 10 }).toFile(`${OUT}/icons/icon-${s}.png`);
  await sharp(logo).resize(180, 180).png({ palette: true, quality: 85 }).toFile(`${OUT}/icons/apple-touch-icon.png`);
  await sharp(logo).resize(48, 48).png().toFile(`${OUT}/icons/favicon-48.png`);
  // maskable: keep the logo inside the 80% safe zone on sun yellow
  const inner = await sharp(logo).resize(400, 400).png().toBuffer();
  await sharp({ create: { width: 512, height: 512, channels: 4, background: "#F2B632" } })
    .composite([{ input: inner, gravity: "center" }]).png({ palette: true, quality: 85, effort: 10 }).toFile(`${OUT}/icons/maskable-512.png`);
  // OG card 1200x630: poster on the left half, cream paper elsewhere
  const poster = await sharp(logo).resize(630, 630).png().toBuffer();
  await sharp({ create: { width: 1200, height: 630, channels: 3, background: "#B5322B" } })
    .composite([{ input: poster, left: 285, top: 0 }]).jpeg({ quality: 82 }).toFile(`${OUT}/og/home.jpg`);
  console.log("icons + og");
}

/* ---------------- per-tool link preview cards (1200x630) ---------------- */
// Same drawings as src/components/ToolIcon.tsx, scaled up for the card.
const TOOL_ICONS = {
  wrapped: `<rect x="8" y="24" width="48" height="32" rx="3" fill="#B5322B"/><rect x="5" y="16" width="54" height="11" rx="3" fill="#F2B632"/><path d="M32 16v40" stroke="#FBF6EA" stroke-width="6"/><path d="M32 16v40"/><path d="M32 16c-6-10-18-9-14-2 3 4 14 2 14 2zM32 16c6-10 18-9 14-2-3 4-14 2-14 2z" fill="#F2B632"/><path d="M16 38l3 3 6-7M40 44h10" stroke="#FBF6EA" stroke-width="2.5"/>`,
  jamaeya: `<circle cx="22" cy="44" r="14" fill="#F2B632"/><path d="M22 36v16M18 40c0-3 8-3 8 0s-8 3-8 6 8 3 8 0" stroke-width="2.2"/><rect x="30" y="6" width="28" height="28" rx="6" fill="#FBF6EA" transform="rotate(12 44 20)"/><circle cx="38" cy="14" r="2.6" fill="#B5322B" stroke="none"/><circle cx="50" cy="26" r="2.6" fill="#B5322B" stroke="none"/><circle cx="44" cy="20" r="2.6" fill="#B5322B" stroke="none"/>`,
  followback: `<circle cx="20" cy="18" r="8" fill="#F2B632"/><path d="M6 42c0-9 6-14 14-14s14 5 14 14z" fill="#F2B632"/><circle cx="45" cy="22" r="7" fill="#FBF6EA"/><path d="M33 44c0-8 5-12 12-12s12 4 12 12z" fill="#FBF6EA"/><path d="M10 55h40M44 51l6 4-6 4" stroke="#B5322B"/><path d="M24 50l7 9M31 50l-7 9" stroke="#B5322B" stroke-width="3.5"/>`,
  whatsapp: `<path d="M8 8h48a4 4 0 0 1 4 4v30a4 4 0 0 1-4 4H26L13 57V46H8a4 4 0 0 1-4-4V12a4 4 0 0 1 4-4z" fill="#2E7D4F"/><path d="M23 39V24a9 9 0 0 1 18 0v15l-4.5-3-4.5 3-4.5-3z" fill="#FBF6EA"/><circle cx="28.5" cy="25" r="1.8" fill="#1E1B18" stroke="none"/><circle cx="35.5" cy="25" r="1.8" fill="#1E1B18" stroke="none"/>`,
  split: `<path d="M12 5h34v50l-5.7-4-5.7 4-5.6-4-5.7 4-5.6-4-5.7 4z" fill="#FBF6EA"/><path d="M18 15h22M18 23h22M18 31h13" stroke-width="2.5"/><circle cx="47" cy="45" r="11" fill="#F2B632"/><path d="M47 39v12M43.5 42.5c0-2 7-2 7 .5s-7 2-7 4.5 7 2.5 7 .5" stroke-width="2"/>`,
  pdf: `<path d="M14 6h26l12 12v38a3 3 0 0 1-3 3H14a3 3 0 0 1-3-3V9a3 3 0 0 1 3-3z" fill="#FBF6EA"/><path d="M40 6v12h12" fill="#EADFC7"/><path d="M18 24h20M18 30h26" stroke-width="2.5"/><rect x="6" y="36" width="40" height="17" rx="3" fill="#B5322B"/><path d="M12 40v9M12 40h4a2.5 2.5 0 0 1 0 5h-4M22 40v9h3a4.5 4.5 0 0 0 0-9zM34 40v9M34 40h6M34 44.5h5" stroke="#FBF6EA" stroke-width="2.2"/>`,
  photos: `<path d="M6 20a3 3 0 0 1 3-3h14l5 5h27a3 3 0 0 1 3 3v28a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#F2B632"/><g transform="rotate(-10 30 20)"><rect x="18" y="6" width="28" height="24" rx="2" fill="#FBF6EA"/><circle cx="38" cy="13" r="3.5" fill="#B5322B" stroke-width="2"/><path d="M21 27l8-9 6 6 4-4 5 7" fill="#2F3B2A" stroke-width="2"/></g><path d="M6 30h52v23a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3z" fill="#D9952A"/><path d="M20 43h24" stroke="#FBF6EA"/>`,
  merge: `<rect x="5" y="6" width="22" height="20" rx="2" fill="#FBF6EA"/><rect x="37" y="6" width="22" height="20" rx="2" fill="#FBF6EA"/><path d="M5 13h22M16 6v20M37 13h22M48 6v20" stroke-width="2"/><path d="M16 30l10 8M48 30l-10 8" stroke="#B5322B" stroke-width="3.5"/><rect x="12" y="38" width="40" height="22" rx="3" fill="#2E7D4F"/><path d="M12 45h40M12 52h40M25 38v22M39 38v22" stroke="#FBF6EA" stroke-width="2"/>`,
};
const TOOL_POSE = { wrapped: "celebrate", jamaeya: "celebrate", pdf: "celebrate", photos: "idea", merge: "point", followback: "shocked", whatsapp: "thinking", split: "celebrate" };

function raysSvg(w, h, cx, cy) {
  let rays = "";
  for (let i = 0; i < 36; i += 2) {
    const a1 = (i * 10 * Math.PI) / 180, a2 = ((i + 1) * 10 * Math.PI) / 180, R = 1600;
    rays += `<path d="M${cx} ${cy}L${cx + R * Math.cos(a1)} ${cy + R * Math.sin(a1)}L${cx + R * Math.cos(a2)} ${cy + R * Math.sin(a2)}z" fill="#F7D27A"/>`;
  }
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#F2B632"/>${rays}<rect x="9" y="9" width="${w - 18}" height="${h - 18}" fill="none" stroke="#B5322B" stroke-width="18"/><rect x="21" y="21" width="${w - 42}" height="${h - 42}" fill="none" stroke="#2F3B2A" stroke-width="4"/></svg>`);
}

async function ogCards() {
  const W = 1200, H = 630;
  const wordmark = await sharp(`${OUT}/brand/wordmark.webp`).resize({ width: 560 }).png().toBuffer();
  const wmMeta = await sharp(wordmark).metadata();
  for (const [id, paths] of Object.entries(TOOL_ICONS)) {
    const icon = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="230" height="230" viewBox="-14 -14 92 92"><circle cx="32" cy="32" r="44" fill="#FBF6EA" stroke="#1E1B18" stroke-width="3"/><g fill="none" stroke="#1E1B18" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${paths}</g></svg>`,
    );
    const mascot = await sharp(`${OUT}/mascot/${TOOL_POSE[id]}.webp`).resize(400, 400).png().toBuffer();
    await sharp(raysSvg(W, H, 300, 330))
      .composite([
        { input: mascot, left: 120, top: 190 },
        { input: icon, left: 60, top: 40 },
        { input: wordmark, left: W - 560 - 50, top: Math.round((H - wmMeta.height) / 2) },
      ])
      .jpeg({ quality: 84, mozjpeg: true })
      .toFile(`${OUT}/og/${id}.jpg`);
    console.log("og", id);
  }
}

const only = process.argv[2];
if (only === "og") await ogCards();
else {
  await cutMascot();
  await cutWordmark();
  await icons();
  await ogCards();
}

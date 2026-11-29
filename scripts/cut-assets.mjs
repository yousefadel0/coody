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

await cutMascot();
await cutWordmark();
await icons();

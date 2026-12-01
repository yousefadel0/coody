// Cuts the host (كودي) poses from brand/characters/*.jpg into transparent WebP + PNG, 1x and 2x.
//   node scripts/cut-characters.mjs            -> everything
//   node scripts/cut-characters.mjs preview    -> also writes a contact sheet to brand/characters/_preview.png
//
// The art is used exactly as drawn. The only composition we do: for moods the drawings don't have
// (grumpy / dizzy glass in the host's hand), we place the tea glass from the brand's own mascot sheet
// over the happy glass he's holding. Same character, same drawing, different face.
import sharp from "sharp";
import { mkdirSync, rmSync } from "node:fs";

const SRC = "brand/characters";
const OUT = "public/characters/host";
mkdirSync(OUT, { recursive: true });
mkdirSync(`${SRC}/cut`, { recursive: true });

export const POSES = ["mischievous", "shocked", "pointing", "bored", "laughing", "thinking", "amazed", "sipping", "wink"];

/** Remove a flat light background by flood-filling from the edges (the art has thick ink outlines). */
async function cutout(file, isBgColor) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, N = W * H;
  const isBg = (p) => isBgColor(data[p * 4], data[p * 4 + 1], data[p * 4 + 2]);
  const bg = new Uint8Array(N), q = new Int32Array(N);
  let qh = 0, qt = 0;
  const push = (p) => { if (!bg[p] && isBg(p)) { bg[p] = 1; q[qt++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  const flood = () => { while (qh < qt) { const p = q[qh++], x = p % W, y = (p / W) | 0; if (x > 0) push(p - 1); if (x < W - 1) push(p + 1); if (y > 0) push(p - W); if (y < H - 1) push(p + W); } };
  flood();
  // background pockets trapped between arm and body: background-coloured areas thicker than any highlight
  const R = 9, S = new Int32Array((W + 1) * (H + 1));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) S[(y + 1) * (W + 1) + x + 1] = (!bg[y * W + x] && isBg(y * W + x) ? 1 : 0) + S[y * (W + 1) + x + 1] + S[(y + 1) * (W + 1) + x] - S[y * (W + 1) + x];
  const box = (x0, y0, x1, y1) => S[y1 * (W + 1) + x1] - S[y0 * (W + 1) + x1] - S[y1 * (W + 1) + x0] + S[y0 * (W + 1) + x0];
  qh = qt = 0;
  for (let y = R; y < H - R; y++) for (let x = R; x < W - R; x++) if (!bg[y * W + x] && isBg(y * W + x) && box(x - R, y - R, x + R + 1, y + R + 1) === (2 * R + 1) ** 2) push(y * W + x);
  flood();
  // drop specks (loose halftone dots outside the outline)
  const comp = new Int32Array(N).fill(-1), sizes = [];
  let id = 0;
  for (let s = 0; s < N; s++) {
    if (bg[s] || comp[s] >= 0) continue;
    qh = qt = 0; q[qt++] = s; comp[s] = id; let n = 0;
    while (qh < qt) { const p = q[qh++], x = p % W, y = (p / W) | 0; n++; for (const nb of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) if (nb >= 0 && !bg[nb] && comp[nb] < 0) { comp[nb] = id; q[qt++] = nb; } }
    sizes.push(n); id++;
  }
  const alpha = Buffer.alloc(N);
  for (let p = 0; p < N; p++) alpha[p] = !bg[p] && sizes[comp[p]] > 250 ? 255 : 0;
  const soft = await sharp(alpha, { raw: { width: W, height: H, channels: 1 } }).blur(0.6).extractChannel(0).raw().toBuffer();
  for (let p = 0; p < N; p++) data[p * 4 + 3] = soft[p];
  return sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}

const white = (r, g, b) => Math.min(r, g, b) > 226 && Math.max(r, g, b) - Math.min(r, g, b) < 24;
const cream = (r, g, b) => r > 205 && g > 192 && b > 165 && r - b < 60 && Math.abs(r - g) < 30; // the paper colour of the sheets

async function exportPose(name, png) {
  // full-size cut-out (1000px) for social images and videos (brand/characters/cut), not shipped in the app
  await sharp(png).png().toFile(`${SRC}/cut/${name}.png`);
  for (const [suffix, size] of [["", 300], ["@2x", 600]]) {
    const img = sharp(png).resize(size, size, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } });
    await img.clone().webp({ quality: 80, alphaQuality: 90, effort: 6 }).toFile(`${OUT}/${name}${suffix}.webp`);
    await img.clone().png({ palette: true, quality: 82, effort: 9 }).toFile(`${OUT}/${name}${suffix}.png`);
  }
}

/** Glass faces for moods the host sheet doesn't have, from the brand mascot sheet (public/mascot). */
async function withGlass(hostPng, teaPose, box, erase) {
  // erase = the happy glass (above the saucer) is removed first, so its raised fists don't peek out.
  // It floats over empty background, so nothing of the host himself is touched.
  const { data, info } = await sharp(hostPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  for (let y = erase.y; y < erase.y + erase.h; y++) for (let x = erase.x; x < erase.x + erase.w; x++) data[(y * info.width + x) * 4 + 3] = 0;
  const cleaned = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  // box = where the held glass + saucer sits in the 1000px host drawing
  const tea = await sharp(`public/mascot/${teaPose}.webp`).trim().resize(box.w, box.h, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toBuffer();
  return sharp(cleaned).composite([{ input: tea, left: box.x, top: box.y }]).png().toBuffer();
}

const cuts = {};
for (const p of POSES) {
  cuts[p] = await cutout(`${SRC}/host-${p}.jpg`, white);
  await exportPose(p, cuts[p]);
  console.log("host", p);
}
// mood composites: same bored drawing, but the glass is grumpy / dizzy with him
const GLASS_BOX_BORED = { x: 40, y: 250, w: 360, h: 460 };
const ERASE_BORED = { x: 20, y: 250, w: 360, h: 380 };
await exportPose("bored-grumpy", await withGlass(cuts.bored, "thinking", GLASS_BOX_BORED, ERASE_BORED));
await exportPose("bored-dizzy", await withGlass(cuts.bored, "dizzy", GLASS_BOX_BORED, ERASE_BORED));
console.log("composites");

// full body (front view from the turnaround) for the first-visit entrance
const turn = await sharp(`${SRC}/host-turnaround.jpg`).extract({ left: 60, top: 0, width: 360, height: 941 }).png().toBuffer();
const tmp = `${OUT}/_front.png`;
await sharp(turn).toFile(tmp);
const front = await cutout(tmp, cream);
rmSync(tmp); // a temp file: must never ship inside public/
await sharp(front).trim().resize({ height: 600 }).webp({ quality: 80, alphaQuality: 90 }).toFile(`${OUT}/fullbody@2x.webp`);
await sharp(front).trim().resize({ height: 300 }).webp({ quality: 80, alphaQuality: 90 }).toFile(`${OUT}/fullbody.webp`);
await sharp(front).trim().resize({ height: 600 }).png({ palette: true }).toFile(`${OUT}/fullbody@2x.png`);
// portrait card for onboarding (kept with its paper background, as drawn)
await sharp(`${SRC}/host-portrait.jpg`).resize({ width: 540 }).webp({ quality: 78 }).toFile(`${OUT}/portrait.webp`);
console.log("fullbody + portrait");

if (process.argv[2] === "preview") {
  const names = [...POSES, "bored-grumpy", "bored-dizzy"];
  const tiles = await Promise.all(names.map((n) => sharp(`${OUT}/${n}.webp`).png().toBuffer()));
  const fb = await sharp(`${OUT}/fullbody.webp`).png().toBuffer();
  await sharp({ create: { width: 300 * 6, height: 600, channels: 3, background: "#B5322B" } })
    .composite([...tiles.map((t, i) => ({ input: t, left: (i % 6) * 300, top: Math.floor(i / 6) * 300 })), { input: fb, left: 1500, top: 300 }])
    .png()
    .toFile(`${SRC}/_preview.png`);
  console.log("preview");
}

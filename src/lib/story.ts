// Instagram-Story result cards (1080x1920 PNG), drawn on a canvas in Coody's poster style.
// Everything happens on the phone. Cards default to counts and fun titles; tools add names
// only when the person flips "اعرض الأسامي".
import { mascotSrc, type Pose } from "../components/Mascot";
import { characters, type HostPose } from "../characters";
import { ar } from "../strings/ar";

export interface StoryLine {
  icon: string;
  label: string;
  value: string;
}
export interface StorySpec {
  kicker: string; // tool name on the ribbon
  title: string; // the big "exposé" line
  lines: StoryLine[];
  footnote?: string;
  mascot: Pose;
  /** كودي + the glass on the card (preferred over the glass alone) */
  host?: HostPose;
}

const W = 1080,
  H = 1920;
const C = { red: "#B5322B", redDeep: "#8E241F", sun: "#F2B632", sunLight: "#F7D27A", paper: "#FBF6EA", cream: "#F6EEDC", olive: "#2F3B2A", ink: "#1E1B18", muted: "#6B6257" };
const DISPLAY = "Lalezar, 'Cairo Variable', sans-serif";
const BODY = "'Cairo Variable', Cairo, sans-serif";

const imgCache = new Map<string, Promise<HTMLImageElement>>();
function loadImg(src: string): Promise<HTMLImageElement> {
  if (!imgCache.has(src))
    imgCache.set(
      src,
      new Promise((res, rej) => {
        const im = new Image();
        im.onload = () => res(im);
        im.onerror = rej;
        im.src = src;
      }),
    );
  return imgCache.get(src)!;
}

function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const next = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(next).width > max && cur) {
      lines.push(cur);
      cur = w;
    } else cur = next;
  }
  if (cur) lines.push(cur);
  return lines;
}

/** Shrink-to-fit a single line. */
function fit(ctx: CanvasRenderingContext2D, text: string, max: number, size: number, family: string, weight = "") {
  let s = size;
  do ctx.font = `${weight} ${s}px ${family}`.trim();
  while (ctx.measureText(text).width > max && (s -= 2) > 18);
  return s;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Card with the brand's chunky offset shadow. */
function card(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, fill: string, shadow = C.olive) {
  roundRect(ctx, x, y + 12, w, h, 30);
  ctx.fillStyle = shadow;
  ctx.fill();
  roundRect(ctx, x, y, w, h, 30);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = C.ink;
  ctx.stroke();
}

export async function renderStory(spec: StorySpec): Promise<Blob> {
  await Promise.all([document.fonts.load(`80px Lalezar`, spec.title), document.fonts.load(`800 40px 'Cairo Variable'`, spec.kicker)]).catch(() => {});
  const [wordmark, mascot] = await Promise.all([loadImg("/brand/wordmark.webp"), loadImg(spec.host ? characters.host[spec.host].webp2x : mascotSrc(spec.mascot))]);

  const cv = document.createElement("canvas");
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext("2d")!;
  ctx.direction = "rtl";
  ctx.textBaseline = "middle";

  // sunburst
  ctx.fillStyle = C.sun;
  ctx.fillRect(0, 0, W, H);
  const cx = W / 2,
    cy = 640;
  ctx.fillStyle = C.sunLight;
  for (let i = 0; i < 36; i += 2) {
    const a1 = (i * Math.PI) / 18,
      a2 = ((i + 1) * Math.PI) / 18;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + 3000 * Math.cos(a1), cy + 3000 * Math.sin(a1));
    ctx.lineTo(cx + 3000 * Math.cos(a2), cy + 3000 * Math.sin(a2));
    ctx.closePath();
    ctx.fill();
  }
  // halftone fading toward the edges
  for (let y = 40; y < H; y += 24)
    for (let x = 40; x < W; x += 24) {
      const d = Math.hypot(x - cx, y - cy) / 1400;
      if (d < 0.35) continue;
      ctx.fillStyle = `rgba(217,149,42,${Math.min(0.55, d * 0.6)})`;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

  // logo
  const wmW = 480,
    wmH = (wordmark.height / wordmark.width) * wmW;
  ctx.drawImage(wordmark, (W - wmW) / 2, 64, wmW, wmH);
  let y = 64 + wmH + 18;

  // ribbon with the tool name
  ctx.font = `64px ${DISPLAY}`;
  const kw = Math.min(900, ctx.measureText(spec.kicker).width + 120);
  ctx.fillStyle = C.ink;
  ctx.fillRect((W - kw) / 2, y + 12, kw, 104);
  ctx.fillStyle = C.red;
  ctx.fillRect((W - kw) / 2, y, kw, 104);
  ctx.lineWidth = 6;
  ctx.strokeStyle = C.ink;
  ctx.strokeRect((W - kw) / 2, y, kw, 104);
  ctx.fillStyle = C.paper;
  ctx.textAlign = "center";
  fit(ctx, spec.kicker, kw - 60, 64, DISPLAY);
  ctx.fillText(spec.kicker, W / 2, y + 56);
  y += 104 + 50;

  // the big line (max 2 lines; shrinks if the line is long)
  let ts = 100;
  let titleLines: string[];
  do {
    ctx.font = `${ts}px ${DISPLAY}`;
    titleLines = wrap(ctx, spec.title, 900);
  } while (titleLines.length > 2 && (ts -= 6) > 56);
  for (const tl of titleLines.slice(0, 2)) {
    ctx.lineJoin = "round";
    ctx.lineWidth = 18;
    ctx.strokeStyle = C.ink;
    ctx.strokeText(tl, W / 2 + 6, y + 60 + 6);
    ctx.strokeText(tl, W / 2, y + 60);
    ctx.fillStyle = C.red;
    ctx.fillText(tl, W / 2, y + 60);
    y += ts * 1.22;
  }
  y += 20;

  // stat lines on a paper card
  // the card must end above the mascot/footer area (~1400px)
  const lines = spec.lines.slice(0, 6);
  if (lines.length) {
    const rowH = Math.min(112, Math.floor((1400 - y - 40) / lines.length)),
      cardH = lines.length * rowH + 40,
      cardX = 70,
      cardW = W - 140;
    card(ctx, cardX, y, cardW, cardH, C.paper);
    lines.forEach((l, i) => {
      const ry = y + 20 + i * rowH + rowH / 2;
      if (i) {
        ctx.strokeStyle = "rgba(30,27,24,.18)";
        ctx.lineWidth = 3;
        ctx.setLineDash([14, 12]);
        ctx.beginPath();
        ctx.moveTo(cardX + 40, ry - rowH / 2);
        ctx.lineTo(cardX + cardW - 40, ry - rowH / 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.textAlign = "right";
      ctx.fillStyle = C.ink;
      ctx.font = `${Math.round(rowH * 0.48)}px ${BODY}`;
      ctx.fillText(l.icon, cardX + cardW - 40, ry);
      fit(ctx, l.label, 470, Math.round(rowH * 0.4), BODY, "800");
      ctx.fillText(l.label, cardX + cardW - 120, ry);
      ctx.textAlign = "left";
      ctx.fillStyle = C.red;
      fit(ctx, l.value, 340, Math.round(rowH * 0.48), DISPLAY);
      ctx.fillText(l.value, cardX + 40, ry + 4);
    });
    y += cardH + 30;
  }

  // footnote bubble
  if (spec.footnote) {
    ctx.font = `800 42px ${BODY}`;
    const fw = Math.min(700, ctx.measureText(spec.footnote).width + 70);
    const fy0 = Math.max(y, 1500);
    card(ctx, W - 70 - fw, fy0, fw, 96, C.paper, C.ink);
    ctx.textAlign = "center";
    ctx.fillStyle = C.ink;
    fit(ctx, spec.footnote, fw - 50, 42, BODY, "800");
    ctx.fillText(spec.footnote, W - 70 - fw / 2, fy0 + 48);
  }

  // the tea glass
  if (spec.host) ctx.drawImage(mascot, 10, 1300, 450, 450);
  else ctx.drawImage(mascot, 40, 1400, 340, 340);

  // footer band
  const fy = 1740;
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, fy + 10, W, 140);
  ctx.fillStyle = C.red;
  ctx.fillRect(0, fy, W, 140);
  ctx.fillStyle = C.paper;
  ctx.textAlign = "center";
  const cta = `${ar.story.cta} ← ${new URL(__SITE__).host}`;
  fit(ctx, cta, W - 120, 50, DISPLAY);
  ctx.fillText(cta, W / 2, fy + 72);

  // poster frame
  ctx.lineWidth = 30;
  ctx.strokeStyle = C.red;
  ctx.strokeRect(15, 15, W - 30, H - 30);
  ctx.lineWidth = 6;
  ctx.strokeStyle = C.olive;
  ctx.strokeRect(36, 36, W - 72, H - 72);

  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
}

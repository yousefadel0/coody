import { characters, type HostPose } from "../../characters";
import { ar } from "../../strings/ar";

export interface VideoSlide {
  id: string;
  tone: "red" | "sun" | "navy" | "olive";
  pose: HostPose;
  kicker: string;
  big: string;
  sub: string;
}

export interface VideoProgress {
  value: number;
}

const WIDTH = 720;
const HEIGHT = 1280;
const FPS = 30;
const SLIDE_SECONDS = 3.25;
const OUTRO_SECONDS = 2.4;
const C = {
  red: "#b5322b",
  redDeep: "#8e241f",
  sun: "#f2b632",
  sunLight: "#f7d27a",
  paper: "#fbf6ea",
  ink: "#1e1b18",
  olive: "#2f3b2a",
  navy: "#141b2d",
};

const TONE: Record<VideoSlide["tone"], { bg: string; fg: string; ray: string }> = {
  red: { bg: C.red, fg: C.paper, ray: "rgba(255,246,223,.1)" },
  sun: { bg: C.sun, fg: C.ink, ray: "rgba(255,255,255,.3)" },
  navy: { bg: C.navy, fg: C.paper, ray: "rgba(242,182,50,.12)" },
  olive: { bg: C.olive, fg: C.paper, ray: "rgba(242,182,50,.12)" },
};

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("video-asset"));
    image.src = src;
  });
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawPosterBackground(ctx: CanvasRenderingContext2D, tone: VideoSlide["tone"], turn: number) {
  const colors = TONE[tone];
  ctx.fillStyle = colors.bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  const cx = WIDTH / 2;
  const cy = HEIGHT * 0.56;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(turn * 0.12);
  for (let i = 0; i < 36; i += 2) {
    const a = (i * Math.PI) / 18;
    const b = ((i + 1) * Math.PI) / 18;
    ctx.fillStyle = colors.ray;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(a) * 1700, Math.sin(a) * 1700);
    ctx.lineTo(Math.cos(b) * 1700, Math.sin(b) * 1700);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // Sparse halftone texture keeps the cinema-poster feel without making the phone render
  // hundreds of dots on every video frame.
  ctx.fillStyle = tone === "sun" ? "rgba(142,36,31,.16)" : "rgba(251,246,234,.12)";
  for (let y = 34; y < HEIGHT; y += 34) {
    for (let x = 24; x < WIDTH; x += 34) {
      const d = Math.hypot(x - cx, y - cy) / WIDTH;
      if (d > 0.34) {
        ctx.beginPath();
        ctx.arc(x, y, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.lineWidth = 14;
  ctx.strokeStyle = C.redDeep;
  ctx.strokeRect(8, 8, WIDTH - 16, HEIGHT - 16);
  ctx.lineWidth = 3;
  ctx.strokeStyle = C.ink;
  ctx.strokeRect(22, 22, WIDTH - 44, HEIGHT - 44);
}

function textLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  return [...lines.slice(0, maxLines - 1), `${lines.slice(maxLines - 1).join(" ").slice(0, 28)}…`];
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, initial: number, font: string): number {
  let size = initial;
  do {
    ctx.font = `900 ${size}px ${font}`;
    if (ctx.measureText(text).width <= maxWidth || size <= 24) return size;
    size -= 3;
  } while (size > 24);
  return size;
}

function drawWrappedText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, size: number, lineHeight: number, color: string, font: string, maxLines: number) {
  ctx.font = `900 ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  const lines = textLines(ctx, text, maxWidth, maxLines);
  lines.forEach((line, i) => ctx.fillText(line, x, y + (i - (lines.length - 1) / 2) * lineHeight, maxWidth));
  return lines.length;
}

function drawProgress(ctx: CanvasRenderingContext2D, index: number, count: number, fraction: number) {
  const gap = 7;
  const margin = 34;
  const width = (WIDTH - margin * 2 - gap * (count - 1)) / count;
  for (let i = 0; i < count; i++) {
    roundedRect(ctx, margin + i * (width + gap), 42, width, 6, 4);
    ctx.fillStyle = "rgba(251,246,234,.38)";
    ctx.fill();
    if (i < index || (i === index && fraction > 0)) {
      roundedRect(ctx, margin + i * (width + gap), 42, width * (i < index ? 1 : fraction), 6, 4);
      ctx.fillStyle = C.paper;
      ctx.fill();
    }
  }
}

function drawSlide(
  ctx: CanvasRenderingContext2D,
  slide: VideoSlide,
  index: number,
  count: number,
  elapsed: number,
  host: HTMLImageElement,
) {
  const tone = TONE[slide.tone];
  drawPosterBackground(ctx, slide.tone, index);
  drawProgress(ctx, index, count, Math.min(1, elapsed / SLIDE_SECONDS));

  // Quick poster-card entrance: a short scale settle gives the result a clear reveal.
  const enter = Math.min(1, elapsed / 0.42);
  const scale = 0.92 + 0.08 * (1 - Math.pow(1 - enter, 3));
  ctx.save();
  ctx.translate(WIDTH / 2, 465);
  ctx.scale(scale, scale);
  ctx.translate(-WIDTH / 2, -465);

  roundedRect(ctx, 68, 150, WIDTH - 136, 82, 26);
  ctx.fillStyle = C.ink;
  ctx.fill();
  roundedRect(ctx, 60, 140, WIDTH - 136, 82, 26);
  ctx.fillStyle = C.red;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 5;
  ctx.stroke();
  drawWrappedText(ctx, slide.kicker, WIDTH / 2, 182, WIDTH - 150, 37, 42, C.paper, "Lalezar, 'Cairo Variable', sans-serif", 1);

  const bigLines = drawWrappedText(ctx, slide.big, WIDTH / 2, 430, WIDTH - 96, fitText(ctx, slide.big, WIDTH - 96, 100, "Lalezar, 'Cairo Variable', sans-serif"), 102, tone.fg, "Lalezar, 'Cairo Variable', sans-serif", 3);
  ctx.save();
  ctx.globalAlpha = 0.94;
  roundedRect(ctx, 80, 590 + bigLines * 22, WIDTH - 160, 138, 28);
  ctx.fillStyle = slide.tone === "sun" ? C.paper : "rgba(30,27,24,.28)";
  ctx.fill();
  ctx.restore();
  drawWrappedText(ctx, slide.sub, WIDTH / 2, 659 + bigLines * 22, WIDTH - 210, 31, 42, slide.tone === "sun" ? C.ink : C.paper, "'Cairo Variable', Cairo, sans-serif", 2);
  ctx.restore();

  // Use the same authored Youssef poses used by the interactive story player.
  const hostSize = 430;
  const bob = Math.sin(elapsed * 4.3) * 8;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,.32)";
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 10;
  ctx.drawImage(host, (WIDTH - hostSize) / 2, HEIGHT - hostSize + 18 + bob, hostSize, hostSize);
  ctx.restore();

  roundedRect(ctx, WIDTH - 260, HEIGHT - 92, 220, 48, 22);
  ctx.fillStyle = C.paper;
  ctx.fill();
  ctx.fillStyle = C.ink;
  ctx.font = "800 23px 'Cairo Variable', Cairo, sans-serif";
  ctx.direction = "rtl";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("كودي ☕ @c0ody", WIDTH - 150, HEIGHT - 68);
}

function drawOutro(ctx: CanvasRenderingContext2D, year: number, elapsed: number, wordmark: HTMLImageElement) {
  drawPosterBackground(ctx, "red", 0);
  const alpha = Math.min(1, elapsed / 0.35);
  ctx.globalAlpha = alpha;
  ctx.drawImage(wordmark, 130, 175, WIDTH - 260, 210);
  ctx.fillStyle = C.paper;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.direction = "rtl";
  ctx.font = "900 54px Lalezar, 'Cairo Variable', sans-serif";
  ctx.fillText(`جروبكم رابد ${year} 🎁`, WIDTH / 2, 550, WIDTH - 100);

  roundedRect(ctx, 60, 705, WIDTH - 120, 150, 34);
  ctx.fillStyle = C.sun;
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = C.ink;
  ctx.font = "900 42px Lalezar, 'Cairo Variable', sans-serif";
  ctx.fillText("حطّوا كارت الشلة", WIDTH / 2, 765, WIDTH - 150);
  ctx.fillText("في الكومنت 👇", WIDTH / 2, 817, WIDTH - 150);

  ctx.fillStyle = C.paper;
  ctx.font = "800 30px 'Cairo Variable', Cairo, sans-serif";
  ctx.fillText("الشات ما بيطلعش من موبايلك 🔒", WIDTH / 2, 980, WIDTH - 80);
  ctx.globalAlpha = 1;
}

function mimeType(): string {
  if (typeof MediaRecorder === "undefined") throw new Error("video-unsupported");
  const candidates = ["video/mp4;codecs=avc1.42E01E", "video/mp4", "video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) ?? "";
}

/** Render the personalized slides locally and capture them as a silent vertical video. */
export async function renderWrappedVideo(slides: VideoSlide[], year: number, onProgress: (progress: VideoProgress) => void, includeNames = false): Promise<File> {
  const type = mimeType();
  if (!type || typeof HTMLCanvasElement.prototype.captureStream !== "function") throw new Error("video-unsupported");

  await Promise.all([
    document.fonts.load("900 100px Lalezar", "رابد الجروب"),
    document.fonts.load("800 32px 'Cairo Variable'", "الشات ما بيطلعش من موبايلك"),
  ]).catch(() => {});

  const exportSlides = includeNames
    ? slides
    : slides.map((slide) =>
        slide.id === "owl"
          ? { ...slide, big: ar.wrapped.card.owlHidden }
          : slide.id === "talker"
            ? { ...slide, big: ar.wrapped.videoTalkerHidden }
            : slide,
      );
  const [wordmark, ...hosts] = await Promise.all([
    loadImage("/brand/wordmark.webp"),
    ...exportSlides.map((slide) => loadImage(characters.host[slide.pose].webp2x)),
  ]);

  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("video-unsupported");
  const stream = canvas.captureStream(FPS);
  const chunks: Blob[] = [];
  let recorder: MediaRecorder;
  try {
    recorder = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 2_600_000 });
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("video-unsupported");
  }

  const done = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    recorder.onerror = () => reject(new Error("video-recording"));
    recorder.onstop = () => resolve(new Blob(chunks, { type: recorder.mimeType || type }));
  });

  const total = exportSlides.length * SLIDE_SECONDS + OUTRO_SECONDS;
  const start = performance.now();
  let lastPercent = -1;
  try {
    recorder.start(250);
  } catch {
    stream.getTracks().forEach((track) => track.stop());
    throw new Error("video-unsupported");
  }

  try {
    await new Promise<void>((resolve) => {
      let lastDraw = 0;
      const frame = (now: number) => {
        const elapsed = Math.min(total, (now - start) / 1000);
        if (now - lastDraw >= 1000 / FPS) {
          lastDraw = now;
          const index = Math.min(exportSlides.length, Math.floor(elapsed / SLIDE_SECONDS));
          const localTime = index < exportSlides.length ? elapsed - index * SLIDE_SECONDS : elapsed - exportSlides.length * SLIDE_SECONDS;
          if (index < exportSlides.length) drawSlide(ctx!, exportSlides[index], index, exportSlides.length, localTime, hosts[index]);
          else drawOutro(ctx!, year, localTime, wordmark);
          const value = Math.min(1, elapsed / total);
          const percent = Math.floor(value * 100);
          if (percent !== lastPercent) {
            lastPercent = percent;
            onProgress({ value });
          }
        }
        if (elapsed >= total) resolve();
        else requestAnimationFrame(frame);
      };
      requestAnimationFrame(frame);
    });
  } catch (error) {
    if (recorder.state !== "inactive") recorder.stop();
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }

  try {
    if (recorder.state !== "inactive") recorder.stop();
    const blob = await done;
    if (!blob.size) throw new Error("video-recording");
    const ext = blob.type.includes("mp4") ? "mp4" : "webm";
    return new File([blob], `Coody_Wrapped_${year}.${ext}`, { type: blob.type });
  } finally {
    stream.getTracks().forEach((track) => track.stop());
  }
}

import { prefersReducedMotion } from "./env";

const COLORS = ["#B5322B", "#F2B632", "#2F3B2A", "#FBF6EA", "#2E7D4F"];

/** Paper confetti burst. Pure DOM + CSS, cleans itself up. */
export function confetti(count = 70) {
  if (prefersReducedMotion()) return;
  const box = document.createElement("div");
  box.className = "confetti";
  box.setAttribute("aria-hidden", "true");
  for (let i = 0; i < count; i++) {
    const p = document.createElement("i");
    const w = 6 + Math.random() * 7;
    p.style.cssText = [
      `--x:${Math.random() * 100}%`,
      `--w:${w}px`,
      `--h:${w * (1.2 + Math.random())}px`,
      `--c:${COLORS[i % COLORS.length]}`,
      `--d:${1.6 + Math.random() * 1.6}s`,
      `--delay:${Math.random() * 0.35}s`,
      `--drift:${(Math.random() - 0.5) * 160}px`,
      `--rot:${(Math.random() - 0.5) * 1440}deg`,
    ].join(";");
    if (i % 4 === 0) p.style.borderRadius = "50%";
    box.append(p);
  }
  document.body.append(box);
  setTimeout(() => box.remove(), 3800);
}

export function vibrate(ms: number | number[] = 12) {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
}

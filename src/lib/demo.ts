// Demo mode for screen recordings: /t/<tool>?demo=1 prefills fake sample data and adds a
// "▶️ شغّل العرض" button that plays the whole flow the same way every time.
export const isDemo = () => new URLSearchParams(location.search).get("demo") === "1";

export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Show a tap ripple on an element (so viewers see where the "finger" went), then click it. */
export async function tap(el: Element | null | undefined, pause = 700) {
  if (!el) return;
  (el as HTMLElement).scrollIntoView({ behavior: "smooth", block: "center" });
  await wait(450);
  const r = (el as HTMLElement).getBoundingClientRect();
  const dot = document.createElement("span");
  dot.className = "demo-ripple";
  dot.style.left = `${r.left + r.width / 2}px`;
  dot.style.top = `${r.top + r.height / 2}px`;
  document.body.append(dot);
  setTimeout(() => dot.remove(), 900);
  await wait(180);
  (el as HTMLElement).click();
  await wait(pause);
}

/** Fake names only: never real people. */
export const DEMO_NAMES = ["أحمد", "سارة", "كريم", "منة", "يوسف", "نور", "عمر", "ليلى"];

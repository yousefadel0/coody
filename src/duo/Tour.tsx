// The real tour: يوسف walks you around the ACTUAL home screen. The part he talks about is lit,
// the rest dims; he says it, the glass adds her bit. Steps live in strings/host-lines.ar.ts (tour.steps).
import { useEffect, useLayoutEffect, useState } from "preact/hooks";
import { hostLines } from "../strings/host-lines.ar";
import { HostPic } from "./Duo";
import { duo } from "./store";
import { vibrate } from "../lib/fx";
import { prefersReducedMotion } from "../lib/env";
import { track } from "../lib/analytics";

export const TOUR_KEY = "coody.onboard.v1";
const T = hostLines.tour;

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function Tour({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [box, setBox] = useState<Box | null>(null);
  const [teaOn, setTeaOn] = useState(false);
  const step = T.steps[i];
  const last = i === T.steps.length - 1;

  useEffect(() => {
    duo.tour(true);
    return () => duo.tour(false);
  }, []);

  // bring the target into view, then light it up
  useLayoutEffect(() => {
    setTeaOn(false);
    const el = document.querySelector(step.target) as HTMLElement | null;
    if (!el) return setBox(null);
    el.scrollIntoView({ behavior: prefersReducedMotion() ? "auto" : "smooth", block: "center" });
    const measure = () => {
      const r = el.getBoundingClientRect();
      const pad = 10;
      setBox({ x: r.left - pad, y: r.top - pad, w: r.width + pad * 2, h: Math.min(r.height + pad * 2, innerHeight * 0.55) });
    };
    const t1 = setTimeout(measure, 450);
    const t2 = setTimeout(() => setTeaOn(true), 1500);
    addEventListener("resize", measure);
    addEventListener("scroll", measure, { passive: true });
    return () => {
      [t1, t2].forEach(clearTimeout);
      removeEventListener("resize", measure);
      removeEventListener("scroll", measure);
    };
  }, [i]);

  const finish = (skipped: boolean) => {
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {
      /* private mode */
    }
    track("intro_skip", { tour: skipped ? `skip-${i + 1}` : "done" });
    window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" });
    onDone();
  };
  const next = () => {
    vibrate(8);
    last ? finish(false) : setI(i + 1);
  };

  // the card sits on the side of the screen away from the lit part
  const cardTop = box ? box.y + box.h / 2 > innerHeight / 2 : false;

  return (
    <div class="tour" role="dialog" aria-modal="true" aria-label={step.host}>
      <div class="tour-shade" onClick={next} />
      {box && <div class="tour-spot" style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.w}px`, height: `${box.h}px` }} />}
      <div class={`tour-card ${cardTop ? "at-top" : "at-bottom"}`} key={i}>
        <div class="tour-host" style={{ "--duo": "118px" }}>
          <HostPic pose={step.pose} eager />
        </div>
        <div class="tour-talk">
          <div class="dbub dbub-host tour-say">
            <span class="dbub-who">يوسف</span>
            <span class="dbub-text">{step.host}</span>
          </div>
          {teaOn && (
            <div class="dbub dbub-tea tour-say tour-say-tea">
              <span class="dbub-who">الكوباية</span>
              <span class="dbub-text">{step.tea}</span>
            </div>
          )}
        </div>
        <div class="tour-ctl">
          <button class="link-btn" onClick={() => finish(true)}>
            {T.skip}
          </button>
          <span class="tour-dots" aria-hidden="true">
            {T.steps.map((_, k) => (
              <i key={k} class={k === i ? "on" : ""} />
            ))}
          </span>
          <button class="btn btn--sun tour-next" onClick={next}>
            {last ? T.done : T.next}
          </button>
        </div>
      </div>
    </div>
  );
}

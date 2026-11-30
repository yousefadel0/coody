// First visit: كودي walks in full-size, says hi (and the glass interrupts him), then a 3-step tour.
// Swipeable, skippable, shown once (and again from the duo menu).
import { useEffect, useRef, useState } from "preact/hooks";
import { characters } from "../characters";
import { hostLines } from "../strings/host-lines.ar";
import { vibrate } from "../lib/fx";

export const TOUR_KEY = "coody.onboard.v1";
const O = hostLines.onboarding;

export function Onboarding({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<"hello" | "tea" | "tour">("hello");
  const [step, setStep] = useState(0);
  const track = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const a = setTimeout(() => setPhase("tea"), 2600);
    const b = setTimeout(() => setPhase("tour"), 4800);
    document.documentElement.style.overflow = "hidden";
    return () => {
      [a, b].forEach(clearTimeout);
      document.documentElement.style.overflow = "";
    };
  }, []);

  const finish = () => {
    try {
      localStorage.setItem(TOUR_KEY, "1");
    } catch {
      /* private mode */
    }
    onDone();
  };
  const go = (i: number) => {
    vibrate(6);
    setStep(i);
    track.current?.children[i]?.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  };
  const fb = characters.host.fullbody;

  return (
    <div class="onboard" role="dialog" aria-modal="true" aria-label={O.hello}>
      <div class="onboard-rays" aria-hidden="true" />
      <button class="onboard-skip" onClick={finish}>
        {O.skip}
      </button>
      <div class={`onboard-host ${phase !== "hello" ? "is-small" : ""}`}>
        <picture>
          <source type="image/webp" srcSet={`${fb.webp} 1x, ${fb.webp2x} 2x`} />
          <img src={fb.png} alt="" width={190} height={600} />
        </picture>
        {phase === "hello" && (
          <div class="dbub dbub-host onboard-bubble" key="h">
            <span class="dbub-who">كودي</span>
            <span class="dbub-text">{O.hello}</span>
          </div>
        )}
        {phase === "tea" && (
          <div class="dbub dbub-tea onboard-bubble onboard-tea" key="t">
            <span class="dbub-who">الكوباية</span>
            <span class="dbub-text">{O.teaHello}</span>
          </div>
        )}
      </div>

      {phase === "tour" && (
        <div class="onboard-tour">
          <div
            class="onboard-track"
            ref={track}
            onScroll={(e) => {
              const el = e.currentTarget;
              const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
              if (i !== step) setStep(Math.min(O.steps.length - 1, i));
            }}
          >
            {O.steps.map((st, i) => (
              <div class="onboard-card" key={i} style={{ "--i": i }}>
                <span class="onboard-icon">{st.icon}</span>
                <h2 class="display">{st.title}</h2>
                <p>{st.body}</p>
              </div>
            ))}
          </div>
          <div class="onboard-dots" role="tablist">
            {O.steps.map((_, i) => (
              <button key={i} role="tab" aria-selected={i === step} aria-label={`${i + 1}`} onClick={() => go(i)} />
            ))}
          </div>
          <button class="btn btn--giant btn--shine" onClick={() => (step < O.steps.length - 1 ? go(step + 1) : finish())}>
            {step < O.steps.length - 1 ? O.next : O.start}
          </button>
        </div>
      )}
    </div>
  );
}

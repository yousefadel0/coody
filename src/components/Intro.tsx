// The opening titles: an old Egyptian cinema reel that turns into the Coody poster.
// ~4.6s, CSS-driven (cheap on low-end phones), tap anywhere to skip.
import { useEffect, useRef, useState } from "preact/hooks";
import { ar } from "../strings/ar";
import { characters } from "../characters";
import { hostLines } from "../strings/host-lines.ar";
import { Skyline } from "./Skyline";
import { vibrate } from "../lib/fx";
import { track } from "../lib/analytics";

const TOTAL_MS = 5600; // when the iris starts closing
const IRIS_MS = 650;

export function Intro({ onDone }: { onDone: () => void }) {
  const [out, setOut] = useState(false);
  const done = useRef(false);

  const finish = (skipped: boolean) => {
    if (done.current) return;
    done.current = true;
    if (skipped) track("intro_skip");
    setOut(true);
    setTimeout(onDone, skipped ? 380 : IRIS_MS);
  };

  useEffect(() => {
    const t1 = setTimeout(() => vibrate(18), 2200); // يوسف lands on stage
    const t2 = setTimeout(() => vibrate([10, 40, 22]), 2600); // the logo stamps
    const t3 = setTimeout(() => finish(false), TOTAL_MS);
    const onKey = (e: KeyboardEvent) => (e.key === "Escape" || e.key === "Enter" || e.key === " ") && finish(true);
    addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      [t1, t2, t3].forEach(clearTimeout);
      removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
    };
  }, []);

  return (
    <div class={`intro ${out ? "is-out" : ""}`} onClick={() => finish(true)} role="dialog" aria-label="كودي" aria-modal="true">
      {/* ---- act 1: film leader countdown ---- */}
      <div class="i-film" aria-hidden="true">
        <div class="i-sprockets i-sprockets--a" />
        <div class="i-sprockets i-sprockets--b" />
        <div class="i-leader">
          <div class="i-ring" />
          <div class="i-ring i-ring--in" />
          <div class="i-sweep" />
          <div class="i-cross" />
          <span class="i-num" style={{ "--n": 0 }}>3</span>
          <span class="i-num" style={{ "--n": 1 }}>2</span>
          <span class="i-num" style={{ "--n": 2 }}>1</span>
        </div>
        <div class="i-premiere">
          <span class="ticket">{ar.intro.leader}</span>
        </div>
      </div>

      {/* ---- act 2: the poster ---- */}
      <div class="i-stage" aria-hidden="true">
        <div class="i-rays" />
        <div class="i-dots" />
        <div class="i-bulbs i-bulbs--top" />
        <div class="i-bulbs i-bulbs--bottom" />
        <div class="i-center">
          <div class="i-wordmark-wrap">
            <img class="i-wordmark" src="/brand/wordmark.webp" alt="" width={720} height={574} />
            <div class="i-burst">
              {Array.from({ length: 10 }, (_, i) => (
                <i key={i} style={{ "--a": `${i * 36}deg` }} />
              ))}
            </div>
          </div>
          {/* يوسف + the glass jump onto the stage, then wink and say hi */}
          <div class="i-host">
            <div class="i-puff i-puff--l" />
            <div class="i-puff i-puff--r" />
            <img class="i-host-a" src={characters.host.amazed.webp2x} alt="" width={600} height={600} />
            <img class="i-host-b" src={characters.host.wink.webp2x} alt="" width={600} height={600} />
            <div class="dbub dbub-host i-say i-say-host">
              <span class="dbub-who">يوسف</span>
              <span class="dbub-text">{hostLines.intro.host}</span>
            </div>
            <div class="dbub dbub-tea i-say i-say-tea">
              <span class="dbub-who">الكوباية</span>
              <span class="dbub-text">{hostLines.intro.tea}</span>
            </div>
          </div>
          <div class="i-ribbon">
            <span>{ar.intro.ribbon}</span>
          </div>
        </div>
        <Skyline class="i-skyline" />
      </div>

      {/* ---- film texture on top of everything ---- */}
      <div class="i-flash" aria-hidden="true" />
      <div class="i-grain" aria-hidden="true" />
      <div class="i-scratch" aria-hidden="true" />
      <div class="i-vignette" aria-hidden="true" />

      <button
        class="i-skip"
        onClick={(e) => {
          e.stopPropagation();
          finish(true);
        }}
      >
        {ar.intro.skip} ⏭
      </button>
    </div>
  );
}

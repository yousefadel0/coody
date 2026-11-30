// كودي + الكوباية: one unit on screen. His drawing and the glass's mood follow ONE shared mood,
// and they each get their own speech bubble so they can bicker with each other and with you.
import { useEffect, useRef, useState } from "preact/hooks";
import { characters, GLASS_AT, type HostPose } from "../characters";
import { duo, useDuo, type Bubble } from "./store";
import { MOOD, type GlassFx as Fx } from "./script";
import { useRoute } from "../lib/router";
import { readMemory, totalRuns } from "../lib/memory";
import { hostLines } from "../strings/host-lines.ar";
import type { DuoMood } from "../strings/host-lines.ar";

/* ---------------- the drawing ---------------- */
export function HostPic({ pose, eager = false }: { pose: HostPose; eager?: boolean }) {
  const src = characters.host[pose];
  return (
    <picture class="duo-pic" key={pose}>
      <source type="image/webp" srcSet={`${src.webp} 1x, ${src.webp2x} 2x`} />
      <img src={src.png} alt="" width={300} height={300} draggable={false} decoding="async" loading={eager ? "eager" : "lazy"} fetchpriority={eager ? "high" : "auto"} />
    </picture>
  );
}

/* ---------------- the glass's feelings, drawn over the glass in his hand ---------------- */
function GlassFx({ fx, pose }: { fx: Fx; pose: HostPose }) {
  const at = GLASS_AT[pose];
  if (fx === "calm") return null;
  return (
    <span class={`gfx gfx-${fx}`} style={{ left: `${at.x}%`, top: `${at.y}%` }} aria-hidden="true">
      {fx === "love" && [0, 1, 2].map((i) => <i key={i} style={{ "--i": i }}>♥</i>)}
      {fx === "excited" && <b>!</b>}
      {fx === "angry" && (
        <>
          <span class="gfx-cloud" />
          <b>💢</b>
        </>
      )}
      {fx === "sweat" && [0, 1, 2].map((i) => <i key={i} style={{ "--i": i }} />)}
      {fx === "sleepy" && ["z", "z", "Z"].map((z, i) => <i key={i} style={{ "--i": i }}>{z}</i>)}
      {fx === "dizzy" && [0, 1, 2].map((i) => <i key={i} style={{ "--i": i }}>★</i>)}
    </span>
  );
}

/** Tea splashing out of his hand (the 5-taps easter egg). */
function Spill({ n, pose }: { n: number; pose: HostPose }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!n) return;
    setOn(true);
    const t = setTimeout(() => setOn(false), 1200);
    return () => clearTimeout(t);
  }, [n]);
  if (!on) return null;
  const at = GLASS_AT[pose];
  return (
    <span class="spill" style={{ left: `${at.x}%`, top: `${at.y}%` }} aria-hidden="true">
      {Array.from({ length: 10 }, (_, i) => (
        <i key={i} style={{ "--a": `${i * 36 - 90}deg`, "--d": `${40 + (i % 3) * 22}px` }} />
      ))}
    </span>
  );
}

/* ---------------- bubbles: one for him, one for her ---------------- */
function DuoBubble({ b, pose }: { b: Bubble; pose: HostPose }) {
  const at = GLASS_AT[pose];
  const style = b.who === "tea" ? { "--gx": `${at.x}%`, "--gy": `${at.y}%` } : undefined;
  return (
    <div class={`dbub dbub-${b.who} ${b.replies?.length ? "has-replies" : ""}`} key={b.id} style={style} onClick={(e) => (e.stopPropagation(), duo.dismiss())}>
      <span class="dbub-who">{b.who === "tea" ? "الكوباية" : "كودي"}</span>
      <span class="dbub-text">{b.text}</span>
      {!!b.replies?.length && (
        <span class="qr-row">
          {b.replies.map((r) => (
            <button
              type="button"
              class="qr"
              key={r.label}
              onClick={(e) => {
                e.stopPropagation();
                duo.reply(r);
              }}
            >
              {r.label}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

/* ---------------- the figure: drawing + glass feelings + motion, tappable ---------------- */
export function DuoFigure({ mood, where, eager }: { mood: DuoMood; where: "home" | "tool"; eager?: boolean }) {
  const s = useDuo();
  const m = MOOD[mood];
  return (
    <button
      type="button"
      class={`duo-fig mo-${m.motion}`}
      aria-label="كودي والكوباية، دوس عليهم"
      onClick={() => duo.poke(where)}
      onPointerDown={() => duo.pressStart()}
      onPointerUp={() => duo.pressEnd()}
      onPointerLeave={() => duo.pressEnd()}
      onContextMenu={(e) => e.preventDefault()}
    >
      <span class="duo-shadow" aria-hidden="true" />
      <span class="duo-body">
        <HostPic pose={m.pose} eager={eager} />
        <GlassFx fx={m.glass} pose={m.pose} />
        <Spill n={s.spill} pose={m.pose} />
      </span>
    </button>
  );
}

/**
 * An inline stage (home hero, empty picker, working, result, error). While one is on screen the
 * floating corner duo steps aside, so there's always exactly one of them.
 */
export function DuoStage({ where, mood, size = "220px", class: cls = "", eager }: { where: "home" | "tool"; mood?: DuoMood; size?: string; class?: string; eager?: boolean }) {
  const s = useDuo();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !("IntersectionObserver" in window)) return;
    let inView = false;
    const io = new IntersectionObserver(([e]) => {
      if (e.isIntersecting !== inView) {
        inView = e.isIntersecting;
        duo.stage(inView ? 1 : -1);
      }
    }, { threshold: 0.35 });
    io.observe(el);
    return () => {
      io.disconnect();
      if (inView) duo.stage(-1);
    };
  }, []);
  const showMood = s.bubble ? s.mood : (mood ?? s.mood);
  const pose = MOOD[showMood].pose;
  return (
    <div class={`duo-stage ${cls}`} ref={ref} style={{ "--duo": size }}>
      {s.bubble && !s.quiet && <DuoBubble b={s.bubble} pose={pose} />}
      <DuoFigure mood={showMood} where={where} eager={eager} />
    </div>
  );
}

/* ---------------- the corner duo that follows you around ---------------- */
export function DuoCorner() {
  const s = useDuo();
  const path = useRoute();
  const [menu, setMenu] = useState(false);
  const onTool = path.startsWith("/t/");
  const cups = totalRuns(readMemory());
  const hidden = s.stagesInView > 0;
  const pose = MOOD[s.mood].pose;

  if (s.quiet)
    return (
      <button class="duo-mini" onClick={() => duo.setQuiet(false)} aria-label={hostLines.menu.talk} title={hostLines.menu.talk}>
        <img src="/mascot/point.webp" alt="" width={44} height={44} />
      </button>
    );

  return (
    <aside class={`duo-corner ${onTool ? "on-tool" : ""} ${hidden ? "is-hidden" : s.bubble ? "is-out" : "is-peek"}`} aria-live="polite">
      {s.bubble && !hidden && <DuoBubble b={s.bubble} pose={pose} />}
      <div class="duo-corner-fig">
        <DuoFigure mood={s.mood} where={onTool ? "tool" : "home"} />
        {cups > 0 && <span class="duo-cups">☕ {cups}</span>}
        <button class="duo-menu-btn" aria-label={hostLines.menu.open} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          ⋯
        </button>
      </div>
      {menu && (
        <div class="duo-menu" role="menu">
          <button role="menuitem" onClick={() => (duo.setQuiet(true), setMenu(false))}>
            🤫 {hostLines.menu.quiet}
          </button>
          <button role="menuitem" onClick={() => duo.setSound(!s.sound)}>
            {s.sound ? `🔇 ${hostLines.menu.soundOff}` : `🔊 ${hostLines.menu.soundOn}`}
          </button>
          <button
            role="menuitem"
            onClick={() => {
              setMenu(false);
              window.dispatchEvent(new Event("coody:tour"));
            }}
          >
            🧭 {hostLines.menu.replayTour}
          </button>
        </div>
      )}
    </aside>
  );
}

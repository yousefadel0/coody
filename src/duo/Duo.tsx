// كودي + الكوباية: one unit on screen. His drawing and the glass's mood follow ONE shared mood,
// and they each get their own speech bubble so they can bicker with each other and with you.
import { useEffect, useRef, useState } from "preact/hooks";
import { characters, GLASS_AT, type HostPose } from "../characters";
import { duo, useDuo, type Bubble } from "./store";
import { MOOD, type GlassFx as Fx } from "./script";
import { useRoute } from "../lib/router";
import { readMemory, totalRuns } from "../lib/memory";
import { hostLines } from "../strings/host-lines.ar";
import { openPlus, usePlus } from "../plus/state";
import { ar } from "../strings/ar";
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
      <span class="dbub-who">{b.who === "tea" ? "الكوباية" : "يوسف"}</span>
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
      aria-label="يوسف والكوباية، دوس عليهم"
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

/* ---------------- the little menu: quiet / sound / tour ---------------- */
function DuoMenu({ onClose }: { onClose: () => void }) {
  const s = useDuo();
  const plus = usePlus();
  return (
    <div class="duo-menu" role="menu">
      <button
        role="menuitem"
        onClick={() => {
          onClose();
          openPlus();
        }}
      >
        ✦ {plus.active ? ar.plus.account : ar.plus.entry}
      </button>
      <button role="menuitem" onClick={() => (duo.setQuiet(true), onClose())}>
        🤫 {hostLines.menu.quiet}
      </button>
      <button role="menuitem" onClick={() => duo.setSound(!s.sound)}>
        {s.sound ? `🔇 ${hostLines.menu.soundOff}` : `🔊 ${hostLines.menu.soundOn}`}
      </button>
      <button
        role="menuitem"
        onClick={() => {
          onClose();
          window.dispatchEvent(new Event("coody:tour"));
        }}
      >
        🧭 {hostLines.menu.replayTour}
      </button>
    </div>
  );
}

/**
 * Home page, after you scroll past the hero: a small card fixed bottom-RIGHT (where your thumb is,
 * never over a button). Bigger on desktop. On tool pages the DuoStrip takes over.
 */
export function DuoCorner() {
  const s = useDuo();
  const plus = usePlus();
  const path = useRoute();
  const [menu, setMenu] = useState(false);
  const [scrolling, setScrolling] = useState(false);
  // step aside while you scroll, come back when you stop: so he never sits on what you're reaching for
  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = () => {
      setScrolling(true);
      clearTimeout(t);
      t = setTimeout(() => setScrolling(false), 900);
    };
    addEventListener("scroll", on, { passive: true });
    return () => (removeEventListener("scroll", on), clearTimeout(t));
  }, []);
  const cups = totalRuns(readMemory());
  if (path.startsWith("/t/")) return null;
  const hidden = s.stagesInView > 0 || (scrolling && !s.bubble);
  const pose = MOOD[s.mood].pose;

  if (s.quiet)
    return (
      <button class="duo-mini" onClick={() => duo.setQuiet(false)} aria-label={hostLines.menu.talk} title={hostLines.menu.talk}>
        <img src="/mascot/point.webp" alt="" width={44} height={44} />
      </button>
    );

  return (
    <aside class={`duo-corner ${hidden ? "is-hidden" : "is-in"}`} aria-live="polite">
      {s.bubble && !hidden && <DuoBubble b={s.bubble} pose={pose} />}
      <div class="duo-corner-fig">
        <DuoFigure mood={s.mood} where="home" />
        {cups > 0 && <span class="duo-cups">☕ {cups}</span>}
        {plus.active && <span class="plus-badge">{ar.plus.badge}</span>}
        <button class="duo-menu-btn" aria-label={hostLines.menu.open} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
          ⋯
        </button>
      </div>
      {menu && <DuoMenu onClose={() => setMenu(false)} />}
    </aside>
  );
}

/**
 * Inside a tool: a fixed strip under the title bar. يوسف on one side, whatever he or the glass
 * says on the other. Nothing floats over the page, so it never covers a button or your files.
 */
export function DuoStrip({ hint }: { hint: string }) {
  const s = useDuo();
  const plus = usePlus();
  const [menu, setMenu] = useState(false);
  const [last, setLast] = useState<Bubble | null>(null);
  useEffect(() => {
    if (s.bubble) setLast(s.bubble);
  }, [s.bubble?.id]);
  if (s.quiet)
    return (
      <button class="duo-strip is-quiet" onClick={() => duo.setQuiet(false)}>
        <img src="/mascot/point.webp" alt="" width={34} height={34} /> {hostLines.menu.talk}
      </button>
    );
  const b = s.bubble ?? last;
  const live = !!s.bubble;
  return (
    <div class={`duo-strip ${s.stagesInView > 0 ? "is-hidden" : ""}`} style={{ "--duo": "68px" }}>
      <div class="duo-strip-fig">
        <DuoFigure mood={s.mood} where="tool" />
        {plus.active && <span class="plus-badge">{ar.plus.badge}</span>}
      </div>
      <div class={`duo-strip-talk ${live ? "is-live" : ""} ${b?.who === "tea" ? "is-tea" : ""}`} aria-live="polite" onClick={() => duo.dismiss()}>
        <span class="dbub-who">{b ? (b.who === "tea" ? "الكوباية" : "يوسف") : "يوسف"}</span>
        <span class="duo-strip-text" key={b?.id ?? 0}>
          {b ? b.text : hint}
        </span>
        {live && !!b?.replies?.length && (
          <span class="qr-row">
            {b.replies.map((r) => (
              <button type="button" class="qr" key={r.label} onClick={(e) => (e.stopPropagation(), duo.reply(r))}>
                {r.label}
              </button>
            ))}
          </span>
        )}
      </div>
      <button class="duo-menu-btn" aria-label={hostLines.menu.open} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
        ⋯
      </button>
      {menu && <DuoMenu onClose={() => setMenu(false)} />}
    </div>
  );
}

import { useEffect, useRef, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { TOOLS, findTool, isNewTool, toolRoute, type ToolDef } from "../tools";
import { linkClick } from "../lib/router";
import { toast } from "../lib/toast";
import { track } from "../lib/analytics";
import { detectInApp, detectOS, isStandalone } from "../lib/env";
import { confetti, vibrate } from "../lib/fx";
import { countVisit, greeting, readMemory, totalRuns, writeMemory } from "../lib/memory";
import { useReveal } from "../lib/reveal";
import { Mascot, preloadMascot, type Mood } from "../components/Mascot";
import { Skyline } from "../components/Skyline";
import { ToolIcon } from "../components/ToolIcon";
import { PyComment } from "../components/ui";

const IG_URL = "https://www.instagram.com/c0ody/";

export function Home({ ready, onReplayIntro }: { ready: boolean; onReplayIntro: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [mem] = useState(() => ({ before: countVisit(), now: readMemory() }));
  useReveal(root, [ready]);

  const runs = totalRuns(mem.now);
  const lastTool = mem.now.lastTool ? findTool(mem.now.lastTool) : undefined;

  return (
    <div class={`home ${ready ? "is-ready" : ""}`} ref={root}>
      <Hero ready={ready} hello={lastTool ? t(ar.mascot.resume, { tool: lastTool.titleAr }) : greeting(mem.before)} />
      <Marquee />
      <main class="home-main" id="tools">
        <p class="home-hello reveal">
          <b class="display">{ar.home.hello} 👋</b>
          {ar.home.helloSub}
        </p>

        {runs > 0 && (
          <div class="stats-strip reveal" role="status">
            <span class="stats-cup" aria-hidden="true">
              ☕
            </span>
            <span>
              {t(ar.home.stats, {
                runs,
                unit: runs === 1 ? ar.home.statsOne : ar.home.statsMany,
                mins: Math.max(1, Math.round(mem.now.items * 1.2)),
              })}
            </span>
          </div>
        )}

        <h2 class="section-title display reveal">
          <span>{ar.home.pick}</span>
        </h2>
        <div class="tiles reveal">
          {TOOLS.map((tool, i) => (
            <Tile key={tool.id} tool={tool} i={i} recent={tool.id === lastTool?.id} />
          ))}
          <div class="tile tile--soon" style={{ "--i": TOOLS.length }} aria-hidden="true">
            <div class="tile-art">
              <ToolIcon id="soon" size={60} />
            </div>
            <div class="tile-body">
              <span class="tile-title display">أداة جديدة</span>
              <span class="tile-short">في الحلقة الجاية</span>
            </div>
          </div>
        </div>

        <div class="home-extras">
          <PrivacyTerminal />
          <div class="home-side">
            <InstallCard />
            <a class="btn btn--olive follow-btn reveal" href={IG_URL} target="_blank" rel="noopener" onClick={() => track("follow_click", { from: "home" })}>
              <InstagramGlyph />
              <span>
                {t(ar.home.follow, { handle: "" })}
                <bdi dir="ltr">{ar.brand.handle}</bdi>
                <small>{ar.home.followSub}</small>
              </span>
            </a>
          </div>
        </div>
      </main>
      <footer class="home-footer">
        <button class="link-btn" onClick={onReplayIntro}>
          🎬 {ar.home.replayIntro}
        </button>
        <p>{ar.home.footer}</p>
      </footer>
    </div>
  );
}

const scrollToTools = (e: Event) => {
  e.preventDefault();
  document.getElementById("tools")?.scrollIntoView({ behavior: "smooth", block: "start" });
};

/* ---------------- hero: sunburst poster ---------------- */
function Hero({ ready, hello }: { ready: boolean; hello: string }) {
  const [poke, setPoke] = useState<number | null>(null);
  const [greet, setGreet] = useState(false);
  const [bonus, setBonus] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const pokes = ar.mascot.pokes;

  useEffect(() => {
    preloadMascot("shocked", "idea", "thinking", "celebrate", "dizzy");
  }, []);
  useEffect(() => {
    if (!ready) return;
    const g = setTimeout(() => setGreet(true), 900);
    const h = setTimeout(() => setGreet(false), 7000);
    return () => [g, h].forEach(clearTimeout);
  }, [ready]);

  const onPoke = () => {
    vibrate(10);
    setGreet(false);
    const m = writeMemory((m) => m.pokes++);
    clearTimeout(timer.current);
    if (m.pokes % 7 === 0) {
      // every 7th poke: a little reward for the curious
      confetti(50);
      setBonus(true);
      setPoke(null);
    } else {
      setBonus(false);
      setPoke((p) => ((p ?? -1) + 1) % pokes.length);
    }
    timer.current = setTimeout(() => {
      setPoke(null);
      setBonus(false);
    }, 2800);
  };
  const current = poke === null ? null : pokes[poke];
  const text = bonus ? ar.mascot.pokeBonus : current ? current.text : greet ? hello : null;
  const mood: Mood = bonus ? "success" : ((current?.mood as Mood) ?? "idle");

  return (
    <header class="hero">
      <div class="hero-rays" aria-hidden="true" />
      <div class="hero-dots" aria-hidden="true" />
      <div class="hero-inner">
        <div class="hero-brand">
          <h1 class="hero-title">
            <img class="hero-wordmark" src="/brand/wordmark.webp" alt="كودي Coody" width={720} height={574} fetchpriority="high" />
          </h1>
          <div class="ribbon">
            <span>{ar.brand.slogan}</span>
          </div>
          <p class="hero-pitch">{ar.home.helloSub}</p>
          <a class="btn btn--sun hero-cta" href="#tools" onClick={scrollToTools}>
            {ar.home.cta} 👇
          </a>
        </div>
        <div class="hero-mascot">
          {text && (
            <div class="bubble bubble-pop hero-bubble" key={text} role="status">
              {text}
            </div>
          )}
          <Mascot mood={mood} onClick={onPoke} label="كوباية كودي، دوس عليها" />
        </div>
      </div>
      <a class="scroll-cue" href="#tools" onClick={scrollToTools} aria-label={ar.home.scrollCue}>
        <span>{ar.home.scrollCue}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M6 9l6 6 6-6" />
        </svg>
      </a>
      <Skyline class="hero-skyline" />
    </header>
  );
}

/* ---------------- cinema marquee with chasing bulbs ---------------- */
function Marquee() {
  const items = [...ar.home.marquee, ...ar.home.marquee];
  return (
    <div class="marquee" aria-label={ar.home.marquee.join("، ")}>
      <div class="marquee-track" aria-hidden="true">
        {items.map((m, i) => (
          <span key={i}>
            {m}
            <i>★</i>
          </span>
        ))}
      </div>
    </div>
  );
}

/* ---------------- tool tile: a little cinema ticket/poster ---------------- */
function Tile({ tool, i, recent }: { tool: ToolDef; i: number; recent: boolean }) {
  const ready = tool.status === "ready";
  const content = (
    <>
      {tool.episode && <span class="ticket tile-ep">{t(ar.home.episode, { n: tool.episode })}</span>}
      {recent && ready ? (
        <span class="stamp tile-stamp tile-stamp--recent">{ar.home.recent}</span>
      ) : (
        isNewTool(tool) && ready && <span class="stamp tile-stamp">{ar.home.isNew}</span>
      )}
      {!ready && <span class="stamp tile-stamp tile-stamp--soon">{ar.home.soon}</span>}
      <div class="tile-art">
        <ToolIcon id={tool.icon} size={64} />
      </div>
      <div class="tile-body">
        <span class="tile-title display">{tool.titleAr}</span>
        <span class="tile-short">{tool.shortAr}</span>
      </div>
    </>
  );
  if (!ready)
    return (
      <button class="tile is-soon" style={{ "--i": i }} onClick={() => toast(ar.home.soonToast)}>
        {content}
      </button>
    );
  return (
    <a class={`tile ${recent ? "is-recent" : ""}`} style={{ "--i": i }} href={toolRoute(tool.id)} onClick={linkClick}>
      {content}
    </a>
  );
}

/* ---------------- privacy promise as a tiny python script ---------------- */
function PrivacyTerminal() {
  return (
    <div class="term privacy-term reveal" role="note" aria-label={ar.tool.privacy}>
      <div class="term-bar">
        <i />
        <i />
        <i />
        <span>{ar.home.terminalTitle}</span>
      </div>
      <div class="term-body">
        {ar.home.terminal.map((l, i) => (
          <div class="term-line pt-line" style={{ "--i": i }} key={i}>
            <span class="p">&gt;&gt;&gt; </span>
            <span class={i === 0 ? "pt-struck" : ""}>{l.code}</span> <PyComment text={l.note} />
          </div>
        ))}
        <div class="term-line pt-line" style={{ "--i": ar.home.terminal.length }}>
          <span class="p">&gt;&gt;&gt; </span>
          <span class="cursor" />
        </div>
      </div>
    </div>
  );
}

/* ---------------- install as an app ---------------- */
type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
function InstallCard() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [installed, setInstalled] = useState(isStandalone());
  useEffect(() => {
    const onBip = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    const onInstalled = () => setInstalled(true);
    addEventListener("beforeinstallprompt", onBip);
    addEventListener("appinstalled", onInstalled);
    return () => {
      removeEventListener("beforeinstallprompt", onBip);
      removeEventListener("appinstalled", onInstalled);
    };
  }, []);
  if (installed || detectInApp()) return null;
  return (
    <div class="card install-card reveal">
      <img src="/icons/icon-192.png" alt="" width={64} height={64} class="install-icon" />
      <div>
        <h3 class="card-title">{ar.home.installTitle}</h3>
        {evt ? (
          <button
            class="btn btn--sun install-btn"
            onClick={async () => {
              track("install_click");
              await evt.prompt();
              setEvt(null);
            }}
          >
            {ar.home.installBtn}
          </button>
        ) : (
          <p class="card-sub">{detectOS() === "ios" ? "دوس على زرار المشاركة ⬆️ في سفاري، واختار «إضافة إلى الشاشة الرئيسية»." : ar.home.installBody}</p>
        )}
      </div>
    </div>
  );
}

function InstagramGlyph() {
  return (
    <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.3" cy="6.7" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

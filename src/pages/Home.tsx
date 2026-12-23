import { useEffect, useRef, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { TOOLS, findTool, isNewTool, toolRoute, type ToolDef } from "../tools";
import { linkClick } from "../lib/router";
import { track } from "../lib/analytics";
import { detectInApp, detectOS, isStandalone } from "../lib/env";
import { countVisit, readMemory, totalRuns } from "../lib/memory";
import { useReveal } from "../lib/reveal";
import { DuoStage } from "../duo/Duo";
import { duo } from "../duo/store";
import { hostLines } from "../strings/host-lines.ar";
import { Skyline } from "../components/Skyline";
import { ToolIcon } from "../components/ToolIcon";
import { PyComment } from "../components/ui";
import { openPlus, usePlus } from "../plus/state";
import { PLUS, planPrice } from "../plus/config";

const IG_URL = "https://www.instagram.com/c0ody/";

export function Home({ ready, onReplayIntro }: { ready: boolean; onReplayIntro: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  const [mem] = useState(() => ({ before: countVisit(), now: readMemory() }));
  useReveal(root, [ready]);

  const runs = totalRuns(mem.now);
  const plus = usePlus();
  const lastTool = mem.now.lastTool ? findTool(mem.now.lastTool) : undefined;

  return (
    <div class={`home ${ready ? "is-ready" : ""}`} ref={root}>
      <Hero ready={ready} />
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
              {t(hostLines.cups, { cups: runs })} ·{" "}
              {t(ar.home.stats, {
                runs,
                unit: runs === 1 ? ar.home.statsOne : ar.home.statsMany,
                mins: Math.max(1, Math.round(mem.now.items * 1.2)),
              })}
            </span>
          </div>
        )}

        <FeatureCard used={!!mem.now.runs.invoice} />

        <h2 class="section-title display reveal">
          <span>{ar.home.pick}</span>
        </h2>
        <div class="tiles reveal">
          {TOOLS.filter((x) => !x.featured).map((tool, i) => (
            <Tile key={tool.id} tool={tool} i={i} recent={tool.id === lastTool?.id} />
          ))}
          <button type="button" class="tile tile--soon" style={{ "--i": TOOLS.length }} onClick={() => duo.dialogue(hostLines.soon)}>
            <div class="tile-art">
              <ToolIcon id="soon" size={60} />
            </div>
            <div class="tile-body">
              <span class="tile-title display">أداة جديدة</span>
              <span class="tile-short">في الحلقة الجاية</span>
            </div>
          </button>
        </div>

        <button type="button" class="plus-entry reveal" onClick={() => openPlus()}>
          <span class="plus-star" aria-hidden="true">
            ✦
          </span>
          <span>
            <b>{plus.active ? ar.plus.account : ar.plus.entry}</b>
            <small>{plus.active ? t(ar.plus.activeUntil, { date: new Date(plus.until!).toLocaleDateString("en-GB") }) : t(ar.plus.entrySub, { price: PLUS.priceEGP, bundle: planPrice(3) })}</small>
          </span>
        </button>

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
function Hero({ ready }: { ready: boolean }) {
  // كودي + الكوباية greet you (time of day, coming back, or "you left without trying?"),
  // then point at the newest tool. Everything they say lives in strings/host-lines.ar.ts
  useEffect(() => {
    if (!ready) return;
    const left = sessionStorage.getItem("coody.leftEmpty") === "1";
    sessionStorage.removeItem("coody.leftEmpty");
    const g = setTimeout(() => duo.greet(left), 700);
    const n = setTimeout(() => {
      duo.newest();
      document.querySelector(".tile")?.classList.add("is-pointed");
    }, 9000);
    return () => [g, n].forEach(clearTimeout);
  }, [ready]);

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
          <p class="slogan-sub">{ar.brand.sloganSub}</p>
          <p class="hero-pitch">{ar.home.helloSub}</p>
          <a class="btn btn--sun hero-cta" href="#tools" onClick={scrollToTools}>
            {ar.home.cta} 👇
          </a>
        </div>
        <div class="hero-mascot">
          <DuoStage where="home" class="hero-duo" size="var(--hero-duo)" eager />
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

/* ---------------- the daily work tool: one premium card above the grid ---------------- */
function FeatureCard({ used }: { used: boolean }) {
  const tool = TOOLS.find((x) => x.featured && x.status === "ready");
  if (!tool) return null;
  const F = ar.invoice.feature;
  return (
    <a class="feature reveal" href={toolRoute(tool.id)} onClick={linkClick}>
      <span class="feature-text">
        <span class="feature-kicker">✦ {F.kicker}</span>
        <b class="display">{tool.titleAr}</b>
        <span class="feature-points">
          {F.points.map((p) => (
            <span key={p}>{p}</span>
          ))}
        </span>
        <span class="feature-cta">{used ? F.again : F.cta} ←</span>
      </span>
      <span class="feature-paper" aria-hidden="true">
        <i class="fp-head" />
        <i />
        <i />
        <i class="fp-short" />
        <b class="display">850</b>
        <em>{ar.invoice.paper.paidStamp}</em>
      </span>
    </a>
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
      <button class="tile is-soon" style={{ "--i": i }} onClick={() => duo.dialogue(hostLines.soon)}>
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

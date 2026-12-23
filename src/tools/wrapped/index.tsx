// جروبك رابد: سنة الشلة في ستوريز (story slides + a shareable card)
import "./wrapped.css";
import { useEffect, useRef, useState } from "preact/hooks";
import * as Comlink from "comlink";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import type { HostPose } from "../../characters";
import { HostPic } from "../../duo/Duo";
import { DropOverlay, EmptyPicker, Guide, HiddenInput, Oops, StoryShare, Switch, WorkingStage, useFileDrop, useTerminal } from "../../components/ui";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { gate } from "../../plus/state";
import { today } from "../../lib/format";
import { confetti, vibrate } from "../../lib/fx";
import { isDemo, tap, wait } from "../../lib/demo";
import { MONTHS_AR } from "../jamaeya/model";
import { maskPhone } from "../whatsapp/parse";
import { downloadFile } from "../../lib/share";
import type { Wrapped } from "./wrapped";
import type { WrappedWorkerApi } from "./wrapped.worker";
import { renderWrappedVideo } from "./video";

const W = ar.wrapped;
const S = W.s;
const SLIDE_MS = 3600;
type Phase = "pick" | "working" | "show" | "error";
type Tone = "red" | "sun" | "navy" | "olive";
export interface Slide {
  id: string;
  tone: Tone;
  pose: HostPose;
  kicker: string;
  big: string;
  sub: string;
}

async function inWorker<T>(fn: (api: Comlink.Remote<WrappedWorkerApi>) => Promise<T>, fallback: () => Promise<T>): Promise<T> {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./wrapped.worker.ts", import.meta.url), { type: "module" });
    return await fn(Comlink.wrap<WrappedWorkerApi>(worker));
  } catch (e) {
    if (!worker) return fallback();
    throw e;
  } finally {
    worker?.terminate();
  }
}
const n = (x: number) => x.toLocaleString("en-US");

export function buildSlides(w: Wrapped): Slide[] {
  const [pTitle, pLine] = W.personality[w.personality];
  const out: Slide[] = [{ id: "intro", tone: "red", pose: "mischievous", kicker: t(S.introK, { year: w.year }), big: n(w.members), sub: S.introS }];
  out.push({ id: "total", tone: "sun", pose: "shocked", kicker: S.totalK, big: n(w.total), sub: t(S.totalS, { d: n(w.perDay) }) });
  if (w.topWords[0]) out.push({ id: "word", tone: "navy", pose: "thinking", kicker: S.wordK, big: `«${w.topWords[0].word}»`, sub: t(S.wordS, { n: n(w.topWords[0].count) }) });
  if (w.laughs >= 5) out.push({ id: "laugh", tone: "olive", pose: "laughing", kicker: S.laughK, big: n(w.laughs), sub: S.laughS });
  if (w.busiestMonth) out.push({ id: "month", tone: "red", pose: "bored", kicker: S.monthK, big: MONTHS_AR[w.busiestMonth.month], sub: t(S.monthS, { n: n(w.busiestMonth.count) }) });
  if (w.owl && w.owl.count >= 3) out.push({ id: "owl", tone: "navy", pose: "bored-dizzy", kicker: S.owlK, big: maskPhone(w.owl.name), sub: t(S.owlS, { n: n(w.owl.count) }) });
  if (w.talker && w.members > 1) out.push({ id: "talker", tone: "sun", pose: "pointing", kicker: S.talkerK, big: maskPhone(w.talker.name), sub: t(S.talkerS, { n: w.talker.share }) });
  if (w.topEmoji) out.push({ id: "emoji", tone: "olive", pose: "wink", kicker: S.emojiK, big: w.topEmoji.emoji, sub: t(S.emojiS, { n: n(w.topEmoji.count) }) });
  out.push({ id: "final", tone: "red", pose: "amazed", kicker: S.finalK, big: pTitle, sub: pLine });
  return out;
}

export default function WrappedTool({ tool }: ToolProps) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [data, setData] = useState<Wrapped | null>(null);
  const [frac, setFrac] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const term = useTerminal();
  const demo = isDemo();
  const dragging = useFileDrop(phase === "pick", (f) => f[0] && run(f[0]));

  async function run(file: File | null) {
    if (!demo && !gate(tool.id)) return;
    track("tool_run", { tool: tool.id, demo });
    setPhase("working");
    setFrac(0.1);
    term.reset(<span class="p">wrapped = coody.rewind(chat, year={new Date().getFullYear()})</span>);
    const tick = setInterval(() => setFrac((f) => Math.min(0.92, f + 0.07)), 110);
    try {
      const res = file
        ? await inWorker((api) => api.wrapFile(file), async () => (await import("./engine")).wrapFile(file))
        : await inWorker((api) => api.wrapDemo(), async () => (await import("./engine")).wrapDemo());
      term.code("count(messages) · top(words) · laughs · owls ✓");
      setFrac(1);
      if (!demo) rememberRun(tool.id, 1);
      // counts only: never names, words or text
      track("tool_success", { tool: tool.id, messages: res.total, members: res.members, personality: res.personality, demo });
      await wait(350);
      setData(res);
      setPhase("show");
    } catch (e) {
      track("tool_error", { tool: tool.id, reason: String((e as Error)?.message || e) });
      setPhase("error");
    } finally {
      clearInterval(tick);
    }
  }

  if (phase === "working") return <WorkingStage title={ar.tool.working} lines={term.lines} frac={frac} file="coody_wrapped.py" />;
  if (phase === "error") return <Oops message={W.errNone} onRetry={() => setPhase("pick")} />;
  if (phase === "show" && data)
    return (
      <Show
        w={data}
        toolId={tool.id}
        onAgain={() => {
          setData(null);
          setPhase("pick");
        }}
      />
    );

  return (
    <div class="wr-tool">
      {dragging && <DropOverlay text="سيب ملف الشات هنا 👇" />}
      <HiddenInput inputRef={input} accept=".txt,.zip,text/plain,application/zip" onFiles={(f) => f[0] && run(f[0])} />
      <EmptyPicker
        promise={tool.promiseAr}
        bubble={W.bubble}
        nudge="الشات مش هيخرج من موبايلك، اتطمن 🔒"
        dragging={dragging}
        dropText="سيب ملف الشات هنا 👇"
        label={W.pick}
        hint={ar.whatsapp.pickHint}
        icon={<span aria-hidden="true">🎁</span>}
        onPick={() => input.current?.click()}
      />
      <Guide title={ar.whatsapp.guideTitle} steps={ar.whatsapp.guide} />
      {demo && (
        <div class="demo-bar">
          <button class="btn btn--sun wr-demo" onClick={() => run(null)}>
            {W.demoPlay}
          </button>
        </div>
      )}
    </div>
  );
}

/* ---------------- the story player ---------------- */
function Show({ w, toolId, onAgain }: { w: Wrapped; toolId: string; onAgain: () => void }) {
  const slides = buildSlides(w);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [videoBusy, setVideoBusy] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [videoError, setVideoError] = useState("");
  const [videoNames, setVideoNames] = useState(false);
  const last = i === slides.length - 1;
  const s = slides[i];
  const after = useRef<HTMLDivElement>(null);

  useEffect(() => {
    vibrate(12);
    if (last) {
      confetti(110);
      // in demo mode, glide down to the shareable card for the recording
      if (isDemo()) wait(2200).then(() => tap(after.current?.querySelector(".story-card .btn")));
      return;
    }
    if (paused) return;
    const tm = setTimeout(() => setI((x) => Math.min(slides.length - 1, x + 1)), SLIDE_MS);
    return () => clearTimeout(tm);
  }, [i, paused]);

  // Arabic reads right to left: tapping the LEFT side goes forward, the right side goes back
  const onTap = (e: MouseEvent) => {
    const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const back = e.clientX > r.left + r.width * 0.7;
    setI((x) => Math.max(0, Math.min(slides.length - 1, x + (back ? -1 : 1))));
  };
  const [pTitle] = W.personality[w.personality];
  const C = W.card;

  async function makeVideo() {
    if (videoBusy) return;
    setVideoBusy(true);
    setVideoProgress(0);
    setVideoError("");
    try {
      const file = await renderWrappedVideo(slides, w.year, ({ value }) => setVideoProgress(value), videoNames);
      track("download_click", { tool: toolId, what: "wrapped_video", format: file.type.includes("mp4") ? "mp4" : "webm", names: videoNames });
      downloadFile(file);
    } catch (error) {
      setVideoError((error as Error)?.message === "video-unsupported" ? W.videoUnsupported : W.videoError);
    } finally {
      setVideoBusy(false);
    }
  }

  return (
    <div class="wr-show">
      <div
        class={`wr-stage tone-${s.tone}`}
        role="button"
        tabIndex={0}
        aria-label={W.tapHint}
        onClick={onTap}
        onPointerDown={() => setPaused(true)}
        onPointerUp={() => setPaused(false)}
        onPointerLeave={() => setPaused(false)}
      >
        <div class="wr-bars" aria-hidden="true">
          {slides.map((_, k) => (
            <i key={k} class={k < i ? "done" : k === i ? (paused || last ? "on is-held" : "on") : ""} style={{ "--ms": `${SLIDE_MS}ms` }} />
          ))}
        </div>
        <div class="wr-rays" aria-hidden="true" />
        <div class="wr-slide" key={s.id}>
          <p class="wr-kicker">{s.kicker}</p>
          <p class={`wr-big display ${s.big.length > 9 ? "is-long" : ""} ${s.id === "emoji" ? "is-emoji" : ""}`}>
            <bdi dir="auto">{s.big}</bdi>
          </p>
          <p class="wr-sub">{s.sub}</p>
        </div>
        <div class="wr-host" style={{ "--duo": "min(46vw, 230px)" }}>
          <HostPic pose={s.pose} eager />
        </div>
        <span class="wr-brand">كودي ☕ @c0ody</span>
      </div>

      {last && (
        <div class="wr-after" ref={after}>
          <p class="wr-challenge">{W.challenge}</p>
          <div class="wr-video-export">
            <Switch label={W.videoNames} sub={W.videoNamesSub} checked={videoNames} onChange={setVideoNames} />
            <button class="btn btn--sun wr-video-button" onClick={() => void makeVideo()} disabled={videoBusy}>
              <span>{videoBusy ? W.videoBusy : W.videoDownload}</span>
              <small>{W.videoNote}</small>
            </button>
            {videoBusy && (
              <div class="wr-video-progress" role="progressbar" aria-label={W.videoBusy} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(videoProgress * 100)}>
                <i style={{ width: `${Math.round(videoProgress * 100)}%` }} />
                <span>{t(W.videoPercent, { n: Math.round(videoProgress * 100) })}</span>
              </div>
            )}
            {videoError && <p class="wr-video-error" role="alert">{videoError}</p>}
          </div>
          <StoryShare
            toolId={toolId}
            fileName={`Coody_Wrapped_${w.year}_${today()}.png`}
            build={(names) => ({
              kicker: t(C.kicker, { year: w.year }),
              title: pTitle,
              lines: [
                { icon: "💬", label: C.msgs, value: n(w.total) },
                ...(w.topWords[0] ? [{ icon: "🗣️", label: C.word, value: `«${w.topWords[0].word}»` }] : []),
                ...(w.laughs >= 5 ? [{ icon: "😂", label: C.laughs, value: n(w.laughs) }] : []),
                ...(w.busiestMonth ? [{ icon: "📅", label: C.month, value: MONTHS_AR[w.busiestMonth.month] }] : []),
                ...(w.owl && w.owl.count >= 3 ? [{ icon: "🦉", label: C.owl, value: names ? maskPhone(w.owl.name) : C.owlHidden }] : []),
                ...(w.topEmoji ? [{ icon: w.topEmoji.emoji, label: C.emoji, value: n(w.topEmoji.count) }] : []),
              ].slice(0, 6),
              footnote: C.foot,
              mascot: "celebrate",
              host: "laughing",
            })}
          />
          <div class="wr-again">
            <button class="btn btn--paper" onClick={() => setI(0)}>
              {W.replay}
            </button>
            <button class="btn btn--ghost" onClick={onAgain}>
              {W.again}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

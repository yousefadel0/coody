// أشباح جروب الواتساب
import "./wa.css";
import { useEffect, useRef, useState } from "preact/hooks";
import * as Comlink from "comlink";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { preloadMascot } from "../../components/Mascot";
import { DropOverlay, EmptyPicker, Guide, HiddenInput, Oops, ResultHero, StoryShare, Switch, WorkingStage, useFileDrop, useTerminal } from "../../components/ui";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { gate } from "../../plus/state";
import { copyText } from "../../lib/share";
import { toast } from "../../lib/toast";
import { today } from "../../lib/format";
import type { WaWorkerApi } from "./wa.worker";
import { maskPhone, type Award, type Stats } from "./parse";

type Phase = "pick" | "working" | "done" | "error";
const A = ar.whatsapp;

async function runAnalyze(file: File) {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./wa.worker.ts", import.meta.url), { type: "module" });
    return await Comlink.wrap<WaWorkerApi>(worker).analyze(file);
  } catch (e) {
    if (!worker) return (await import("./engine")).analyze(file);
    throw e;
  } finally {
    worker?.terminate();
  }
}

const fmtDay = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
const awardText = (a: Award) => t(A.awards[a.id].value, { n: a.value.toLocaleString("en-US"), extra: a.extra ?? "" }).trim();

export default function WhatsAppTool({ tool }: ToolProps) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [stats, setStats] = useState<Stats | null>(null);
  const [frac, setFrac] = useState(0);
  const [showPhones, setShowPhones] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const term = useTerminal();
  const dragging = useFileDrop(phase === "pick", (f) => f[0] && run(f[0]));

  useEffect(() => preloadMascot("thinking", "celebrate", "dizzy"), []);
  const nm = (n: string) => (showPhones ? n : maskPhone(n));

  async function run(file: File) {
    if (!gate(tool.id)) return;
    track("tool_run", { tool: tool.id });
    setPhase("working");
    setFrac(0.1);
    term.reset(<span class="p">{A.py.start}</span>);
    term.code(t(A.py.read, { name: "chat.txt" }));
    const tick = setInterval(() => setFrac((f) => Math.min(0.9, f + 0.08)), 120);
    try {
      term.code(A.py.parse);
      const res = await runAnalyze(file);
      term.code(A.py.count);
      term.code(A.py.ghosts);
      setFrac(1);
      rememberRun(tool.id, 1);
      // counts only: never names or text
      track("tool_success", { tool: tool.id, messages: res.total, members: res.members, ghosts: res.ghosts.length });
      setTimeout(() => {
        setStats(res);
        setPhase("done");
      }, 350);
    } catch (e) {
      track("tool_error", { tool: tool.id, reason: String((e as Error)?.message || e).slice(0, 30) });
      setPhase("error");
    } finally {
      clearInterval(tick);
    }
  }

  if (phase === "working") return <WorkingStage title={ar.tool.working} lines={term.lines} frac={frac} file="coody_whatsapp.py" />;
  if (phase === "error") return <Oops message={A.errNone} onRetry={() => setPhase("pick")} />;

  if (phase === "done" && stats) {
    const s = stats;
    const days = s.start && s.end ? Math.max(1, Math.round((+s.end - +s.start) / 86_400_000)) : 1;
    const maxMsgs = s.people[0]?.msgs || 1;
    const maxHour = Math.max(1, ...s.hours);
    return (
      <div class="result wa-result">
        <ResultHero toolId="whatsapp" title={A.done} stats={[t(A.statMsgs, { n: s.total.toLocaleString("en-US") }), t(A.statMembers, { n: s.members }), t(A.statDays, { n: days })]} />
        <p class="honesty">ℹ️ {A.honesty}</p>

        <div class="card">
          <Switch label={A.showPhones} sub={A.showPhonesSub} checked={showPhones} onChange={setShowPhones} />
        </div>

        <h3 class="section-title display">
          <span>{A.awardsTitle}</span>
        </h3>
        <div class="awards">
          {s.awards.map((a, i) => (
            <div class={`award award--${a.id}`} key={a.id} style={{ "--i": i }}>
              <span class="award-icon">{A.awards[a.id].icon}</span>
              <span class="award-title display">{A.awards[a.id].title}</span>
              {a.name && a.id !== "ghost" && (
                <span class="award-name">
                  <bdi dir="auto">{nm(a.name)}</bdi>
                </span>
              )}
              <span class="award-value">{awardText(a)}</span>
            </div>
          ))}
        </div>

        <div class="card ghosts-card">
          <h3 class="card-title">{A.ghostsTitle}</h3>
          <p class="card-sub">{A.ghostsSub}</p>
          {s.ghosts.length ? (
            <>
              <div class="chips">
                {s.ghosts.slice(0, 30).map((g) => (
                  <span class="chip" key={g}>
                    👻 <bdi dir="auto">{nm(g)}</bdi>
                  </span>
                ))}
              </div>
              <p class="mention">{A.mention}</p>
              <button
                class="btn btn--sun"
                onClick={async () => {
                  if (await copyText(s.ghosts.map((g) => `@${g}`).join(" "))) toast(A.mentionCopied);
                }}
              >
                📋 {A.copyMention}
              </button>
            </>
          ) : (
            <p>{A.noGhosts}</p>
          )}
        </div>

        <div class="card">
          <h3 class="card-title">📊 {A.peopleTitle}</h3>
          <div class="bars">
            {s.people.slice(0, 10).map((p, i) => (
              <div class="bar-row" key={p.name} style={{ "--i": i }}>
                <span class="bar-name">
                  <bdi dir="auto">{nm(p.name)}</bdi>
                </span>
                <span class="bar-track">
                  <i style={{ width: `${(p.msgs / maxMsgs) * 100}%` }} />
                </span>
                <span class="bar-val">{p.msgs.toLocaleString("en-US")}</span>
              </div>
            ))}
          </div>
        </div>

        <div class="card">
          <h3 class="card-title">🕐 {A.hoursTitle}</h3>
          <div class="heat" role="img" aria-label={A.hoursTitle}>
            {s.hours.map((n, h) => (
              <span key={h} class="heat-cell" style={{ "--v": n / maxHour }} title={`${h}:00 · ${n}`}>
                {h % 3 === 0 && <small>{h}</small>}
              </span>
            ))}
          </div>
          {s.busiestDay && <p class="card-sub">🔥 {t(A.busiest, { date: fmtDay(s.busiestDay.date), n: s.busiestDay.count })}</p>}
        </div>

        <StoryShare
          toolId={tool.id}
          fileName={`Coody_Group_${today()}.png`}
          build={(names) => ({
            kicker: A.storyKicker,
            title: s.ghosts.length ? t(A.storyGhosts, { n: s.ghosts.length }) : t(A.storyNoGhosts, { n: s.total.toLocaleString("en-US") }),
            lines: s.awards.slice(0, 6).map((a) => ({
              icon: A.awards[a.id].icon,
              label: names && a.name && a.id !== "ghost" ? `${A.awards[a.id].title}: ${maskPhone(a.name)}` : A.awards[a.id].title,
              value: awardText(a),
            })),
            footnote: s.ghosts.length ? A.storyFoot : undefined,
            mascot: "shocked",
            host: "laughing",
          })}
        />

        <button
          class="btn btn--ghost"
          onClick={() => {
            setStats(null);
            setPhase("pick");
          }}
        >
          ↻ {ar.tool.again}
        </button>
      </div>
    );
  }

  return (
    <div class="wa-tool">
      {dragging && <DropOverlay text="سيب ملف الشات هنا 👇" />}
      <HiddenInput inputRef={input} accept=".txt,.zip,text/plain,application/zip" onFiles={(f) => f[0] && run(f[0])} />
      <EmptyPicker
        promise={tool.promiseAr}
        bubble={A.bubble}
        nudge="الشات مش هيخرج من موبايلك، اتطمن 🔒"
        dragging={dragging}
        dropText="سيب ملف الشات هنا 👇"
        label={A.pick}
        hint={A.pickHint}
        icon={<span aria-hidden="true">💬</span>}
        onPick={() => input.current?.click()}
      />
      <Guide title={A.guideTitle} steps={A.guide} />
    </div>
  );
}

// مين مش عاملك فولو باك؟
import "./fb.css";
import { useEffect, useMemo, useRef, useState } from "preact/hooks";
import * as Comlink from "comlink";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { preloadMascot } from "../../components/Mascot";
import { DropOverlay, EmptyPicker, Guide, HiddenInput, Oops, ResultHero, StoryShare, WorkingStage, useFileDrop, useTerminal } from "../../components/ui";
import { track } from "../../lib/analytics";
import { rememberRun } from "../../lib/memory";
import { gate } from "../../plus/state";
import { downloadFile } from "../../lib/share";
import { today } from "../../lib/format";
import { vibrate } from "../../lib/fx";
import type { FbWorkerApi } from "./fb.worker";
import type { FollowResult } from "./engine";
import { toCsv, type Account } from "./parse";

type Phase = "pick" | "working" | "done" | "error";
type Tab = "notBack" | "fans" | "mutual";
type Sort = "new" | "old" | "az";
const F = ar.followback;
const PAGE = 150;

async function runAnalyze(files: File[]): Promise<FollowResult> {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("./fb.worker.ts", import.meta.url), { type: "module" });
    return await Comlink.wrap<FbWorkerApi>(worker).analyzeFollow(files);
  } catch (e) {
    if (!worker) return (await import("./engine")).analyzeFollow(files);
    throw e;
  } finally {
    worker?.terminate();
  }
}

const fmtDate = (ts?: number) => {
  if (!ts) return "";
  const d = new Date(ts * 1000);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
};

export default function FollowBackTool({ tool }: ToolProps) {
  const [phase, setPhase] = useState<Phase>("pick");
  const [res, setRes] = useState<FollowResult | null>(null);
  const [err, setErr] = useState("");
  const [frac, setFrac] = useState(0);
  const [tab, setTab] = useState<Tab>("notBack");
  const [sort, setSort] = useState<Sort>("new");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const input = useRef<HTMLInputElement>(null);
  const term = useTerminal();
  const dragging = useFileDrop(phase === "pick", (f) => run(f));

  useEffect(() => preloadMascot("thinking", "celebrate", "dizzy", "shocked"), []);

  async function run(files: File[]) {
    if (!files.length) return;
    if (!gate(tool.id)) return;
    track("tool_run", { tool: tool.id, files: files.length });
    setPhase("working");
    setFrac(0.15);
    term.reset(<span class="p">{F.py.start}</span>);
    term.code(t(F.py.open, { name: files.length > 1 ? "files" : "instagram.zip" }));
    try {
      const r = await runAnalyze(files);
      term.code(t(F.py.followers, { n: r.data.followers.length }));
      term.code(t(F.py.following, { n: r.data.following.length }));
      term.code(F.py.diff);
      setFrac(1);
      rememberRun(tool.id, 1);
      track("tool_success", { tool: tool.id, followers: r.data.followers.length, following: r.data.following.length, notBack: r.cmp.notBack.length });
      setTimeout(() => {
        setRes(r);
        setPhase("done");
      }, 400);
    } catch (e) {
      const reason = String((e as Error)?.message || e);
      setErr(reason === "broken" ? F.errBroken : F.errNone);
      track("tool_error", { tool: tool.id, reason: reason.slice(0, 20) });
      setPhase("error");
    }
  }

  const list = useMemo(() => {
    if (!res) return [];
    const term = q.trim().toLowerCase().replace(/^@/, "");
    const l = res.cmp[tab].filter((a) => !term || a.user.includes(term));
    if (sort === "az") return [...l].sort((a, b) => a.user.localeCompare(b.user));
    return [...l].sort((a, b) => (sort === "new" ? (b.ts ?? 0) - (a.ts ?? 0) : (a.ts ?? 0) - (b.ts ?? 0)));
  }, [res, tab, sort, q]);

  if (phase === "working") return <WorkingStage title={ar.tool.working} lines={term.lines} frac={frac} file="coody_followback.py" />;
  if (phase === "error") return <Oops message={err} onRetry={() => setPhase("pick")} />;

  if (phase === "done" && res) {
    const { cmp, data } = res;
    const tabs: [Tab, string, number][] = [
      ["notBack", F.tabNotBack, cmp.notBack.length],
      ["fans", F.tabFans, cmp.fans.length],
      ["mutual", F.tabMutual, cmp.mutual.length],
    ];
    const extras: [string, Account[]][] = [
      [F.pending, data.pending],
      [F.unfollowed, data.unfollowed],
      [F.closeFriends, data.close],
    ];
    return (
      <div class="result fb-result">
        <ResultHero toolId="followback" vars={{ n: cmp.notBack.length }} title={F.done} stats={[t(F.statFollowers, { n: data.followers.length.toLocaleString("en-US") }), t(F.statFollowing, { n: data.following.length.toLocaleString("en-US") })]} />
        <p class="honesty">😄 {F.tone}</p>

        <div class="fb-tabs" role="tablist">
          {tabs.map(([id, label, n]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              class={`fb-tab ${tab === id ? "is-on" : ""}`}
              onClick={() => {
                vibrate(6);
                setTab(id);
                setLimit(PAGE);
              }}
            >
              <span class="fb-num display">{n.toLocaleString("en-US")}</span>
              <span class="fb-label">{label}</span>
            </button>
          ))}
        </div>

        <div class="card fb-list-card">
          <div class="fb-tools">
            <input class="fb-search" type="search" inputMode="search" dir="ltr" placeholder={F.search} value={q} onInput={(e) => setQ(e.currentTarget.value)} aria-label={F.search} />
            <div class="seg" role="radiogroup">
              {(
                [
                  ["new", F.sortNew],
                  ["old", F.sortOld],
                  ["az", F.sortAz],
                ] as [Sort, string][]
              ).map(([v, l]) => (
                <button key={v} type="button" role="radio" aria-checked={sort === v} onClick={() => setSort(v)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          {list.length === 0 ? (
            <p class="fb-empty">{F.empty}</p>
          ) : (
            <ul class="fb-list">
              {list.slice(0, limit).map((a) => (
                <li key={a.user}>
                  <span class="fb-avatar" aria-hidden="true">
                    {a.user[0]?.toUpperCase()}
                  </span>
                  <span class="fb-user">
                    <bdi dir="ltr">@{a.user}</bdi>
                    {a.ts && tab !== "fans" ? <small>{t(F.followedOn, { date: fmtDate(a.ts) })}</small> : a.ts ? <small>{fmtDate(a.ts)}</small> : null}
                  </span>
                  <a class="fb-open" href={`https://instagram.com/${a.user}`} target="_blank" rel="noopener">
                    {F.openProfile}
                  </a>
                </li>
              ))}
            </ul>
          )}
          {list.length > limit && (
            <button class="btn btn--ghost" onClick={() => setLimit((l) => l + PAGE)}>
              + {list.length - limit}
            </button>
          )}
          <button
            class="btn btn--paper"
            onClick={() => {
              track("download_click", { tool: tool.id, what: "csv" });
              downloadFile(new File([toCsv(list)], `Coody_${tab}_${today()}.csv`, { type: "text/csv" }));
            }}
          >
            ⬇️ {F.exportCsv}
          </button>
        </div>

        {extras.some(([, l]) => l.length) && (
          <details class="card">
            <summary class="card-title">{F.extras}</summary>
            {extras
              .filter(([, l]) => l.length)
              .map(([label, l]) => (
                <div key={label} class="fb-extra">
                  <h4>
                    {label} ({l.length})
                  </h4>
                  <div class="chips">
                    {l.slice(0, 50).map((a) => (
                      <span class="chip" key={a.user}>
                        <bdi dir="ltr">@{a.user}</bdi>
                      </span>
                    ))}
                  </div>
                </div>
              ))}
          </details>
        )}

        <StoryShare
          toolId={tool.id}
          fileName={`Coody_FollowBack_${today()}.png`}
          build={(names) => ({
            kicker: F.storyKicker,
            title: t(F.storyTitle, { n: cmp.notBack.length.toLocaleString("en-US") }),
            lines: [
              { icon: "😳", label: F.storyNotBack, value: cmp.notBack.length.toLocaleString("en-US") },
              { icon: "🙈", label: F.storyFans, value: cmp.fans.length.toLocaleString("en-US") },
              { icon: "🤝", label: F.storyMutual, value: cmp.mutual.length.toLocaleString("en-US") },
              ...(names ? cmp.notBack.slice(0, 3).map((a) => ({ icon: "👤", label: `@${a.user}`, value: "" })) : []),
            ],
            footnote: F.storyFoot,
            mascot: "shocked",
            host: "shocked",
          })}
        />

        <button
          class="btn btn--ghost"
          onClick={() => {
            setRes(null);
            setPhase("pick");
          }}
        >
          ↻ {ar.tool.again}
        </button>
      </div>
    );
  }

  return (
    <div class="fb-tool">
      {dragging && <DropOverlay text="سيب ملف إنستجرام هنا 👇" />}
      <HiddenInput inputRef={input} accept=".zip,.json,.html,application/zip,application/json,text/html" onFiles={run} />
      <div class="no-password" role="note">
        <span aria-hidden="true">🔐</span>
        <p>{F.noPassword}</p>
      </div>
      <EmptyPicker
        promise={tool.promiseAr}
        bubble={F.bubble}
        nudge="لسه مستني الملف من إنستجرام؟ اقرا الخطوات تحت 👇"
        dragging={dragging}
        dropText="سيب ملف إنستجرام هنا 👇"
        label={F.pick}
        hint={F.pickHint}
        icon={<span aria-hidden="true">🕵️</span>}
        onPick={() => input.current?.click()}
      />
      <Guide title={F.guideTitle} steps={F.guide} note={F.remind} />
    </div>
  );
}

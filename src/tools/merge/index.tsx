// Episode 4: دمج ملفات إكسيل
import { duo } from "../../duo/store";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { preloadMascot } from "../../components/Mascot";
import { Coach, DropOverlay, EmptyPicker, HiddenInput, Oops, ResultCard, Switch, Warn, WorkingStage, useCoach, useFileDrop, useTerminal } from "../../components/ui";
import { byNaturalName, fmtSize, today } from "../../lib/format";
import { track } from "../../lib/analytics";
import { vibrate } from "../../lib/fx";
import { rememberRun } from "../../lib/memory";
import { gate } from "../../plus/state";
import { PLUS } from "../../plus/config";
import type { MergeOptions, MergeProgress, MergeResult } from "./engine";
import { runMerge } from "./client";

type Phase = "pick" | "working" | "done" | "error";
const SHEET = /\.(xlsx|xlsm|xlsb|xls|ods|csv|tsv|txt)$/i;
const ACCEPT =
  ".xlsx,.xlsm,.xlsb,.xls,.ods,.csv,.tsv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv";

let nextId = 1;
interface Picked {
  id: number;
  file: File;
}

export default function MergeTool({ tool }: ToolProps) {
  const [files, setFiles] = useState<Picked[]>([]);
  const [opts, setOpts] = useState<MergeOptions>({ source: true, allSheets: true, dedupe: false });
  const [phase, setPhase] = useState<Phase>("pick");
  const [frac, setFrac] = useState(0);
  const [title, setTitle] = useState("");
  const [result, setResult] = useState<(MergeResult & { file: File; secs: number }) | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const term = useTerminal();
  const coach = useCoach();
  const c = ar.merge.coach;
  const dragging = useFileDrop(phase === "pick", (f) => add(f));

  useEffect(() => preloadMascot("thinking", "celebrate", "dizzy"), []);

  function add(picked: File[]) {
    const ok = picked.filter((f) => SHEET.test(f.name)).sort(byNaturalName);
    if (!ok.length) return;
    vibrate(10);
    setPhase("pick");
    setResult(null);
    setFiles((list) => {
      const next = [...list, ...ok.map((file) => ({ id: nextId++, file }))];
      duo.picked(next.length);
      return next;
    });
  }

  async function run() {
    if (!gate(tool.id, { n: files.length, limit: PLUS.sizes.mergeFiles, what: "ملفات" })) return;
    track("tool_run", { tool: tool.id, n: files.length, source: opts.source, allSheets: opts.allSheets, dedupe: opts.dedupe });
    setPhase("working");
    setFrac(0);
    setTitle(ar.tool.working);
    term.reset(<span class="p">{ar.merge.py.start}</span>);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const py = ar.merge.py;
    const t0 = performance.now();
    let read = 0;
    const onProgress = (p: MergeProgress) => {
      setFrac(Math.min(0.98, p.frac));
      if (p.phase === "read" && p.name) {
        read++;
        setTitle(`ملف ${read} من ${files.length}`);
        term.code(t(py.read, { name: p.name.length > 24 ? "…" + p.name.slice(-22) : p.name }));
      } else if (p.phase === "header" && p.row) term.code(t(py.header, { row: p.row }));
      else if (p.phase === "sheets" && p.sheets) term.code(t(py.sheets, { n: p.sheets }));
      else if (p.phase === "concat") {
        setTitle("بجمّعهم…");
        term.code(py.concat);
      } else if (p.phase === "dedupe") term.code(py.dedupe);
      else if (p.phase === "save" && p.frac < 1) term.code(py.save);
    };
    try {
      const m = ar.merge;
      const res = await runMerge(
        files.map((p) => p.file),
        opts,
        { sourceCol: m.sourceCol, sheetMerged: m.sheetMerged, sheetSummary: m.sheetSummary, summaryFile: m.summaryFile, summaryRows: m.summaryRows, emptyCol: m.emptyCol, badType: m.badType, badRead: m.badRead },
        onProgress,
      );
      if (!res.parts.length) {
        setError(res.bad.length ? `${ar.merge.errNone}\n${res.bad.join("، ")}` : ar.merge.errNone);
        setPhase("error");
        track("tool_error", { tool: tool.id, reason: "none" });
        return;
      }
      const secs = (performance.now() - t0) / 1000;
      const file = new File([res.blob], t(ar.merge.fileName, { date: today() }), { type: res.blob.type });
      rememberRun(tool.id, files.length);
      track("tool_success", { tool: tool.id, files: files.length, rows: res.rows, ms: Math.round(secs * 1000) });
      setResult({ ...res, file, secs });
      setPhase("done");
    } catch (e) {
      track("tool_error", { tool: tool.id, reason: String((e as Error)?.message || e).slice(0, 40) });
      setError(ar.merge.errNone);
      setPhase("error");
    }
  }

  if (phase === "working") return <WorkingStage title={title} lines={term.lines} frac={frac} file="coody_merge.py" />;
  if (phase === "error") return <Oops message={error} onRetry={() => setPhase("pick")} />;

  if (phase === "done" && result) {
    const r = result;
    return (
      <ResultCard
        file={r.file}
        toolId={tool.id}
        title={ar.merge.done}
        stats={[
          t(ar.merge.stats, { parts: r.parts.length }),
          t(ar.merge.statsRows, { rows: r.rows.toLocaleString("en-US") }),
          t(ar.merge.statsCols, { cols: r.cols }),
          `⏱ ${r.secs.toFixed(1)} ثانية`,
        ]}
        onAgain={() => {
          setFiles([]);
          setResult(null);
          setPhase("pick");
        }}
      >
        {r.removed > 0 && <p class="warn">{t(ar.merge.removed, { n: r.removed })}</p>}
        {r.partial.length > 0 && (
          <div class="card partial-card">
            <h3 class="card-title">{ar.merge.partialTitle}</h3>
            <p class="card-sub">{ar.merge.partialSub}</p>
            <div class="chips">
              {r.partial.map((h) => (
                <span class="chip" key={h}>
                  <bdi dir="auto">{h}</bdi>
                </span>
              ))}
            </div>
          </div>
        )}
        {r.bad.length > 0 && <Warn>{t(ar.merge.bad, { names: r.bad.join("، ") })}</Warn>}
        <div class="card preview-card">
          <h3 class="card-title">👀 {ar.merge.previewTitle}</h3>
          <div class="preview-wrap">
            <table class="preview">
              <thead>
                <tr>
                  {r.preview.header.map((h, i) => (
                    <th key={i}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {r.preview.rows.map((row, i) => (
                  <tr key={i}>
                    {row.map((v, j) => (
                      <td key={j}>
                        <bdi dir="auto">{v}</bdi>
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </ResultCard>
    );
  }

  return (
    <div class="merge-tool">
      {dragging && <DropOverlay text={c.dropHere} />}
      <HiddenInput inputRef={input} accept={ACCEPT} onFiles={add} />
      {files.length === 0 ? (
        <EmptyPicker
          promise={tool.promiseAr}
          bubble={ar.merge.bubble}
          nudge={c.nudge}
          dragging={dragging}
          dropText={c.dropHere}
          label={ar.merge.pick}
          hint={ar.merge.pickHint}
          icon={<SheetGlyph />}
          onPick={() => input.current?.click()}
        />
      ) : (
        <div class="pdf-layout">
          <section class="tool-work">
            <div class="thumbs-head">
              <h2 class="display">{t(ar.merge.picked, { n: files.length })}</h2>
              <button class="link-btn" onClick={() => setFiles([])}>
                {ar.merge.clear}
              </button>
            </div>
            <div class="file-chips">
              {files.map((p) => {
                const ext = (p.file.name.match(/\.(\w+)$/)?.[1] || "").toLowerCase();
                return (
                  <div class="file-chip" key={p.id}>
                    <span class={`fc-ic ${ext === "csv" || ext === "txt" || ext === "tsv" ? "csv" : ext === "xls" ? "xls" : ""}`}>{ext.toUpperCase().slice(0, 4)}</span>
                    <span class="fc-name">
                      <bdi dir="auto">{p.file.name}</bdi>
                      <br />
                      <span class="fc-size">{fmtSize(p.file.size)}</span>
                    </span>
                    <button
                      aria-label="امسح"
                      onClick={() => {
                        setFiles((l) => l.filter((x) => x.id !== p.id));
                        coach.say(ar.pdf.coach.removed, "shocked", 1400);
                      }}
                    >
                      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
                        <path d="M6 6l12 12M18 6L6 18" />
                      </svg>
                    </button>
                  </div>
                );
              })}
              <button class="add-row" onClick={() => input.current?.click()}>
                + {ar.merge.pickMore}
              </button>
            </div>
          </section>
          <aside class="tool-aside">
            <div class="card opts-card">
              <Switch
                label={ar.merge.source}
                sub={ar.merge.sourceSub}
                checked={opts.source}
                onChange={(v) => {
                  setOpts({ ...opts, source: v });
                  coach.say(v ? c.sourceOn : c.sourceOff);
                }}
              />
              <Switch
                label={ar.merge.allSheets}
                sub={ar.merge.allSheetsSub}
                checked={opts.allSheets}
                onChange={(v) => {
                  setOpts({ ...opts, allSheets: v });
                  coach.say(v ? c.allSheetsOn : c.allSheetsOff);
                }}
              />
              <Switch
                label={ar.merge.dedupe}
                checked={opts.dedupe}
                onChange={(v) => {
                  setOpts({ ...opts, dedupe: v });
                  coach.say(v ? c.dedupeOn : c.dedupeOff, v ? "success" : "idle");
                }}
              />
            </div>
            <div class="dock">
              <Coach line={coach.line} mood={coach.mood} />
              <button class="btn btn--giant btn--shine" onClick={run}>
                ✨ {ar.merge.go}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

const SheetGlyph = () => (
  <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="2" />
    <path d="M3 9h18M3 14h18M9 4v16" />
  </svg>
);

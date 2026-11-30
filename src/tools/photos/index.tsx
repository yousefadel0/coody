// Episode 5: رتّب صورك
import { duo } from "../../duo/store";
import { useEffect, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { preloadMascot } from "../../components/Mascot";
import { Coach, DropOverlay, EmptyPicker, HiddenInput, Oops, ResultCard, Segment, Switch, Warn, WorkingStage, useCoach, useFileDrop, useTerminal } from "../../components/ui";
import { fmtSize, today } from "../../lib/format";
import { track } from "../../lib/analytics";
import { vibrate } from "../../lib/fx";
import { rememberRun } from "../../lib/memory";
import { gate } from "../../plus/state";
import { PLUS } from "../../plus/config";
import { IMG_RE, VID_RE, folderLabel, type Split } from "./dates";
import type { PhotoOptions, PhotoProgress, PhotoResult } from "./engine";
import { runOrganize } from "./client";

type Phase = "pick" | "working" | "done" | "error";
const MAX_FILES = 300;
const MAX_BYTES = 500 * 1024 * 1024;
const isZip = (f: File) => /\.zip$/i.test(f.name) || /zip/.test(f.type);
const isVideo = (f: File) => f.type.startsWith("video/") || VID_RE.test(f.name);
const isMedia = (f: File) => f.type.startsWith("image/") || IMG_RE.test(f.name) || isVideo(f);

export default function PhotosTool({ tool }: ToolProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [opts, setOpts] = useState<PhotoOptions>({ split: "month", dedupe: true, videos: true });
  const [phase, setPhase] = useState<Phase>("pick");
  const [frac, setFrac] = useState(0);
  const [title, setTitle] = useState("");
  const [result, setResult] = useState<(PhotoResult & { file: File; secs: number }) | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const term = useTerminal();
  const coach = useCoach();
  const c = ar.photos.coach;
  const dragging = useFileDrop(phase === "pick", (f) => add(f));

  useEffect(() => preloadMascot("thinking", "celebrate", "dizzy"), []);

  function add(picked: File[]) {
    const ok = picked.filter((f) => isZip(f) || isMedia(f));
    if (!ok.length) return;
    vibrate(10);
    setPhase("pick");
    setResult(null);
    setFiles((list) => {
      const next = [...list, ...ok];
      if (ok.some(isZip)) coach.say(c.zip, "idea");
      else duo.picked(next.length);
      return next;
    });
  }

  async function run() {
    if (!gate(tool.id, { n: files.length, limit: PLUS.sizes.photos, what: "صورة وفيديو" })) return;
    track("tool_run", { tool: tool.id, n: files.length, split: opts.split, dedupe: opts.dedupe });
    setPhase("working");
    setFrac(0);
    setTitle(ar.tool.working);
    term.reset(<span class="p">{ar.photos.py.start}</span>);
    window.scrollTo({ top: 0, behavior: "smooth" });
    const t0 = performance.now();
    let n = 0;
    const py = ar.photos.py;
    const short = (s: string) => (s.length > 24 ? "…" + s.slice(-22) : s);

    const onProgress = (p: PhotoProgress) => {
      setFrac(Math.min(0.98, p.frac));
      if (!p.name) return;
      n++;
      setTitle(`${n} ملف`);
      const name = short(p.name);
      if (p.dupe) return term.code(t(py.dupe, { name }));
      term.code(t(py[p.source ?? "none"], { name }));
      if (p.folder !== undefined && n % 3 === 1) term.code(t(py.move, { folder: p.folder || "." }));
    };

    try {
      const res = await runOrganize(files, opts, onProgress);
      if (!res.photos && !res.videos) throw new Error(res.badZips.length ? "bad-zip" : "none");
      term.code(py.save);
      const secs = (performance.now() - t0) / 1000;
      const file = new File([res.blob], t(ar.photos.fileName, { date: today() }), { type: "application/zip" });
      rememberRun(tool.id, res.photos + res.videos);
      track("tool_success", { tool: tool.id, n: res.photos + res.videos, dupes: res.dupes, ms: Math.round(secs * 1000) });
      setResult({ ...res, file, secs });
      setPhase("done");
    } catch (e) {
      const msg = String((e as Error)?.message || e);
      track("tool_error", { tool: tool.id, reason: msg.slice(0, 40) });
      setError(ar.photos.errNone);
      setPhase("error");
    }
  }

  if (phase === "working") return <WorkingStage title={title} lines={term.lines} frac={frac} file="coody_photos.py" />;
  if (phase === "error") return <Oops message={error} onRetry={() => setPhase("pick")} />;

  if (phase === "done" && result) {
    const r = result;
    const stats = [t(ar.photos.stats, { photos: r.photos })];
    if (r.videos) stats.push(t(ar.photos.statsVideos, { n: r.videos }));
    stats.push(fmtSize(r.file.size), `⏱ ${r.secs.toFixed(1)} ثانية`);
    return (
      <ResultCard
        file={r.file}
        toolId={tool.id}
        title={ar.photos.done}
        stats={stats}
        onAgain={() => {
          setFiles([]);
          setResult(null);
          setPhase("pick");
        }}
      >
        {(r.dupes > 0 || r.noDate > 0) && (
          <div class="card result-notes">
            {r.dupes > 0 && <p>{t(ar.photos.statsDupes, { n: r.dupes })}</p>}
            {r.noDate > 0 && <p>{t(ar.photos.noDate, { n: r.noDate })}</p>}
          </div>
        )}
        {r.badZips.length > 0 && <Warn>{t(ar.photos.badZips, { names: r.badZips.join("، ") })}</Warn>}
        <div class="card folders-card">
          <h3 class="card-title">📂 {ar.photos.foldersTitle}</h3>
          <ul class="folder-list">
            {r.folders.slice(0, 40).map(([f, count], i) => (
              <li key={f} style={{ "--i": i }}>
                <span class="folder-ic" aria-hidden="true" />
                <span class="folder-name">{folderLabel(f)}</span>
                <span class="chip">{t(ar.photos.folderCount, { n: count })}</span>
              </li>
            ))}
          </ul>
          {r.folders.length > 40 && <p class="card-sub">+ {r.folders.length - 40}</p>}
        </div>
      </ResultCard>
    );
  }

  const zips = files.filter(isZip).length;
  const videos = files.filter((f) => !isZip(f) && isVideo(f)).length;
  const photos = files.length - zips - videos;
  const bytes = files.reduce((s, f) => s + f.size, 0);

  return (
    <div class="photos-tool">
      {dragging && <DropOverlay text={c.dropHere} />}
      <HiddenInput inputRef={input} accept="image/*,video/*,.heic,.heif,.zip,application/zip" onFiles={add} />
      {files.length === 0 ? (
        <EmptyPicker
          promise={tool.promiseAr}
          bubble={ar.photos.bubble}
          nudge={c.nudge}
          dragging={dragging}
          dropText={c.dropHere}
          label={ar.photos.pick}
          hint={ar.photos.pickHint}
          icon={<FolderGlyph />}
          onPick={() => input.current?.click()}
        />
      ) : (
        <div class="pdf-layout">
          <section class="tool-work">
            <div class="thumbs-head">
              <h2 class="display">{ar.photos.picked}</h2>
              <button class="link-btn" onClick={() => setFiles([])}>
                {ar.photos.clear}
              </button>
            </div>
            <div class="picked-board">
              {photos > 0 && <Pile kind="photo" label={t(ar.photos.chipPhotos, { n: photos })} />}
              {videos > 0 && <Pile kind="video" label={t(ar.photos.chipVideos, { n: videos })} />}
              {zips > 0 && <Pile kind="zip" label={t(ar.photos.chipZips, { n: zips })} />}
              <button class="pile pile--add" onClick={() => input.current?.click()}>
                <span class="pile-plus">+</span>
                <span>{ar.photos.pickMore}</span>
              </button>
            </div>
            <p class="picked-size">
              <bdi class="f">{fmtSize(bytes)}</bdi>
            </p>
            <ul class="picked-names">
              {files.slice(0, 6).map((f, i) => (
                <li key={i}>
                  <bdi dir="auto">{f.name}</bdi>
                </li>
              ))}
              {files.length > 6 && <li>+ {files.length - 6}</li>}
            </ul>
            {files.length > MAX_FILES && <Warn>{t(ar.tool.tooMany, { n: files.length })}</Warn>}
            {bytes > MAX_BYTES && <Warn>{t(ar.tool.tooBig, { size: fmtSize(bytes) })}</Warn>}
          </section>
          <aside class="tool-aside">
            <div class="card opts-card">
              <Segment<Split>
                label={ar.photos.split}
                value={opts.split}
                options={[
                  { v: "month", label: ar.photos.splitMonth },
                  { v: "year", label: ar.photos.splitYear },
                  { v: "day", label: ar.photos.splitDay },
                  { v: "none", label: ar.photos.splitNone },
                ]}
                onChange={(split) => {
                  setOpts({ ...opts, split });
                  coach.say(c[split]);
                }}
              />
              <Switch
                label={ar.photos.dedupe}
                sub={ar.photos.dedupeSub}
                checked={opts.dedupe}
                onChange={(dedupe) => {
                  setOpts({ ...opts, dedupe });
                  coach.say(dedupe ? c.dedupeOn : c.dedupeOff, dedupe ? "success" : "idle");
                }}
              />
              <Switch
                label={ar.photos.videos}
                checked={opts.videos}
                onChange={(v) => {
                  setOpts({ ...opts, videos: v });
                  coach.say(v ? c.videosOn : c.videosOff);
                }}
              />
            </div>
            <div class="dock">
              <Coach line={coach.line} mood={coach.mood} />
              <button class="btn btn--giant btn--shine" onClick={run}>
                ✨ {ar.photos.go}
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}

/** A little stack of polaroids / film / zip, showing what you picked at a glance. */
function Pile({ kind, label }: { kind: "photo" | "video" | "zip"; label: string }) {
  return (
    <div class={`pile pile--${kind}`}>
      <div class="pile-stack" aria-hidden="true">
        <i />
        <i />
        <i />
      </div>
      <span class="pile-label display">{label}</span>
    </div>
  );
}

const FolderGlyph = () => (
  <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" aria-hidden="true">
    <path d="M3 6a1 1 0 0 1 1-1h5l2 2h9a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
    <path d="M3 10h18" />
  </svg>
);

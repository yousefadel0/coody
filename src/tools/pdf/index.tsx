// Episode 6: صور الورق ← PDF
import { useEffect, useRef, useState } from "preact/hooks";
import type { ToolProps } from "../../tools";
import { ar, t } from "../../strings/ar";
import { Mascot, preloadMascot } from "../../components/Mascot";
import { CameraGlyph, Coach, Oops, PyComment, ResultCard, Segment, Switch, Warn, WorkingStage, useCoach, type TermLine } from "../../components/ui";
import { byNaturalName, fmtSize, isHeic, isImage, today } from "../../lib/format";
import { track } from "../../lib/analytics";
import { vibrate } from "../../lib/fx";
import { rememberRun } from "../../lib/memory";
import { getEngine } from "./client";
import type { PageSize, PdfOptions, Progress, Quality } from "./engine";

interface Item {
  id: number;
  file: File;
  rot: number;
  thumb?: string;
  status: "loading" | "ok" | "converting" | "bad";
}

type Phase = "pick" | "working" | "done" | "error";
const WHATSAPP_MB = 15;
const MAX_FILES = 300;
const MAX_BYTES = 500 * 1024 * 1024;
let nextId = 1;

export default function PdfTool({ tool }: ToolProps) {
  const [items, setItems] = useState<Item[]>([]);
  const [opts, setOpts] = useState<PdfOptions>({ size: "a4", quality: "normal", scan: false });
  const [phase, setPhase] = useState<Phase>("pick");
  const [lines, setLines] = useState<TermLine[]>([]);
  const [frac, setFrac] = useState(0);
  const [stageTitle, setStageTitle] = useState("");
  const [result, setResult] = useState<{ file: File; pages: number; skipped: string[]; secs: number } | null>(null);
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const dragFrom = useRef<number | null>(null);
  const [dragOver, setDragOver] = useState<number | null>(null);
  const [fileDrag, setFileDrag] = useState(false);
  const [nudge, setNudge] = useState(false);
  const coach = useCoach();
  const c = ar.pdf.coach;

  // nobody picked anything for a while? the glass gives a friendly push
  useEffect(() => {
    if (items.length) return setNudge(false);
    const id = setTimeout(() => setNudge(true), 8000);
    return () => clearTimeout(id);
  }, [items.length]);

  // desktop: drop photos anywhere on the page, or paste them (Ctrl+V)
  useEffect(() => {
    if (phase !== "pick") return;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setFileDrag(true);
    };
    const leave = () => {
      if (--depth <= 0) {
        depth = 0;
        setFileDrag(false);
      }
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setFileDrag(false);
      addFiles(Array.from(e.dataTransfer!.files));
    };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length) addFiles(files);
    };
    addEventListener("dragenter", enter);
    addEventListener("dragleave", leave);
    addEventListener("dragover", over);
    addEventListener("drop", drop);
    addEventListener("paste", paste);
    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragleave", leave);
      removeEventListener("dragover", over);
      removeEventListener("drop", drop);
      removeEventListener("paste", paste);
    };
  }, [phase]);

  useEffect(() => {
    preloadMascot("thinking", "celebrate", "dizzy");
    getEngine(); // warm the worker while the user picks photos
    return () => items.forEach((it) => it.thumb && URL.revokeObjectURL(it.thumb));
  }, []);

  const patch = (id: number, p: Partial<Item>) => setItems((list) => list.map((it) => (it.id === id ? { ...it, ...p } : it)));

  /* -------- picking + thumbnails (one at a time, in the worker) -------- */
  async function addFiles(files: File[]) {
    const imgs = files.filter(isImage).sort(byNaturalName);
    if (!imgs.length) return;
    vibrate(10);
    const fresh: Item[] = imgs.map((file) => ({ id: nextId++, file, rot: 0, status: "loading" }));
    setItems((list) => {
      const n = list.length + fresh.length;
      coach.say(t(n > 40 ? c.lots : c.added, { n }), "success", 2400);
      return [...list, ...fresh];
    });
    setPhase("pick");
    setResult(null);
    const engine = await getEngine();
    for (const it of fresh) {
      try {
        const blob = await engine.thumb(it.file);
        patch(it.id, { thumb: URL.createObjectURL(blob), status: "ok" });
      } catch {
        if (isHeic(it.file)) await convertHeic(it);
        else patch(it.id, { status: "bad" });
      }
    }
  }

  /** iPhone photos (HEIC) on browsers that can't open them: convert to JPEG, lazy-loading the converter only now. */
  async function convertHeic(it: Item) {
    patch(it.id, { status: "converting" });
    try {
      const heic2any = (await import("heic2any")).default;
      const out = await heic2any({ blob: it.file, toType: "image/jpeg", quality: 0.9 });
      const jpg = new File([Array.isArray(out) ? out[0] : out], it.file.name.replace(/\.(heic|heif)$/i, ".jpg"), { type: "image/jpeg" });
      const thumb = await (await getEngine()).thumb(jpg);
      patch(it.id, { file: jpg, thumb: URL.createObjectURL(thumb), status: "ok" });
    } catch {
      patch(it.id, { status: "bad" });
    }
  }

  const move = (i: number, j: number) =>
    setItems((list) => {
      if (j < 0 || j >= list.length) return list;
      coach.say(c.moved, "idle", 1400);
      const next = list.slice();
      const [x] = next.splice(i, 1);
      next.splice(j, 0, x);
      return next;
    });
  const rotate = (id: number) => {
    coach.say(c.rotated, "idle", 1400);
    setItems((list) => list.map((it) => (it.id === id ? { ...it, rot: (it.rot + 90) % 360 } : it)));
  };
  const remove = (id: number) =>
    setItems((list) => {
      const it = list.find((x) => x.id === id);
      if (it?.thumb) URL.revokeObjectURL(it.thumb);
      coach.say(c.removed, "shocked", 1500);
      return list.filter((x) => x.id !== id);
    });
  const clearAll = () => {
    items.forEach((it) => it.thumb && URL.revokeObjectURL(it.thumb));
    setItems([]);
  };

  /* -------- the main event -------- */
  async function run(override?: Partial<PdfOptions>) {
    const o = { ...opts, ...override };
    if (override) setOpts(o);
    const usable = items.filter((it) => it.status === "ok");
    if (!usable.length) return;
    track("tool_run", { tool: tool.id, n: usable.length, size: o.size, quality: o.quality, scan: o.scan });
    setPhase("working");
    setFrac(0);
    let lid = 0;
    const out: TermLine[] = [{ id: lid++, html: <span class="p">{ar.pdf.py.start}</span> }];
    setLines(out.slice());
    setStageTitle(t(ar.pdf.count, { n: usable.length }));
    window.scrollTo({ top: 0, behavior: "smooth" });
    const t0 = performance.now();

    const onProgress = ({ i, n, phase }: Progress) => {
      const W = { open: 0.1, fix: 0.3, scan: 0.5, add: 1, save: 1 }[phase];
      setFrac(Math.min(1, (i + W) / n) * 0.97);
      setStageTitle(phase === "save" ? "بقفل الملف…" : `صفحة ${i + 1} من ${n}`);
      const name = usable[i]?.file.name ?? "";
      let code: string | null = null;
      if (phase === "open") code = t(ar.pdf.py.open, { name: name.length > 22 ? "…" + name.slice(-20) : name });
      else if (phase === "fix" && i === 0) code = ar.pdf.py.fix;
      else if (phase === "scan" && i === 0) code = ar.pdf.py.scan;
      else if (phase === "add") code = t(ar.pdf.py.add, { i: i + 1 });
      else if (phase === "save") code = ar.pdf.py.save;
      if (code) {
        out.push({ id: lid++, html: <Code src={code} /> });
        setLines(out.slice(-8));
      }
    };

    try {
      const engine = await getEngine();
      const res = await engine.make(
        usable.map((it) => ({ file: it.file, rot: it.rot })),
        o,
        onProgress,
      );
      if (!res.pages) throw new Error("none");
      const secs = (performance.now() - t0) / 1000;
      const file = new File([res.blob], t(ar.pdf.fileName, { date: today() }), { type: "application/pdf" });
      setFrac(1);
      rememberRun(tool.id, res.pages);
      track("tool_success", { tool: tool.id, pages: res.pages, ms: Math.round(secs * 1000), mb: +(file.size / 1048576).toFixed(1) });
      setResult({ file, pages: res.pages, skipped: res.bad.map((k) => usable[k].file.name), secs });
      setPhase("done");
    } catch (e) {
      track("tool_error", { tool: tool.id, reason: String((e as Error)?.message || e).slice(0, 40) });
      setError(ar.pdf.errNone);
      setPhase("error");
    }
  }

  /* -------- render -------- */
  if (phase === "working") return <WorkingStage title={stageTitle} lines={lines} frac={frac} file="coody_pdf.py" />;

  if (phase === "error") return <Oops message={error} onRetry={() => setPhase("pick")} />;

  if (phase === "done" && result) {
    const big = result.file.size > WHATSAPP_MB * 1048576;
    return (
      <ResultCard
        file={result.file}
        toolId={tool.id}
        title={ar.pdf.done}
        stats={[t(ar.pdf.doneStats, { n: result.pages, size: fmtSize(result.file.size) }), `⏱ ${result.secs.toFixed(1)} ثانية`]}
        onAgain={() => {
          clearAll();
          setResult(null);
          setPhase("pick");
        }}
      >
        {result.skipped.length > 0 && <Warn>{t(ar.pdf.skipped, { names: result.skipped.join("، ") })}</Warn>}
        {big && opts.quality !== "small" && (
          <div class="warn">
            💡 {t(ar.pdf.whatsappBig, { size: fmtSize(result.file.size) })}{" "}
            <button class="link-btn" onClick={() => run({ quality: "small" })}>
              {ar.pdf.makeSmaller}
            </button>
          </div>
        )}
      </ResultCard>
    );
  }

  const ready = items.filter((it) => it.status === "ok").length;
  const busy = items.some((it) => it.status === "loading" || it.status === "converting");
  const totalBytes = items.reduce((s, it) => s + it.file.size, 0);

  return (
    <div class="pdf-tool">
      {fileDrag && (
        <div class="drop-overlay" aria-hidden="true">
          <Mascot mood="shocked" size={180} />
          <p class="display">{c.dropHere}</p>
        </div>
      )}
      <input
        ref={input}
        type="file"
        accept="image/*,.heic,.heif"
        multiple
        class="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const el = e.currentTarget;
          const files = Array.from(el.files || []);
          el.value = "";
          addFiles(files);
        }}
      />

      {items.length === 0 ? (
        <>
          <p class="lead">{tool.promiseAr}</p>
          <div class="picker">
            <div class="picker-mascot">
              <Mascot mood={fileDrag ? "shocked" : nudge ? "idea" : "idle"} size={150} />
              <div class="bubble bubble-pop" key={fileDrag ? "d" : nudge ? "n" : "b"}>
                {fileDrag ? c.dropHere : nudge ? c.nudge : ar.pdf.bubble}
              </div>
            </div>
            <button type="button" class="btn btn--giant btn--shine" onClick={() => input.current?.click()}>
              <CameraGlyph />
              {ar.pdf.pick}
            </button>
            <span class="pick-hint">{ar.pdf.pickHint}</span>
          </div>
        </>
      ) : (
        <div class="pdf-layout">
          <section class="tool-work">
          <div class="thumbs-head">
            <h2 class="display">
              {t(ar.pdf.count, { n: items.length })}
              <small>{ar.pdf.reorderHint}</small>
            </h2>
            <button class="link-btn" onClick={clearAll}>
              {ar.pdf.clear}
            </button>
          </div>
          <div class="thumbs">
            {items.map((it, i) => (
              <div
                key={it.id}
                class={`thumb ${dragOver === i ? "is-drag-over" : ""}`}
                draggable
                onDragStart={() => (dragFrom.current = i)}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragOver(i);
                }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragFrom.current !== null) move(dragFrom.current, i);
                  dragFrom.current = null;
                  setDragOver(null);
                }}
              >
                <span class="thumb-num">{i + 1}</span>
                <div class="thumb-img">
                  {it.thumb ? (
                    <img src={it.thumb} alt={it.file.name} style={{ transform: `rotate(${it.rot}deg) scale(${it.rot % 180 ? 0.75 : 1})` }} draggable={false} />
                  ) : (
                    <span class="thumb-ph">{it.status === "bad" ? "❌ متقرتش" : it.status === "converting" ? "📱 HEIC…" : "⏳"}</span>
                  )}
                </div>
                <div class="thumb-acts">
                  <button aria-label={ar.pdf.up} disabled={i === 0} onClick={() => move(i, i - 1)}>
                    <Chevron dir="right" />
                  </button>
                  <button aria-label={ar.pdf.rotate} onClick={() => rotate(it.id)}>
                    <RotateGlyph />
                  </button>
                  <button aria-label={ar.pdf.down} disabled={i === items.length - 1} onClick={() => move(i, i + 1)}>
                    <Chevron dir="left" />
                  </button>
                  <button aria-label={ar.pdf.remove} onClick={() => remove(it.id)}>
                    <XGlyph />
                  </button>
                </div>
              </div>
            ))}
            <button class="thumb-add" onClick={() => input.current?.click()}>
              <span>+</span>
              <span>{ar.pdf.pickMore}</span>
            </button>
          </div>

          {items.length > MAX_FILES && <Warn>{t(ar.tool.tooMany, { n: items.length })}</Warn>}
          {totalBytes > MAX_BYTES && <Warn>{t(ar.tool.tooBig, { size: fmtSize(totalBytes) })}</Warn>}
          {items.some((it) => it.status === "converting") && <Warn>{ar.pdf.heic}</Warn>}
          </section>

          <aside class="tool-aside">
          <div class="card opts-card">
            <Segment<PageSize>
              label={ar.pdf.size}
              value={opts.size}
              options={[
                { v: "a4", label: ar.pdf.sizeA4 },
                { v: "orig", label: ar.pdf.sizeOrig },
              ]}
              onChange={(size) => {
                setOpts({ ...opts, size });
                coach.say(size === "a4" ? c.a4 : c.orig);
              }}
            />
            <Segment<Quality>
              label={ar.pdf.quality}
              sub={ar.pdf.qualitySub}
              value={opts.quality}
              options={[
                { v: "small", label: ar.pdf.qSmall },
                { v: "normal", label: ar.pdf.qNormal },
                { v: "high", label: ar.pdf.qHigh },
              ]}
              onChange={(quality) => {
                setOpts({ ...opts, quality });
                coach.say(c[quality]);
              }}
            />
            <Switch label={ar.pdf.scan} sub={ar.pdf.scanSub} checked={opts.scan} onChange={(scan) => {
                setOpts({ ...opts, scan });
                coach.say(scan ? c.scanOn : c.scanOff, scan ? "success" : "idle");
              }} />
          </div>

          <div class="dock">
            <Coach line={coach.line} mood={busy ? "thinking" : coach.mood} />
            <button class="btn btn--giant btn--shine" disabled={!ready || busy} onClick={() => run()}>
              ✨ {ar.pdf.go}
              {ready > 0 && <small class="go-count">({ready})</small>}
            </button>
          </div>
          </aside>
        </div>
      )}
    </div>
  );
}

/** Mini syntax highlighter for the terminal: "strings" and # comments. */
function Code({ src }: { src: string }) {
  const parts = src.split(/("[^"]*"|#.*$)/);
  return (
    <>
      <span class="p">&gt;&gt;&gt; </span>
      {parts.map((p, i) => (p.startsWith('"') ? <span class="s" key={i}>{p}</span> : p.startsWith("#") ? <PyComment key={i} text={p} /> : p))}
    </>
  );
}

const Chevron = ({ dir }: { dir: "left" | "right" }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={dir === "right" ? "M9 5l7 7-7 7" : "M15 5l-7 7 7 7"} />
  </svg>
);
const RotateGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M20 12a8 8 0 1 1-2.3-5.7M20 4v5h-5" />
  </svg>
);
const XGlyph = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

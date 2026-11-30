// Shared building blocks every tool page uses.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { Mascot, type Mood } from "./Mascot";
import { DuoStage } from "../duo/Duo";
import { duo } from "../duo/store";
import type { DuoMood } from "../strings/host-lines.ar";
import { canShareFile, copyText, downloadFile, shareFile } from "../lib/share";
import { toast } from "../lib/toast";
import { detectInApp, detectOS } from "../lib/env";
import { fmtSize } from "../lib/format";
import { confetti, vibrate } from "../lib/fx";
import { track } from "../lib/analytics";
import { renderStory, type StorySpec } from "../lib/story";

/* ---------------- segmented control ---------------- */
export function Segment<T extends string>({ label, sub, value, options, onChange }: { label: string; sub?: string; value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div class="opt">
      <span class="opt-label" id={`seg-${label}`}>
        {label}
        {sub && <small>{sub}</small>}
      </span>
      <div class="seg" role="radiogroup" aria-labelledby={`seg-${label}`}>
        {options.map((o) => (
          <button
            key={o.v}
            type="button"
            role="radio"
            aria-checked={o.v === value}
            onClick={() => {
              vibrate(6);
              onChange(o.v);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

/* ---------------- switch ---------------- */
export function Switch({ label, sub, checked, onChange }: { label: string; sub?: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div class="opt">
      <span class="opt-label" id={`sw-${label}`}>
        {label}
        {sub && <small>{sub}</small>}
      </span>
      <button
        type="button"
        class="switch"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`sw-${label}`}
        onClick={() => {
          vibrate(6);
          onChange(!checked);
        }}
      />
    </div>
  );
}

/* ---------------- file picker: one giant button ---------------- */
export function FilePicker({ label, hint, accept, multiple = true, onFiles, variant = "giant", icon }: { label: string; hint?: string; accept: string; multiple?: boolean; onFiles: (files: File[]) => void; variant?: "giant" | "small"; icon?: ComponentChildren }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div class="picker">
      <input
        ref={ref}
        type="file"
        accept={accept}
        multiple={multiple}
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const input = e.currentTarget;
          const files = Array.from(input.files || []);
          input.value = "";
          if (files.length) onFiles(files);
        }}
      />
      <button type="button" class={`btn ${variant === "giant" ? "btn--giant btn--shine" : ""}`} onClick={() => ref.current?.click()}>
        {icon}
        {label}
      </button>
      {hint && <span class="pick-hint">{hint}</span>}
    </div>
  );
}

/* ---------------- live terminal + progress while working ---------------- */
export interface TermLine {
  id: number;
  html: ComponentChildren;
}
export function WorkingStage({ title, lines, frac, file }: { title: string; lines: TermLine[]; frac: number; file: string }) {
  // he thinks hard, the glass sweats, and funny lines rotate while the real work runs
  useEffect(() => {
    duo.working(true);
    return () => duo.working(false);
  }, []);
  return (
    <div class="stage" role="status" aria-live="polite">
      <DuoStage where="tool" mood="work" size="190px" />
      <p class="stage-count">{title}</p>
      <div class="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(frac * 100)}>
        <i style={{ width: `${Math.round(frac * 100)}%` }} />
      </div>
      <div class="term">
        <div class="term-bar">
          <i />
          <i />
          <i />
          <span>{file}</span>
        </div>
        <div class="term-body term-live">
          {lines.slice(-7).map((l) => (
            <div class="term-line" key={l.id}>
              {l.html}
            </div>
          ))}
          <div class="term-line">
            <span class="p">&gt;&gt;&gt; </span>
            <span class="cursor" />
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- result header: celebrating glass + catchphrase ---------------- */
export function ResultHero({ title, stats, celebrate = true, toolId, vars }: { title: string; stats: string[]; celebrate?: boolean; toolId?: string; vars?: Record<string, string | number> }) {
  // amazed first, then he sits back and sips: "وخلص قبل ما الشاي يبرد"
  const [sipping, setSipping] = useState(false);
  useEffect(() => {
    if (toolId) duo.success(toolId, vars);
    const t = setTimeout(() => setSipping(true), 1600);
    if (celebrate) {
      confetti();
      vibrate([20, 60, 30]);
    }
    return () => clearTimeout(t);
  }, []);
  return (
    <div class="result-hero">
      <DuoStage where="tool" mood={sipping ? "sip" : "celebrate"} size="200px" />
      <h2 class="result-title display">{title}</h2>
      <div class="result-stats">
        {stats.map((s) => (
          <span class="chip" key={s}>
            {s}
          </span>
        ))}
      </div>
      <p class="catchphrase">☕ {ar.brand.catchphrase}</p>
    </div>
  );
}

/* ---------------- story card: preview, "show names" switch, share ---------------- */
export function StoryShare({ toolId, build, fileName, switchLabel = ar.story.showNames, switchSub = ar.story.showNamesSub, deps = [] }: { toolId: string; build: (showNames: boolean) => StorySpec; fileName: string; switchLabel?: string; switchSub?: string; deps?: unknown[] }) {
  const [names, setNames] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [url, setUrl] = useState("");
  useEffect(() => {
    let alive = true;
    let made = "";
    setFile(null);
    renderStory(build(names)).then((blob) => {
      if (!alive) return;
      made = URL.createObjectURL(blob);
      setUrl(made);
      setFile(new File([blob], fileName, { type: "image/png" }));
    });
    return () => {
      alive = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [names, ...deps]);
  return (
    <div class="card story-card">
      <div class="story-row">
        <div class="story-preview">{url ? <img src={url} alt={ar.story.previewAlt} width={1080} height={1920} /> : <span class="story-wait" />}</div>
        <div class="story-side">
          <h3 class="card-title">{ar.story.title}</h3>
          <p class="card-sub">{ar.story.sub}</p>
          <Switch label={switchLabel} sub={switchSub} checked={names} onChange={setNames} />
        </div>
      </div>
      <button
        class="btn btn--ok"
        disabled={!file}
        onClick={async () => {
          if (!file) return;
          track("share_click", { tool: toolId, what: "story", names });
          if (canShareFile(file) && (await shareFile(file, ar.story.title)) !== "failed") return;
          downloadFile(file);
        }}
      >
        📤 {ar.story.share}
      </button>
    </div>
  );
}

/** Illustrated step-by-step guide (with Android / iPhone tabs when steps differ). */
export function Guide({ title, steps, note }: { title: string; steps: readonly string[] | { android: readonly string[]; ios: readonly string[] }; note?: string }) {
  const tabs = Array.isArray(steps) ? null : (steps as { android: readonly string[]; ios: readonly string[] });
  const [os, setOs] = useState<"android" | "ios">(detectOS() === "ios" ? "ios" : "android");
  const list = tabs ? tabs[os] : (steps as readonly string[]);
  return (
    <details class="card guide" open>
      <summary class="card-title">📖 {title}</summary>
      {tabs && (
        <div class="seg guide-tabs" role="tablist">
          {(["android", "ios"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-checked={os === k} onClick={() => setOs(k)}>
              {k === "android" ? "أندرويد" : "آيفون"}
            </button>
          ))}
        </div>
      )}
      <ol class="guide-steps">
        {list.map((st, i) => (
          <li key={`${os}${i}`} style={{ "--i": i }}>
            <span class="guide-num">{i + 1}</span>
            <span class="mini-phone" aria-hidden="true">
              <i class={i % 4 === 0 ? "on" : ""} />
              <i class={i % 4 === 1 ? "on" : ""} />
              <i class={i % 4 === 2 ? "on" : ""} />
              <i class={i % 4 === 3 ? "on" : ""} />
            </span>
            <span class="guide-text">
              {/* "A ← B ← C" menu paths: each part isolated so Arabic and English labels don't scramble */}
              {st.split(" ← ").map((part, k, all) => (
                <span key={k}>
                  <bdi class={all.length > 1 ? "crumb" : ""}>{part}</bdi>
                  {k < all.length - 1 && <span class="crumb-sep"> ← </span>}
                </span>
              ))}
            </span>
          </li>
        ))}
      </ol>
      {note && <p class="guide-note">💡 {note}</p>}
    </details>
  );
}

/** "Nothing is uploaded" promise, shown next to every file picker. */
export const PrivacyNote = () => <p class="privacy-note">🔒 {ar.tool.privacyPick}</p>;

/* ---------------- result: share first, download second ---------------- */
export function ResultCard({ file, title, stats, toolId, children, onAgain }: { file: File; title: string; stats: string[]; toolId: string; children?: ComponentChildren; onAgain: () => void }) {
  const shareable = canShareFile(file);
  const inApp = detectInApp();
  const [shareFailed, setShareFailed] = useState(false);

  useEffect(() => {
    confetti();
    vibrate([20, 60, 30]);
  }, []);

  return (
    <div class="result">
      <ResultHero title={title} stats={stats} celebrate={false} toolId={toolId} vars={{ n: stats[0]?.match(/\d[\d,]*/)?.[0] ?? "" }} />
      {children}
      {shareable && !shareFailed && (
        <button
          class="btn btn--ok btn--giant"
          onClick={async () => {
            track("share_click", { tool: toolId });
            const r = await shareFile(file, title);
            if (r === "failed") setShareFailed(true);
          }}
        >
          <ShareGlyph />
          <span>
            {ar.tool.share}
            <small>{ar.tool.shareSub}</small>
          </span>
        </button>
      )}
      <button
        class={`btn ${shareable && !shareFailed ? "btn--paper" : "btn--ok btn--giant"}`}
        onClick={() => {
          track("download_click", { tool: toolId });
          downloadFile(file);
        }}
      >
        <DownloadGlyph />
        <span>
          {ar.tool.download}
          <small>
            <bdi class="f">{file.name}</bdi> · {fmtSize(file.size)}
          </small>
        </span>
      </button>
      {inApp && <p class="inapp-note">{ar.tool.downloadInApp}</p>}
      <button class="btn btn--ghost" onClick={onAgain}>
        ↻ {ar.tool.again}
      </button>
      <ShareAppButton from={toolId} />
    </div>
  );
}

/* ---------------- coach: the tea glass reacting to what you do ---------------- */
export interface CoachLine {
  id: number;
  text: string;
  mood: Mood;
}
const COACH_MOOD: Record<Mood, DuoMood> = { idle: "talk", thinking: "think", working: "work", success: "happy", shocked: "shocked", idea: "wink", error: "error", sulk: "sulk" };
/** Tool coaching lines now come from the glass in كودي's hand (the duo), not a separate mascot. */
export function useCoach(restMood: Mood = "idle") {
  const say = (text: string, mood: Mood = "idea", _ms = 2600) => duo.say("tea", text, COACH_MOOD[mood]);
  return { line: null as CoachLine | null, mood: restMood, say };
}
/** Kept for API compatibility: the duo in the corner does the talking now. */
export function Coach(_: { line: CoachLine | null; mood: Mood; size?: number }) {
  return null;
}

/* ---------------- desktop: drop files anywhere on the page, or paste them ---------------- */
export function useFileDrop(enabled: boolean, onFiles: (files: File[]) => void): boolean {
  const [dragging, setDragging] = useState(false);
  const cb = useRef(onFiles);
  cb.current = onFiles;
  useEffect(() => {
    if (!enabled) return;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types).includes("Files");
    let depth = 0;
    const enter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth++;
      setDragging(true);
    };
    const leave = () => {
      if (--depth <= 0) {
        depth = 0;
        setDragging(false);
      }
    };
    const over = (e: DragEvent) => hasFiles(e) && e.preventDefault();
    const drop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragging(false);
      cb.current(Array.from(e.dataTransfer!.files));
    };
    const paste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files || []);
      if (files.length) cb.current(files);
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
      setDragging(false);
    };
  }, [enabled]);
  return dragging;
}

/** true after `ms` of the user not picking anything: time for a friendly nudge. */
export function useNudge(idle: boolean, ms = 8000): boolean {
  const [nudge, setNudge] = useState(false);
  useEffect(() => {
    setNudge(false);
    if (!idle) return;
    const id = setTimeout(() => setNudge(true), ms);
    return () => clearTimeout(id);
  }, [idle]);
  return nudge;
}

export function DropOverlay({ text }: { text: string }) {
  return (
    <div class="drop-overlay" aria-hidden="true">
      <Mascot mood="shocked" size={180} />
      <p class="display">{text}</p>
    </div>
  );
}

/** Empty state: promise line, mascot with a speech bubble, and the one giant button. */
export function EmptyPicker({ promise, nudge, dragging, dropText, label, hint, icon, onPick }: { promise?: string; bubble?: string; nudge: string; dragging: boolean; dropText: string; label: string; hint: string; icon?: ComponentChildren; onPick: () => void }) {
  // the duo introduces the tool (ToolPage plays the intro); after a while the glass nudges
  const idle = useNudge(true, 12000);
  useEffect(() => {
    if (idle) duo.say("tea", nudge, "bored");
  }, [idle]);
  useEffect(() => {
    if (dragging) duo.say("host", dropText, "shocked");
  }, [dragging]);
  return (
    <>
      {promise && <p class="lead">{promise}</p>}
      <div class="picker">
        <div class="picker-duo">
          <DuoStage where="tool" mood={dragging ? "shocked" : "point"} size="190px" />
        </div>
        <button type="button" class="btn btn--giant btn--shine" onClick={onPick}>
          {icon}
          {label}
        </button>
        <span class="pick-hint">{hint}</span>
        <PrivacyNote />
      </div>
    </>
  );
}

/** The hidden <input type=file> every tool uses. */
export function HiddenInput({ inputRef, accept, onFiles }: { inputRef: { current: HTMLInputElement | null }; accept: string; onFiles: (f: File[]) => void }) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept={accept}
      multiple
      class="sr-only"
      tabIndex={-1}
      aria-hidden="true"
      onChange={(e) => {
        const el = e.currentTarget;
        const files = Array.from(el.files || []);
        el.value = "";
        if (files.length) onFiles(files);
      }}
    />
  );
}

/** Mini syntax highlighter for the live terminal: "strings" and # Arabic comments. */
export function Code({ src }: { src: string }) {
  const parts = src.split(/("[^"]*"|#.*$)/);
  return (
    <>
      <span class="p">&gt;&gt;&gt; </span>
      {parts.map((p, i) => (p.startsWith('"') ? <span class="s" key={i}>{p}</span> : p.startsWith("#") ? <PyComment key={i} text={p} /> : p))}
    </>
  );
}

/** Live terminal lines for WorkingStage, capped so long jobs don't grow memory. */
export function useTerminal() {
  const [lines, setLines] = useState<TermLine[]>([]);
  const buf = useRef<TermLine[]>([]);
  const id = useRef(0);
  return {
    lines,
    reset(first: ComponentChildren) {
      buf.current = [{ id: id.current++, html: first }];
      setLines(buf.current.slice());
    },
    code(src: string) {
      buf.current.push({ id: id.current++, html: <Code src={src} /> });
      if (buf.current.length > 10) buf.current = buf.current.slice(-8);
      setLines(buf.current.slice());
    },
  };
}

/* ---------------- share the app itself (growth!) ---------------- */
export function ShareAppButton({ from }: { from: string }) {
  return (
    <button
      class="btn btn--sun"
      onClick={async () => {
        track("share_click", { what: "app", from });
        const url = `${location.origin}/?src=friend`;
        try {
          if (navigator.share) {
            await navigator.share({ title: "كودي", text: ar.tool.shareAppText, url });
            return;
          }
        } catch (e) {
          if ((e as DOMException)?.name === "AbortError") return;
        }
        if (await copyText(`${ar.tool.shareAppText}
${url}`)) toast(ar.tool.linkCopied);
      }}
    >
      🤝 {ar.tool.shareApp}
    </button>
  );
}

/* ---------------- friendly error ---------------- */
export function Oops({ message, onRetry }: { message: string; onRetry: () => void }) {
  useEffect(() => duo.error(), []);
  return (
    <div class="oops" role="alert">
      <DuoStage where="tool" mood="error" size="190px" />
      <h2 class="display">{ar.tool.errorTitle}</h2>
      <p class="lead">{message}</p>
      <button class="btn" onClick={onRetry}>
        {ar.tool.tryAgain}
      </button>
    </div>
  );
}

export function Warn({ children }: { children: ComponentChildren }) {
  return <p class="warn">💡 {children}</p>;
}

/** A python comment with Arabic inside an LTR code line: keep "#" on the left, read the Arabic RTL. */
export function PyComment({ text }: { text: string }) {
  return (
    <span class="c">
      #{" "}
      <bdi dir="rtl">{text.replace(/^#\s*/, "")}</bdi>
    </span>
  );
}

/* ---------------- tiny glyphs ---------------- */
export const ShareGlyph = () => (
  <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <circle cx="18" cy="5" r="3" />
    <circle cx="6" cy="12" r="3" />
    <circle cx="18" cy="19" r="3" />
    <path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4" />
  </svg>
);
export const DownloadGlyph = () => (
  <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M12 3v12M6 10l6 6 6-6M4 20h16" />
  </svg>
);
export const CameraGlyph = () => (
  <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" />
    <circle cx="12" cy="13.5" r="3.5" />
  </svg>
);

export { t, fmtSize };

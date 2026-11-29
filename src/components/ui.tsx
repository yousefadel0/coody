// Shared building blocks every tool page uses.
import type { ComponentChildren } from "preact";
import { useEffect, useRef, useState } from "preact/hooks";
import { ar, t } from "../strings/ar";
import { Mascot, type Mood } from "./Mascot";
import { canShareFile, copyText, downloadFile, shareFile } from "../lib/share";
import { toast } from "../lib/toast";
import { detectInApp } from "../lib/env";
import { fmtSize } from "../lib/format";
import { confetti, vibrate } from "../lib/fx";
import { track } from "../lib/analytics";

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
  return (
    <div class="stage" role="status" aria-live="polite">
      <Mascot mood="working" size={170} />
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
      <div class="result-hero">
        <Mascot mood="success" size={180} />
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
export function useCoach(restMood: Mood = "idle") {
  const [line, setLine] = useState<CoachLine | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const n = useRef(0);
  const say = (text: string, mood: Mood = "idea", ms = 2600) => {
    clearTimeout(timer.current);
    setLine({ id: ++n.current, text, mood });
    timer.current = setTimeout(() => setLine(null), ms);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return { line, mood: line?.mood ?? restMood, say };
}
export function Coach({ line, mood, size }: { line: CoachLine | null; mood: Mood; size?: number }) {
  return (
    <div class="coach">
      {line && (
        <div class="bubble bubble-pop coach-bubble" key={line.id} role="status">
          {line.text}
        </div>
      )}
      <Mascot mood={mood} size={size} />
    </div>
  );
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
  return (
    <div class="oops" role="alert">
      <Mascot mood="error" size={170} />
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

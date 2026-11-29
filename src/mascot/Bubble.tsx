import type { QuickReply } from "./brain";

/** Comic speech bubble. Quick-reply chips make it a tiny conversation (and the future chat UI). */
export function Bubble({ text, replies, onReply, class: cls = "" }: { text: string; replies?: QuickReply[]; onReply?: (r: QuickReply) => void; class?: string }) {
  return (
    <div class={`bubble bubble-pop ${replies?.length ? "has-replies" : ""} ${cls}`} role="status" aria-live="polite">
      <span class="bubble-text">{text}</span>
      {!!replies?.length && (
        <span class="qr-row">
          {replies.map((r) => (
            <button
              type="button"
              class="qr"
              key={r.label}
              onClick={(e) => {
                e.stopPropagation();
                onReply?.(r);
              }}
            >
              {r.label}
            </button>
          ))}
        </span>
      )}
    </div>
  );
}

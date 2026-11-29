// كوباية الشاي: the Coody mascot.
// Hand-illustrated poses (public/mascot/*.webp) + code-driven motion and effects per mood,
// so new poses drop in later without touching the animation code.

export type Pose = "point" | "shocked" | "idea" | "celebrate" | "thinking" | "dizzy";
export type Mood = "idle" | "thinking" | "working" | "success" | "shocked" | "idea" | "error" | "sulk";

const POSE: Record<Mood, Pose> = {
  idle: "point",
  thinking: "thinking",
  working: "thinking",
  success: "celebrate",
  shocked: "shocked",
  idea: "idea",
  error: "dizzy",
  sulk: "thinking", // turned away, see .m-sulk
};

export const mascotSrc = (p: Pose) => `/mascot/${p}.webp`;

/** Warm the cache so swapping moods never flashes empty. */
export function preloadMascot(...poses: Pose[]) {
  for (const p of poses) {
    const img = new Image();
    img.decoding = "async";
    img.src = mascotSrc(p);
  }
}

interface Props {
  mood?: Mood;
  /** px. Leave empty to size it from CSS (--size), e.g. bigger on desktop */
  size?: number;
  class?: string;
  onClick?: () => void;
  label?: string;
  /** extra pointer handlers (long press etc.) */
  gestures?: {
    onPointerDown?: (e: PointerEvent) => void;
    onPointerUp?: (e: PointerEvent) => void;
    onPointerLeave?: (e: PointerEvent) => void;
    onContextMenu?: (e: Event) => void;
  };
}

export function Mascot({ mood = "idle", size, class: cls = "", onClick, label, gestures }: Props) {
  const pose = POSE[mood];
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      class={`mascot m-${mood} ${onClick ? "is-tappable" : ""} ${cls}`}
      style={size ? { "--size": `${size}px` } : undefined}
      onClick={onClick}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      type={onClick ? "button" : undefined}
      {...gestures}
    >
      <span class="m-shadow" />
      {mood === "idea" && <span class="m-glow" />}
      <span class="m-body">
        <img key={mood /* remount = replay the swap squash */} class="m-img" src={mascotSrc(pose)} width={400} height={400} alt="" draggable={false} decoding="async" />
      </span>
      {mood === "working" && <Sweat />}
      {mood === "working" && <MessySteam />}
      {mood === "success" && <Sparkles />}
      {mood === "error" && <DizzyStars />}
      {mood === "sulk" && (
        <span class="m-fx m-anger" aria-hidden="true">
          💢
        </span>
      )}
    </Tag>
  );
}

function Sweat() {
  return (
    <span class="m-fx m-sweat">
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 12 16" style={{ "--i": i }}>
          <path d="M6 1C4 6 1.5 8.5 1.5 11a4.5 4.5 0 0 0 9 0C10.5 8.5 8 6 6 1z" fill="#E9F4FF" stroke="#1E1B18" stroke-width="1.5" />
        </svg>
      ))}
    </span>
  );
}

function MessySteam() {
  return (
    <span class="m-fx m-steam">
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 20 40" style={{ "--i": i }}>
          <path d="M10 38c-6-5 6-9 0-15s6-9 0-15" fill="none" stroke="#FBF6EA" stroke-width="3.5" stroke-linecap="round" />
        </svg>
      ))}
    </span>
  );
}

function Sparkles() {
  return (
    <span class="m-fx m-sparkles">
      {[0, 1, 2, 3, 4].map((i) => (
        <svg key={i} viewBox="0 0 20 20" style={{ "--i": i }}>
          <path d="M10 0c1 6 4 9 10 10-6 1-9 4-10 10-1-6-4-9-10-10 6-1 9-4 10-10z" fill="#F2B632" stroke="#1E1B18" stroke-width="1.2" />
        </svg>
      ))}
    </span>
  );
}

function DizzyStars() {
  return (
    <span class="m-fx m-orbit">
      {[0, 1, 2].map((i) => (
        <svg key={i} viewBox="0 0 20 20" style={{ "--i": i }}>
          <path d="M10 1l2.6 5.6 6.1.7-4.5 4.2 1.2 6L10 14.6 4.6 17.5l1.2-6L1.3 7.3l6.1-.7z" fill="#F2B632" stroke="#1E1B18" stroke-width="1.3" />
        </svg>
      ))}
    </span>
  );
}

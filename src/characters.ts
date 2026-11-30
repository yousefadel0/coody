// Typed manifest of the cast. Art lives in /public/characters (cut by scripts/cut-characters.mjs)
// and /public/mascot (the tea glass on its own).

export type HostPose = "mischievous" | "shocked" | "pointing" | "bored" | "laughing" | "thinking" | "amazed" | "sipping" | "wink" | "bored-grumpy" | "bored-dizzy";
export type TeaPose = "point" | "shocked" | "idea" | "celebrate" | "thinking" | "dizzy";

const host = (p: HostPose) => ({ webp: `/characters/host/${p}.webp`, webp2x: `/characters/host/${p}@2x.webp`, png: `/characters/host/${p}@2x.png` });

export const characters = {
  host: {
    mischievous: host("mischievous"),
    shocked: host("shocked"),
    pointing: host("pointing"),
    bored: host("bored"),
    laughing: host("laughing"),
    thinking: host("thinking"),
    amazed: host("amazed"),
    sipping: host("sipping"),
    wink: host("wink"),
    // same drawing as "bored", with the glass in his hand grumpy / dizzy (from the tea glass's own sheet)
    "bored-grumpy": host("bored-grumpy"),
    "bored-dizzy": host("bored-dizzy"),
    fullbody: { webp: "/characters/host/fullbody.webp", webp2x: "/characters/host/fullbody@2x.webp", png: "/characters/host/fullbody@2x.png" },
    portrait: { webp: "/characters/host/portrait.webp", webp2x: "/characters/host/portrait.webp", png: "/characters/host/portrait.webp" },
  },
  tea: {
    point: "/mascot/point.webp",
    shocked: "/mascot/shocked.webp",
    idea: "/mascot/idea.webp",
    celebrate: "/mascot/celebrate.webp",
    thinking: "/mascot/thinking.webp",
    dizzy: "/mascot/dizzy.webp",
  },
} as const;

/**
 * Where the glass he's holding sits in each drawing (% of the square frame): the glass's steam,
 * emotions and its own speech bubble attach here, so it feels like the glass is alive in his hand.
 */
export const GLASS_AT: Record<HostPose, { x: number; y: number }> = {
  mischievous: { x: 23, y: 33 },
  shocked: { x: 20, y: 24 },
  pointing: { x: 21, y: 30 },
  bored: { x: 22, y: 31 },
  laughing: { x: 26, y: 17 },
  thinking: { x: 21, y: 36 },
  amazed: { x: 16, y: 6 },
  sipping: { x: 79, y: 37 },
  wink: { x: 20, y: 33 },
  "bored-grumpy": { x: 21, y: 28 },
  "bored-dizzy": { x: 21, y: 28 },
};

/** Poses missing from the sheets (we fall back to the closest pose + motion). Listed for the artist. */
export const MISSING_POSES = [
  "host: blink (mischievous with eyes closed, same framing)",
  "host: busy / working",
  "host: waving hello",
  "host: peeking / leaning in from the side",
  "host: holding a magnifying glass",
  "host: shaking dice",
  "host: stapling papers",
  "tea: side-eye, hiding behind the saucer, sweating, heart steam, angry",
];

const warmed = new Set<string>();
/** Prefetch poses when the browser is idle (only the idle pose loads up front). */
export function prefetchHost(...poses: HostPose[]) {
  const run = () =>
    poses.forEach((p) => {
      const src = (devicePixelRatio > 1.5 ? characters.host[p].webp2x : characters.host[p].webp) as string;
      if (warmed.has(src)) return;
      warmed.add(src);
      const img = new Image();
      img.decoding = "async";
      img.src = src;
    });
  const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => void }).requestIdleCallback;
  ric ? ric(run) : setTimeout(run, 1200);
}

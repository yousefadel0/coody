// Tiny synthesized sounds (no audio files): a soft "pop" for bubbles and a tea "sip" on success.
// OFF by default; turned on from the duo menu.
let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)());

export function pop() {
  try {
    const a = ac();
    const o = a.createOscillator(),
      g = a.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(620, a.currentTime);
    o.frequency.exponentialRampToValueAtTime(980, a.currentTime + 0.06);
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.12, a.currentTime + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.12);
    o.connect(g).connect(a.destination);
    o.start();
    o.stop(a.currentTime + 0.14);
  } catch {
    /* no audio */
  }
}

/** Slurpy noise burst: band-passed noise with a rising filter, like a sip of hot tea. */
export function sip() {
  try {
    const a = ac();
    const len = 0.55,
      buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate),
      d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (0.6 + 0.4 * Math.sin(i / 90));
    const src = a.createBufferSource();
    src.buffer = buf;
    const f = a.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = 4;
    f.frequency.setValueAtTime(500, a.currentTime);
    f.frequency.exponentialRampToValueAtTime(2200, a.currentTime + len);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.25, a.currentTime + 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + len);
    src.connect(f).connect(g).connect(a.destination);
    src.start();
  } catch {
    /* no audio */
  }
}

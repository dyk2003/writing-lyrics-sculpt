// Acoustic stress detection for a recorded take. Signal processing only,
// no AI: the user marks where each word starts, we snap those marks to
// nearby onsets, then compare loudness, length and pitch across words.
import { clean, type Analysis, type Verdict } from "./data";

export type Decoded = { samples: Float32Array; rate: number; duration: number };
export const HOP = 0.01; // seconds per analysis frame

export async function decode(blob: Blob): Promise<Decoded> {
  const data = await blob.arrayBuffer();
  const context = new OfflineAudioContext(1, 1, 44100);
  const audio = await context.decodeAudioData(data);
  const samples = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const ch = audio.getChannelData(c);
    for (let i = 0; i < ch.length; i++)
      samples[i] += ch[i] / audio.numberOfChannels;
  }
  return { samples, rate: audio.sampleRate, duration: audio.duration };
}

/** Level in dBFS for each 10 ms frame (20 ms window). */
export function levels({ samples, rate }: Decoded) {
  const hop = Math.round(rate * HOP),
    win = hop * 2;
  const n = Math.max(0, Math.floor((samples.length - win) / hop) + 1);
  const db = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let sum = 0;
    for (let i = f * hop, end = i + win; i < end; i++)
      sum += samples[i] * samples[i];
    db[f] = 10 * Math.log10(sum / win + 1e-12);
  }
  return db;
}

function percentile(values: ArrayLike<number>, p: number) {
  const sorted = Array.from(values).sort((a, b) => a - b);
  return sorted.length
    ? sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]
    : -120;
}

/** Frames above this level count as voiced. */
export function voiceThreshold(db: Float32Array) {
  const floor = percentile(db, 0.1),
    peak = percentile(db, 0.98);
  return Math.max(floor + 10, peak - 35);
}

/** Times (s) where the level rises sharply into voiced sound. */
export function onsets(db: Float32Array, threshold = voiceThreshold(db)) {
  const out: number[] = [];
  const smooth = db.map((_, i) => {
    let s = 0,
      n = 0;
    for (let j = Math.max(0, i - 1); j <= Math.min(db.length - 1, i + 1); j++) {
      s += db[j];
      n++;
    }
    return s / n;
  });
  // A new sound: the level crosses into voice, or jumps 6 dB within 30 ms.
  const rise = (i: number) => smooth[i] - smooth[Math.max(0, i - 3)] >= 6;
  for (let i = 1; i < smooth.length; i++) {
    if (smooth[i] < threshold) continue;
    const entering = smooth[i - 1] < threshold;
    const starts = rise(i) && !rise(i - 1);
    if ((entering || starts) && (!out.length || i * HOP - out.at(-1)! > 0.08))
      out.push(i * HOP);
  }
  return out;
}

/**
 * People tap a little after they hear a word begin. Each tap moves to the
 * closest onset in a window just before it; marks stay in order.
 */
export function snap(taps: number[], found: number[], duration: number) {
  const out: number[] = [];
  for (const tap of taps) {
    const expected = tap - 0.12;
    const near = found
      .filter((o) => o >= tap - 0.28 && o <= tap + 0.08)
      .sort((a, b) => Math.abs(a - expected) - Math.abs(b - expected))[0];
    let t = near ?? Math.max(0, tap - 0.05);
    const prev = out.at(-1);
    if (prev !== undefined && t < prev + 0.06) t = Math.max(tap, prev + 0.06);
    out.push(Math.min(Math.max(0, t), duration));
  }
  return out;
}

/** Fundamental frequency near `time` by normalised autocorrelation. */
function pitchAt(d: Decoded, time: number) {
  const step = Math.max(1, Math.floor(d.rate / 11025));
  const rate = d.rate / step;
  const n = Math.round(rate * 0.045);
  const begin = Math.round(time * d.rate);
  if (begin + n * step >= d.samples.length) return null;
  const x = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < step; k++) s += d.samples[begin + i * step + k];
    x[i] = s / step;
  }
  const minLag = Math.floor(rate / 900),
    maxLag = Math.min(n - 20, Math.ceil(rate / 70));
  let best = 0,
    bestLag = 0;
  for (let lag = minLag; lag <= maxLag; lag++) {
    let xy = 0,
      xx = 0,
      yy = 0;
    for (let i = 0; i + lag < n; i++) {
      xy += x[i] * x[i + lag];
      xx += x[i] * x[i];
      yy += x[i + lag] * x[i + lag];
    }
    const r = xy / Math.sqrt(xx * yy + 1e-12);
    if (r > best) {
      best = r;
      bestLag = lag;
    }
  }
  return best > 0.55 && bestLag ? rate / bestLag : null;
}

const median = (v: number[]) => {
  const s = [...v].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};
/** Rough syllable count; a silent final "e" (were, one, time) is ignored. */
export function syllableCount(word: string) {
  const w = clean(word).toLowerCase();
  let n = (w.match(/[aeiouy]+/g) ?? []).length;
  if (n > 1 && /[^aeiouyl]e$/.test(w)) n--;
  return Math.max(1, n);
}

function zscores(values: number[], minSpread: number) {
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd = Math.sqrt(
    values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length,
  );
  return values.map((v) => (v - mean) / Math.max(sd, minSpread));
}

export const WEIGHTS = { loudness: 0.5, duration: 0.3, pitch: 0.2 };
const CLEAR_MARGIN = 0.35;

export class TooQuietError extends Error {}

export function analyse(
  d: Decoded,
  taps: number[],
  words: string[],
  target: number | null,
): Analysis {
  const db = levels(d);
  if (!db.length || percentile(db, 0.99) < -55)
    throw new TooQuietError("The take is too quiet to analyse.");
  const threshold = voiceThreshold(db);
  const marks = snap(taps, onsets(db, threshold), d.duration);
  const lastVoiced = (() => {
    for (let f = db.length - 1; f >= 0; f--) if (db[f] >= threshold) return (f + 2) * HOP;
    return d.duration;
  })();
  const loudness: number[] = [],
    durations: number[] = [],
    pitch: (number | null)[] = [];
  words.forEach((word, i) => {
    const start = marks[i];
    const end = Math.min(
      marks[i + 1] ?? Math.max(lastVoiced, start + 0.15),
      start + 2,
    );
    const frames: number[] = [];
    for (let f = Math.floor(start / HOP); f < Math.min(db.length, end / HOP); f++)
      frames.push(db[f]);
    const top = frames.sort((a, b) => b - a).slice(0, Math.max(1, Math.ceil(frames.length * 0.3)));
    loudness.push(top.length ? top.reduce((a, b) => a + b, 0) / top.length : -90);
    const voiced = frames.filter((v) => v >= threshold).length * HOP;
    durations.push(voiced / Math.sqrt(syllableCount(word)));
    const pitches: number[] = [];
    for (let t = start; t < end; t += 0.03) {
      if ((db[Math.floor(t / HOP)] ?? -120) < threshold) continue;
      const hz = pitchAt(d, t);
      if (hz) pitches.push(12 * Math.log2(hz / 110));
    }
    pitch.push(pitches.length ? median(pitches) : null);
  });
  const known = pitch.filter((p): p is number => p !== null);
  const centre = median(known);
  const zl = zscores(loudness, 1.5),
    zd = zscores(durations, 0.04),
    zp = known.length >= 2
      ? zscores(pitch.map((p) => (p === null ? centre : p)), 0.7)
      : pitch.map(() => 0);
  const score = words.map(
    (_, i) =>
      WEIGHTS.loudness * zl[i] + WEIGHTS.duration * zd[i] + WEIGHTS.pitch * zp[i],
  );
  const order = score.map((_, i) => i).sort((a, b) => score[b] - score[a]);
  const [top, second = top] = order;
  const margin = score[top] - score[second];
  let verdict: Verdict = "open";
  if (target !== null) {
    if (top === target) verdict = margin >= CLEAR_MARGIN ? "match" : "tie";
    else if (second === target && margin < CLEAR_MARGIN) verdict = "tie";
    else verdict = "miss";
  }
  return {
    marks,
    measured: score.map((s) => Math.round(Math.min(100, Math.max(0, 50 + 20 * s)))),
    loudness: loudness.map((v) => Math.round(v * 10) / 10),
    durations: durations.map((v) => Math.round(v * 100) / 100),
    pitch: pitch.map((p) => (p === null ? null : Math.round(p * 10) / 10)),
    top,
    second,
    target,
    verdict,
  };
}

/** Peak amplitude per bin, for drawing a waveform. */
export function overview({ samples }: Decoded, bins: number) {
  const size = Math.max(1, Math.floor(samples.length / bins));
  const out: number[] = [];
  for (let b = 0; b < bins; b++) {
    let peak = 0;
    for (let i = b * size; i < Math.min(samples.length, (b + 1) * size); i++)
      peak = Math.max(peak, Math.abs(samples[i]));
    out.push(peak);
  }
  const max = Math.max(...out, 1e-6);
  return out.map((v) => v / max);
}

// ---- Trimming and export -------------------------------------------------

/** Seconds kept before the first word and after the voice fades out. */
export const PAD_BEFORE = 0.25,
  PAD_AFTER = 0.35;

/**
 * The part of a recording that holds the lyric: from just before the first
 * marked word to just after the last voiced sound following the last mark.
 */
export function clipRange(d: Decoded, marks: number[]) {
  const db = levels(d);
  const threshold = voiceThreshold(db);
  const first = marks[0] ?? 0,
    last = marks.at(-1) ?? 0;
  let end = last + 0.3;
  const limit = Math.min(db.length, Math.ceil((last + 3) / HOP));
  for (let f = Math.floor(last / HOP); f < limit; f++)
    if (db[f] >= threshold) end = (f + 2) * HOP;
  const start = Math.max(0, first - PAD_BEFORE);
  return {
    start,
    end: Math.min(d.duration, Math.max(end + PAD_AFTER, start + 0.3)),
  };
}

export function slice(d: Decoded, start: number, end: number): Decoded {
  const a = Math.max(0, Math.floor(start * d.rate)),
    b = Math.min(d.samples.length, Math.ceil(end * d.rate));
  const samples = d.samples.slice(a, Math.max(a, b));
  return { samples, rate: d.rate, duration: samples.length / d.rate };
}

/** Trims a take to its lyric and shifts the analysis to match the clip. */
export function trimTake(d: Decoded, a: Analysis) {
  const { start, end } = clipRange(d, a.marks);
  return {
    clip: slice(d, start, end),
    analysis: {
      ...a,
      marks: a.marks.map((m) => Math.round((m - start) * 1000) / 1000),
      trim: {
        before: Math.round(start * 10) / 10,
        after: Math.round((d.duration - end) * 10) / 10,
      },
    } satisfies Analysis,
  };
}

/** Joins clips (same sample rate) with a short silence between them. */
export function join(parts: Decoded[], gap = 0.6, lead = 0.3): Decoded {
  const rate = parts[0]?.rate ?? 44100;
  const g = Math.round(gap * rate),
    l = Math.round(lead * rate);
  const total =
    l + parts.reduce((n, p) => n + p.samples.length, 0) + g * Math.max(0, parts.length - 1) + l;
  const samples = new Float32Array(total);
  let at = l;
  parts.forEach((p, i) => {
    samples.set(p.samples, at);
    at += p.samples.length + (i < parts.length - 1 ? g : 0);
  });
  return { samples, rate, duration: total / rate };
}

/** 16-bit mono PCM WAV, playable everywhere. */
export function encodeWav({ samples, rate }: Decoded) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buffer);
  const text = (at: number, s: string) =>
    [...s].forEach((c, i) => v.setUint8(at + i, c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + samples.length * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buffer], { type: "audio/wav" });
}

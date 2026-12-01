import { tempo, hasNotes, type Line, type MelodyLine, type Pattern } from "./data";
const barSeconds = (4 * 60) / tempo;
export const duration = 2 * barSeconds;
export function noteTimes(line: MelodyLine) {
  const lengths = line.notes.map((_, i) =>
    i === line.notes.length - 1 ? 1.75 : i % 3 === 0 ? 1.15 : 0.85,
  );
  const unit = duration / lengths.reduce((sum, v) => sum + v, 0);
  let t = 0;
  return lengths.map((value) => {
    const time = t;
    t += value * unit;
    return { time, duration: value * unit };
  });
}
export async function playLine(
  line: Line,
  pattern: Pattern | null,
  onEnd: () => void,
) {
  const context = new AudioContext();
  try {
    await context.resume();
  } catch (e) {
    await context.close();
    throw e;
  }
  if (!hasNotes(line)) return playSpoken(context, line, pattern, onEnd);
  const notes = noteTimes(line);
  const pickup = Math.max(0, -(pattern?.offsets[0] ?? 0) * notes[0].duration);
  const start = context.currentTime + 0.05 + pickup;
  const master = context.createGain();
  master.gain.value = 0.45;
  master.connect(context.destination);
  notes.forEach(({ time, duration: span }, i) => {
    const t = start + time;
    const hz = 440 * 2 ** ((line.notes[i] - 69) / 12);
    const voice = context.createOscillator(),
      envelope = context.createGain();
    voice.type = "triangle";
    voice.frequency.value = hz;
    const volume = pattern?.peaks[line.owners[i]] ?? 55;
    envelope.gain.setValueAtTime(0.001, t);
    envelope.gain.exponentialRampToValueAtTime(
      0.07 + volume * 0.003,
      t + 0.022,
    );
    envelope.gain.exponentialRampToValueAtTime(0.001, t + span * 0.95);
    voice.connect(envelope).connect(master);
    voice.start(t);
    voice.stop(t + span);
    if (pattern && pattern.offsets.length) {
      // Soft timing cue against the unchanged guide notes.
      const onset = t + pattern.offsets[i] * span;
      const click = context.createOscillator(),
        gain = context.createGain();
      click.frequency.setValueAtTime(920, onset);
      click.frequency.exponentialRampToValueAtTime(320, onset + 0.028);
      gain.gain.setValueAtTime(0.07, onset);
      gain.gain.exponentialRampToValueAtTime(0.001, onset + 0.045);
      click.connect(gain).connect(master);
      click.start(onset);
      click.stop(onset + 0.05);
    }
  });
  let ended = false;
  const stop = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    void context.close();
    onEnd();
  };
  const timer = window.setTimeout(stop, (duration + pickup + 0.12) * 1000);
  return stop;
}

/** Length of the word-by-word guide used for lines without a melody. */
export function spokenTimes(line: Line, peaks: number[]) {
  let t = 0;
  return line.words.map((_, i) => {
    const span = 0.26 + ((peaks[i] ?? 40) / 100) * 0.3;
    const time = t;
    t += span + 0.07;
    return { time, duration: span };
  });
}
/**
 * Lines without an authored melody: one soft tone per word on a single pitch.
 * Stronger words are louder and longer, so the user hears where the weight
 * falls without the app inventing a tune.
 */
function playSpoken(
  context: AudioContext,
  line: Line,
  pattern: Pattern | null,
  onEnd: () => void,
) {
  const peaks = pattern?.peaks ?? line.peaks;
  const words = spokenTimes(line, peaks);
  const start = context.currentTime + 0.06;
  const master = context.createGain();
  master.gain.value = 0.45;
  master.connect(context.destination);
  words.forEach(({ time, duration: span }, i) => {
    const t = start + time,
      level = (peaks[i] ?? 40) / 100;
    const voice = context.createOscillator(),
      envelope = context.createGain();
    voice.type = "triangle";
    voice.frequency.value = 220 * 2 ** ((level > 0.7 ? 2 : 0) / 12);
    envelope.gain.setValueAtTime(0.001, t);
    envelope.gain.exponentialRampToValueAtTime(0.03 + level * 0.32, t + 0.02);
    envelope.gain.exponentialRampToValueAtTime(0.001, t + span);
    voice.connect(envelope).connect(master);
    voice.start(t);
    voice.stop(t + span + 0.02);
  });
  const last = words.at(-1);
  const total = last ? last.time + last.duration : 0;
  let ended = false;
  const stop = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    void context.close();
    onEnd();
  };
  const timer = window.setTimeout(stop, (total + 0.2) * 1000);
  return stop;
}

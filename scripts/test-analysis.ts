// Synthetic checks for the stress detector. Run with: npm run test:analysis
// Each "word" is a harmonic tone; the stressed one is louder, longer or higher.
import { analyse, trimTake, encodeWav, join, type Decoded } from "../src/analysis";
const rate = 44100;
const words = ["I", "never", "said", "you", "were", "the", "one"];
type Spec = { amp: number; len: number; hz: number };
function take(specs: Spec[], gap: number, noise = 0.002, lead = 0.2, tail = 0.3) {
  const total = specs.reduce((t, s) => t + s.len + gap, lead + tail);
  const samples = new Float32Array(Math.ceil(total * rate));
  const onsets: number[] = [];
  let t = lead;
  for (const s of specs) {
    onsets.push(t);
    const a = Math.floor(t * rate), n = Math.floor(s.len * rate);
    for (let i = 0; i < n; i++) {
      const env = Math.min(1, i / (0.02 * rate), (n - i) / (0.04 * rate));
      const x = i / rate;
      samples[a + i] += s.amp * env * (Math.sin(2 * Math.PI * s.hz * x) + 0.5 * Math.sin(4 * Math.PI * s.hz * x) + 0.25 * Math.sin(6 * Math.PI * s.hz * x)) / 1.75;
    }
    t += s.len + gap;
  }
  for (let i = 0; i < samples.length; i++) samples[i] += (Math.random() * 2 - 1) * noise;
  const d: Decoded = { samples, rate, duration: samples.length / rate };
  return { d, onsets };
}
const base = (): Spec[] => words.map(() => ({ amp: 0.18, len: 0.28, hz: 196 }));
let failed = 0;
function check(name: string, specs: Spec[], target: number, expectTop: number, gap = 0.06, tapLag = 0.12) {
  const { d, onsets } = take(specs, gap);
  const taps = onsets.map((o, i) => o + tapLag + (i % 2 ? 0.04 : -0.03));
  const a = analyse(d, taps, words, target);
  const snapErr = Math.max(...a.marks.map((m, i) => Math.abs(m - onsets[i])));
  const ok = a.top === expectTop && snapErr < 0.08;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}: top="${words[a.top]}" verdict=${a.verdict} snapError=${Math.round(snapErr * 1000)}ms measured=${a.measured.join(",")}`);
}
{ const s = base(); s[1].amp = 0.4; s[1].len = 0.4; check("never louder+longer", s, 1, 1); }
{ const s = base(); s[2].amp = 0.4; s[2].len = 0.4; check("said stressed, target never", s, 1, 2); }
{ const s = base(); s[6].amp = 0.34; check("one louder only", s, 6, 6); }
{ const s = base(); s[3].len = 0.5; s[3].amp = 0.26; check("you longer", s, 3, 3); }
{ const s = base(); s[2].hz = 262; s[2].amp = 0.3; check("said higher+louder", s, 2, 2); }
{ const s = base(); s[1].amp = 0.4; s[1].len = 0.4; check("legato (no gaps)", s, 1, 1, 0.0); }
{ const s = base(); s[1].amp = 0.4; check("early taps", s, 1, 1, 0.06, -0.02); }
// Trimming: 5 s of silence before the lyric and 2 s after it.
{
  const s = base(); s[1].amp = 0.4;
  const { d, onsets } = take(s, 0.06, 0.002, 5, 2);
  const taps = onsets.map((o) => o + 0.12);
  const lastEnd = onsets.at(-1)! + s.at(-1)!.len;
  const { clip, analysis } = trimTake(d, analyse(d, taps, words, 1));
  const firstInClip = analysis.marks[0];
  const keptAfter = clip.duration - (lastEnd - (onsets[0] - firstInClip));
  const ok =
    Math.abs(analysis.trim!.before - (onsets[0] - 0.25)) < 0.1 &&
    firstInClip > 0.15 && firstInClip < 0.35 &&
    keptAfter > 0.2 && keptAfter < 0.6 &&
    analysis.trim!.after > 1.3;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} trim: cut ${analysis.trim!.before}s before / ${analysis.trim!.after}s after, clip ${clip.duration.toFixed(2)}s, first word at ${firstInClip}s, ${keptAfter.toFixed(2)}s kept after last word`);
  const wav = encodeWav(clip);
  const header = new TextDecoder().decode(new Uint8Array(await wav.slice(0, 4).arrayBuffer()));
  const wavOk = header === "RIFF" && wav.size === 44 + clip.samples.length * 2;
  if (!wavOk) failed++;
  console.log(`${wavOk ? "PASS" : "FAIL"} WAV encoding: ${wav.size} bytes`);
  const joined = join([clip, clip], 0.6, 0.3);
  const joinOk = Math.abs(joined.duration - (clip.duration * 2 + 0.6 + 0.6)) < 0.01;
  if (!joinOk) failed++;
  console.log(`${joinOk ? "PASS" : "FAIL"} join two clips: ${joined.duration.toFixed(2)}s`);
}
console.log(failed ? `${failed} failed` : "All analysis checks passed.");
if (failed) process.exitCode = 1;

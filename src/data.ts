export const tempo = 92;
export const song = "Low Tide";
export type Line = {
  text: string;
  words: string[];
  section: string;
  peaks: number[];
  // Melody data exists only for songs with an authored guide melody.
  syllables?: string[];
  owners?: number[];
  notes?: number[];
  offsets?: number[];
};
export type MelodyLine = Required<Line>;
export const hasNotes = (line: Line): line is MelodyLine =>
  Array.isArray(line.notes) && line.notes.length > 0;
export type Song = {
  id: string;
  title: string;
  lines: Line[];
  hasMelody: boolean;
  created: number;
  tempo?: number;
  key?: string;
  vocalist?: string;
};
function line(
  text: string,
  syllablesByWord: string[],
  notes: number[],
  peaks: number[],
  section: string,
  late = -1,
): MelodyLine {
  const parts = syllablesByWord.map((w) => w.split("/"));
  const syllables = parts.flat();
  return {
    text,
    words: text.split(" "),
    syllables,
    owners: parts.flatMap((w, i) => w.map(() => i)),
    notes,
    section,
    peaks,
    offsets: syllables.map((_, i) => (i === late ? 0.32 : 0)),
  };
}
export const lines: MelodyLine[] = [
  line(
    "The harbor holds its breath",
    ["the", "HAR/bor", "holds", "its", "breath"],
    [62, 65, 64, 62, 60, 57],
    [21, 61, 38, 19, 72],
    "Verse 1",
  ),
  line(
    "Your coat still salts the air",
    ["your", "coat", "still", "salts", "the", "air"],
    [57, 60, 62, 65, 64, 62],
    [18, 55, 70, 42, 20, 53],
    "Verse 1",
  ),
  line(
    "I never said you were the one",
    ["I", "NEV/er", "said", "you", "were", "the", "one"],
    [62, 65, 64, 69, 67, 65, 64, 62],
    [25, 92, 43, 32, 19, 15, 63],
    "Verse 1",
    1,
  ),
  line(
    "Yet I kept your window lit",
    ["yet", "I", "kept", "your", "WIN/dow", "lit"],
    [60, 62, 65, 64, 67, 65, 62],
    [29, 18, 71, 32, 48, 63],
    "Verse 1",
  ),
  line(
    "You're beautiful to me",
    ["you're", "BEAU/ti/ful", "to", "me"],
    [65, 69, 67, 65, 64, 62],
    [24, 87, 22, 49],
    "Chorus",
    1,
  ),
  line(
    "When the water takes the street",
    ["when", "the", "WA/ter", "takes", "the", "street"],
    [62, 64, 65, 64, 67, 65, 62],
    [25, 18, 68, 53, 20, 80],
    "Chorus",
  ),
  line(
    "Leave a little light for me",
    ["leave", "a", "LIT/tle", "light", "for", "me"],
    [65, 64, 62, 60, 65, 64, 62],
    [45, 14, 32, 83, 22, 62],
    "Chorus",
  ),
  line(
    "Till the tide returns the key",
    ["till", "the", "tide", "re/TURNS", "the", "key"],
    [62, 60, 57, 60, 64, 62, 62],
    [31, 14, 78, 53, 19, 67],
    "Chorus",
  ),
];
export const LOW_TIDE = "low-tide";
export const lowTide: Song = {
  id: LOW_TIDE,
  title: song,
  lines,
  hasMelody: true,
  created: 0,
  tempo,
  key: "D minor",
};
export const bars = (i: number) => `${i * 2 + 1}–${i * 2 + 2}`;
export const peakIndex = (values: number[]) =>
  values.indexOf(Math.max(...values));
/** The single word a pattern clearly leans on, or null when two words tie. */
export function targetIndex(values: number[]) {
  if (!values.length) return null;
  const top = peakIndex(values);
  const second = Math.max(...values.filter((_, i) => i !== top), 0);
  return values[top] - second >= 10 ? top : null;
}
const readings: Record<number, string[]> = {
  2: [
    "the speaker is separating their own words from someone else’s claim.",
    "a firm denial, as if the speaker is correcting a story that has grown in the telling.",
    "a gap between saying it aloud and letting someone believe it.",
    "the listener’s identity is the disputed part of the memory.",
    "a distance between what felt true then and what feels true now.",
    "hesitation over the idea of a single, certain choice.",
    "the speaker questions whether this person was their only possible love.",
  ],
  4: [
    "the compliment singles out the listener in a room full of people.",
    "an open expression of admiration, lingering on the quality the singer sees.",
    "the singer is turning a broad compliment into a personal one.",
    "a private point of view, as if the singer sees something others have missed.",
  ],
};
const nuances = [
  [
    "the quiet starts with this particular harbor",
    "the place carries the weight of the memory",
    "the stillness feels deliberately sustained",
    "the harbor seems almost alive",
    "the singer is waiting for something to break the silence",
  ],
  [
    "the memory belongs to someone specific",
    "an ordinary object has become a reminder",
    "the memory has lasted longer than expected",
    "the trace feels sharp and physical",
    "the singer is searching this particular space",
    "the person seems present throughout the room",
  ],
  [],
  [],
  [],
  [
    "the moment it happens matters",
    "the singer pictures one familiar flood",
    "the water feels like a character",
    "a sense of something being carried away",
    "the singer pictures a particular place",
    "the loss extends right up to the doorstep",
  ],
  [
    "the line sounds like a request to stay connected",
    "a single gesture might be enough",
    "even a small kindness would matter",
    "the singer is looking for a sign of welcome",
    "the purpose of the gesture matters",
    "the singer wants to be remembered personally",
  ],
  [
    "the waiting has an endpoint",
    "the singer knows this particular rhythm",
    "the sea sets the terms of the wait",
    "the singer trusts something lost will come back",
    "one particular object matters",
    "the last image stands for a way back home",
  ],
];
nuances[3] = [
  "the singer admits a contradiction",
  "the speaker takes responsibility",
  "the act of waiting was deliberate",
  "the gesture was meant for one person",
  "one familiar room anchors the memory",
  "the singer held on to a sign of welcome",
];
/** Authored Low Tide nuance for one stressed word, if there is one. */
export function lowTideNuance(id: number, word: number): string | undefined {
  const text = readings[id]?.[word] ?? nuances[id]?.[word];
  return text ? text.replace(/[.]$/, "") : undefined;
}
export const clean = (w: string) =>
  w.replace(/^[^\p{L}\p{N}']+|[^\p{L}\p{N}']+$/gu, "");
export type Pattern = { peaks: number[]; offsets: number[] };
export type Version = Pattern & {
  id: string;
  songId: string;
  lineId: number;
  name: string;
  reading: string;
  source: string;
  created: number;
};
export type Verdict = "match" | "tie" | "miss" | "open";
export type Analysis = {
  /** Snapped onset of each word, in seconds. */
  marks: number[];
  /** Measured prominence of each word, 0–100. */
  measured: number[];
  loudness: number[];
  durations: number[];
  pitch: (number | null)[];
  top: number;
  second: number;
  target: number | null;
  verdict: Verdict;
  /**
   * Set when the saved take was trimmed to the lyric. Seconds cut from the
   * original recording; marks are then relative to the trimmed clip.
   */
  trim?: { before: number; after: number };
};
export type Take = {
  id: string;
  versionId: string;
  songId?: string;
  lineId?: number;
  blob: Blob;
  created: number;
  analysis?: Analysis;
};
export type ReadingType =
  | "who"
  | "negation"
  | "action"
  | "target"
  | "quality"
  | "question";
export type Reading = {
  index: number;
  word: string;
  type: ReadingType;
  meaning: string;
  tip: string;
  avoid: string;
};

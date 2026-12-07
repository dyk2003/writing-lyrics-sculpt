// Picks which words of a line can carry the stress (rule-based, using the
// compromise part-of-speech tagger) and asks the server to word a reading
// for each. AI never chooses the words; it only writes the explanations.
import nlp from "compromise";
import {
  clean,
  lowTideNuance,
  LOW_TIDE,
  type Line,
  type Reading,
  type ReadingType,
  type Song,
} from "./data";
import { templateReading, type Candidate } from "./readingText";

const NEGATIONS = new Set([
  "never", "not", "no", "nothing", "nobody", "none", "nowhere", "neither",
  "nor", "can't", "cannot", "won't", "don't", "didn't", "doesn't", "isn't",
  "aren't", "wasn't", "weren't", "couldn't", "wouldn't", "shouldn't",
  "haven't", "hasn't", "hadn't", "ain't",
]);
const QUESTION_WORDS = new Set([
  "who", "what", "where", "when", "why", "how", "which", "whose", "whom",
]);
const AUXILIARIES = new Set([
  "am", "is", "are", "was", "were", "be", "been", "being", "do", "does",
  "did", "have", "has", "had", "will", "would", "shall", "should", "can",
  "could", "may", "might", "must", "'m", "'re", "'s", "'ll", "'d",
]);
const FUNCTION_WORDS = new Set([
  "a", "an", "the", "and", "or", "but", "so", "yet", "for", "of", "to", "in",
  "on", "at", "by", "with", "from", "as", "into", "onto", "than", "that",
  "if", "then", "oh", "ooh", "ah", "yeah", "la", "na", "just", "it", "its",
]);

/** Same word for de-duplication: "you" and "you'd" are one person. */
const wordKey = (w: string) =>
  clean(w).toLowerCase().replace(/['\u2019](d|ll|re|ve|m|s)$/, "");

type Tagged = { tags: Set<string>; index: number };

/** Tags each whitespace token, folding compromise's split contractions back. */
function tagWords(words: string[]): Tagged[] {
  const norm = (x: string) => x.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
  const terms = (
    nlp(words.join(" ")).json({ terms: { tags: true } }) as {
      terms: { text: string; tags: string[] }[];
    }[]
  ).flatMap((s) => s.terms);
  const out: Tagged[] = words.map((_, index) => ({ tags: new Set(), index }));
  let w = 0,
    got = "";
  for (const term of terms) {
    if (!term.text) {
      // Implicit half of a contraction, e.g. "(are)" after "You're".
      const owner = out[Math.max(0, got ? w : w - 1)];
      term.tags.forEach((x) => owner?.tags.add(x));
      continue;
    }
    if (w >= words.length) break;
    term.tags.forEach((x) => out[w].tags.add(x));
    got += norm(term.text);
    if (got.length >= norm(words[w]).length) {
      w++;
      got = "";
    }
  }
  return out;
}

// "I", "we'd", "you're": a pronoun fused with a verb is always the subject.
const SUBJECT_PRONOUNS = new Set(["i", "we", "he", "she", "they"]);
const OBJECT_PRONOUNS = new Set(["me", "us", "him", "them"]);
// "MY phone" (not yours) is about whose it is.
const POSSESSIVES = new Set(["my", "your", "his", "our", "their"]);

function pronounType(w: string, seenVerb: boolean): ReadingType {
  const [base, suffix] = w.split(/['’]/);
  if (suffix || SUBJECT_PRONOUNS.has(base) || POSSESSIVES.has(base))
    return "who";
  if (OBJECT_PRONOUNS.has(base)) return "target";
  return seenVerb ? "target" : "who"; // you, it, her
}

function classify(
  word: string,
  tags: Set<string>,
  seenVerb: boolean,
  asksQuestion: boolean,
) {
  const w = clean(word).toLowerCase();
  if (!w || FUNCTION_WORDS.has(w)) return null;
  if (NEGATIONS.has(w) || tags.has("Negative"))
    return { type: "negation" as ReadingType, score: 5 };
  if (QUESTION_WORDS.has(w) || tags.has("QuestionWord"))
    // "call me when you landed": a linking word, not a question.
    return asksQuestion ? { type: "question" as ReadingType, score: 4 } : null;
  if (tags.has("Pronoun") || POSSESSIVES.has(w))
    return { type: pronounType(w, seenVerb), score: 4 };
  if (AUXILIARIES.has(w) || tags.has("Copula") || tags.has("Auxiliary"))
    return null;
  if (tags.has("Preposition") || tags.has("Conjunction") || tags.has("Determiner"))
    return null;
  if (tags.has("Verb")) return { type: "action" as ReadingType, score: 3 };
  if (tags.has("Noun") || tags.has("Value"))
    return { type: "target" as ReadingType, score: 3 };
  if (tags.has("Adjective") || tags.has("Adverb"))
    return { type: "quality" as ReadingType, score: 2 };
  return { type: "quality" as ReadingType, score: 1 };
}

/** 3–5 words that could carry the stress, in sentence order. */
export function candidates(line: Line): Candidate[] {
  const tagged = tagWords(line.words);
  let seenVerb = false;
  const scored: (Candidate & { score: number })[] = [];
  tagged.forEach(({ tags, index }) => {
    const word = line.words[index];
    // A question word asks only in a "?" line or when it opens the line
    // followed by a verb ("Why do you…", "Who taught…"), not in
    // "When the water…" or "call me when you landed".
    const next = tagged[index + 1];
    const nextWord = clean(line.words[index + 1] ?? "").toLowerCase();
    const asksQuestion =
      /\?\s*$/.test(line.text) ||
      (index === 0 &&
        !!next &&
        (AUXILIARIES.has(nextWord) || next.tags.has("Verb")));
    const c = classify(word, tags, seenVerb, asksQuestion);
    if (tags.has("Verb")) seenVerb = true;
    if (c) scored.push({ index, word, ...c });
  });
  // Repeated words ("you ... you'd") keep only their first appearance.
  const seen = new Set<string>();
  let pool = scored.filter((c) => {
    const k = wordKey(c.word);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  if (pool.length > 5)
    pool = [...pool]
      .sort((a, b) => b.score - a.score || a.index - b.index)
      .slice(0, 5);
  if (pool.length < 3) {
    // Short or unusual lines: fall back to the longest remaining words.
    const rest = line.words
      .map((word, index) => ({ word, index }))
      .filter(
        ({ word, index }) =>
          clean(word) &&
          !pool.some((c) => c.index === index) &&
          !seen.has(wordKey(word)),
      )
      .sort((a, b) => clean(b.word).length - clean(a.word).length);
    for (const r of rest) {
      if (pool.length >= Math.min(3, line.words.length)) break;
      // "Oh oh oh": offer each distinct word once.
      if (seen.has(wordKey(r.word))) continue;
      seen.add(wordKey(r.word));
      pool.push({ ...r, type: "quality", score: 0 });
    }
  }
  return pool
    .sort((a, b) => a.index - b.index)
    .map(({ index, word, type }) => ({ index, word, type }));
}

/** A neutral starting curve for an uploaded line: no word stands out yet. */
export function neutralPeaks(line: Line) {
  const picks = new Set(candidates(line).map((c) => c.index));
  return line.words.map((_, i) => (picks.has(i) ? 45 : 22));
}

/** Curve that puts the stress on one word. */
export function peaksFor(line: Line, word: number) {
  const picks = new Set(candidates(line).map((c) => c.index));
  return line.words.map((_, i) =>
    i === word ? 88 : picks.has(i) ? 42 : 20,
  );
}

export function offlineReadings(song: Song, lineId: number): Reading[] {
  const line = song.lines[lineId];
  const list = candidates(line);
  return list.map((c) =>
    templateReading(
      c,
      list,
      song.id === LOW_TIDE ? lowTideNuance(lineId, c.index) : undefined,
    ),
  );
}

export type ReadingResult = {
  readings: Reading[];
  source: string;
  ms: number;
};
const memory = new Map<string, ReadingResult>();
const cacheKey = (song: Song, lineId: number) =>
  "sculpt-readings:v1:" + song.lines[lineId].text.toLowerCase();

export function cachedReadings(song: Song, lineId: number) {
  const key = cacheKey(song, lineId);
  const hit = memory.get(key);
  if (hit) return hit;
  try {
    const stored = localStorage.getItem(key);
    if (stored) {
      const parsed = JSON.parse(stored) as ReadingResult;
      memory.set(key, parsed);
      return parsed;
    }
  } catch {
    /* storage unavailable */
  }
  return null;
}

export async function fetchReadings(
  song: Song,
  lineId: number,
  signal?: AbortSignal,
): Promise<ReadingResult> {
  const cached = cachedReadings(song, lineId);
  if (cached) return { ...cached, ms: 0 };
  // Static hosting (e.g. GitHub Pages) has no server, so no AI endpoint.
  if (import.meta.env.VITE_STATIC === "1")
    return { readings: offlineReadings(song, lineId), source: "Offline", ms: 0 };
  const line = song.lines[lineId];
  const list = candidates(line);
  const start = performance.now();
  const res = await fetch("/api/readings", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      text: line.text,
      context: song.lines
        .slice(Math.max(0, lineId - 2), lineId + 3)
        .map((l) => l.text),
      title: song.title,
      candidates: list,
    }),
    signal,
  });
  if (!res.ok) throw Error("Readings unavailable");
  const body = (await res.json()) as {
    readings: Omit<Reading, "type" | "index" | "word">[] | null;
    source: string;
  };
  const offline = offlineReadings(song, lineId);
  const readings = offline.map((fallback, i) => {
    const r = body.readings?.[i];
    return r ? { ...fallback, ...r } : fallback;
  });
  const result = {
    readings,
    source: body.readings ? body.source : "Offline",
    ms: Math.round(performance.now() - start),
  };
  // Only keep live AI wording; offline templates are rebuilt instantly.
  if (body.readings) {
    const key = cacheKey(song, lineId);
    memory.set(key, result);
    try {
      localStorage.setItem(key, JSON.stringify(result));
    } catch {
      /* storage full or unavailable */
    }
  }
  return result;
}

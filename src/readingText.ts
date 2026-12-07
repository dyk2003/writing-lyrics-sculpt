// Template wording for readings. Shared by the browser (offline fallback)
// and the server (fills any gap in an AI response). No AI involved.
import { clean, type Reading, type ReadingType } from "./data";

export type Candidate = { index: number; word: string; type: ReadingType };

export const typeLabels: Record<ReadingType, string> = {
  who: "Who",
  negation: "Denial",
  action: "Action",
  target: "Object",
  quality: "Degree",
  question: "Question",
};

const PEOPLE = new Set(["me", "us", "him", "her", "them", "you"]);
const POSSESSIVES = new Set(["my", "your", "his", "her", "our", "their"]);
// "I'll" → "I": the person, not the contraction.
const person = (w: string) => w.replace(/['\u2019].*$/, "");

const meanings: Record<ReadingType, (w: string) => string> = {
  who: (w) =>
    POSSESSIVES.has(w.toLowerCase())
      ? `Whose it is matters: “${w.toLowerCase()}”, not anyone else’s.`
      : `It’s about “${person(w)}” specifically, not anyone else.`,
  negation: (w) => `A flat denial: “${w}”, with no exceptions.`,
  action: (w) => `The action itself is the point: “${w}”, not something else.`,
  target: (w) =>
    PEOPLE.has(w.toLowerCase())
      ? `It’s “${w}” the line points at, not someone else.`
      : `The focus lands on “${w}”, rather than some other one.`,
  quality: (w) =>
    `Everything hinges on “${w.toLowerCase()}”: without it, the line would mean something else.`,
  question: (w) =>
    `The question is the point: the speaker needs to know “${w.toLowerCase()}”.`,
};

export function templateReading(
  c: Candidate,
  all: Candidate[],
  nuance?: string,
): Reading {
  const w = clean(c.word);
  const rival = all.find((o) => o.index !== c.index);
  return {
    index: c.index,
    word: c.word,
    type: c.type,
    meaning: nuance
      ? nuance.charAt(0).toUpperCase() + nuance.slice(1) + "."
      : meanings[c.type](w),
    tip: `Sing “${w}” a little louder and longer than the words around it; keep the rest light.`,
    avoid: rival
      ? `Don’t let “${clean(rival.word)}” take the weight, or the line tips toward a different meaning.`
      : "Keep the other words even so this one stands out.",
  };
}

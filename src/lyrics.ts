import type { Line } from "./data";

export type SplitLine = { section: string; text: string; words: string[] };
export const LONG_LINE = 16;

const LABEL =
  /^\s*[[(]?\s*((?:pre-?\s*)?chorus|verse|bridge|intro|outro|hook|refrain|tag|post-?\s*chorus)(\s*\d+)?\s*[\])]?\s*:?\s*$/i;

const titleCase = (s: string) =>
  s
    .trim()
    .replace(/\s+/g, " ")
    .replace(/\b\p{L}/gu, (c) => c.toUpperCase());

/**
 * Splits pasted lyrics into sung lines.
 * - A line ends at . ! ? or a line break. "..." and "…" do not end a line.
 * - A blank line starts a new section. A first line such as "[Chorus]" or
 *   "Verse 2:" names that section; otherwise sections are numbered.
 * - A final full stop is dropped; ? and ! are kept because they change delivery.
 */
export function splitLyrics(raw: string): SplitLine[] {
  const out: SplitLine[] = [];
  const paragraphs = raw
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  let numbered = 0;
  for (const paragraph of paragraphs) {
    const rows = paragraph.split("\n");
    let section: string;
    const label = rows[0].match(LABEL);
    if (label) {
      section = titleCase(label[1] + (label[2] ?? ""));
      rows.shift();
    } else section = "Section " + ++numbered;
    const body = rows
      .join("\n")
      .replace(/\.{3,}|…/g, "…")
      // Keep closing quotes/brackets with the sentence they end.
      .split(/(?<=[.!?]["'”’)\]]*)\s+|\n+/);
    for (let sentence of body) {
      sentence = sentence.replace(/\s+/g, " ").trim();
      sentence = sentence.replace(/(?<!\.)\.(["'”’)\]]*)$/, "$1").trim();
      if (!sentence || !/[\p{L}\p{N}]/u.test(sentence)) continue;
      out.push({ section, text: sentence, words: sentence.split(" ") });
    }
  }
  return out;
}

export function toLines(split: SplitLine[], peaksFor: (l: Line) => number[]) {
  return split.map((s) => {
    const line: Line = { ...s, peaks: [] };
    line.peaks = peaksFor(line);
    return line;
  });
}

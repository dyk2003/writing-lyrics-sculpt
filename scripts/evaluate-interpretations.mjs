import { performance } from "node:perf_hooks";
// Checks the AI reading wording (/api/readings) on realistic lines.
// Start the dev server first. Without an API key every case reports Offline.
let failures = 0;
// Reading wording for rule-chosen candidate words (see src/readings.ts).
const readingCases = [
  { text: "I never said you were the one", words: ["I", "never", "said", "you", "one"] },
  { text: "You're beautiful to me", words: ["You're", "beautiful", "me"] },
  { text: "Who told you that?", words: ["Who", "told", "you"] },
];
for (const { text, words } of readingCases) {
  const start = performance.now();
  try {
    const response = await fetch("http://localhost:5173/api/readings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text,
        title: "Evaluation",
        context: [],
        candidates: words.map((word, index) => ({ index, word, type: "target" })),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error("Server returned " + response.status);
    const { readings, source } = await response.json();
    const elapsed = Math.round(performance.now() - start);
    if (!readings) {
      console.log(`
Readings · ${text} | ${source} | ${elapsed} ms
(no live wording; the app shows template readings)`);
      continue;
    }
    if (readings.length !== words.length) throw new Error("Wrong number of readings");
    console.log(`
Readings · ${text} | ${source} | ${elapsed} ms`);
    readings.forEach((r, i) =>
      console.log(`  ${words[i]}: ${r ? r.meaning : "(rejected, template used)"}`),
    );
  } catch (error) {
    failures++;
    console.error("Readings for " + text + " failed: " + error.message);
  }
}
if (failures) process.exitCode = 1;

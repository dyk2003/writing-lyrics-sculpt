// Run with: npm run test:lyrics
import { splitLyrics } from "../src/lyrics";
const cases: [string, string, string[]][] = [
  ["periods on one line", "I never said it. You knew. Did you?", ["I never said it", "You knew", "Did you?"]],
  ["newlines without periods", "Leave a little light\nfor me tonight\n", ["Leave a little light", "for me tonight"]],
  ["ellipsis stays inside", "Wait... don't go. Stay!", ["Wait… don't go", "Stay!"]],
  ["unicode ellipsis", "So we drift… and drift.", ["So we drift… and drift"]],
  ["quotes after period", 'She said "goodbye." I stayed.', ['She said "goodbye"', "I stayed"]],
  ["blank lines and labels", "[Verse 1]\nOne. Two.\n\nChorus:\nThree!\n\nFour", ["One", "Two", "Three!", "Four"]],
  ["empty and punctuation only", " . \n\n ... \n", []],
  ["windows line endings", "First line.\r\nSecond line\r\n", ["First line", "Second line"]],
];
let failed = 0;
for (const [name, input, expected] of cases) {
  const got = splitLyrics(input).map((l) => l.text);
  const ok = JSON.stringify(got) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log((ok ? "PASS " : "FAIL ") + name + (ok ? "" : `\n  expected ${JSON.stringify(expected)}\n  got      ${JSON.stringify(got)}`));
}
const sections = splitLyrics("[Verse 1]\nOne. Two.\n\nChorus:\nThree!\n\nFour").map((l) => l.section);
const sectionsOk = JSON.stringify(sections) === JSON.stringify(["Verse 1", "Verse 1", "Chorus", "Section 1"]);
if (!sectionsOk) failed++;
console.log((sectionsOk ? "PASS " : "FAIL ") + "section labels " + JSON.stringify(sections));
console.log(failed ? `${failed} failed` : "All lyric splitting checks passed.");
if (failed) process.exitCode = 1;

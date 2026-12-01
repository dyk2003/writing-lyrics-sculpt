# Writing Lyrics / Sculpt

The same lyric can mean different things depending on which word the singer leans on. “I **never** said you were the one” is a denial; “I never **said** you were the one” hints that it was meant without being said. Sculpt helps a songwriter make sure listeners hear the meaning they intended, then hands the singer clear direction.

- **Input:** your lyrics, what each line should mean, and your own performance.
- **Output:** what listeners will actually hear and how to fix it, plus a **delivery sheet** for the singer (print/PDF, or one HTML file with the demo takes inside).

The built-in sample song *Low Tide* has an authored guide melody, so its **Preview** plays the melody. Uploaded songs are lyrics only, and Preview plays one tone per word.

## Run locally

Use Node.js 22.12 or later and npm (Vite warns on older versions). From this folder, run

```sh
npm ci
npm run dev
```

Open [the studio](http://localhost:5173/). Stop the server with Ctrl+C. Vite uses a fixed port so your browser can find the same saved library on each visit. If the port is occupied, check whether the studio is already running there.

```sh
npm run build
npm run preview
```

The build command checks TypeScript and produces `dist/`. The preview command serves the build and the readings endpoint together. Use the address printed by Vite. A different port has a separate browser library. A static file server alone cannot serve the interpretation endpoint.

## Use it

1. **Add a song.** Choose **New song from lyrics**, then paste the lyrics or pick a `.txt` file. Each sentence (ending in `. ! ?`) or line break becomes one line. `...` does not split a line, and a blank line followed by a heading such as `[Chorus]` starts a section. Check the preview, then **Create song**.
2. **Choose a meaning.** Select a line. **Choose meaning** shows 3–5 cards, each putting the stress on a different word, with what listeners would understand. Pick one to see how to sing it and what to avoid. **Preview** plays the stress (one tone per word for lyrics-only songs, the guide melody for *Low Tide*). **Fine-tune stress** lets you drag the curve for anything in between.
3. **Record and check.** In **Vocal takes**, choose **Record take**, perform the line and stop. Then choose **Mark words & check**: the take plays back and each word lights up in turn. Tap Space as each word begins (Backspace undoes; **Slow playback** helps). The app snaps your taps to the start of each sound and compares loudness, length and pitch across words. It then shows **On target**, **Too close to call** or **The stress moved**, what listeners will likely hear, a specific fix, and your measured curve against the target. **Save take** keeps the recording with its result, **trimmed to the lyric**: your first tap marks where the words start, so silence before it (for example a few seconds before you began singing) and after the last word is cut. The saved clip is what Compare and Sheet play.
4. **Compare.** **Compare** shows two saved versions of a line side by side, with each take’s result. **Use in sheet** picks the take that demonstrates the line.
5. **Hand off.** **Sheet** lists every line with its stressed word, meaning, how / avoid notes and demo take, plus progress and a one-sentence overall feel. Lines without a chosen take use the latest on-target take. **Print / Save PDF**, **Download with audio** for a single HTML file a singer can open anywhere, or **Play song** to hear every line’s demo clip joined in lyric order (a short pause between lines) right in the page, then **Download WAV** if you want the file.

**Keyboard.** Tab to a graph point and use Up/Down in steps of five, Home for minimum, or End for maximum. While marking, use Space and Backspace. Use Tab and Enter/Space for everything else.

## Audio, storage and permissions

For *Low Tide*, **Preview** plays its original two-bar guide melody, synthesized on demand with Web Audio, with each word’s volume following the stress curve. For uploaded songs, Preview plays one tone per word, louder and longer for stronger words. Vocal takes contain the audio captured from the selected browser microphone.

Use a current desktop Chromium browser for the demo. The app requires Pointer Events, SVG, Web Audio, IndexedDB, and, for takes, `getUserMedia` and `MediaRecorder`. The recorder uses the browser’s native audio format. Other recent browsers with these APIs are expected to work, with codec and permission behavior varying by browser. This prototype was exercised in the Codex in-app browser and the Claude Code browser pane.

Microphone capture needs localhost or HTTPS and browser/OS permission. If access is denied, allow the microphone for this site, check the OS input device, and retry. Headphones help keep guide playback out of vocal takes.

Uploaded songs, saved sculpts, takes with their check results, and audio blobs live in this origin’s IndexedDB. Sheet choices, the overall-feel note, the current song and AI reading wording live in localStorage. All of these survive refreshes. **Delete song** removes a song with its sculpts and takes. Clearing site data removes everything. Draft curves and unsaved takes last for the open page. Audio stays on the device unless you download the sheet.

## AI: what it does and doesn’t do

- **Which words can carry the stress** is decided by rules in the browser (`src/readings.ts`, using the `compromise` part-of-speech tagger): negations, question words, pronouns, verbs, nouns and modifiers. Function words such as *the*, *a* and *to* are excluded.
- **Reading wording** (`/api/readings`): the model writes the meaning, tip and avoid note for exactly those words. Mismatched answers are rejected and replaced by template wording.
  - Complete live results are saved to `server/readings-cache.json`. Review and edit them there; edited entries are served as **Saved AI**.
  - With no key, or on failure, cards use template wording labelled **Offline**. *Low Tide* uses its authored readings.
- **Whether a take hit the target** is signal processing (`src/analysis.ts`), not AI.

## Turning on live AI

Without a key, meaning cards use template wording labelled **Offline**. For live wording, copy the environment template and add a key to the local file:

```sh
cp .env.example .env.local
```

Set `OPENAI_API_KEY` in `.env.local`. Optionally set `OPENAI_MODEL` to an available model supporting Chat Completions; the default is `gpt-4o-mini`. Restart Vite. The server sends the selected line, nearby lines, the song title and the candidate words to OpenAI. Keep keys in `.env.local` only; it is git-ignored.

With the dev server running, check the reading wording, its source and latency on three realistic lines:

```sh
npm run evaluate:ai
```

Two offline unit checks need no server:

```sh
npm run test:lyrics
npm run test:analysis
```

## Checkpoint materials

- [Hello world and Hello styles](http://localhost:5173/checks)

## Scope and references

*Low Tide* has authored syllable boundaries and notes. Uploaded songs are lyrics only: there is no melody import, automatic syllabification, sung synthesis or cross-device sync. The stress check needs the user to mark word onsets, and its accuracy on real singers must be measured by the team. Live model quality and latency also remain for the team to evaluate.

The course brief and team notes informed the requirements and timing interaction. The linked Figma node could not be rendered because the connected seat reached its tool limit. The implementation follows the supplied description, with light panels and teal emphasis controls. The lyric display uses a serif face to distinguish the words being performed from the editing controls.

[Course assignment](https://docs.google.com/document/d/1cfrxgHMlFfXeXybADRh1FuGOCThVNYmx-hNoeDMWHwo/edit) · [Team project notes](https://docs.google.com/document/d/1KWqyc_yG4QIhdFfUNNj7ZU5U_jaIiz27ZxqIkyZfa1Y/edit) · [Design reference](https://www.figma.com/design/KYbI0AjinkLEG6c2y1fUcu/?node-id=2007-375)

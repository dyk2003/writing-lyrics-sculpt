# Writing Lyrics / Sculpt

The same lyric can mean different things depending on which word the singer leans on. “I **never** said you were the one” is a denial; “I never **said** you were the one” hints that it was meant without being said. Sculpt helps a songwriter make sure listeners hear the meaning they intended, then hands the singer clear direction.

- **Input:** your lyrics, what each line should mean, and your own performance.
- **Output:** what listeners will actually hear and how to fix it, plus a **delivery sheet** for the singer (print/PDF, or one HTML file with the demo takes inside).

**Live demo:** https://dyk2003.github.io/writing-lyrics-sculpt/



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

The build command checks TypeScript and produces `dist/`. The preview command serves the build and the readings endpoint together. Use the address printed by Vite. A different port has a separate browser library. A static file server alone cannot serve the readings endpoint.


## Use it

1. **Add a song.** Choose **New song from lyrics**, then paste the lyrics or pick a `.txt` file. Each sentence (ending in `. ! ?`) or line break becomes one line. `...` does not split a line, and a blank line followed by a heading such as `[Chorus]` starts a section. Check the preview, then **Create song**. Demo lyrics are in `demo-lyrics/` (*Low Tide*, *Paper Boats*, *Last Train*).
2. **Choose a meaning.** Select a line. **Choose meaning** shows 3–5 cards, each putting the stress on a different word, with what listeners would understand. Pick one to see how to sing it and what to avoid. **Preview** plays the stress (one tone per word for lyrics-only songs, the guide melody for *Low Tide*). **Fine-tune stress** lets you drag the curve for anything in between.
3. **Record and check.** In **Vocal takes**, choose **Record take**, perform the line and stop. Then choose **Mark words & check**: the take plays back and each word lights up in turn. Tap Space as each word begins (Backspace undoes; **Slow playback** helps). The app snaps your taps to the start of each sound and compares loudness, length and pitch across words. It then shows **On target**, **Too close to call** or **The stress moved**, what listeners will likely hear, a specific fix, and your measured curve against the target. **Save take** keeps the recording with its result, **trimmed to the lyric**: your first tap marks where the words start, so silence before it (for example a few seconds before you began singing) and after the last word is cut. The saved clip is what Compare and Sheet play.
4. **Compare.** **Compare** shows two saved versions of a line side by side, with each take’s result. **Use in sheet** picks the take that demonstrates the line.
5. **Hand off.** **Sheet** lists every line with its stressed word, meaning, how / avoid notes and demo take, plus progress and a one-sentence overall feel. Lines without a chosen take use the latest on-target take. **Print / Save PDF**, **Download with audio** for a single HTML file a singer can open anywhere, or **Play song** to hear every line’s demo clip joined in lyric order (a short pause between lines) right in the page, then **Download WAV** if you want the file.



## AI use in development

We used Claude Code to help write code, including the recording module. All design decisions are our own, and we reviewed and tested the generated code.

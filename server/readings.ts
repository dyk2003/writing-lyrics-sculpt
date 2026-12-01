import type { Connect, Plugin } from "vite";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { clean } from "../src/data";

// Candidate words are chosen by rules in the browser (src/readings.ts).
// This endpoint only asks the model to word a reading for each given word.
// Live results are saved to readings-cache.json, which the team can review
// and edit; edited entries are served as-is.
const CACHE = fileURLToPath(new URL("./readings-cache.json", import.meta.url));
type Wording = { meaning: string; tip: string; avoid: string };
type Entry = { words: string[]; readings: Wording[] };

function readCache(): Record<string, Entry> {
  try {
    return existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, "utf8")) : {};
  } catch {
    return {};
  }
}
const keyFor = (text: string, words: string[]) =>
  text.trim().toLowerCase() + " | " + words.map((w) => clean(w).toLowerCase()).join(",");

const SYSTEM = `You are a vocal coach helping a songwriter.
For one lyric line, explain how putting the spoken stress on each listed word changes what a listener understands.
Return JSON: {"readings":[{"word":"","meaning":"","tip":"","avoid":""}]} with exactly one entry per listed word, in the same order.
- meaning: one sentence (at most 20 words) saying what a listener would understand when that word is stressed. Be concrete and fit the song's context.
- tip: one short instruction for the singer (volume, length, pitch, which neighbours to keep light).
- avoid: one short sentence naming another listed word whose stress would change the meaning, and how.
Do not invent facts beyond the lyrics. Plain text only, no markdown.`;

export function readingsPlugin(key: string, model: string): Plugin {
  const handler: Connect.NextHandleFunction = async (req, res, next) => {
    if (req.url?.split("?")[0] !== "/api/readings") return next();
    const send = (status: number, data: unknown) => {
      res.statusCode = status;
      res.setHeader("Content-Type", "application/json");
      res.setHeader("Cache-Control", "no-store");
      res.end(JSON.stringify(data));
    };
    if (req.method !== "POST") return send(405, { error: "Use POST." });
    if (
      req.headers.origin &&
      req.headers.origin !== "http://" + req.headers.host &&
      req.headers.origin !== "https://" + req.headers.host
    )
      return send(403, { error: "Use the local workspace." });
    let text: string,
      title: string,
      context: string[],
      candidates: { word: string; type: string }[];
    try {
      let body = "";
      for await (const chunk of req) {
        body += chunk;
        if (body.length > 8192) return send(413, { error: "Too large." });
      }
      ({ text, title = "", context = [], candidates } = JSON.parse(body));
      if (
        typeof text !== "string" ||
        !text.trim() ||
        text.length > 300 ||
        typeof title !== "string" ||
        !Array.isArray(context) ||
        context.length > 8 ||
        !context.every((c) => typeof c === "string" && c.length <= 300) ||
        !Array.isArray(candidates) ||
        !candidates.length ||
        candidates.length > 6 ||
        !candidates.every(
          (c) =>
            c &&
            typeof c.word === "string" &&
            c.word.length <= 40 &&
            typeof c.type === "string",
        )
      )
        throw Error();
    } catch {
      return send(400, { error: "Send a lyric line and its candidate words." });
    }
    const words = candidates.map((c) => c.word);
    const k = keyFor(text, words);
    const saved = readCache()[k];
    if (saved) return send(200, { readings: saved.readings, source: "Saved AI" });
    if (!key) return send(200, { readings: null, source: "Offline" });
    try {
      const result = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        signal: AbortSignal.timeout(12000),
        headers: {
          Authorization: "Bearer " + key,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: SYSTEM },
            {
              role: "user",
              content: JSON.stringify({
                song: title,
                line: text,
                surroundingLines: context,
                words: candidates.map((c) => ({ word: c.word, kind: c.type })),
              }),
            },
          ],
        }),
      });
      if (!result.ok) throw Error();
      const content = (await result.json()).choices?.[0]?.message?.content;
      const parsed = JSON.parse(content).readings as unknown[];
      if (!Array.isArray(parsed)) throw Error();
      const ok = (s: unknown) =>
        typeof s === "string" && s.trim().length > 0 && s.length <= 280;
      // Keep only entries that answer the word we asked about; the browser
      // fills any gap with template wording.
      const readings = words.map((w, i) => {
        const r = parsed[i] as Partial<Wording & { word: string }> | undefined;
        return r &&
          clean(String(r.word ?? "")).toLowerCase() === clean(w).toLowerCase() &&
          ok(r.meaning) &&
          ok(r.tip) &&
          ok(r.avoid)
          ? { meaning: r.meaning!.trim(), tip: r.tip!.trim(), avoid: r.avoid!.trim() }
          : null;
      });
      if (readings.every((r) => r === null)) throw Error();
      if (readings.every((r) => r !== null)) {
        const cache = readCache();
        cache[k] = { words, readings: readings as Wording[] };
        try {
          writeFileSync(CACHE, JSON.stringify(cache, null, 2) + "\n");
        } catch {
          /* read-only checkout: still return the result */
        }
      }
      send(200, { readings, source: "Live AI" });
    } catch {
      send(200, { readings: null, source: "Offline" });
    }
  };
  return {
    name: "sculpt-readings",
    configureServer(s) {
      s.middlewares.use(handler);
    },
    configurePreviewServer(s) {
      s.middlewares.use(handler);
    },
  };
}

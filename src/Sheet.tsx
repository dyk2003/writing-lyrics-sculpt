import { useEffect, useState } from "react";
import { Icon } from "./Icons";
import { BlobAudio } from "./Recorder";
import { meaningOf } from "./Feedback";
import { bars, clean, type Song } from "./data";
import type { SheetLine } from "./sheetData";
import { clipRange, decode, encodeWav, join, slice } from "./analysis";

const pad = (n: number) => String(n).padStart(2, "0");
const verdictText = {
  match: "Checked: on target",
  tie: "Checked: close call",
  miss: "Checked: stress moved",
  open: "Checked",
};
const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const asDataUrl = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const fileBase = (song: Song) =>
  song.title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "song";

/**
 * The whole song as one WAV: each line's demo clip in lyric order, with a
 * short pause between lines. Takes saved before trimming existed are cut to
 * their marked words here.
 */
async function buildSongAudio(rows: SheetLine[]) {
  const parts = [];
  const lines: number[] = [];
  for (const row of rows) {
    if (!row.take) continue;
    let d = await decode(row.take.blob);
    const a = row.take.analysis;
    if (a && !a.trim && a.marks.length) {
      const { start, end } = clipRange(d, a.marks);
      d = slice(d, start, end);
    }
    parts.push(d);
    lines.push(row.lineId);
  }
  if (!parts.length) throw Error("No takes");
  const joined = join(parts);
  return { blob: encodeWav(joined), seconds: joined.duration, lines };
}
type SongAudio = Awaited<ReturnType<typeof buildSongAudio>>;
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, "0")}`;

/** One self-contained HTML file a singer can open anywhere, takes included. */
async function exportHtml(song: Song, mood: string, rows: SheetLine[]) {
  const items = await Promise.all(
    rows.map(async (row) => {
      const line = song.lines[row.lineId];
      const words = line.words
        .map((w, i) => (i === row.target ? `<mark>${esc(w)}</mark>` : esc(w)))
        .join(" ");
      const r = row.reading;
      const meaning =
        row.target === null
          ? ""
          : r?.meaning ?? meaningOf(null, line.words, row.target);
      const audio = row.take
        ? `<audio controls src="${await asDataUrl(row.take.blob)}"></audio>`
        : `<p class="none">No demo take for this line.</p>`;
      return `<li><div class="meta">${pad(row.lineId + 1)} · ${esc(line.section)}</div>
<p class="lyric">${words}</p>${
        row.target === null
          ? `<p class="none">No intended stress yet.</p>`
          : `<p><b>Meaning:</b> ${esc(meaning)}</p>${r ? `<p><b>How:</b> ${esc(r.tip)}</p><p><b>Avoid:</b> ${esc(r.avoid)}</p>` : ""}`
      }${audio}</li>`;
    }),
  );
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(song.title)} · Delivery sheet</title>
<style>
body{font-family:-apple-system,Segoe UI,sans-serif;color:#202e2a;max-width:760px;margin:32px auto;padding:0 18px;line-height:1.5}
h1{margin:0;font-size:30px}.sub{color:#5f6c65;margin:4px 0 18px}.mood{background:#e8f3ec;padding:12px 14px;border-radius:10px}
ol{list-style:none;padding:0}li{border:1px solid #dce2d9;border-radius:12px;padding:14px 16px;margin:12px 0}
.meta{font-size:12px;color:#5f6c65;text-transform:uppercase;letter-spacing:1px}.lyric{font-family:Georgia,serif;font-size:22px;margin:6px 0}
mark{background:#e8f3ec;color:#0b554b;font-style:italic;padding:0 3px;border-radius:4px}p{margin:4px 0}audio{width:100%;margin-top:8px}.none{color:#985828}
</style></head><body>
<h1>${esc(song.title)}</h1><p class="sub">Delivery sheet · made with Sculpt</p>
${mood.trim() ? `<p class="mood"><b>Overall feel:</b> ${esc(mood)}</p>` : ""}
<ol>${items.join("\n")}</ol></body></html>`;
  download(
    new Blob([html], { type: "text/html" }),
    fileBase(song) + "-delivery-sheet.html",
  );
}

export function Sheet({
  song,
  rows,
  mood,
  setMood,
  goToLine,
  unpick,
}: {
  song: Song;
  rows: SheetLine[];
  mood: string;
  setMood: (m: string) => void;
  goToLine: (i: number) => void;
  unpick: (i: number) => void;
}) {
  const [exporting, setExporting] = useState(false),
    [mixing, setMixing] = useState(false),
    [songAudio, setSongAudio] = useState<SongAudio | null>(null),
    [error, setError] = useState("");
  const ready = rows.filter((r) => r.take && r.target !== null).length;
  const withTake = rows.filter((r) => r.take).length;
  // Rebuild whenever the set of demo takes changes, so the player never
  // plays an out-of-date mix.
  const takeKey = rows.map((r) => r.take?.id ?? "").join(",");
  useEffect(() => setSongAudio(null), [takeKey, song.id]);
  async function playSong() {
    setMixing(true);
    setError("");
    try {
      setSongAudio(await buildSongAudio(rows));
    } catch {
      setError("Could not build the song audio. Try again.");
    } finally {
      setMixing(false);
    }
  }
  return (
    <section className="sheet-view">
      <div className="compare-head">
        <div>
          <div className="eyebrow">For the singer</div>
          <h2>Delivery sheet</h2>
        </div>
        <div className="actions no-print">
          <button
            className="btn"
            onClick={() => window.print()}
          >
            <Icon name="list" size={15} />
            Print / Save PDF
          </button>
          <button
            className="btn"
            disabled={mixing || !withTake}
            title={
              withTake
                ? `${withTake} line${withTake > 1 ? "s" : ""} joined in lyric order`
                : "Save a take for at least one line first"
            }
            onClick={playSong}
          >
            <Icon name="play" size={14} />
            {mixing ? "Joining takes…" : songAudio ? "Rebuild song" : "Play song"}
          </button>
          <button
            className="btn primary"
            disabled={exporting || !ready}
            title={ready ? undefined : "Record at least one checked take first"}
            onClick={async () => {
              setExporting(true);
              setError("");
              try {
                await exportHtml(song, mood, rows);
              } catch {
                setError("Could not export the sheet. Try again.");
              } finally {
                setExporting(false);
              }
            }}
          >
            <Icon name="save" size={15} />
            {exporting ? "Preparing…" : "Download with audio"}
          </button>
        </div>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {songAudio && (
        <div className="panel song-player no-print" aria-live="polite">
          <div className="song-player-head">
            <span className="icon-tile">
              <Icon name="music" />
            </span>
            <div>
              <strong>Song demo</strong>
              <small>
                {songAudio.lines.length} of {rows.length} lines ·{" "}
                {clock(songAudio.seconds)} · lines{" "}
                {songAudio.lines.map((l) => pad(l + 1)).join(", ")}
              </small>
            </div>
            <button
              className="btn"
              onClick={() =>
                download(songAudio.blob, fileBase(song) + "-demo.wav")
              }
            >
              <Icon name="save" size={14} />
              Download WAV
            </button>
          </div>
          <BlobAudio blob={songAudio.blob} label="Song demo" />
          {songAudio.lines.length < rows.length && (
            <small className="muted">
              Lines without a demo take are skipped.
            </small>
          )}
        </div>
      )}
      <div className="panel sheet-summary">
        <div>
          <h3 className="sheet-title">{song.title}</h3>
          <p className="muted">
            {song.lines.length} lines ·{" "}
            {song.hasMelody ? "sample song" : "lyrics only"}
          </p>
        </div>
        <div className="progress" aria-label={`${ready} of ${rows.length} lines ready`}>
          <span>
            <b>{ready}</b> / {rows.length} lines ready
          </span>
          <i>
            <i style={{ width: (ready / Math.max(1, rows.length)) * 100 + "%" }} />
          </i>
        </div>
        <label className="field mood">
          Overall feel, in one sentence
          <input
            value={mood}
            maxLength={200}
            placeholder="e.g. Guarded on the surface, still caring underneath."
            onChange={(e) => setMood(e.target.value)}
          />
        </label>
        <p className="print-only mood-print">
          {mood.trim() && (
            <>
              <b>Overall feel:</b> {mood}
            </>
          )}
        </p>
      </div>
      <ol className="sheet-lines">
        {rows.map((row) => {
          const line = song.lines[row.lineId];
          const r = row.reading;
          return (
            <li
              key={row.lineId}
              className={"panel sheet-line " + (row.take ? "" : "pending")}
            >
              <div className="line-meta">
                <span className="pill">{line.section}</span>
                <span>Line {pad(row.lineId + 1)}</span>
                {song.hasMelody && (
                  <>
                    <i /> <span>Bars {bars(row.lineId)}</span>
                  </>
                )}
              </div>
              <p className="lyric sheet-lyric">
                {line.words.map((w, i) => (
                  <span key={i} className={i === row.target ? "focused" : ""}>
                    {w}{" "}
                  </span>
                ))}
              </p>
              {row.target === null ? (
                <p className="warn-line">No meaning chosen for this line yet.</p>
              ) : (
                <dl className="direction">
                  <dt>Meaning</dt>
                  <dd>{r?.meaning ?? meaningOf(null, line.words, row.target)}</dd>
                  {r && (
                    <>
                      <dt>How</dt>
                      <dd>{r.tip}</dd>
                      <dt>Avoid</dt>
                      <dd>{r.avoid}</dd>
                    </>
                  )}
                </dl>
              )}
              {row.take ? (
                <div className="sheet-take">
                  <span className="take-row">
                    Demo take
                    <span
                      className={"verdict-chip " + (row.take.analysis?.verdict ?? "")}
                    >
                      {row.take.analysis
                        ? verdictText[row.take.analysis.verdict]
                        : "Not checked"}
                    </span>
                    <span className="how">
                      {row.how === "chosen"
                        ? "Chosen by you"
                        : "Suggested: latest on-target take"}
                    </span>
                    {row.how === "chosen" && (
                      <button
                        className="text-btn no-print"
                        onClick={() => unpick(row.lineId)}
                      >
                        Clear
                      </button>
                    )}
                  </span>
                  <div className="no-print">
                    <BlobAudio
                      blob={row.take.blob}
                      label={`Demo take for line ${row.lineId + 1}`}
                    />
                  </div>
                  <p className="print-only">Demo take included in the app and download.</p>
                </div>
              ) : (
                <div className="sheet-take none">
                  <span>
                    {row.target === null
                      ? "Choose a meaning and record a take."
                      : `No on-target take yet. Record one where “${clean(line.words[row.target])}” carries the stress.`}
                  </span>
                  <button
                    className="text-btn no-print"
                    onClick={() => goToLine(row.lineId)}
                  >
                    Open in studio <Icon name="chevron" size={14} />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

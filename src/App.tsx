import { useEffect, useRef, useState } from "react";
import {
  lowTide,
  LOW_TIDE,
  bars,
  targetIndex,
  type Analysis,
  type Pattern,
  type Song,
  type Version,
  type Take,
} from "./data";
import { Icon } from "./Icons";
import { Graph } from "./Editors";
import { Recorder } from "./Recorder";
import { Compare } from "./Compare";
import { Intents } from "./Intents";
import { Upload } from "./Upload";
import { Sheet } from "./Sheet";
import { loadSheet, saveSheet, sheetLine, type SheetState } from "./sheetData";
import { playLine } from "./audio";
import { loadLibrary, storeItems, storeSong, deleteSong } from "./storage";
import {
  cachedReadings,
  fetchReadings,
  offlineReadings,
  peaksFor,
  type ReadingResult,
} from "./readings";

type Mode = "meaning" | "sculpt";
type Page = "studio" | "compare" | "sheet";
const initial = (song: Song): Pattern[] =>
  song.lines.map((l) => ({ peaks: [...l.peaks], offsets: [...(l.offsets ?? [])] }));
const pad = (n: number) => String(n).padStart(2, "0");
const SONG_KEY = "sculpt-current-song";
export default function App() {
  const [uploaded, setUploaded] = useState<Song[]>([]),
    [songId, setSongId] = useState(
      () => localStorage.getItem(SONG_KEY) ?? LOW_TIDE,
    ),
    [id, setId] = useState(2),
    [page, setPage] = useState<Page>("studio"),
    [mode, setMode] = useState<Mode>("meaning"),
    [uploading, setUploading] = useState(false);
  const songs = [lowTide, ...uploaded];
  const song = songs.find((s) => s.id === songId) ?? lowTide;
  const lineId = Math.min(id, song.lines.length - 1);
  const line = song.lines[lineId];
  const [allPatterns, setAllPatterns] = useState<Record<string, Pattern[]>>({
    [LOW_TIDE]: initial(lowTide),
  });
  const patterns = allPatterns[song.id] ?? initial(song);
  const pattern = patterns[lineId];
  const editKey = "peaks" as const;
  const target = targetIndex(pattern.peaks);
  const history = useRef<Record<string, number[][]>>({}),
    hkey = `${song.id}-${lineId}-${editKey}`;
  const [, setHistoryRev] = useState(0);
  const [versions, setVersions] = useState<Version[]>([]),
    [takes, setTakes] = useState<Take[]>([]),
    [loaded, setLoaded] = useState(false),
    [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false),
    [notice, setNotice] = useState(""),
    [storageError, setStorageError] = useState("");
  const lineKey = song.id + ":" + lineId;
  const [readings, setReadings] = useState<Record<string, ReadingResult>>({}),
    [readingsError, setReadingsError] = useState(""),
    [readingsRetry, setReadingsRetry] = useState(0);
  const [sheets, setSheets] = useState<Record<string, SheetState>>({});
  const sheet = sheets[song.id] ?? loadSheet(song.id);
  function updateSheet(change: (s: SheetState) => SheetState) {
    const next = change(sheet);
    saveSheet(song.id, next);
    setSheets((prev) => ({ ...prev, [song.id]: next }));
  }
  function pickForSheet(t: Take) {
    if (t.lineId === undefined) return;
    updateSheet((s) => ({ ...s, picks: { ...s.picks, [t.lineId!]: t.id } }));
    notify(`Take set as the demo for line ${pad(t.lineId + 1)} in the delivery sheet.`);
  }
  const readingsFor = (i: number) =>
    readings[song.id + ":" + i]?.readings ??
    cachedReadings(song, i)?.readings ??
    offlineReadings(song, i);
  const [playing, setPlaying] = useState("");
  const stopRef = useRef<null | (() => void)>(null),
    playToken = useRef(0);
  const noticeTimer = useRef<number | undefined>(undefined);
  function notify(msg: string) {
    setNotice(msg);
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(""), 3600);
  }
  useEffect(() => {
    loadLibrary()
      .then(([v, t, s]) => {
        setVersions(v);
        setTakes(t);
        setUploaded(s);
        setLoaded(true);
      })
      .catch(() =>
        setStorageError(
          "Browser storage is unavailable. Enable local storage access to save songs, sculpts and takes.",
        ),
      );
  }, []);
  useEffect(() => {
    // Until uploaded songs load, a saved song id can't be resolved yet;
    // don't overwrite the user's choice with the Low Tide fallback.
    if (song.id === songId) localStorage.setItem(SONG_KEY, song.id);
    else if (loaded) setSongId(LOW_TIDE);
    setAllPatterns((prev) =>
      prev[song.id] ? prev : { ...prev, [song.id]: initial(song) },
    );
  }, [song.id, loaded]);
  // Readings for the selected line: saved AI wording, else ask the server,
  // else template wording. Never blocks the rest of the studio.
  useEffect(() => {
    if (readings[lineKey]) return;
    const hit = cachedReadings(song, lineId);
    if (hit) {
      setReadings((prev) => ({ ...prev, [lineKey]: { ...hit, ms: 0 } }));
      return;
    }
    let active = true;
    const ctl = new AbortController();
    setReadingsError("");
    fetchReadings(song, lineId, ctl.signal)
      .then((r) => active && setReadings((prev) => ({ ...prev, [lineKey]: r })))
      .catch(() => {
        if (!active) return;
        setReadings((prev) => ({
          ...prev,
          [lineKey]: {
            readings: offlineReadings(song, lineId),
            source: "Offline",
            ms: 0,
          },
        }));
      });
    return () => {
      active = false;
      ctl.abort();
    };
  }, [lineKey, readingsRetry, loaded]);
  function stop() {
    playToken.current++;
    stopRef.current?.();
    stopRef.current = null;
    setPlaying("");
  }
  useEffect(() => {
    window.addEventListener("stop-guide", stop);
    return () => {
      window.removeEventListener("stop-guide", stop);
      stopRef.current?.();
    };
  }, []);
  async function play(tag: string, at = lineId, p: Pattern | null = pattern) {
    const same = playing === tag;
    stop();
    document.querySelectorAll("audio").forEach((a) => a.pause());
    if (same) return;
    const token = playToken.current;
    setPlaying(tag);
    try {
      const cancel = await playLine(song.lines[at], p, () => {
        if (token === playToken.current) setPlaying("");
      });
      if (token !== playToken.current) cancel();
      else stopRef.current = cancel;
    } catch {
      if (token === playToken.current) {
        setPlaying("");
        notify(
          "Playback unavailable. Check your browser audio output and try again.",
        );
      }
    }
  }
  function navigate(i: number) {
    stop();
    document.querySelectorAll("audio").forEach((a) => a.pause());
    setId(i);
  }
  function switchSong(next: string) {
    if (next === song.id) return;
    stop();
    document.querySelectorAll("audio").forEach((a) => a.pause());
    setSongId(next);
    setId(0);
    setMode("meaning");
  }
  function changePage(p: Page) {
    stop();
    document.querySelectorAll("audio").forEach((a) => a.pause());
    setPage(p);
  }
  function setPattern(change: (p: Pattern) => Pattern) {
    setAllPatterns((prev) => {
      const list = prev[song.id] ?? initial(song);
      return {
        ...prev,
        [song.id]: list.map((p, i) => (i === lineId ? change(p) : p)),
      };
    });
  }
  function begin() {
    stop();
    const stack = (history.current[hkey] ??= []);
    const copy = [...pattern[editKey]];
    if (stack.at(-1)?.join() !== copy.join()) stack.push(copy);
    if (stack.length > 80) stack.shift();
    setHistoryRev((r) => r + 1);
  }
  function replace(values: number[]) {
    setPattern((p) => ({ ...p, [editKey]: values }));
  }
  function update(index: number, value: number) {
    setPattern((p) => ({
      ...p,
      [editKey]: p[editKey].map((v, j) => (index === j ? value : v)),
    }));
  }
  function choose(word: number) {
    begin();
    setPattern((p) => ({ ...p, peaks: peaksFor(line, word) }));
  }
  function undo() {
    const last = history.current[hkey]?.pop();
    if (last) {
      stop();
      replace(last);
    }
  }
  function reset() {
    begin();
    replace([...(editKey === "peaks" ? line.peaks : (line.offsets ?? []))]);
  }
  function matching(p: Pattern) {
    return versions.find(
      (v) =>
        v.songId === song.id &&
        v.lineId === lineId &&
        v.peaks.join() === p.peaks.join() &&
        v.offsets.join() === p.offsets.join(),
    );
  }
  function versionFor(p: Pattern): Version {
    return {
      ...p,
      id: crypto.randomUUID(),
      songId: song.id,
      lineId,
      name:
        "Sculpt " +
        (versions.filter((v) => v.songId === song.id && v.lineId === lineId)
          .length +
          1),
      reading: "",
      source: "",
      created: Date.now(),
    };
  }
  const savingRef = useRef(false);
  async function save() {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    try {
      const existing = matching(pattern);
      if (existing) {
        notify(existing.name + " is already saved.");
        return;
      }
      const v = versionFor(pattern);
      await storeItems(v);
      setVersions((prev) => [...prev, v]);
      notify(v.name + " saved. Find it in Compare.");
    } catch {
      notify("Could not save the sculpt. Check browser storage and try again.");
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  }
  async function saveTake(blob: Blob, p: Pattern, analysis?: Analysis) {
    const existing = matching(p),
      v = existing || versionFor(p);
    const t: Take = {
      id: crypto.randomUUID(),
      versionId: v.id,
      songId: song.id,
      lineId,
      blob,
      created: Date.now(),
      analysis,
    };
    await storeItems(existing ? undefined : v, t);
    if (!existing) setVersions((prev) => [...prev, v]);
    setTakes((prev) => [...prev, t]);
    notify("Take saved with " + v.name + ".");
  }
  async function createSong(s: Song) {
    await storeSong(s);
    setUploaded((prev) => [...prev, s]);
    setUploading(false);
    switchSong(s.id);
    setPage("studio");
    notify(`“${s.title}” added with ${s.lines.length} lines.`);
  }
  async function removeSong() {
    if (song.id === LOW_TIDE) return;
    if (
      !window.confirm(
        `Delete “${song.title}” with its saved sculpts and takes? This cannot be undone.`,
      )
    )
      return;
    try {
      await deleteSong(song, versions, takes);
      const gone = new Set(
        versions.filter((v) => v.songId === song.id).map((v) => v.id),
      );
      setVersions((prev) => prev.filter((v) => v.songId !== song.id));
      setTakes((prev) => prev.filter((t) => !gone.has(t.versionId)));
      setUploaded((prev) => prev.filter((s) => s.id !== song.id));
      switchSong(LOW_TIDE);
      notify("Song deleted.");
    } catch {
      notify("Could not delete the song. Check browser storage and try again.");
    }
  }
  const saved = matching(pattern),
    lineReadings = readings[lineKey] ?? null;
  const activeMode: Mode = mode;
  const songVersions = versions.filter((v) => v.songId === song.id);
  return (
    <>
      <header className="topbar">
        <div className="bar-inner">
          <div className="brand">
            <img src={import.meta.env.BASE_URL + "sculpt.svg"} alt="" />
            <strong>Sculpt</strong>
            <i />
            <span>Writing Lyrics</span>
          </div>
          <nav aria-label="Workspace">
            <button
              className={page === "studio" ? "selected" : ""}
              disabled={locked}
              onClick={() => changePage("studio")}
            >
              <Icon name="studio" />
              Studio
            </button>
            <button
              className={page === "compare" ? "selected" : ""}
              disabled={locked}
              onClick={() => changePage("compare")}
            >
              <Icon name="layers" />
              Compare
              {songVersions.length > 0 && <b>{songVersions.length}</b>}
            </button>
            <button
              className={page === "sheet" ? "selected" : ""}
              disabled={locked}
              onClick={() => changePage("sheet")}
            >
              <Icon name="list" />
              Sheet
            </button>
          </nav>
          <div className="local">
            <i /> Local session
          </div>
        </div>
      </header>
      <main>
        <div className="page-heading">
          <div>
            <div className="crumb">
              <Icon name="folder" size={15} /> Workspace <span>/</span>{" "}
              {song.title}
            </div>
            <h1>
              {page === "studio"
                ? "Song studio"
                : page === "compare"
                  ? "Performance library"
                  : "Hand-off to the singer"}
            </h1>
          </div>
          <div className="project-meta">
            <Icon name="music" size={15} />
            {song.lines.length} lines <span>·</span>{" "}
            {song.hasMelody ? `${song.lines.length * 2} bars` : "Lyrics only"}
          </div>
        </div>
        {storageError && (
          <p className="error" role="alert">
            {storageError}
          </p>
        )}
        <div className="studio-layout" hidden={page !== "studio"}>
          <aside className="sidebar">
            <section className="song-card panel">
              {song.id === LOW_TIDE ? (
                <div
                  className="cover"
                  role="img"
                  aria-label="Illustrated tidal inlet at sunset"
                >
                  <span>LOW TIDE</span>
                </div>
              ) : (
                <div className="cover generic" aria-hidden="true">
                  <span>{song.title.toUpperCase()}</span>
                </div>
              )}
              <div className="song-info">
                <div className="song-switch">
                  <label className="eyebrow" htmlFor="song-select">
                    Current song
                  </label>
                  <select
                    id="song-select"
                    value={song.id}
                    disabled={locked}
                    onChange={(e) => switchSong(e.target.value)}
                  >
                    {songs.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
                <h2>{song.title}</h2>
                <div className="vocalist">
                  {song.hasMelody
                    ? "Sample song · with melody"
                    : "Your lyrics · no melody"}
                </div>
                <div className="song-actions">
                  <button
                    className="btn"
                    disabled={locked || !loaded}
                    onClick={() => setUploading(true)}
                  >
                    <Icon name="list" size={15} />
                    New song from lyrics
                  </button>
                  {song.id !== LOW_TIDE && (
                    <button
                      className="text-btn danger"
                      disabled={locked}
                      onClick={removeSong}
                    >
                      Delete song
                    </button>
                  )}
                </div>
              </div>
            </section>
            <section className="panel sheet">
              <div className="sheet-head">
                <h3>
                  <Icon name="list" />
                  Lyric sheet
                </h3>
                <span>{song.lines.length} lines</span>
              </div>
              <div className="sheet-body">
                {song.lines.map((l, i) => (
                  <div key={i}>
                    {(!i || l.section !== song.lines[i - 1].section) && (
                      <div className="section-label">{l.section}</div>
                    )}
                    <button
                      className={"line-pick " + (lineId === i ? "chosen" : "")}
                      disabled={locked}
                      aria-pressed={lineId === i}
                      onClick={() => navigate(i)}
                    >
                      <span>{pad(i + 1)}</span>
                      <b>{l.text}</b>
                    </button>
                  </div>
                ))}
              </div>
            </section>
          </aside>
          <div className="workspace">
            <section className="panel editor">
              <div className="editor-head">
                <div className="line-meta">
                  <span className="pill">{line.section}</span>
                  <span>Line {pad(lineId + 1)}</span>
                  {song.hasMelody && (
                    <>
                      <i /> <span>Bars {bars(lineId)}</span>
                    </>
                  )}
                </div>
                <h2 className="lyric">
                  {line.words.map((w, i) => (
                    <span
                      key={i}
                      className={
                        i === target ? "focused" : ""
                      }
                    >
                      {w}
                      {i < line.words.length - 1 ? " " : ""}
                    </span>
                  ))}
                </h2>
                <div className="editor-tabs" aria-label="Editing mode">
                  {(
                    [
                      ["meaning", "spark", "Choose meaning"],
                      ["sculpt", "sculpt", "Fine-tune stress"],
                    ] as [Mode, "spark" | "sculpt", string][]
                  ).map(([m, icon, label]) => (
                    <button
                      key={m}
                      className={activeMode === m ? "on" : ""}
                      aria-pressed={activeMode === m}
                      disabled={locked}
                      onClick={() => {
                        stop();
                        setMode(m);
                      }}
                    >
                      <Icon name={icon} />
                      {label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="editor-core">
                {activeMode === "meaning" ? (
                  <div inert={locked}>
                    <Intents
                      line={line}
                      result={lineReadings}
                      error={readingsError}
                      retry={() => {
                        setReadingsError("");
                        setReadingsRetry((n) => n + 1);
                      }}
                      target={target}
                      choose={choose}
                      locked={locked}
                    />
                  </div>
                ) : (
                  <>
                    <div className="graph-head">
                      <div className="eyebrow">Emphasis curve</div>
                      <span className="graph-key">
                        <i />
                        Vocal emphasis
                      </span>
                    </div>
                    <div inert={locked}>
                      <Graph
                        line={line}
                        values={pattern.peaks}
                        begin={begin}
                        update={update}
                      />
                    </div>
                    <p className="graph-hint">
                      <Icon name="sliders" size={15} />
                      Drag a point up or down, or use the arrow keys, to set how strong each word is. The strongest word becomes the target for your recording.
                    </p>
                  </>
                )}
              </div>
              <div className="editor-foot">
                <div className="actions">
                  <button
                    className="btn"
                    disabled={locked}
                    onClick={() => play("preview")}
                  >
                    <Icon
                      name={playing === "preview" ? "stop" : "play"}
                      size={14}
                    />
                    {playing === "preview" ? "Stop" : "Preview"}
                  </button>
                  <button
                    className="icon-action"
                    title="Undo"
                    aria-label="Undo"
                    disabled={locked || !history.current[hkey]?.length}
                    onClick={undo}
                  >
                    <Icon name="undo" size={16} />
                    <span>Undo</span>
                  </button>
                  <button
                    className="icon-action"
                    aria-label="Reset"
                    title="Reset"
                    disabled={locked}
                    onClick={reset}
                  >
                    <Icon name="reset" size={16} />
                    <span>Reset</span>
                  </button>
                </div>
                <button
                  className="btn primary"
                  disabled={locked || saving || !loaded}
                  onClick={save}
                >
                  <Icon name={saved ? "check" : "save"} size={15} />
                  {saving ? "Saving…" : saved ? "Sculpt saved" : "Save sculpt"}
                </button>
              </div>
            </section>
            <div className="lower-grid solo">
              {song.lines.map((l, i) => (
                <div hidden={lineId !== i} key={song.id + ":" + i}>
                  <Recorder
                    pattern={patterns[i]}
                    words={l.words}
                    readings={readings[song.id + ":" + i]?.readings}
                    locked={setLocked}
                    stopSound={stop}
                    onSave={saveTake}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
        {page === "compare" && (
          <Compare
            song={song}
            versions={versions}
            takes={takes}
            lineId={lineId}
            selectLine={navigate}
            goBack={() => changePage("studio")}
            playing={playing}
            play={(tag, v) => play(tag, v.lineId, v)}
            picked={new Set(Object.values(sheet.picks))}
            pickForSheet={pickForSheet}
          />
        )}
        {page === "sheet" && (
          <Sheet
            song={song}
            rows={song.lines.map((_, i) =>
              sheetLine(
                song,
                i,
                sheet,
                takes,
                versions,
                patterns[i],
                readingsFor(i),
              ),
            )}
            mood={sheet.mood}
            setMood={(mood) => updateSheet((s) => ({ ...s, mood }))}
            goToLine={(i) => {
              navigate(i);
              setMode("meaning");
              setPage("studio");
            }}
            unpick={(i) =>
              updateSheet((s) => {
                const picks = { ...s.picks };
                delete picks[i];
                return { ...s, picks };
              })
            }
          />
        )}
      </main>
      {uploading && (
        <Upload onCreate={createSong} onClose={() => setUploading(false)} />
      )}
      <div className={"toast " + (notice ? "show" : "")} role="status">
        {notice}
      </div>
    </>
  );
}

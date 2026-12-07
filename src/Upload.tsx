import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icons";
import { splitLyrics, toLines, LONG_LINE } from "./lyrics";
import { neutralPeaks } from "./readings";
import type { Song } from "./data";

const pad = (n: number) => String(n).padStart(2, "0");

export function Upload({
  onCreate,
  onClose,
}: {
  onCreate: (song: Song) => Promise<void>;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(""),
    [text, setText] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const dialog = useRef<HTMLDivElement>(null),
    titleInput = useRef<HTMLInputElement>(null);
  const split = useMemo(() => splitLyrics(text), [text]);
  const long = split.filter((l) => l.words.length > LONG_LINE).length;
  useEffect(() => {
    titleInput.current?.focus();
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) onClose();
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [busy, onClose]);
  async function readFile(file: File) {
    setError("");
    if (file.size > 100_000)
      return setError("That file is too large for a lyric sheet (100 KB max).");
    try {
      const content = await file.text();
      setText(content);
      if (!title.trim()) setTitle(file.name.replace(/\.[^.]+$/, ""));
    } catch {
      setError("Could not read that file. Save it as plain text (.txt).");
    }
  }
  async function create() {
    if (!title.trim() || !split.length) return;
    setBusy(true);
    setError("");
    try {
      await onCreate({
        id: crypto.randomUUID(),
        title: title.trim().slice(0, 80),
        lines: toLines(split, neutralPeaks),
        hasMelody: false,
        created: Date.now(),
      });
    } catch {
      setError("Could not save the song. Check browser storage and try again.");
      setBusy(false);
    }
  }
  return (
    <div
      className="overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div
        ref={dialog}
        className="panel upload"
        role="dialog"
        aria-modal="true"
        aria-labelledby="upload-title"
      >
        <div className="upload-head">
          <div>
            <div className="eyebrow">New song</div>
            <h2 id="upload-title">Add your lyrics</h2>
          </div>
          <button
            className="icon-action"
            aria-label="Close"
            onClick={onClose}
            disabled={busy}
          >
            <Icon name="close" />
          </button>
        </div>
        <div className="upload-body">
          <div className="upload-form">
            <label className="field">
              Song title
              <input
                ref={titleInput}
                value={title}
                maxLength={80}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Paper Boats"
              />
            </label>
            <label className="field grow">
              Lyrics
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={
                  "Paste the whole song.\nEach sentence (ending in . ! or ?) or each new line becomes one line to work on.\nLeave a blank line between sections, e.g. [Chorus]."
                }
              />
            </label>
            <div className="upload-file">
              <label className="btn">
                <Icon name="folder" size={15} />
                Choose .txt file
                <input
                  type="file"
                  accept=".txt,text/plain"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void readFile(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <small>Plain text only. Lyrics stay in this browser.</small>
            </div>
          </div>
          <div className="upload-preview" aria-live="polite">
            <div className="sheet-head">
              <h3>
                <Icon name="list" />
                Lines found
              </h3>
              <span>{split.length}</span>
            </div>
            {split.length ? (
              <ol>
                {split.map((l, i) => (
                  <li key={i}>
                    {(!i || l.section !== split[i - 1].section) && (
                      <div className="section-label">{l.section}</div>
                    )}
                    <span
                      className={
                        "preview-line " +
                        (l.words.length > LONG_LINE ? "long" : "")
                      }
                    >
                      <span>{pad(i + 1)}</span>
                      {l.text}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">
                Lines appear here as you paste. Sentences split at a full stop,
                question mark, exclamation mark or line break. “…” does not
                split a line.
              </p>
            )}
            {long > 0 && (
              <p className="warn-text">
                {long} line{long > 1 ? "s are" : " is"} longer than {LONG_LINE}{" "}
                words. Consider splitting {long > 1 ? "them" : "it"} so each
                line has one clear stress.
              </p>
            )}
          </div>
        </div>
        {error && (
          <p className="error upload-error" role="alert">
            {error}
          </p>
        )}
        <div className="editor-foot">
          <button className="text-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          {!busy && (!title.trim() || !split.length) && (
            <span className="upload-hint">
              {!split.length && !title.trim()
                ? "Add a title and lyrics to continue."
                : !split.length
                  ? "Add lyrics to continue."
                  : "Add a song title to continue."}
            </span>
          )}
          <button
            className="btn primary"
            disabled={busy || !title.trim() || !split.length}
            onClick={create}
          >
            <Icon name="check" size={15} />
            {busy
              ? "Creating…"
              : `Create song${split.length ? ` · ${split.length} lines` : ""}`}
          </button>
        </div>
      </div>
    </div>
  );
}

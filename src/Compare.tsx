import { useState } from "react";
import { Icon } from "./Icons";
import { BlobAudio } from "./Recorder";
import { curve } from "./Editors";
import { bars, peakIndex, clean, type Version, type Take, type Song } from "./data";
const verdictLabel = { match: "On target", tie: "Close", miss: "Missed", open: "Checked" };
export function Compare({
  song,
  versions,
  takes,
  lineId,
  selectLine,
  goBack,
  play,
  playing,
  picked,
  pickForSheet,
}: {
  song: Song;
  versions: Version[];
  takes: Take[];
  lineId: number;
  selectLine: (i: number) => void;
  goBack: () => void;
  play: (tag: string, v: Version) => void;
  playing: string;
  picked: Set<string>;
  pickForSheet: (t: Take) => void;
}) {
  const lines = song.lines;
  const choices = versions.filter(
    (v) => v.songId === song.id && v.lineId === lineId,
  );
  const [a, setA] = useState(""),
    [b, setB] = useState("");
  const left = choices.find((v) => v.id === a) || choices[0];
  const right =
    choices.find((v) => v.id === b && v.id !== left?.id) ||
    choices.filter((v) => v.id !== left?.id).at(-1);
  const line = lines[lineId];
  return (
    <section className="compare-view">
      <div className="compare-head">
        <div>
          <div className="eyebrow">Performance comparison</div>
          <h2>Compare sculpts</h2>
        </div>
        <label>
          Lyric line
          <select value={lineId} onChange={(e) => selectLine(+e.target.value)}>
            {lines.map((l, i) => (
              <option key={i} value={i}>
                {i + 1}. {l.text}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="muted">
        {song.title} · {line.section}
        {song.hasMelody && <> · Bars {bars(lineId)}</>}
      </p>
      <h2 className="comparison-line">“{line.text}”</h2>
      {choices.length < 2 && (
        <div className="empty panel">
          <Icon name="layers" />
          <div>
            <h3>
              {choices.length
                ? "Save a second sculpt"
                : "Save two readings of this line"}
            </h3>
            <p>
              Change a word’s emphasis in the studio and save a sculpt to
              compare your choices.
            </p>
          </div>
          <button className="btn" onClick={goBack}>
            Open studio
          </button>
        </div>
      )}
      <div className="comparison-grid">
        {[left, right].map((v, k) => {
          if (!v) return null;
          const current = peakIndex(v.peaks);
          const linked = takes.filter((t) => t.versionId === v.id);
          return (
            <article className={"panel version v" + k} key={k}>
              <div className="version-head">
                <span className="eyebrow">Reading {k ? "B" : "A"}</span>
                <select
                  aria-label={"Reading " + (k ? "B" : "A")}
                  value={v.id}
                  onChange={(e) => {
                    if (k) setB(e.target.value);
                    else setA(e.target.value);
                  }}
                >
                  {choices
                    .filter((x) => !k || x.id !== left?.id)
                    .map((x) => (
                      <option key={x.id} value={x.id}>
                        {x.name}
                      </option>
                    ))}
                </select>
              </div>
              <h3>Emphasis on “{clean(line.words[current])}”</h3>
              <svg
                className="mini-graph"
                viewBox="0 0 300 70"
                aria-label="Saved emphasis pattern"
              >
                <path
                  d={curve(v.peaks, 300, 63).path + " L300 63H0Z"}
                  fill="currentColor"
                  opacity=".12"
                />
                <path
                  d={curve(v.peaks, 300, 63).path}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.5"
                />
              </svg>
              <button className="btn" onClick={() => play(v.id, v)}>
                <Icon name={playing === v.id ? "stop" : "play"} size={14} />
                {playing === v.id ? "Stop preview" : "Hear this sculpt"}
              </button>
              <div className="saved-takes">
                <h4>
                  Vocal takes <span>{linked.length}</span>
                </h4>
                {linked.length ? (
                  linked.map((t, i) => (
                    <label key={t.id}>
                      <span className="take-row">
                        Take {i + 1}
                        {t.analysis ? (
                          <span className={"verdict-chip " + t.analysis.verdict}>
                            {verdictLabel[t.analysis.verdict]} · strongest “
                            {clean(line.words[t.analysis.top])}”
                          </span>
                        ) : (
                          <span className="verdict-chip">Not checked</span>
                        )}
                        {picked.has(t.id) ? (
                          <span className="in-sheet">
                            <Icon name="check" size={13} /> In sheet
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="text-btn sheet-pick"
                            onClick={(e) => {
                              e.preventDefault();
                              pickForSheet({ ...t, lineId: t.lineId ?? lineId });
                            }}
                          >
                            Use in sheet
                          </button>
                        )}
                      </span>
                      <BlobAudio
                        blob={t.blob}
                        label={v.name + " take " + (i + 1)}
                      />
                    </label>
                  ))
                ) : (
                  <small>No take saved for this sculpt.</small>
                )}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

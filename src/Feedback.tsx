import { useId } from "react";
import { Icon } from "./Icons";
import { curve } from "./Editors";
import { clean, type Analysis, type Reading } from "./data";

const q = (w: string) => `“${clean(w)}”`;

export function meaningOf(
  readings: Reading[] | null | undefined,
  words: string[],
  index: number,
) {
  return (
    readings?.find((r) => r.index === index)?.meaning ??
    `It sounds as if ${q(words[index])} is the point of the line.`
  );
}

/** One sentence on what to change, from the measured differences. */
export function advice(a: Analysis, words: string[]) {
  const { top, second, target } = a;
  const louder = (x: number, y: number) =>
    Math.round((a.loudness[x] - a.loudness[y]) * 10) / 10;
  const longer = (x: number, y: number) =>
    a.durations[y] > 0
      ? Math.round((a.durations[x] / a.durations[y] - 1) * 100)
      : 0;
  const describe = (x: number, y: number) => {
    const parts: string[] = [];
    const db = louder(x, y),
      pct = longer(x, y);
    if (db >= 0.5) parts.push(`${db} dB louder`);
    if (pct >= 10) parts.push(`${pct}% longer`);
    return parts.length ? parts.join(" and ") : "slightly stronger overall";
  };
  if (target === null)
    return `${q(words[top])} stood out most (${describe(top, second)} than ${q(words[second])}). Choose a meaning to check the take against it.`;
  if (a.verdict === "match")
    return `${q(words[target])} came through clearly: ${describe(target, second)} than the next strongest word, ${q(words[second])}.`;
  const rival = top === target ? second : top;
  if (a.verdict === "tie")
    return `${q(words[target])} and ${q(words[rival])} came out almost level. Give ${q(words[target])} a little more volume or length, and keep ${q(words[rival])} lighter.`;
  return `${q(words[top])} was ${describe(top, target)} than ${q(words[target])}. Lean into ${q(words[target])} — louder, a touch longer — and let ${q(words[top])} fall back.`;
}

const titles = {
  match: "On target",
  tie: "Too close to call",
  miss: "The stress moved",
  open: "Where your stress landed",
};

export function Feedback({
  analysis: a,
  words,
  readings,
  targetPeaks,
}: {
  analysis: Analysis;
  words: string[];
  readings: Reading[] | null | undefined;
  targetPeaks: number[];
}) {
  const uid = useId().replace(/:/g, "");
  const heard =
    a.verdict === "tie" && a.target !== null
      ? null
      : meaningOf(readings, words, a.top);
  const target = curve(targetPeaks, 300, 70, 0),
    measured = curve(a.measured, 300, 70, 0);
  return (
    <div className={"feedback " + a.verdict}>
      <div className="verdict">
        <span className="badge" aria-hidden="true">
          {a.verdict === "match" ? "✓" : a.verdict === "miss" ? "✕" : "≈"}
        </span>
        <div>
          <strong>{titles[a.verdict]}</strong>
          <span>
            {a.target !== null && <>Aimed at {q(words[a.target])} · </>}
            Strongest: {q(words[a.top])}
          </span>
        </div>
      </div>
      <div className="heard">
        <div className="eyebrow">Listeners will likely hear</div>
        <p>
          {heard ?? (
            <>
              Either reading: {meaningOf(readings, words, a.top)} Or:{" "}
              {meaningOf(readings, words, a.second)}
            </>
          )}
        </p>
      </div>
      <p className="advice">{advice(a, words)}</p>
      {a.trim && (a.trim.before >= 0.1 || a.trim.after >= 0.1) && (
        <p className="trim-note">
          <Icon name="fit" size={14} />
          Trimmed to the lyric: cut{" "}
          {[
            a.trim.before >= 0.1 && `${a.trim.before.toFixed(1)} s before`,
            a.trim.after >= 0.1 && `${a.trim.after.toFixed(1)} s after`,
          ]
            .filter(Boolean)
            .join(" and ")}
          . The saved take is this clip.
        </p>
      )}
      <figure className="compare-curves">
        <svg
          viewBox="0 0 300 78"
          preserveAspectRatio="none"
          role="img"
          aria-labelledby={uid}
        >
          <title id={uid}>
            Target stress versus your measured stress for each word
          </title>
          <path className="target-curve" d={target.path} />
          <path className="measured-fill" d={measured.path + " L300 70H0Z"} />
          <path className="measured-curve" d={measured.path} />
          {measured.points.map((p, i) => (
            <circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={i === a.top ? 3.2 : 2}
              className={i === a.top ? "top" : ""}
            />
          ))}
        </svg>
        <div
          className="curve-words"
          style={{ gridTemplateColumns: `repeat(${words.length},1fr)` }}
        >
          {words.map((w, i) => (
            <span
              key={i}
              className={
                (i === a.top ? "top " : "") + (i === a.target ? "aim" : "")
              }
              title={`${clean(w)}: ${a.loudness[i]} dB peak level, ${a.durations[i]} s voiced${a.pitch[i] !== null ? "" : ", no clear pitch"}`}
            >
              {clean(w)}
            </span>
          ))}
        </div>
        <figcaption>
          <span className="key target">Target</span>
          <span className="key measured">Your take</span>
          Measured from loudness, length and pitch.
        </figcaption>
      </figure>
    </div>
  );
}

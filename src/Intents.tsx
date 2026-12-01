import { Icon } from "./Icons";
import { typeLabels } from "./readingText";
import { clean, type Line } from "./data";
import type { ReadingResult } from "./readings";

/** Step 1: choose what the line should mean. Each card puts the stress on one word. */
export function Intents({
  line,
  result,
  error,
  retry,
  target,
  choose,
  locked,
}: {
  line: Line;
  result: ReadingResult | null;
  error: string;
  retry: () => void;
  target: number | null;
  choose: (index: number) => void;
  locked: boolean;
}) {
  const custom =
    target !== null && result && !result.readings.some((r) => r.index === target);
  return (
    <div className="intents">
      <div className="graph-head">
        <div className="eyebrow">What should listeners hear?</div>
        {result && (
          <span className="graph-key">
            <span className="source">{result.source}</span>
            {result.ms > 0 && (
              <span className="ms">
                <Icon name="clock" size={13} />
                {result.ms} ms
              </span>
            )}
          </span>
        )}
      </div>
      {error ? (
        <div className="intent-status">
          <p className="error">{error}</p>
          <button className="text-btn" onClick={retry}>
            Retry
          </button>
        </div>
      ) : !result ? (
        <div className="intent-grid" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="intent-card skeleton" />
          ))}
        </div>
      ) : (
        <div className="intent-grid" role="radiogroup" aria-label="Meaning">
          {result.readings.map((r) => {
            const on = target === r.index;
            return (
              <button
                key={r.index}
                role="radio"
                aria-checked={on}
                className={"intent-card " + (on ? "on" : "")}
                disabled={locked}
                onClick={() => choose(r.index)}
              >
                <span className="intent-top">
                  <b>{clean(r.word)}</b>
                  <span className="type">{typeLabels[r.type]}</span>
                  {on && (
                    <span className="tick" aria-hidden="true">
                      <Icon name="check" size={14} />
                    </span>
                  )}
                </span>
                <span className="intent-line" aria-hidden="true">
                  {line.words.map((w, i) => (
                    <span key={i} className={i === r.index ? "hit" : ""}>
                      {w}{" "}
                    </span>
                  ))}
                </span>
                <span className="meaning">{r.meaning}</span>
                {on && (
                  <span className="coach">
                    <span>
                      <strong>How:</strong> {r.tip}
                    </span>
                    <span>
                      <strong>Avoid:</strong> {r.avoid}
                    </span>
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}
      <p className="graph-hint">
        <Icon name="spark" size={15} />
        {custom
          ? `Custom curve: the stress is on “${clean(line.words[target!])}”. Pick a card to start from a suggested meaning.`
          : target === null
            ? "Pick the meaning you want. The stress curve, preview and recording check will follow it."
            : "Preview to hear the stress, then record yourself in Vocal takes. Fine-tune the curve if you want something in between."}
      </p>
    </div>
  );
}

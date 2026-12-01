import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "./Icons";
import { overview, type Decoded } from "./analysis";

/**
 * Step 2 of checking a take: play it back and tap Space (or the Tap button)
 * as each word begins. Taps are snapped to real onsets during analysis.
 */
export function TapMarker({
  blob,
  decoded,
  words,
  onDone,
  onCancel,
}: {
  blob: Blob;
  decoded: Decoded;
  words: string[];
  onDone: (taps: number[]) => void;
  onCancel: () => void;
}) {
  const [taps, setTaps] = useState<number[]>([]),
    [running, setRunning] = useState(false),
    [slow, setSlow] = useState(false),
    [ended, setEnded] = useState(false),
    [now, setNow] = useState(0);
  const audio = useRef<HTMLAudioElement>(null),
    tapsRef = useRef<number[]>([]),
    runningRef = useRef(false);
  const [url, setUrl] = useState("");
  useEffect(() => {
    const u = URL.createObjectURL(blob);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);
  const bars = useMemo(() => overview(decoded, 120), [decoded]);
  useEffect(() => {
    if (!running) return;
    let frame = 0;
    const tick = () => {
      setNow(audio.current?.currentTime ?? 0);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [running]);
  function sync(next: number[]) {
    tapsRef.current = next;
    setTaps(next);
  }
  function stop() {
    runningRef.current = false;
    setRunning(false);
    audio.current?.pause();
  }
  async function start() {
    const a = audio.current;
    if (!a) return;
    window.dispatchEvent(new Event("stop-guide"));
    sync([]);
    setEnded(false);
    a.currentTime = 0;
    a.playbackRate = slow ? 0.7 : 1;
    try {
      await a.play();
      runningRef.current = true;
      setRunning(true);
    } catch {
      setEnded(true);
    }
  }
  function tap() {
    const a = audio.current;
    if (!runningRef.current || !a) return;
    const next = [...tapsRef.current, a.currentTime];
    sync(next);
    if (next.length >= words.length) {
      stop();
      onDone(next);
    }
  }
  function undo() {
    if (tapsRef.current.length) sync(tapsRef.current.slice(0, -1));
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (!runningRef.current || e.repeat) return;
      if (e.code === "Space") {
        e.preventDefault();
        tap();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        undo();
      }
    };
    // Capture so Space never also "clicks" a focused button.
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  });
  useEffect(() => () => audio.current?.pause(), []);
  const current = taps.length;
  const d = decoded.duration || 1;
  return (
    <div className="tapper">
      <audio
        ref={audio}
        src={url || undefined}
        preload="auto"
        onEnded={() => {
          if (runningRef.current) {
            stop();
            setEnded(true);
          }
        }}
      />
      <p>
        {running
          ? "Tap Space as each highlighted word begins."
          : "Play your take back and tap Space each time a word begins. Close is fine: the app snaps each tap to the start of the sound."}
      </p>
      <div className="tap-words" aria-live="polite">
        {words.map((w, i) => (
          <span
            key={i}
            className={
              i < current ? "done" : i === current && running ? "now" : ""
            }
          >
            {w}
            {i < current && <small>{taps[i].toFixed(2)}s</small>}
          </span>
        ))}
      </div>
      <svg
        className="tap-wave"
        viewBox="0 0 120 40"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        {bars.map((v, i) => (
          <rect key={i} x={i + 0.15} width="0.7" y={20 - v * 18} height={Math.max(0.6, v * 36)} />
        ))}
        {taps.map((t, i) => (
          <line key={i} className="tap-mark" x1={(t / d) * 120} x2={(t / d) * 120} y1="0" y2="40" />
        ))}
        {running && (
          <line className="playhead" x1={(now / d) * 120} x2={(now / d) * 120} y1="0" y2="40" />
        )}
      </svg>
      {ended && (
        <p className="warn-text" role="alert">
          Playback ended before every word was marked ({current} of{" "}
          {words.length}). Start again — try slow playback if it helps.
        </p>
      )}
      <div className="actions">
        {running ? (
          <>
            <button
              className="btn primary tap-btn"
              onPointerDown={(e) => {
                e.preventDefault();
                tap();
              }}
              onKeyDown={(e) => e.key === "Enter" && tap()}
            >
              Tap · {words[current] ?? ""}
            </button>
            <button className="icon-action" onClick={undo} disabled={!current}>
              <Icon name="undo" size={16} />
              <span>Undo tap</span>
            </button>
            <button className="text-btn" onClick={start}>
              <Icon name="reset" size={15} /> Start again
            </button>
          </>
        ) : (
          <>
            <button className="btn primary" onClick={start} disabled={!url}>
              <Icon name="play" size={14} />
              {ended || current ? "Start marking again" : "Start marking"}
            </button>
            <label className="check">
              <input
                type="checkbox"
                checked={slow}
                onChange={(e) => setSlow(e.target.checked)}
              />
              Slow playback
            </label>
            <button className="text-btn" onClick={onCancel}>
              Back
            </button>
          </>
        )}
      </div>
    </div>
  );
}

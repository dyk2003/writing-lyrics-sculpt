import { useState, useEffect, useRef } from "react";
import { Icon } from "./Icons";
import { targetIndex, clean, type Analysis, type Pattern, type Reading } from "./data";
import {
  analyse,
  decode,
  encodeWav,
  trimTake,
  TooQuietError,
  type Decoded,
} from "./analysis";
import { TapMarker } from "./TapMarker";
import { Feedback } from "./Feedback";
export function BlobAudio({ blob, label }: { blob: Blob; label: string }) {
  const [url, setUrl] = useState("");
  useEffect(() => {
    const src = URL.createObjectURL(blob);
    setUrl(src);
    return () => URL.revokeObjectURL(src);
  }, [blob]);
  return (
    <audio
      aria-label={label}
      controls
      preload="metadata"
      src={url || undefined}
      onPlay={(e) => {
        document.querySelectorAll("audio").forEach((a) => {
          if (a !== e.currentTarget) a.pause();
        });
        window.dispatchEvent(new Event("stop-guide"));
      }}
    />
  );
}
export function Recorder({
  pattern,
  words,
  readings,
  onSave,
  locked,
  stopSound,
}: {
  pattern: Pattern;
  words: string[];
  readings: Reading[] | null | undefined;
  onSave: (blob: Blob, pattern: Pattern, analysis?: Analysis) => Promise<void>;
  locked: (value: boolean) => void;
  stopSound: () => void;
}) {
  const [state, setState] = useState<
    | "idle"
    | "request"
    | "recording"
    | "review"
    | "marking"
    | "analyzed"
    | "saving"
  >("idle");
  const [decoded, setDecoded] = useState<Decoded | null>(null),
    [analysis, setAnalysis] = useState<Analysis | null>(null),
    // The take trimmed to the lyric, from the user's word marks.
    [clip, setClip] = useState<Blob | null>(null);
  const [error, setError] = useState(""),
    [blob, setBlob] = useState<Blob | null>(null),
    [seconds, setSeconds] = useState(0);
  const rec = useRef<MediaRecorder | null>(null),
    stream = useRef<MediaStream | null>(null),
    mounted = useRef(true),
    snapshot = useRef(pattern);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (rec.current?.state === "recording") rec.current.stop();
      stream.current?.getTracks().forEach((t) => t.stop());
    };
  }, []);
  useEffect(() => {
    if (state !== "recording") return;
    const start = Date.now();
    const t = setInterval(
      () => setSeconds(Math.floor((Date.now() - start) / 1000)),
      200,
    );
    return () => clearInterval(t);
  }, [state]);
  async function start() {
    stopSound();
    document.querySelectorAll("audio").forEach((a) => a.pause());
    setError("");
    setState("request");
    locked(true);
    try {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        throw new Error(
          "Use a browser with microphone recording on localhost or HTTPS.",
        );
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!mounted.current) {
        s.getTracks().forEach((t) => t.stop());
        return;
      }
      stream.current = s;
      const recorder = new MediaRecorder(s);
      rec.current = recorder;
      const chunks: BlobPart[] = [];
      const captured = {
        peaks: [...pattern.peaks],
        offsets: [...pattern.offsets],
      };
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      let failed = false;
      recorder.onerror = () => {
        failed = true;
        if (mounted.current)
          setError(
            "Recording was interrupted. Reconnect the microphone and record again.",
          );
      };
      recorder.onstop = () => {
        s.getTracks().forEach((t) => t.stop());
        if (!mounted.current) return;
        locked(false);
        if (failed || !chunks.length) {
          setState(blob ? "review" : "idle");
          setError(
            "No usable audio was captured. Check your microphone and try again.",
          );
          return;
        }
        snapshot.current = captured;
        const recorded = new Blob(chunks, { type: recorder.mimeType });
        setBlob(recorded);
        setAnalysis(null);
        setClip(null);
        setDecoded(null);
        setState("review");
        decode(recorded)
          .then((d) => mounted.current && setDecoded(d))
          .catch(
            () =>
              mounted.current &&
              setError(
                "This recording could not be read for checking. You can still save it, or record again.",
              ),
          );
      };
      recorder.start();
      setSeconds(0);
      setState("recording");
    } catch (e) {
      stream.current?.getTracks().forEach((t) => t.stop());
      if (!mounted.current) return;
      locked(false);
      setState(blob ? "review" : "idle");
      setError(
        e instanceof DOMException
          ? e.name === "NotAllowedError"
            ? "Microphone access was declined. Allow it in site settings and try again."
            : e.name === "NotFoundError"
              ? "No microphone found. Connect one and try again."
              : "Microphone unavailable. Check the device and try again."
          : e instanceof Error
            ? e.message
            : "Unable to record.",
      );
    }
  }
  async function save() {
    if (!blob) return;
    const back = analysis ? "analyzed" : "review";
    setState("saving");
    locked(true);
    try {
      // Checked takes are saved trimmed; unchecked ones as recorded.
      await onSave(
        analysis && clip ? clip : blob,
        snapshot.current,
        analysis ?? undefined,
      );
      setBlob(null);
      setAnalysis(null);
      setClip(null);
      setDecoded(null);
      setState("idle");
    } catch {
      setError("Could not save this take. Check browser storage and retry.");
      setState(back);
    } finally {
      locked(false);
    }
  }
  function check(taps: number[]) {
    if (!decoded) return;
    try {
      const full = analyse(
        decoded,
        taps,
        words,
        targetIndex(snapshot.current.peaks),
      );
      const trimmed = trimTake(decoded, full);
      setClip(encodeWav(trimmed.clip));
      setAnalysis(trimmed.analysis);
      setError("");
      setState("analyzed");
    } catch (e) {
      setError(
        e instanceof TooQuietError
          ? "This take is too quiet to check. Move closer to the microphone and record again."
          : "Could not analyse this take. Mark the words again or record a new take.",
      );
      setState("review");
    }
  }
  const aim = targetIndex(snapshot.current.peaks),
    liveAim = targetIndex(pattern.peaks);
  const busy = state === "saving";
  return (
    <section className="panel recorder">
      <div className="card-title">
        <span className="icon-tile">
          <Icon name="mic" />
        </span>
        <h3>Vocal takes</h3>
        {(state === "idle" || state === "request" || state === "recording") && (
          <span className="aim">
            {liveAim !== null
              ? <>Checking for stress on <b>“{clean(words[liveAim])}”</b></>
              : "No meaning chosen yet"}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="error">
          {error}
        </p>
      )}
      {state === "recording" ? (
        <>
          <p>Sing or speak the line once, then stop.</p>
          <button className="btn recording" onClick={() => rec.current?.stop()}>
            <Icon name="stop" size={14} /> Stop recording ·{" "}
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
          </button>
        </>
      ) : state === "marking" && blob && decoded ? (
        <TapMarker
          blob={blob}
          decoded={decoded}
          words={words}
          onDone={check}
          onCancel={() => setState("review")}
        />
      ) : (state === "analyzed" || (busy && analysis)) && analysis && blob ? (
        <>
          <Feedback
            analysis={analysis}
            words={words}
            readings={readings}
            targetPeaks={snapshot.current.peaks}
          />
          <BlobAudio blob={clip ?? blob} label="Trimmed take" />
          <div className="actions">
            <button className="btn primary" disabled={busy} onClick={save}>
              <Icon name="save" size={14} />
              {busy ? "Saving…" : "Save take"}
            </button>
            <button className="text-btn" disabled={busy} onClick={start}>
              Record again
            </button>
            <button
              className="text-btn"
              disabled={busy}
              onClick={() => setState("marking")}
            >
              Mark words again
            </button>
          </div>
        </>
      ) : (state === "review" || busy) && blob ? (
        <>
          <p>
            Listen back, then mark where each word starts so the app can check
            {aim !== null ? <> whether “{clean(words[aim])}” carries the stress.</> : " where your stress landed."}
          </p>
          <BlobAudio blob={blob} label="Review recorded take" />
          <div className="actions">
            <button
              className="btn primary"
              disabled={busy || !decoded}
              onClick={() => {
                setError("");
                setState("marking");
              }}
            >
              <Icon name="check" size={14} />
              {decoded || error ? "Mark words & check" : "Preparing…"}
            </button>
            <button className="text-btn" onClick={start} disabled={busy}>
              Record again
            </button>
            <button className="text-btn" onClick={save} disabled={busy}>
              {busy ? "Saving…" : "Save unchecked"}
            </button>
          </div>
        </>
      ) : (
        <>
          <p>
            Record yourself performing this line. Afterwards you mark the words
            and the app shows where the stress really landed.
          </p>
          <button
            className="btn record-btn"
            disabled={state === "request"}
            onClick={start}
          >
            <i className="red-dot" />
            {state === "request" ? "Waiting for microphone…" : "Record take"}
          </button>
        </>
      )}
    </section>
  );
}

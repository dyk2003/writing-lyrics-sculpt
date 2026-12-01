// Delivery sheet state: which take demonstrates each line, plus a one-line
// note on the song's overall mood. Small, so it lives in localStorage.
import {
  targetIndex,
  type Pattern,
  type Reading,
  type Song,
  type Take,
  type Version,
} from "./data";

export type SheetState = { picks: Record<number, string>; mood: string };
const key = (songId: string) => "sculpt-sheet:v1:" + songId;

export function loadSheet(songId: string): SheetState {
  try {
    const raw = localStorage.getItem(key(songId));
    if (raw) {
      const s = JSON.parse(raw);
      return { picks: s.picks ?? {}, mood: s.mood ?? "" };
    }
  } catch {
    /* storage unavailable */
  }
  return { picks: {}, mood: "" };
}
export function saveSheet(songId: string, s: SheetState) {
  try {
    localStorage.setItem(key(songId), JSON.stringify(s));
  } catch {
    /* storage unavailable */
  }
}

export type SheetLine = {
  lineId: number;
  take: Take | null;
  /** "chosen" by the writer, or "suggested": the latest on-target take. */
  how: "chosen" | "suggested" | null;
  target: number | null;
  reading: Reading | null;
};

/** What the sheet shows for one line. */
export function sheetLine(
  song: Song,
  lineId: number,
  state: SheetState,
  takes: Take[],
  versions: Version[],
  draft: Pattern | undefined,
  readings: Reading[],
): SheetLine {
  const ofLine = (t: Take) => {
    const v = versions.find((x) => x.id === t.versionId);
    return v?.songId === song.id && v.lineId === lineId;
  };
  const chosen = takes.find((t) => t.id === state.picks[lineId] && ofLine(t));
  const suggested = chosen
    ? undefined
    : takes.filter((t) => ofLine(t) && t.analysis?.verdict === "match").at(-1);
  const take = chosen ?? suggested ?? null;
  const version = take
    ? versions.find((v) => v.id === take.versionId)
    : undefined;
  const target =
    take?.analysis?.target ??
    (version ? targetIndex(version.peaks) : null) ??
    (draft ? targetIndex(draft.peaks) : null);
  return {
    lineId,
    take,
    how: chosen ? "chosen" : suggested ? "suggested" : null,
    target,
    reading:
      target === null ? null : (readings.find((r) => r.index === target) ?? null),
  };
}

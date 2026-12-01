const paths = {
  studio: "M3 12h3l3-8 5 16 3-9h4",
  compare: "M4 4h6v16H4z M14 4h6v16h-6z",
  music: "M9 17V6l11-2v11 M9 17c0 3-6 4-6 1s6-4 6-1 M20 15c0 3-6 4-6 1s6-4 6-1",
  mic: "M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0z M5 11v1a7 7 0 0 0 14 0v-1 M12 19v3 M9 22h6",
  wave: "M3 10v4m4-9v14m5-17v20m5-16v12m4-8v4",
  fit: "M4 6h6v4H4z M10 14h9v4h-9z M15 4v5 M5 14v6",
  sculpt:
    "M3 17c3 0 3-10 7-10s4 11 7 11 3-6 4-6 M12 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0",
  play: "m8 5 11 7-11 7z",
  stop: "M6 6h12v12H6z",
  undo: "M4 10h9c4 0 7 2 7 6s-3 5-6 5 M4 10l5-5 M4 10l5 5",
  reset: "M3 10a9 9 0 1 1 1 8 M3 4v6h6",
  save: "M6 3h12v18l-6-4-6 4z",
  spark:
    "m11 3 2.2 6.3L19 12l-5.8 2.5L11 21l-2.3-6.5L3 12l5.7-2.7z M19 2v5m-2.5-2.5h5",
  close: "M6 6l12 12M18 6 6 18",
  layers: "m3 8 9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  chevron: "m9 5 7 7-7 7",
  check: "m4 12 5 5 11-11",
  sound: "M3 10h4l5-4v12l-5-4H3z M16 8q4 4 0 8m3-11q7 7 0 14",
  headphones:
    "M3 15v-3a9 9 0 0 1 18 0v3 M3 13h4v8H4q-1 0-1-2z M21 13h-4v8h3q1 0 1-2z",
  tempo: "m6 20 4-16h3l5 16z M12 15l7-10 M9 17h6",
  list: "M8 6h13M8 12h13M8 18h13M3 6h1m-1 6h1m-1 6h1",
  sliders: "M5 3v4m0 4v10m7-18v9m0 4v5m7-18v2m0 4v12 M2 8h6m1 5h6m1-7h6",
  clock: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0 M12 6v6l4 2",
  folder: "M3 7V5h6l2 2h10v12H3z",
  record: "M18 12a6 6 0 1 1-12 0 6 6 0 0 1 12 0",
};
export type IconName = keyof typeof paths;
export const iconNames = Object.keys(paths) as IconName[];
export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={["play", "stop", "record"].includes(name) ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[name]} />
    </svg>
  );
}

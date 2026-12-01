import { useId, useRef } from "react";
import { peakIndex, type Line } from "./data";
export type EditProps = {
  line: Line;
  values: number[];
  begin: () => void;
  update: (index: number, value: number) => void;
};
const clamp = (n: number, min: number, max: number) =>
  Math.min(max, Math.max(min, n));
export function curve(
  values: number[],
  width: number,
  height: number,
  margin = 0,
) {
  const gap = (width - 2 * margin) / values.length;
  const points = values.map((v, i) => ({
    x: margin + gap * (i + 0.5),
    y: height - (v / 100) * (height - 10),
  }));
  let path = `M ${margin} ${height}`;
  points.forEach(({ x, y }, i) => {
    const px = i ? points[i - 1].x : margin,
      py = i ? points[i - 1].y : height;
    const mid = (px + x) / 2;
    path += ` C ${mid} ${py}, ${mid} ${y}, ${x} ${y}`;
  });
  const last = points[points.length - 1],
    end = width - margin;
  path += ` C ${last.x + gap * 0.28} ${last.y}, ${end - gap * 0.22} ${height}, ${end} ${height}`;
  return { points, path };
}
export function Graph({ line, values, begin, update }: EditProps) {
  const svg = useRef<SVGSVGElement>(null),
    drag = useRef<number | null>(null),
    uid = useId().replace(/:/g, "");
  const width = 720,
    height = 141;
  const { points, path } = curve(values, width, height);
  const top = peakIndex(values);
  function move(e: React.PointerEvent) {
    if (drag.current === null || !svg.current) return;
    const r = svg.current.getBoundingClientRect();
    const y = ((e.clientY - r.top) / r.height) * 162 - 8;
    update(
      drag.current,
      clamp(Math.round(((height - y) / (height - 10)) * 100), 0, 100),
    );
  }
  return (
    <div className="graph-scroll">
      <div
        className="plot-wrap"
        style={{ minWidth: line.words.length * 55 + 54 }}
      >
        <div className="scale">
          <span>Strong</span>
          <span>Soft</span>
        </div>
        <div className="plot-body">
          <svg
            ref={svg}
            className="graph"
            viewBox="0 0 720 162"
            preserveAspectRatio="none"
            aria-label="Word emphasis curve"
            onPointerMove={move}
            onPointerUp={() => (drag.current = null)}
            onPointerCancel={() => (drag.current = null)}
          >
            <defs>
              <linearGradient id={uid} x1="0" y1="0" x2="0" y2="1">
                <stop stopColor="#6ac5b1" stopOpacity=".55" />
                <stop offset="1" stopColor="#d5eee5" stopOpacity=".45" />
              </linearGradient>
            </defs>
            <g transform="translate(0 8)">
              {[10, 43, 76, 109, 141].map((y) => (
                <line
                  key={y}
                  x1="0"
                  x2={width}
                  y1={y}
                  y2={y}
                  className="grid"
                />
              ))}
              {points.map(({ x }, i) => (
                <line
                  key={i}
                  x1={x}
                  x2={x}
                  y1="9"
                  y2={height}
                  className="vgrid"
                />
              ))}
              <path
                d={path + ` L ${width} ${height} H 0 Z`}
                fill={`url(#${uid})`}
              />
              <path d={path} className="curve" />
              {points.map(({ x, y }, i) => (
                <g
                  key={i}
                  className={"point " + (i === top ? "highest" : "")}
                  tabIndex={0}
                  role="slider"
                  aria-label={"Emphasis on " + line.words[i]}
                  aria-valuenow={values[i]}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-orientation="vertical"
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.currentTarget.focus();
                    e.currentTarget.setPointerCapture(e.pointerId);
                    drag.current = i;
                    begin();
                  }}
                  onKeyDown={(e) => {
                    let v = values[i];
                    if (e.key === "ArrowUp") v += 5;
                    else if (e.key === "ArrowDown") v -= 5;
                    else if (e.key === "Home") v = 0;
                    else if (e.key === "End") v = 100;
                    else return;
                    e.preventDefault();
                    begin();
                    update(i, clamp(v, 0, 100));
                  }}
                >
                  <ellipse cx={x} cy={y} rx="16" ry="15" fill="transparent" />
                  <circle className="halo" cx={x} cy={y} r="11" />
                  <circle className="handle" cx={x} cy={y} r="5.5">
                    <title>
                      {line.words[i]} · {values[i]}%
                    </title>
                  </circle>
                </g>
              ))}
            </g>
          </svg>
          <div
            className="word-labels"
            style={{ gridTemplateColumns: `repeat(${values.length},1fr)` }}
          >
            {line.words.map((w, i) => (
              <span key={i} className={i === top ? "accented" : ""}>
                <b>{w}</b>
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

import { useState } from "react";
import { Download } from "lucide-react";
import {
  type Sample,
  type Stats,
  modes,
  patterns,
  type Pattern,
} from "../../sim/model";
import { strategyLabel, csv, fmt, save } from "./data";
const metrics: Record<keyof Stats, string> = {
  falseSafe: "False safe sites per run",
  awareness: "On-time leak awareness (%)",
  direct: "Direct within 5 s (%)",
  inferred: "Inferred within 5 s (%)",
  coverage: "Watched sites (%)",
  precision: "Inference precision (%)",
  recall: "Inference recall on indirect cases (%)",
  falseAlarms: "False alarms per run",
  recovery: "Recovery among repaired paths (s)",
  bytes: "Control bytes",
  tx: "Transmit attempts · energy proxy",
  missed: "Missed leaks per run",
};
const colors = ["#d499ff", "#ffb276", "#6baaff", "#68f2cd"];
const steps = [0, 10, 20, 30, 40, 50];
function summary(samples: Sample[], key: keyof Stats) {
  const values = samples.map((s) => s[key]).filter((x) => x !== null);
  if (!values.length) return null;
  const mean = values.reduce((a, b) => a + b, 0) / values.length;
  const sd =
    values.length > 1
      ? Math.sqrt(
          values.reduce((a, b) => a + (b - mean) ** 2, 0) / (values.length - 1),
        )
      : null;
  return { mean, sd, n: values.length };
}
export function Curve({
  rows,
  metric = "awareness",
  loss = 50,
  change,
}: {
  rows: Sample[];
  metric?: keyof Stats;
  loss?: number;
  change?: (n: number) => void;
}) {
  const sets = modes.map((mode) =>
    steps.map((l) =>
      summary(
        rows.filter((s) => s.loss === l && s.mode === mode),
        metric,
      ),
    ),
  );
  const max = metrics[metric].includes("%")
    ? 100
    : Math.max(1, ...sets.flat().map((v) => v?.mean ?? 0));
  const x = (i: number) => 53 + 68 * i,
    y = (v: number) => 188 - (162 * v) / max;
  return (
    <div className="plot">
      <svg viewBox="0 0 424 225" role="img" aria-label={metrics[metric]}>
        {[0, 0.25, 0.5, 0.75, 1].map((t) => (
          <g key={t}>
            <path d={"M53 " + y(t * max) + "h340"} stroke="#a3d2e337" />
            <text x="43" y={y(t * max) + 4} textAnchor="end">
              {+(t * max).toFixed(max < 10 ? 2 : 0)}
            </text>
          </g>
        ))}
        <path
          d={"M" + x(loss / 10) + " 16v173"}
          stroke="#e6f8ff66"
          strokeDasharray="3 4"
        />
        {sets.map((points, k) => (
          <g key={k} stroke={colors[k]} fill="none">
            {points.map(
              (v, i) =>
                v && (
                  <g key={i}>
                    {i > 0 && points[i - 1] && (
                      <path
                        d={
                          "M" +
                          x(i - 1) +
                          " " +
                          y(points[i - 1]!.mean) +
                          "L" +
                          x(i) +
                          " " +
                          y(v.mean)
                        }
                        strokeWidth={k === 3 ? 3 : 1.7}
                      />
                    )}
                    <circle
                      cx={x(i)}
                      cy={y(v.mean)}
                      r={steps[i] === loss ? 4 : 2.5}
                      fill={colors[k]}
                    />
                  </g>
                ),
            )}
          </g>
        ))}
        {steps.map((l, i) => (
          <g
            key={i}
            onClick={() => change?.(l)}
            style={{ cursor: change ? "pointer" : "default" }}
          >
            <text x={x(i)} y="211" textAnchor="middle">
              {l}%
            </text>
            <rect
              x={x(i) - 29}
              y={8}
              width={58}
              height={211}
              fill="transparent"
            />
          </g>
        ))}
      </svg>
      <div className="plotLegend">
        {sets.map((points, k) => {
          const val = points[loss / 10];
          return (
            <div key={k} style={{ color: colors[k] }}>
              {strategyLabel(modes[k])}{" "}
              <b>
                {fmt(val?.mean ?? null, max < 10 ? 2 : 1)}
                {max === 100 && val ? "%" : ""}
              </b>
            </div>
          );
        })}
      </div>
    </div>
  );
}
export default function Lab({
  rows,
  job,
  busy,
  progress,
  inspect,
}: {
  rows: Sample[];
  job: (d: object) => void;
  busy: boolean;
  progress: number;
  inspect: (s: Sample) => void;
}) {
  const [metric, setMetric] = useState<keyof Stats>("awareness"),
    [pattern, setPattern] = useState<Pattern | "All">("All"),
    [loss, setLoss] = useState(50),
    [seed, setSeed] = useState(1),
    [count, setCount] = useState(20);
  const filtered =
    pattern === "All" ? rows : rows.filter((r) => r.pattern === pattern);
  const recent = filtered.filter((r) => r.loss === loss);
  const group = recent.filter((s) => s.mode === "Full");
  const stats = summary(group, metric);
  const unique = [...new Set(group.map((s) => s.seed))];
  // Average within each seed before estimating uncertainty across seeds.
  const means = unique.flatMap((n) => {
    const chosen = group.filter((s) => s.seed === n),
      s = summary(chosen, metric);
    return s ? [{ ...chosen[0], [metric]: s.mean }] : [];
  });
  const bySeed = summary(means, metric);
  return (
    <>
      <p>
        {filtered.length.toLocaleString()} runs · {unique.length} seeds · 4
        strategies. Horizontal axis shows node loss.
      </p>
      <select
        aria-label="Metric"
        value={metric}
        onChange={(e) => setMetric(e.target.value as keyof Stats)}
      >
        {Object.entries(metrics).map(([k, v]) => (
          <option key={k} value={k}>
            {v}
          </option>
        ))}
      </select>
      <div className="choices">
        {(["All", ...patterns] as const).map((p) => (
          <button
            key={p}
            className={p === pattern ? "on" : ""}
            onClick={() => setPattern(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <Curve rows={filtered} metric={metric} loss={loss} change={setLoss} />
      <label>
        Selected node loss <b>{loss}%</b>
      </label>
      <input
        aria-label="Node loss"
        type="range"
        min="0"
        max="50"
        step="10"
        value={loss}
        onChange={(e) => setLoss(+e.target.value)}
      />
      <p>
        {stats
          ? "HydraMesh · " +
            stats.n +
            " valid values. SD " +
            fmt(stats.sd, 2) +
            ". " +
            (bySeed && bySeed.sd !== null
              ? "Approximate 95% interval for the seed mean " +
                fmt(bySeed.mean, 2) +
                " ± " +
                fmt((1.96 * bySeed.sd) / Math.sqrt(bySeed.n), 2) +
                "."
              : "Insufficient independent seeds for an interval.")
          : "No eligible observations at this loss level."}
      </p>
      <div className="grid">
        <button onClick={() => save("research.csv", csv(filtered))}>
          CSV <Download size={14} />
        </button>
        <button onClick={() => save("research.json", filtered)}>
          JSON <Download size={14} />
        </button>
      </div>
      {!__SHARE__ && (
        <>
          <h4>Run a matched sweep</h4>
          <div className="grid">
            <label>First seed</label>
            <label>Seeds · 1–50</label>
            <input
              aria-label="First seed"
              type="number"
              value={seed}
              onChange={(e) => setSeed(+e.target.value)}
            />
            <input
              aria-label="Seed count"
              type="number"
              min={1}
              max={50}
              value={count}
              onChange={(e) => setCount(+e.target.value)}
            />
          </div>
          <button
            disabled={
              busy ||
              count < 1 ||
              count > 50 ||
              !Number.isInteger(count) ||
              !Number.isSafeInteger(seed)
            }
            className="primary"
            onClick={() => job({ seed, study: { count } })}
          >
            {busy
              ? "Running " + Math.round(progress * 100) + "%"
              : "Run " + (count * 72).toLocaleString() + " trials"}
          </button>
        </>
      )}
      <h4>Recorded cases at {loss}% loss</h4>
      <p>
        HydraMesh results.{" "}
        {__SHARE__
          ? "Recorded results only."
          : "Select a case to rerun all four strategies in the city."}
      </p>
      {group.map((s) => (
        <button
          key={s.pattern + s.seed}
          className="row"
          disabled={__SHARE__ || busy}
          onClick={() => inspect(s)}
        >
          Seed {s.seed} · {s.pattern}
          <span>{fmt(s[metric], 2)}</span>
        </button>
      ))}
    </>
  );
}

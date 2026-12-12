import type { Frame, Sample, Run } from "../../sim/model";
import recording from "../../recordings/judge.json";
export const archive = recording as unknown as {
  runs: Run[];
  samples: Sample[];
};
export const fmt = (n: number | null, digits = 1, unit = "") =>
  n === null ? "—" : n.toFixed(digits) + unit;
export const pct = (n: number | null) => fmt(n, 1, "%");
export const seconds = (n: number | null) => fmt(n, 3, " s");
export function save(file: string, data: unknown) {
  const blob = new Blob(
    [typeof data === "string" ? data : JSON.stringify(data, null, 2)],
    { type: file.endsWith(".csv") ? "text/csv" : "application/json" },
  );
  const url = URL.createObjectURL(blob),
    a = document.createElement("a");
  a.href = url;
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function csv(rows: object[]) {
  if (!rows.length) return "";
  const fields = Object.keys(rows[0]);
  return [
    fields.join(","),
    ...rows.map((row) =>
      Object.values(row)
        .map((v) => JSON.stringify(v ?? ""))
        .join(","),
    ),
  ].join("\n");
}
export const label = (f: Frame) =>
  f.t === 0
    ? "Healthy"
    : f.events.some((e) => e.kind === "Partition")
      ? "Isolation"
      : {
          trench: "Trench",
          leak: "Leak",
          cut: "Outage",
          permit: "Permit",
          restore: "Repair",
          dip: "Demand",
          fade: "Link loss",
          wait: "Advance",
          reset: "Reset",
          rush: "Rush",
          night: "Night",
          arrive: "Arrival",
          leave: "Departure",
        }[f.action.kind];

export const strategyLabel = (mode: string) =>
  mode === "Full" ? "HydraMesh" : mode;
